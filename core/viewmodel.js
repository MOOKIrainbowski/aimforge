import * as THREE from "three";
import { getWeapon } from "./weapons.js";
import { loadWeaponModel } from "./weaponAssets.js";
import { Hands } from "./hands.js";
import { ReloadRig, inspectSec } from "./reloadAnim.js";
import { SkinViewmodelFx, setActiveSkin, resolveSkinSpec } from "./skinFx.js";
import { playEquipSound } from "./audio/gunshot.js";

const EQUIP_SEC = 0.35;
const INSPECT_FADE_SEC = 0.15;

// T16: the gun and arms are drawn by their own camera with this fixed
// vertical FOV (core/main.js renders the world, clears depth, then this).
// The world camera's FOV (96° vertical before T16, ~125° horizontal at 16:9)
// stretched everything off-centre into ovals. 36° keeps every visible round
// part (muzzle, scope/sight line) within ~1.05 aspect at hip and ADS
// (tools/debug_viewmodel_fov.js; 54° left the LMG/SMG sight lines at 1.09).
// Neither the user FOV nor the ADS zoom touches it any more.
export const VIEWMODEL_FOV = 36;

// The FOV the poses below are authored against. The viewmodel is a child of
// its camera, so a different FOV would otherwise magnify the gun
// along with the world and shove it off-screen - the old aim pose fought
// that by *also* scaling up and moving closer, which is why the weapon
// swelled instead of tucking under the scope. Screen size of a camera-child
// is (size / depth) / tan(fov/2), so holding it steady means scaling size
// and the lateral offset by tan(fov/2) / tan(FOV_REFERENCE/2) while leaving
// depth alone. Then the aim pose is a real pose change, not FOV bookkeeping.
const FOV_REFERENCE = 96;
const REF_HALF_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(FOV_REFERENCE) / 2);
const FOV_SCALE = Math.tan(THREE.MathUtils.degToRad(VIEWMODEL_FOV) / 2) / REF_HALF_FOV_TAN;

// Hip: held toward the bottom-right, past the screen edge on the stock side
// so it reads as carried rather than floating mid-screen. HIP_Y is the hold
// height for a full-size weapon; each weapon's `viewOffsetY` raises it from
// there, which is what handguns need — they are short enough to hang below
// the frame at the shared height and read as dropped rather than carried.
// T16: further right and higher (0.34, -0.53 before), so the barrel runs in
// from the bottom-right corner toward the crosshair and a long gun shows its
// length instead of pointing straight into the screen.
const HIP_X = 0.62;
// T15: the hold is defined by where the right hand's grip sits in camera
// space, not the model's centre. With real-length guns (a sniper is 3.3x a
// pistol) a centred hold would put a long gun's grip at the cheek and a
// pistol's out at arm's length; anchoring the grip keeps every hand in the
// same natural place and lets the barrel extend forward.
const HIP_GRIP_Y = -0.44;
// T16: long guns are held closer to the eye (cheeked), the longer the closer:
// -0.62 up to a 1.5-unit gun (handguns), then 0.12 nearer per unit, at most
// -0.46 (sniper, Warden, LMG; -0.48 for an AK).
const hipGripZ = (len) => Math.min(-0.46, Math.max(-0.62, -0.62 + 0.12 * (len - 1.5)));

// Aim: centred under the scope. `.scope-lens` in app/style.css is 44vmin
// across, so its radius is 22vmin = 0.22 of the viewport's short side; on
// any normal landscape window that is 0.44 of a half-screen-height. Deriving
// the aim height from that (plus the model's own half-height) puts every
// weapon's top edge just below the lens rim automatically, whatever its
// proportions - which is what "directly below the scope" has to mean when
// eight weapons of different sizes share one pose.
const LENS_RADIUS_FRACTION = 0.44;
// Aimed: the grip comes in close under the eye (stock at the shoulder).
const AIM_GRIP_Z = -0.22;
const AIM_GAP = 0.025;

const POSE_LERP_SEC = 0.13;
const IDLE_SWAY_AMPLITUDE = 0.007;
const IDLE_SWAY_SPEED = 1.5;

// Recoil is a critically damped spring per axis rather than a fixed-length
// animation curve. Two reasons it reads better than the old linear ramp:
// shots fired faster than the settle time stack on top of each other instead
// of restarting from zero (an SMG climbs, a sniper heaves once), and the
// return is an eased snap-back rather than a constant-speed slide.
//
// A kick is applied as an immediate displacement, not a velocity impulse, so
// the peak offset is exactly the value authored in each weapon's `kick`
// block — no reasoning backwards from impulse magnitudes to guess how far
// the gun will actually move.
//
// The step below is the closed-form solution for a critically damped spring
// over `dt` rather than a numerical integration of one. That matters here:
// these springs are stiff (a settle measured in tens of milliseconds against
// a 16ms frame), and stepping them with Euler either eats almost all of the
// motion in the first frame or goes unstable at low frame rates. The
// analytic form behaves identically at 30fps and 240fps.
class Spring {
  constructor() {
    this.value = 0;
    this.velocity = 0;
  }

  impulse(amount) {
    this.value += amount;
  }

  update(dt, omega) {
    const decay = Math.exp(-omega * dt);
    const term = this.velocity + omega * this.value;
    this.value = (this.value + term * dt) * decay;
    this.velocity = (this.velocity - term * omega * dt) * decay;
  }

  reset() {
    this.value = 0;
    this.velocity = 0;
  }
}

// Owns the camera-attached weapon: which gun is shown, its pose blend, idle
// sway, recoil springs, and the bolt/pump and reload animations. Purely
// cosmetic - separate from core/weapon.js's RecoilTracker, which actually
// rotates the camera for the Recoil Control training mechanic.
export class Viewmodel {
  constructor(worldCamera) {
    this.worldCamera = worldCamera;
    // A child at identity: same eye and orientation as the world camera.
    this.camera = new THREE.PerspectiveCamera(VIEWMODEL_FOV, worldCamera.aspect, 0.01, 10);
    worldCamera.add(this.camera);

    this.group = new THREE.Group();
    this.camera.add(this.group);

    this.holder = new THREE.Group();
    this.group.add(this.holder);

    // T9: arms hang from the camera and reach the gun by IK (core/hands.js).
    this.hands = new Hands(this.camera);
    this.skinFx = new SkinViewmodelFx();
    this.equipT = 0;
    // A light that travels with the weapon so it's always lit consistently
    // regardless of which way the camera is facing. The range's own lights
    // are aimed at the range, not at the player's face, and the models'
    // materials are quite dark by design - without this the gun reads as a
    // flat black silhouette instead of showing its real wood/metal tones.
    // Low intensity + short range so it has negligible effect on the range
    // itself, which is much farther away.
    const fillLight = new THREE.PointLight(0xfff2e0, 1.4, 2.5, 2);
    // Above and ahead of the hold rather than at the wrist: the T4 hands sit
    // where the light used to be and burned out to white at that range.
    fillLight.position.set(0, 0.45, -0.15);
    this.group.add(fillLight);

    this.weapon = getWeapon("rifle");
    this.currentMesh = null;
    this.modelHeight = 0.3;
    this.modelWidth = 0.1;
    this.loadToken = 0;

    this.elapsed = 0;
    this.aimed = false;
    this.aimT = 0; // 0 = hip, 1 = fully aimed; eased toward `aimed` each frame

    this.recoilBack = new Spring();
    this.recoilRise = new Spring();
    this.recoilPitch = new Spring();
    this.recoilRoll = new Spring();

    // 0..1 progress of a bolt/pump cycle and of a reload, pushed in each
    // frame by main.js from the WeaponRuntime.
    this.actionT = null;
    this.reloadT = null;
    // Inspect cancel: the sampled progress is played back to 0 over INSPECT_FADE_SEC.
    this.inspectFadeT = 0;
    this.inspectFadeFrom = 0;

    this._muzzleLocal = new THREE.Vector3();
    this._ejectLocal = new THREE.Vector3();
    this._scratch = new THREE.Vector3();
  }

  // Swaps the visible weapon, loading its model if this is the first time.
  // Returns a promise so callers can wait for the swap when it matters (the
  // loading screen); the token guard makes a fast A -> B -> A switch land on
  // whichever weapon was chosen last rather than whichever loaded last.
  async setWeapon(id, skin = this.skin) {
    this.weapon = getWeapon(id);
    this.skin = skin ?? null;
    setActiveSkin(this.skin, this.weapon.id);
    this.cancelInspect(true);
    this.hands.inspectSec = inspectSec(this.weapon);
    const token = ++this.loadToken;
    const [model] = await Promise.all([loadWeaponModel(this.weapon.id, this.skin), this.hands.setWeapon(this.weapon)]);
    if (token !== this.loadToken) return;
    this.equipT = 1;

    if (this.currentMesh) this.holder.remove(this.currentMesh);
    if (!model) {
      this.currentMesh = null;
      return;
    }
    this.currentMesh = model.object.clone();
    this.modelHeight = model.height;
    this.modelWidth = model.width;
    this.holder.add(this.currentMesh);
    // Fit the hands at the size this gun is drawn at.
    this.holder.scale.setScalar(this.weapon.viewLength * FOV_SCALE);
    this.hands.fit(this.holder, this.currentMesh, FOV_SCALE);
    // T10: the per-weapon reload choreography, bound to this model's parts.
    this.rig = new ReloadRig(this.weapon, this.currentMesh, this.holder, this.hands.grip, this.skin);

    // Anchors in the holder's (normalised, length 1) model space, so they
    // follow the drawn model at any scale. The muzzle is the far end; the
    // ejection port sits at the receiver, just right of and above centre.
    // T27: the muzzle is read off the drawn mesh (centre of its front 2 % slice),
    // not assumed: skin models and long barrels end well off (0, 0.08h, -0.5).
    this._muzzleLocal.copy(this._meshMuzzle());
    this._ejectLocal.set(this.modelWidth * 0.5, this.modelHeight * 0.12, -0.02);
    this.skinFx.onEquip(this.holder, this.currentMesh, this._muzzleLocal, this.skin);
    if (this.skin && navigator.userActivation?.hasBeenActive) playEquipSound(this.skin);

    this.recoilBack.reset();
    this.recoilRise.reset();
    this.recoilPitch.reset();
    this.recoilRoll.reset();
  }

  // Bore position in holder space: x/y are the MEDIAN of the vertices in the front 2 % slice
  // (the barrel ring has far more vertices than a sight post or brake fin, so the median
  // stays on the bore where a bounding-box centre drifts up to the post; T27 r1), z is the front face.
  _meshMuzzle() {
    this.holder.updateWorldMatrix(true, true);
    const inv = this.holder.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    const xs = [], ys = [], zs = [];
    this.currentMesh.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position, m = inv.clone().multiply(o.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        xs.push(v.x); ys.push(v.y); zs.push(v.z);
      }
    });
    if (!zs.length) return new THREE.Vector3(0, this.modelHeight * 0.08, -0.5);
    const minZ = zs.reduce((a, z) => Math.min(a, z), Infinity);
    const sx = [], sy = [];
    zs.forEach((z, i) => { if (z < minZ + 0.02) { sx.push(xs[i]); sy.push(ys[i]); } });
    // x: mid-range of the front 1 cm (sights/fins sit on the centre line so they do not move it;
    // the median was pulled 16 mm off the smg2 skin suppressor by a small nub, T27 r2). y: median.
    const fx = xs.filter((_, i) => zs[i] < minZ + 0.01);
    const x = (Math.min(...fx) + Math.max(...fx)) / 2;
    return new THREE.Vector3(x, sy.sort((p, q) => p - q)[sy.length >> 1], minZ);
  }

  // F5: a skin with its own model swaps the mesh; one without keeps it (its
  // material override is applied by main.js).
  setSkin(skin) {
    if ((skin?.model ?? null) === (this.skin?.model ?? null)) {
      const changed = (skin?.id ?? null) !== (this.skin?.id ?? null);
      this.skin = skin ?? null;
      setActiveSkin(this.skin, this.weapon.id);
      if (changed && this.currentMesh) {
        this.rig = new ReloadRig(this.weapon, this.currentMesh, this.holder, this.hands.grip, this.skin);
        this.skinFx.onEquip(this.holder, this.currentMesh, this._muzzleLocal, this.skin);
        if (this.skin && navigator.userActivation?.hasBeenActive) playEquipSound(this.skin);
      }
      return Promise.resolve();
    }
    return this.setWeapon(this.weapon.id, skin);
  }

  setAimed(aimed) {
    if (aimed) this.cancelInspect();
    this.aimed = aimed;
  }

  // V: starts the inspect only when idle (not reloading, cycling, equipping or aimed).
  startInspect() {
    const idle = this.rig && this.reloadT === null && this.actionT === null && this.equipT === 0 && !this.aimed && this.aimT < 0.01;
    if (!idle || this.hands.inspectT !== null || this.inspectFadeT > 0) return false;
    this.hands.inspect();
    return true;
  }

  // A shot, ADS, a reload, a bolt/pump cycle, pointer-lock loss: blend out over
  // INSPECT_FADE_SEC. A weapon switch drops it at once.
  cancelInspect(instant = false) {
    const t = this.hands.inspectT;
    if (instant) this.inspectFadeT = 0;
    if (t === null) return;
    this.hands.cancelInspect();
    if (!instant) {
      this.inspectFadeT = INSPECT_FADE_SEC;
      this.inspectFadeFrom = t;
    }
  }

  // Called on every shot. Displacements come from the weapon's own `kick`
  // block, so a shotgun heaves and an SMG chatters off the same code.
  kick() {
    this.cancelInspect();
    this.skinFx.onFire(this.holder, this._muzzleLocal, this.skin);
    const k = this.weapon.kick;
    this.recoilBack.impulse(k.back);
    this.recoilRise.impulse(k.rise);
    this.recoilPitch.impulse(k.pitch);
    // Roll alternates side to side so sustained fire doesn't twist the gun
    // steadily one way.
    this.recoilRoll.impulse(k.roll * (Math.random() < 0.5 ? -1 : 1));
  }

  _omega() {
    // A critically damped spring has decayed to ~5% of its peak at
    // omega * t = 4.7, so this makes `settleMs` the time the kick actually
    // takes to disappear rather than an arbitrary tuning number.
    return 4.7 / Math.max(0.04, this.weapon.kick.settleMs / 1000);
  }

  // 0..1 bolt/pump progress, or null when the action isn't running.
  setActionProgress(t) {
    if (t !== null) this.cancelInspect();
    this.actionT = t;
  }

  setReloadProgress(t) {
    if (t !== null) this.cancelInspect();
    this.reloadT = t;
    this.hands.setReloadProgress(t);
  }

  // World-space position of the barrel tip, for tracer origins.
  getMuzzleWorld(out) {
    return this._toWorld(out.copy(this._muzzleLocal));
  }

  // World-space position of the ejection port, for spent casings.
  getEjectionWorld(out) {
    return this._toWorld(out.copy(this._ejectLocal));
  }

  // Holder-space point → the world point the world camera draws on the same
  // pixel at the same depth (T16). Both cameras share eye, orientation and
  // aspect, so that is camera-space x and y scaled by the ratio of the
  // half-FOV tangents.
  _toWorld(p) {
    this.holder.updateWorldMatrix(true, false);
    this.camera.worldToLocal(this.holder.localToWorld(p));
    const k = Math.tan(THREE.MathUtils.degToRad(this.worldCamera.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    p.x *= k;
    p.y *= k;
    return this.camera.localToWorld(p);
  }

  update(dt) {
    this.elapsed += dt;
    if (this.camera.aspect !== this.worldCamera.aspect) {
      this.camera.aspect = this.worldCamera.aspect;
      this.camera.updateProjectionMatrix();
    }

    const target = this.aimed ? 1 : 0;
    const step = POSE_LERP_SEC > 0 ? dt / POSE_LERP_SEC : 1;
    const diff = target - this.aimT;
    this.aimT += Math.sign(diff) * Math.min(Math.abs(diff), step);

    const omega = this._omega();
    this.recoilBack.update(dt, omega);
    this.recoilRise.update(dt, omega);
    this.recoilPitch.update(dt, omega);
    this.recoilRoll.update(dt, omega);

    // Maps the poses authored at FOV_REFERENCE onto the viewmodel camera:
    // same screen size and position, seen through a narrower lens (T16: a
    // constant now that the viewmodel has its own fixed FOV).
    const fovScale = FOV_SCALE;

    const grip = this.weapon.grips?.right ?? { y: 0, z: 0 };
    const len = this.weapon.viewLength;
    // The holder is scaled by len·fovScale, so the grip's offset is too: keep the
    // grip itself fixed in depth at any FOV (T15-r1 S-6).
    const hipDepth = hipGripZ(len) - grip.z * len * fovScale;
    const aimDepth = AIM_GRIP_Z - grip.z * len * fovScale;
    const depth = hipDepth + (aimDepth - hipDepth) * this.aimT;
    const halfHeightAtDepth = Math.abs(depth) * REF_HALF_FOV_TAN;
    const aimY = -(LENS_RADIUS_FRACTION * halfHeightAtDepth + (this.modelHeight * this.weapon.viewLength) / 2 + AIM_GAP);

    // Sway settles down as the weapon comes up to a steadier aimed hold.
    const sway = Math.sin(this.elapsed * IDLE_SWAY_SPEED) * IDLE_SWAY_AMPLITUDE * (1 - this.aimT * 0.7);

    // A bolt/pump cycle: the whole weapon dips and rolls slightly while the
    // action is worked, peaking mid-cycle, and the part itself moves (T10).
    // A reload plays the weapon's own choreography (core/reloadAnim.js): the
    // gun's extra pose, its parts and the support hand's path.
    let reload = null;
    let insp = null;
    // V: the inspect choreography, or its blend-out after a cancel (the sampled
    // progress played back toward 0). A reload or bolt cycle takes the parts
    // and the hands; the fading inspect then only adds its gun pose.
    let ip = this.hands.update(dt);
    if (ip === null && this.inspectFadeT > 0) {
      this.inspectFadeT = Math.max(0, this.inspectFadeT - dt);
      ip = this.inspectFadeFrom * (this.inspectFadeT / INSPECT_FADE_SEC);
    }
    if (this.rig) {
      const busy = this.reloadT !== null || this.actionT !== null;
      if (ip !== null) insp = this.rig.inspect(ip);
      if (busy || !insp) this.rig.rest();
      if (this.reloadT !== null) reload = this.rig.reload(this.reloadT);
      else if (this.actionT !== null) this.rig.action(this.actionT);
    }
    const gun = reload?.gun ?? { tilt: 0, roll: 0, yaw: 0, dx: 0, dy: 0, dz: 0 };
    const ig = insp?.gun ?? { tilt: 0, roll: 0, yaw: 0, dx: 0, dy: 0, dz: 0 };
    const actionDip = this.actionT === null ? 0 : Math.sin(this.actionT * Math.PI) * 0.05;
    const actionRoll = this.actionT === null ? 0 : Math.sin(this.actionT * Math.PI) * 0.28;
    // The skin's animation profile (core/hands.js) shapes these, so each skin
    // reloads, works its action and inspects differently.
    const prof = this.hands.params;
    const reloadWave = this.reloadT === null ? 0 : Math.sin(this.reloadT * Math.PI);
    // Reload moves are authored for a gun held ~0.95 deep; a longer gun sits
    // deeper, so scale the sideways/vertical moves to keep the same on-screen
    // travel (T15).
    const reach = Math.abs(depth) / 0.95;
    const reloadDip = -(gun.dy + ig.dy) * prof.dip * reach;
    const reloadRoll = (gun.roll + ig.roll) * prof.roll;
    const reloadYaw = gun.yaw + reloadWave * prof.yaw + ig.yaw * (1 + prof.yaw);
    const actionTilt = this.actionT === null ? 0 : Math.sin(this.actionT * Math.PI) * prof.tilt;
    // Equip: the new weapon comes up from below the frame, plus skin equip flourish.
    const eqFlourish = resolveSkinSpec(this.skin)?.flourish?.equip;
    const eqSec = eqFlourish?.sec ?? EQUIP_SEC;
    this.equipT = Math.max(0, this.equipT - dt / eqSec);
    const equipWave = Math.sin(this.equipT * Math.PI);
    const equipDip = this.equipT * this.equipT * 0.35;
    const equipRoll = (eqFlourish?.roll ?? 0) * equipWave;
    const equipPitch = (eqFlourish?.pitch ?? 0) * equipWave;
    const equipYaw = (eqFlourish?.yaw ?? 0) * equipWave;

    this.skinFx.update(dt);

    // The per-weapon hip lift is folded into the hip end of the blend, so it
    // fades out as the weapon comes up: the aimed height is derived from the
    // scope lens and must not be nudged out from under it.
    const hipY = HIP_GRIP_Y - grip.y * len + (this.weapon.viewOffsetY ?? 0);
    const x = HIP_X * (1 - this.aimT) + (gun.dx + ig.dx) * reach;
    const y = hipY + (aimY - hipY) * this.aimT + sway + this.recoilRise.value - actionDip - reloadDip - equipDip;

    this.group.position.set(x * fovScale, y * fovScale, depth - this.recoilBack.value + gun.dz);
    this.group.rotation.set(
      this.recoilPitch.value + actionTilt + gun.tilt + ig.tilt + equipPitch,
      reloadYaw + equipYaw,
      this.recoilRoll.value + actionRoll + reloadRoll + equipRoll
    );

    this.holder.scale.setScalar(this.weapon.viewLength * fovScale);
    const hand = reload ?? insp;
    this.hands.pose(fovScale, hand ? { L: hand.left, ...(hand.right ? { R: hand.right } : {}) } : null, dt);
  }
}
