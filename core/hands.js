import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// First-person arms, v3 (T9). The CC0 "fps arms" rig (vendor/hands/arms.glb,
// see its CREDITS.md) is posed at runtime every frame:
//   - the shoulders hang from the camera, behind and below the eye, so they
//     never enter the frame and the arms do not swing with the gun;
//   - each hand is placed on the gun itself: a palm contact found by casting
//     a ray at the weapon's mesh from the side the palm presses on (so a
//     widened or re-skinned model is gripped where its surface really is);
//   - the upper arm and forearm reach the wrist with an analytic two-bone IK,
//     elbows pulled down and outward, which keeps them under the gun and out
//     of the scope lens in ADS (human report 2026-11-28: the forearm covered
//     the lens because v2 baked the arms onto the gun);
//   - fingers curl from the rig's bind pose by per-grip presets.
// The v2 Blender clips in the file are no longer played.
//
// Rig facts, measured at bind: every bone's +Y runs along the bone (toward
// the fingers on a hand), hand-local +Z is the palm side, a finger curls about
// its local +X. Rig `R` is the shooter's right (trigger) hand once the root is
// turned to face −Z. Lengths below are "rig units": world units at bind with
// the armature's own 0.27 scale included.

const MODEL_URL = new URL("../vendor/hands/arms.glb", import.meta.url).href;

// Skin animation profiles (weapons.js `skin.anim`). They shape how the whole
// viewmodel moves through a reload, a bolt/pump cycle and an inspect; read by
// core/viewmodel.js.
export const ANIM_PROFILES = {
  standard: { roll: 1, dip: 1, yaw: 0, tilt: 0 },
  flourish: { roll: 1.5, dip: 0.7, yaw: 0.9, tilt: 0.1 },
  speed: { roll: 0.6, dip: 0.6, yaw: 0, tilt: 0.25 },
  tactical: { roll: 0.35, dip: 1.25, yaw: 0, tilt: -0.15 },
  heavy: { roll: 1.15, dip: 1.6, yaw: -0.25, tilt: 0.05 },
};
export const ANIM_PROFILE_IDS = Object.keys(ANIM_PROFILES);

// Rig size in the viewmodel's space. Guns are drawn at 3.0 units per real
// metre (weapons.js viewLength; an AK is 2.64), so at 3.75 the rig's hand is
// ~0.57 units ≈ 0.19 m — arms and guns share one scale (T15, T16).
const ARM_SCALE = 3.75;
// Camera-space shoulders (x and y follow the FOV compensation like the gun).
// The shoulders sit below the hip-held gun: the arms come up to it, never
// down onto it.
// The left shoulder is forward: a shooter stands bladed to the gun.
const SHOULDER = { R: new THREE.Vector3(0.45, -1.4, 0.1), L: new THREE.Vector3(-0.35, -1.4, -0.1) };
// (T15) A held gun keeps the elbows bent: each shoulder sits this fraction of
// the arm's full reach from its wrist (≈ 110° at the elbow), in the direction
// of its nominal camera-space spot. A fixed shoulder left the support arm
// nearly straight, which read as one long upper arm folding at the wrist.
const ARM_EXTENSION = 0.82;
// Support-hand path smoothing (seconds to ~63%): reload keys and the return to
// the grip ease in instead of stepping.
const HAND_SMOOTH_SEC = 0.06;
// A wrist bends ~70° at most and looks strained well before that; past this
// angle from its rest line the forearm is turned toward the hand instead and
// the elbow and (off-screen) shoulder move to follow (human report
// 2026-11-28: handgun arms folded into a "valley" at the wrist).
const WRIST_MAX = THREE.MathUtils.degToRad(28);
// Where each forearm comes FROM, seen from the wrist, in the gun's frame
// (x right, y up, +z toward the shooter). T15.
const FOREARM_FROM = {
  trigger: new THREE.Vector3(0.7, -0.45, 0.6), // long guns: behind, out to the right, a little below (elbow out)
  handgun: new THREE.Vector3(0.3, -0.8, 0.5), // two-handed handgun hold: the strong arm rises from below
  side: new THREE.Vector3(-0.45, -0.85, 0.3), // pistol support: below-left
  under: new THREE.Vector3(-0.55, -0.8, 0.25), // handguard support: below-left, a little behind
};
// And the elbow is never folded tighter than this (interior angle): a held
// gun keeps the arm open; the shoulder swings back instead.
const ELBOW_MIN = THREE.MathUtils.degToRad(105);
// Hand seating at fit (T15): back a hand off its contact in SEAT_STEP steps
// (gun frame units, ≈ 1 cm on a rifle) while more than SEAT_INSIDE of its skin
// is inside the gun.
const SEAT_INSIDE = 0.08;
const SEAT_STEP = 0.004;
const SEAT_STEPS = 10;
// Air left between palm and gun so the skin does not z-fight the surface.
const PALM_GAP = 0.012;

// Grip placements (weapons.js `grips.<hand>.kind`). `normal` is the palm
// normal in the gun's frame (x right, y up, −Z muzzle): the ray that finds the
// surface travels along it, from outside the gun.
const PLACE = {
  trigger: { normal: [-1, 0, 0] }, // right palm on the grip's right side
  side: { normal: [1, 0, 0] }, // left palm on a pistol grip's left side, over the right fingers
  under: { normal: [0, 1, 0] }, // left palm up under a handguard / pump / mag well
};

// Finger curls in radians per joint [01, 02, 03] about local +X, relative to
// bind. Thumb: the same about local +X (across the palm) plus `thumbOut` about
// local +Z on its first joint (away from the palm plane).
const CURLS = {
  trigger: { index: [0.25, 0.55, 0.35], middle: [1.25, 1.45, 0.9], ring: [1.3, 1.5, 0.9], pinky: [1.35, 1.5, 0.9], thumb: [0.35, 0.45, 0.3], thumbOut: -0.35 },
  side: { index: [0.95, 1.05, 0.6], middle: [1.05, 1.15, 0.7], ring: [1.1, 1.2, 0.7], pinky: [1.15, 1.2, 0.7], thumb: [0.1, 0.2, 0.15], thumbOut: -0.5 },
  // Cupped, not wrapped: fingertips stop at the side of the handguard so they
  // never rise past its top into the sight picture.
  under: { index: [0.55, 0.65, 0.4], middle: [0.65, 0.75, 0.45], ring: [0.75, 0.8, 0.5], pinky: [0.8, 0.85, 0.5], thumb: [0.15, 0.25, 0.2], thumbOut: -0.55 },
  open: { index: [0.25, 0.3, 0.2], middle: [0.3, 0.35, 0.2], ring: [0.35, 0.4, 0.25], pinky: [0.4, 0.45, 0.25], thumb: [0.1, 0.1, 0.1], thumbOut: -0.3 },
};
const FINGERS = ["index", "middle", "ring", "pinky"];

// (T23) Handguns: a finger or thumb never ends up inside the gun. Fit-time
// wrapping only covers the held grip; reload and inspect move the hands to
// presets, so on a handgun every posed frame runs a clearing pass: finger
// skin samples are tested against a collider of the gun and the joint under the
// worst offenders is uncurled until the finger is clear.
const MOVING_PARTS = ["mag", "slide", "bolt", "pump", "barrels", "cylinder", "box", "cover"];
const CELL = 0.005; // collider cell, gun frame units (the gun is 1 long)
const CLEAR_STEP = 0.1;
// A finger never straightens by more than this per joint (rad) to get clear: a hand that
// cannot curl around the grip moves on it (HAND_TRIES) instead of opening up (T23 review r1).
const MAX_UNCURL = 0.5;
const CLEAR_MIN = -0.2;
const THUMB_UNCURL = 0.9; // the thumb may open further: lying along the frame is its natural pose
const CLEAR_TOL = 0; // share of a finger's skin samples allowed inside: skin touches the gun, it is not a ghost
const CLEAR_GROW = 0;
// A snap pose that cannot clear a hand tries these (slide along the fingers,
// lift off the contact) in order, keeping the one that leaves least inside.
const HAND_TRIES = [];
for (const slide of [0, -0.03, 0.03, -0.06, 0.06, -0.1, 0.1]) for (let i = 0; i <= 14; i++) HAND_TRIES.push([slide, i * 0.01]);
HAND_TRIES.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])); // nearest to the grip first
const TRY_REF_LENGTH = 1.1; // the handgun length (viewLength) HAND_TRIES were tuned at (T23); real scale since T30 shrank it
const FRAME_TRIES = 8; // extra solves a moving frame may spend
const SAMPLE_EVERY = 1; // finger skin vertices tested: every Nth

// Solid occupancy of meshes on a grid in the holder's frame: triangles are
// sampled into "surface" cells, the air is flood-filled in from the grid's
// border, and every cell the flood did not reach is solid. The gun models are
// open shells with overlaps, where ray parity gives noise; this does not.
// `meshes` use their current world matrices; `toLocal` maps world → grid frame.
export function solidGrid(meshes, toLocal, cell, grow = 0, fixedBox = null) {
  const box = new THREE.Box3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const tris = [];
  for (const m of meshes) {
    const pos = m.geometry.attributes.position;
    const idx = m.geometry.index;
    const mat = new THREE.Matrix4().multiplyMatrices(toLocal, m.matrixWorld);
    const count = idx ? idx.count : pos.count;
    const at = (n, out) => out.fromBufferAttribute(pos, idx ? idx.getX(n) : n).applyMatrix4(mat);
    for (let t = 0; t < count; t += 3) {
      tris.push(at(t, new THREE.Vector3()), at(t + 1, new THREE.Vector3()), at(t + 2, new THREE.Vector3()));
    }
  }
  if (fixedBox) box.copy(fixedBox);
  else {
    for (const v of tris) box.expandByPoint(v);
    box.expandByScalar(cell * 3);
  }
  const n = { x: Math.ceil((box.max.x - box.min.x) / cell), y: Math.ceil((box.max.y - box.min.y) / cell), z: Math.ceil((box.max.z - box.min.z) / cell) };
  const at = (x, y, z) => (z * n.y + y) * n.x + x;
  const state = new Uint8Array(n.x * n.y * n.z); // 0 unknown, 1 surface, 2 outside
  const mark = (p) => {
    const x = Math.floor((p.x - box.min.x) / cell);
    const y = Math.floor((p.y - box.min.y) / cell);
    const z = Math.floor((p.z - box.min.z) / cell);
    state[at(x, y, z)] = 1;
  };
  for (let t = 0; t < tris.length; t += 3) {
    a.copy(tris[t]);
    b.copy(tris[t + 1]);
    c.copy(tris[t + 2]);
    const edge = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    const k = Math.max(1, Math.ceil(edge / (cell * 0.5)));
    for (let i = 0; i <= k; i++) {
      for (let j = 0; j <= k - i; j++) {
        mark(_v.copy(a).addScaledVector(_v2.copy(b).sub(a), i / k).addScaledVector(_v3.copy(c).sub(a), j / k));
      }
    }
  }
  const stack = [at(0, 0, 0)];
  state[stack[0]] = 2;
  while (stack.length) {
    const i = stack.pop();
    const x = i % n.x;
    const y = Math.floor(i / n.x) % n.y;
    const z = Math.floor(i / (n.x * n.y));
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const X = x + dx;
      const Y = y + dy;
      const Z = z + dz;
      if (X < 0 || Y < 0 || Z < 0 || X >= n.x || Y >= n.y || Z >= n.z) continue;
      const j = at(X, Y, Z);
      if (state[j] === 0) {
        state[j] = 2;
        stack.push(j);
      }
    }
  }
  // `grow` cells of margin around the solid (skin has thickness).
  for (let g = 0; g < grow; g++) {
    const edge = [];
    for (let i = 0; i < state.length; i++) {
      if (state[i] !== 2) continue;
      const x = i % n.x;
      const y = Math.floor(i / n.x) % n.y;
      const z = Math.floor(i / (n.x * n.y));
      if ((x > 0 && state[i - 1] !== 2) || (x < n.x - 1 && state[i + 1] !== 2) || (y > 0 && state[i - n.x] !== 2) || (y < n.y - 1 && state[i + n.x] !== 2) || (z > 0 && state[i - n.x * n.y] !== 2) || (z < n.z - 1 && state[i + n.x * n.y] !== 2)) edge.push(i);
    }
    for (const i of edge) state[i] = 1;
  }
  return {
    box,
    // `p` in the grid frame.
    solid(p) {
      if (!box.containsPoint(p)) return false;
      const x = Math.floor((p.x - box.min.x) / cell);
      const y = Math.floor((p.y - box.min.y) / cell);
      const z = Math.floor((p.z - box.min.z) / cell);
      return state[at(x, y, z)] !== 2;
    },
  };
}

// The handgun's collider: the fixed body as a solid grid, plus each moving part
// (mag, slide, cylinder...) as the cells that belong to it. Parts are open
// shells that only close against the frame, so a part's cells are "body + part
// solid, minus body solid", measured at rest and carried rigidly with the part.
class GunCollider {
  constructor(holder, gunMesh) {
    holder.updateWorldMatrix(true, true);
    const fixed = [];
    const parts = [];
    const roots = MOVING_PARTS.map((n) => gunMesh.getObjectByName(n)).filter(Boolean);
    gunMesh.traverse((o) => {
      if (!o.isMesh) return;
      const root = roots.find((r) => {
        for (let n = o; n; n = n.parent) if (n === r) return true;
        return false;
      });
      if (!root) fixed.push(o);
      else {
        let part = parts.find((q) => q.root === root);
        if (!part) parts.push((part = { root, meshes: [] }));
        part.meshes.push(o);
      }
    });
    const toLocal = holder.matrixWorld.clone().invert();
    // One box for every grid, so cells line up.
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    gunMesh.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      const mat = new THREE.Matrix4().multiplyMatrices(toLocal, o.matrixWorld);
      for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(mat));
    });
    box.expandByScalar(CELL * 3);
    this.grid = solidGrid(fixed, toLocal, CELL, CLEAR_GROW, box);
    const bodyRaw = parts.length ? solidGrid(fixed, toLocal, CELL, 0, box) : null;
    this.parts = parts.map((part) => ({
      root: part.root,
      grid: solidGrid([...fixed, ...part.meshes], toLocal, CELL, CLEAR_GROW, box),
      body: bodyRaw,
      // part → holder at rest
      rest: toLocal.clone().multiply(part.root.matrixWorld),
    }));
    this._inv = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._q = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    for (const part of this.parts) part.m = new THREE.Matrix4();
  }

  // Call once per pose: the matrices the point tests need.
  begin(holder) {
    // The gun's parts moved and the group turned since the last render: their
    // world matrices are stale until refreshed.
    holder.updateWorldMatrix(true, true);
    this._inv.copy(holder.matrixWorld).invert();
    // holder-now → holder-at-rest, per part: rest × (now)⁻¹
    for (const part of this.parts) {
      this._m.multiplyMatrices(this._inv, part.root.matrixWorld).invert();
      part.m.multiplyMatrices(part.rest, this._m);
    }
  }

  // World point inside the gun?
  inside(world) {
    const p = this._p.copy(world).applyMatrix4(this._inv);
    if (this.grid.solid(p)) return true;
    for (const part of this.parts) {
      const q = this._q.copy(p).applyMatrix4(part.m);
      if (part.grid.solid(q) && !part.body.solid(q)) return true;
    }
    return false;
  }
}

let loadPromise = null;
export function loadHands() {
  loadPromise ??= new GLTFLoader()
    .loadAsync(MODEL_URL)
    .catch((err) => {
      // No arms is a cosmetic loss; the range stays playable.
      console.warn("AimonSite: could not load hands", err);
      return null;
    });
  return loadPromise;
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

// Rotates `bone` (in world terms) so its +Y points along `dir` (world), with
// the smallest turn from where it points now.
function aimBone(bone, dir) {
  const world = bone.getWorldQuaternion(new THREE.Quaternion());
  const yNow = _v.copy(Y).applyQuaternion(world);
  world.premultiply(_q2.setFromUnitVectors(yNow, _v2.copy(dir).normalize()));
  const parentInv = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  bone.quaternion.copy(parentInv.multiply(world));
  bone.updateMatrixWorld(true);
}

// Grip frame → hand world quaternion: hand +Z along the palm normal, +Y along
// the fingers (orthogonalised), +X = Y × Z.
function frameQuaternion(normal, fingers, out) {
  const z = normal.clone().normalize();
  const y = fingers.clone().addScaledVector(z, -fingers.dot(z)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return out.setFromRotationMatrix(_m.makeBasis(x, y, z));
}

export class Hands {
  constructor(camera) {
    this.camera = camera;
    this.root = null; // the gltf scene, a child of the camera
    this.rig = null; // the armature root inside it (scaled)
    this.weapon = null;
    this.profile = "standard";
    this.params = ANIM_PROFILES.standard;
    this.inspectT = null;
    this.inspectSec = 2.6; // per weapon, set by the viewmodel (reloadAnim.js inspectSec)
    this.reloadT = null;
    this.grip = null; // per-weapon contacts in holder space, from fit()
    this.hidden = false;
    this.ready = Promise.resolve();
  }

  setWeapon(weapon) {
    this.weapon = weapon;
    this.grip = null;
    this.ready = this._load();
    return this.ready;
  }

  async _load() {
    const gltf = await loadHands();
    if (!gltf || this.root) return;
    const root = gltf.scene;
    root.name = "first-person-hands";
    root.rotation.y = Math.PI; // the rig faces +Z; the camera looks down −Z
    root.traverse((o) => {
      if (!o.isMesh) return;
      this.mesh = o;
      // Skinned bounds are the bind pose's, not the held one; never cull.
      o.frustumCulled = false;
      // The exported material has no PBR block, which glTF reads as fully
      // metallic (black chrome under the viewmodel light). Matte skin instead.
      // (T15) A little sheen and a warm floor so folds read as form, not as a
      // flat cut-out (human: no shading made the arm look broken).
      o.material = new THREE.MeshStandardMaterial({ color: 0xc69478, roughness: 0.62, metalness: 0, emissive: 0x1a0c08 });
      o.castShadow = false;
      o.receiveShadow = false;
    });
    this.rig = root.getObjectByName("caucasian_male_1");
    this.baseScale = this.rig.scale.x;
    // Measured detached from the camera, at bind, root at identity.
    root.rotation.y = 0;
    this.mesh.skeleton.pose();
    root.updateMatrixWorld(true);
    this._measure(root);
    root.rotation.y = Math.PI;
    root.visible = false;
    this.camera.add(root);
    this.root = root;
    // (T15) Key light for the arms (and the gun), from above-left and ahead. The
    // camera is in the range's scene, so this lights anything near the player:
    // kept weak and short (≈0.35 on the held gun, < 0.08 on the floor 1.9 m
    // below it, nothing on targets) rather than a separate render pass.
    const key = new THREE.PointLight(0xfff0e6, 1.4, 2.2, 2);
    key.position.set(-0.5, 0.3, -0.3);
    this.camera.add(key);
    this.keyLight = key;
  }

  // Bind-pose facts the solver needs, in rig units: bone lengths, the palm
  // contact point in hand space, the forearm's twist reference, and each
  // posed bone's bind transform to reset to every frame.
  _measure(root) {
    const B = (n) => root.getObjectByName(n);
    const wp = (o) => o.getWorldPosition(new THREE.Vector3());
    const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
    this.bones = {};
    this.bind = new Map();
    for (const s of ["L", "R"]) {
      const b = {
        clavicle: B(`clavicle${s}`),
        upper: B(`upper_arm${s}`),
        fore: B(`forearm${s}`),
        hand: B(`hand${s}`),
        control: B(`hand${s}control`),
        fingers: {},
      };
      for (const f of FINGERS) b.fingers[f] = [1, 2, 3].map((i) => B(`f_${f}0${i}${s}`));
      b.fingers.thumb = [1, 2, 3].map((i) => B(`thumb0${i}${s}`));
      b.upperLen = wp(b.upper).distanceTo(wp(b.fore));
      b.foreLen = wp(b.fore).distanceTo(wp(b.hand));
      const handZ = Z.clone().applyQuaternion(wq(b.hand)).applyQuaternion(wq(b.fore).invert());
      b.twist0 = Math.atan2(handZ.x, handZ.z);
      // The forearm's rest line seen from the hand: a straight, relaxed wrist.
      b.restFore = Y.clone().applyQuaternion(wq(b.fore)).applyQuaternion(wq(b.hand).invert());
      b.palm = this._palmPoint(b.hand);
      for (const o of [b.clavicle, b.upper, b.fore, b.hand, b.control, ...Object.values(b.fingers).flat()]) {
        this.bind.set(o, { p: o.position.clone(), q: o.quaternion.clone() });
      }
      this.bones[s] = b;
    }
  }

  // The palm-side skin surface halfway along the metacarpals, in hand space
  // (rig units): the point that should touch the gun.
  _palmPoint(hand) {
    const mesh = this.mesh;
    const index = mesh.skeleton.bones.indexOf(hand);
    const inv = hand.matrixWorld.clone().invert();
    const handScale = hand.getWorldScale(new THREE.Vector3()).x;
    const skinIndex = mesh.geometry.attributes.skinIndex;
    const skinWeight = mesh.geometry.attributes.skinWeight;
    let best = -Infinity;
    for (let i = 0; i < skinIndex.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === index) w += skinWeight.getComponent(i, k);
      if (w < 0.5) continue;
      mesh.getVertexPosition(i, _v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv).multiplyScalar(handScale);
      if (_v.y > 0.025 && _v.y < 0.065 && Math.abs(_v.x) < 0.03) best = Math.max(best, _v.z);
    }
    return new THREE.Vector3(0, 0.045, Number.isFinite(best) ? best : 0.018);
  }

  // Finds each hand's contact on the equipped gun. `holder` is the viewmodel
  // group the gun mesh hangs from; contacts are kept in its local space, which
  // is the weapon's normalised frame (length 1, muzzle −Z).
  // `fovScale` must be the one the gun is drawn at: the hands are seated and
  // their fingers wrapped at that size (T16: 0.46 with the viewmodel camera;
  // fitting at 1 made the hand 2.2x too big for the gun).
  fit(holder, gunMesh, fovScale = 1) {
    this.holder = holder;
    this.fitScale = fovScale;
    const grips = this.weapon?.grips;
    this.grip = null;
    this.smooth = null; // a new gun: snap to its grips, do not ease from the last one
    // (T23) The clearing pass of the previous gun must not run while this gun's fingers are wrapped.
    this.collider = null;
    this._off = {};
    this._try = { R: 0, L: 0 };
    this._tryOff = { R: [0, 0], L: [0, 0] };
    if (!this.root || !gunMesh || !grips) return;
    // Children too: a freshly cloned gun has no world matrix yet.
    holder.updateWorldMatrix(true, true);
    const toLocal = holder.matrixWorld.clone().invert();
    const ray = new THREE.Raycaster();
    // Double-sided while probing: a few source faces point inward.
    const sides = [];
    gunMesh.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [o.material].flat()) {
        sides.push([m, m.side]);
        m.side = THREE.DoubleSide;
      }
    });
    this.grip = {};
    for (const [s, key] of [["R", "right"], ["L", "left"]]) {
      const g = grips[key];
      if (!g) continue;
      const normal = new THREE.Vector3(...PLACE[g.kind].normal);
      // (T23) dy/dz move the hand off the (hold) anchor y/z, which viewmodel.js uses to place the gun.
      const anchor = new THREE.Vector3(g.x ?? 0, g.y + (g.dy ?? 0), g.z + (g.dz ?? 0));
      // Long axis: forward along the barrel, raked down `rake` degrees, yawed
      // toward +x `yaw` degrees and rolled `roll` degrees about the barrel.
      const rake = THREE.MathUtils.degToRad(g.rake ?? 0);
      const yaw = THREE.MathUtils.degToRad(g.yaw ?? 0);
      // The whole hand turns about the vertical by `yaw` (positive = fingers
      // toward +x), palm included (T15): a trigger hand yawed in brings its
      // forearm up beside the stock instead of through it.
      const fingers = new THREE.Vector3(0, -Math.sin(rake), -Math.cos(rake)).applyAxisAngle(Y, -yaw);
      normal.applyAxisAngle(Y, -yaw);
      // `pitch` (deg) tips the hand fingers-up about the gun's x axis: a support
      // hand under a handguard is cupped from below, so its forearm rises to it
      // at an angle instead of running back along (and through) the gun (T15).
      if (g.pitch) {
        const pitch = THREE.MathUtils.degToRad(g.pitch);
        normal.applyAxisAngle(X, pitch);
        fingers.applyAxisAngle(X, pitch);
      }
      if (g.roll) normal.applyAxisAngle(Z, THREE.MathUtils.degToRad(-g.roll));
      // Rays travel along x (the sides): the source models are closed on
      // their sides but some leave a handguard's underside open, so a palm-up
      // grip scans upward with side rays for the first height that is solid.
      const cast = (y) => {
        ray.set(new THREE.Vector3(1, y, anchor.z).applyMatrix4(holder.matrixWorld), new THREE.Vector3(-1, 0, 0).transformDirection(holder.matrixWorld));
        return ray.intersectObject(gunMesh, true).map((h) => h.point.applyMatrix4(toLocal));
      };
      let contact = null;
      if (g.kind === "under") {
        for (let y = anchor.y - 0.08; y < anchor.y + 0.1 && !contact; y += 0.003) {
          const hits = cast(y);
          if (hits.length) contact = new THREE.Vector3((hits[0].x + hits[hits.length - 1].x) / 2, y, anchor.z);
        }
      } else {
        // A side grip: the first surface from the palm's side, nudged up or
        // down when the anchor falls in a gap (a thumbhole stock).
        for (const dy of [0, 0.01, -0.01, 0.02, -0.02, 0.03, -0.03]) {
          const hits = cast(anchor.y + dy);
          if (!hits.length) continue;
          const first = normal.x < 0 ? hits[0] : hits[hits.length - 1];
          contact = first.clone();
          break;
        }
      }
      const hit = Boolean(contact);
      contact ??= anchor.clone();
      contact.addScaledVector(normal, -PALM_GAP - (g.gap ?? 0));
      const kind = g.kind === "trigger" && this.weapon.class === "pistol" ? "handgun" : g.kind;
      this.grip[s] = { kind, contact, normal, fingers, curl: CURLS[g.curl ?? g.kind] ?? CURLS.open, hit };
    }
    // Fingers close on the gun itself (human report 2026-11-28: the support
    // hand looked like the gun was resting on it, not held).
    this._wrapFingers(gunMesh);
    // Seat each hand (T15): if more than SEAT_INSIDE of its skin is inside the
    // gun after the fingers closed, back the palm off along its normal a step
    // and close the fingers again — a hand resting on the grip, not sunk into it.
    for (const s of ["R", "L"]) {
      const g = this.grip[s];
      if (!g) continue;
      for (let i = 0; i < SEAT_STEPS && this._insideShare(gunMesh, s) > SEAT_INSIDE; i++) {
        g.contact.addScaledVector(g.normal, -SEAT_STEP);
        g.curl = CURLS[grips[s === "R" ? "right" : "left"].curl ?? grips[s === "R" ? "right" : "left"].kind] ?? CURLS.open;
        this._wrapFingers(gunMesh);
      }
    }
    if (this.weapon.class === "pistol") {
      this.collider = new GunCollider(holder, gunMesh);
      this._samples ??= this._fingerSamples();
    }
    for (const [m, side] of sides) m.side = side;
  }

  // Finger skin samples per hand and finger: vertex index and the joint (0..2) that moves it most. (T23)
  _fingerSamples() {
    const mesh = this.mesh;
    const bones = mesh.skeleton.bones;
    const si = mesh.geometry.attributes.skinIndex;
    const sw = mesh.geometry.attributes.skinWeight;
    const out = {};
    for (const s of ["R", "L"]) {
      for (const f of [...FINGERS, "thumb"]) {
        const chain = this.bones[s].fingers[f].map((b) => bones.indexOf(b));
        const list = [];
        for (let i = 0; i < si.count; i += SAMPLE_EVERY) {
          const w = chain.map((bi) => {
            let t = 0;
            for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) t += sw.getComponent(i, k);
            return t;
          });
          if (w[0] + w[1] + w[2] < 0.5) continue;
          list.push({ i, seg: w.indexOf(Math.max(...w)) });
        }
        out[`${s}${f}`] = list;
      }
    }
    return out;
  }

  // Per-segment counts of a finger's skin samples inside the gun, with the
  // current bone matrices (called after updateMatrixWorld on the chain).
  _insideBySegment(s, f) {
    const mesh = this.mesh;
    mesh.skeleton.update();
    const counts = [0, 0, 0];
    for (const smp of this._samples[`${s}${f}`]) {
      mesh.getVertexPosition(smp.i, _v2).applyMatrix4(mesh.matrixWorld);
      if (this.collider.inside(_v2)) counts[smp.seg]++;
    }
    return counts;
  }

  // Uncurls the joints of any finger with skin inside the gun, worst segment
  // first, until it is clear or out of travel. Bones already carry `curl`. (T23)
  _clearFingers(s, curl, warm) {
    const b = this.bones[s];
    const sign = s === "R" ? -1 : 1;
    let left = 0; // skin samples still inside the gun with every joint at its limit
    for (const f of [...FINGERS, "thumb"]) {
      const chain = b.fingers[f];
      const min = f === "thumb" ? -0.6 : CLEAR_MIN;
      const maxUncurl = f === "thumb" ? THUMB_UNCURL : MAX_UNCURL;
      // A moving frame starts from the last frame's offset (relaxed a little, so a
      // finger recurls once the gun is out of the way); a snap starts clean.
      const key = `${s}${f}`;
      const off = warm && this._off[key] ? this._off[key].map((v) => v * 0.85) : [0, 0, 0];
      const tol = Math.ceil(CLEAR_TOL * this._samples[key].length);
      // Uncurls from `start` until clear; returns what is left inside.
      const start = curl[f];
      const solve = () => {
        const angles = start.map((v, i) => Math.max(min, v - Math.min(off[i], maxUncurl)));
        const lo = start.map((v) => Math.max(min, v - maxUncurl));
        const apply = () => {
          chain.forEach((bone, i) => {
            bone.quaternion.copy(this.bind.get(bone).q).multiply(_q.setFromAxisAngle(X, angles[i]));
            if (f === "thumb" && i === 0) bone.quaternion.multiply(_q.setFromAxisAngle(Z, sign * curl.thumbOut));
          });
          chain[0].updateMatrixWorld(true);
        };
        apply();
        let rest = 0;
        for (let n = 0; n < 40; n++) {
          const counts = this._insideBySegment(s, f);
          rest = counts[0] + counts[1] + counts[2];
          if (rest <= tol) break;
          // Worst segment, then toward the knuckle when it is out of travel.
          let seg = counts.indexOf(Math.max(...counts));
          while (seg >= 0 && angles[seg] - CLEAR_STEP < lo[seg]) seg--;
          if (seg < 0) break;
          angles[seg] -= CLEAR_STEP;
          apply();
        }
        return { angles, rest: rest <= tol ? 0 : rest };
      };
      const best = solve();
      const { angles, rest } = best;
      this._off[key] = curl[f].map((v, i) => Math.max(0, v - angles[i]));
      left += rest;
    }
    return left;
  }

  // Share of this hand's skin (vertices mostly on hand/finger bones) that is
  // inside the gun: odd count of crossings along +x (materials double-sided
  // by the caller).
  _insideShare(gunMesh, s) {
    this.pose(this.fitScale);
    const mesh = this.mesh;
    mesh.skeleton.update();
    mesh.updateMatrixWorld(true);
    const bones = mesh.skeleton.bones;
    const own = (i) => /^(hand|palm_|f_|thumb)/.test(bones[i].name) && bones[i].name.endsWith(s) && !/control/.test(bones[i].name);
    const si = mesh.geometry.attributes.skinIndex;
    const sw = mesh.geometry.attributes.skinWeight;
    const ray = new THREE.Raycaster();
    const v = new THREE.Vector3();
    const dir = new THREE.Vector3(1, 0, 0);
    let total = 0;
    let inside = 0;
    for (let i = 0; i < si.count; i += 5) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (own(si.getComponent(i, k))) w += sw.getComponent(i, k);
      if (w < 0.5) continue;
      total++;
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      ray.set(v, dir);
      if (ray.intersectObject(gunMesh, true).length % 2 === 1) inside++;
    }
    return total ? inside / total : 0;
  }

  // Curls each finger joint, base to tip, until its segment touches the gun:
  // the hand closes around whatever shape it holds instead of a fixed preset.
  // Run once per fit, with the hand posed on the gun (the hand-to-gun relation
  // does not change while it holds the grip). The trigger finger may only
  // bend a little, so it rests along the guard rather than wrapping the grip.
  _wrapFingers(gunMesh) {
    this.pose(this.fitScale);
    const ray = new THREE.Raycaster();
    const scale = this.rig.scale.x / this.baseScale; // world units per rig unit
    const margin = 0.02 * scale; // finger skin radius, with a little air
    const STEP = 0.08;
    const MAX = [1.5, 1.7, 1.25];
    const TRIGGER_MAX = [0.45, 0.8, 0.6];
    for (const s of ["R", "L"]) {
      const g = this.grip[s];
      if (!g) continue;
      const b = this.bones[s];
      const preset = g.curl;
      // (T23) A handgun grip may fix the thumb (`thumb: { curl: [3 joints], out }`): it lies along the frame.
      const fixed = this.weapon.grips[s === "R" ? "right" : "left"].thumb;
      const curl = { thumbOut: fixed?.out ?? preset.thumbOut };
      for (const f of [...FINGERS, "thumb"]) {
        const chain = b.fingers[f];
        if (f === "thumb" && fixed) {
          curl.thumb = [...fixed.curl];
          continue;
        }
        const angles = [0, 0, 0];
        chain.forEach((bone, i) => bone.quaternion.copy(this.bind.get(bone).q));
        if (f === "thumb") chain[0].quaternion.multiply(_q.setFromAxisAngle(Z, (s === "R" ? -1 : 1) * preset.thumbOut));
        const base = chain.map((bone) => bone.quaternion.clone());
        const segLen = [0, 1].map((i) => chain[i].getWorldPosition(new THREE.Vector3()).distanceTo(chain[i + 1].getWorldPosition(new THREE.Vector3())));
        segLen.push(segLen[1] * 0.85); // the last bone has no child: its tip
        for (let i = 0; i < 3; i++) {
          const bone = chain[i];
          // The segment's skin, not just its bone: rays along the bone from
          // its axis and from its palm side and both flanks.
          const touches = () => {
            bone.updateMatrixWorld(true);
            const q = bone.getWorldQuaternion(new THREE.Quaternion());
            const axis = bone.getWorldPosition(new THREE.Vector3());
            const dir = Y.clone().applyQuaternion(q);
            const side = X.clone().applyQuaternion(q).multiplyScalar(margin * 0.8);
            const palm = Z.clone().applyQuaternion(q).multiplyScalar(margin * 0.8);
            ray.far = segLen[i] + margin;
            for (const from of [axis, axis.clone().add(palm), axis.clone().add(side), axis.clone().sub(side)]) {
              ray.set(from, dir);
              if (ray.intersectObject(gunMesh, true).length > 0) return true;
            }
            return false;
          };
          const max = s === "R" && f === "index" ? TRIGGER_MAX[i] : MAX[i];
          // Already inside the gun at rest: open the joint until it is clear.
          // Fingers may straighten only slightly; a thumb can swing well out of the
          // palm (abduction), which looks natural (T15).
          while (angles[i] - STEP >= (f === "thumb" ? -1.0 : -0.35) && touches()) {
            angles[i] -= STEP;
            bone.quaternion.copy(base[i]).multiply(_q.setFromAxisAngle(X, angles[i]));
          }
          while (angles[i] + STEP <= max) {
            bone.quaternion.copy(base[i]).multiply(_q.setFromAxisAngle(X, angles[i] + STEP));
            if (touches()) break;
            angles[i] += STEP;
          }
          bone.quaternion.copy(base[i]).multiply(_q.setFromAxisAngle(X, angles[i]));
          bone.updateMatrixWorld(true);
        }
        curl[f] = angles;
      }
      g.curl = curl;
    }
  }

  // The skin's profile, or the weapon's own when it wears its default finish.
  setSkin(skin) {
    const id = skin?.anim ?? this.weapon?.anim ?? "standard";
    this.profile = ANIM_PROFILES[id] ? id : "standard";
    this.params = ANIM_PROFILES[this.profile];
  }

  // 0..1 through a reload, or null.
  setReloadProgress(t) {
    this.reloadT = t;
  }

  inspect() {
    if (this.inspectT === null) this.inspectT = 0;
  }

  cancelInspect() {
    this.inspectT = null;
  }

  // Seconds-based inspect progress 0..1, or null when not inspecting.
  update(dt) {
    if (this.inspectT === null) return null;
    this.inspectT += dt / this.inspectSec;
    if (this.inspectT >= 1) this.inspectT = null;
    return this.inspectT;
  }

  setVisible(visible) {
    this.hidden = !visible;
  }

  // Poses both arms for this frame, after the viewmodel has placed the gun.
  // `fovScale` is the viewmodel's FOV compensation. `override` optionally
  // replaces a hand's target: { L: { contact, normal, fingers, curl } } in
  // holder space (the reload choreography drives the support hand with it).
  pose(fovScale, override = null, dt = 0, retry = 0) {
    if (!this.root) return;
    this.root.visible = Boolean(this.grip) && !this.hidden;
    if (!this.root.visible) return;
    this.camera.updateWorldMatrix(true, false);
    this.holder.updateWorldMatrix(true, false);
    // (T23) `grips.scale`: a handgun's grip is thin, a full-size hand cannot wrap it.
    const scale = ARM_SCALE * fovScale * (this.weapon?.grips?.scale ?? 1); // world units per rig unit
    this.rig.scale.setScalar(this.baseScale * scale);
    for (const [o, b] of this.bind) {
      o.position.copy(b.p);
      o.quaternion.copy(b.q);
    }
    this.root.updateMatrixWorld(true);
    const holderQ = this.holder.getWorldQuaternion(new THREE.Quaternion());
    const camInv = this.camera.matrixWorld;
    // (T23) Handguns: when uncurling cannot free a finger, the hand moves off its
    // contact (HAND_TRIES: slide along the fingers, lift along -normal) until it
    // does, keeping the placement that leaves the fewest samples inside. The pose
    // is solved again per try; a moving frame starts one try below last frame's
    // so the hand comes back to its contact as soon as the gun lets it. Smoothing
    // runs once per frame, on the first try.
    if (this.collider && retry === 0) {
      this._try ??= { R: 0, L: 0 };
      this._tryOff ??= { R: [0, 0], L: [0, 0] };
      this._smoothedG = {};
      const decay = dt > 0 ? Math.exp(-dt / HAND_SMOOTH_SEC) : 0;
      for (const k of ["R", "L"]) {
        // On moving frames (dt > 0), relax the previous offset straight back toward [0, 0]
        // and search only small steps around it instead of walking radially-sorted HAND_TRIES.
        this._tryOff[k] = [this._tryOff[k][0] * decay, this._tryOff[k][1] * decay];
        this._try[k] = dt > 0 ? -1 : 0;
      }
      this._best = { R: { at: this._try.R, off: [...this._tryOff.R], left: Infinity }, L: { at: this._try.L, off: [...this._tryOff.L], left: Infinity } };
    }
    let again = false;
    for (const s of ["R", "L"]) {
      let g = override?.[s] ?? this.grip[s];
      if (!g) continue;
      if (this.collider) g = this._smoothedG[s] ??= this._smoothed(s, g, dt);
      else g = this._smoothed(s, g, dt);
      const b = this.bones[s];
      let rawOff = [0, 0];
      if (this.collider) {
        if (dt > 0) {
          const base = this._tryOff[s];
          const step = this._try[s] <= 0 ? [0, 0] : HAND_TRIES[this._try[s]];
          rawOff = [Math.max(-0.1, Math.min(0.1, base[0] + step[0])), Math.max(0, Math.min(0.14, base[1] + step[1]))];
        } else {
          rawOff = HAND_TRIES[this._try[s]];
        }
      }
      const [slide, lift] = this.collider ? rawOff.map((v) => v * (TRY_REF_LENGTH / this.weapon.viewLength)) : [0, 0]; // T30: tries are hand-sized, not gun-sized
      const handQ = frameQuaternion(g.normal, g.fingers, new THREE.Quaternion()).premultiply(holderQ);
      const contactW = (this.collider ? g.contact.clone().addScaledVector(g.normal, -lift).addScaledVector(g.fingers, slide) : g.contact.clone()).applyMatrix4(this.holder.matrixWorld);
      const wrist = contactW.sub(b.palm.clone().multiplyScalar(scale).applyQuaternion(handQ));

      // Shoulder: camera space → world, slid toward the wrist when out of reach.
      const sh = SHOULDER[s];
      const shoulder = this.camera.localToWorld(new THREE.Vector3(sh.x * fovScale, sh.y * fovScale, sh.z));
      const a = b.upperLen * scale;
      const c = b.foreLen * scale;
      // Keep the elbow bent: the shoulder sits ARM_EXTENSION of the full reach
      // from the wrist, toward its nominal spot.
      const fromWrist = shoulder.clone().sub(wrist).normalize();
      shoulder.copy(wrist).addScaledVector(fromWrist, (a + c) * ARM_EXTENSION);

      // Forearm first (T15): each grip kind has a direction its forearm comes
      // from, in the gun's frame — the support arm from under-left-behind, the
      // trigger arm from beside the stock — taken as far as the wrist allows
      // (WRIST_MAX from the hand's rest line). Solving the elbow from a shoulder
      // instead let the forearm run back along the gun and through it.
      const rest = b.restFore.clone().applyQuaternion(handQ); // elbow→wrist when the wrist is straight
      const hint = (FOREARM_FROM[g.kind] ?? FOREARM_FROM.under).clone().applyQuaternion(holderQ).negate().normalize();
      const fore = hint.clone();
      const bend = fore.angleTo(rest);
      if (bend > WRIST_MAX) {
        fore.copy(rest).applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(rest, hint), WRIST_MAX / bend));
      }
      const elbow = wrist.clone().addScaledVector(fore, -c);
      // Upper arm toward the nominal shoulder, kept open at the elbow.
      const up = shoulder.clone().sub(elbow).normalize();
      const open = up.angleTo(fore);
      if (open < ELBOW_MIN) {
        const back = fore.clone().negate();
        const t = (ELBOW_MIN - open) / Math.max(1e-6, Math.PI - open);
        up.applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(up, back), t));
      }
      shoulder.copy(elbow).addScaledVector(up, a);
      // Move the clavicle so the upper arm's head lands on the shoulder.
      const head = b.upper.getWorldPosition(new THREE.Vector3());
      const clavW = b.clavicle.getWorldPosition(new THREE.Vector3()).add(shoulder.clone().sub(head));
      b.clavicle.position.copy(b.clavicle.parent.worldToLocal(clavW));
      b.clavicle.updateMatrixWorld(true);
      aimBone(b.upper, elbow.clone().sub(shoulder));
      aimBone(b.fore, wrist.clone().sub(elbow));

      // Forearm twist follows the hand's roll (60%; the wrist takes the rest),
      // so the skin at the wrist does not wring.
      const foreQ = b.fore.getWorldQuaternion(new THREE.Quaternion());
      const handZ = Z.clone().applyQuaternion(handQ).applyQuaternion(foreQ.invert());
      const twist = Math.atan2(handZ.x, handZ.z) - b.twist0;
      b.fore.quaternion.multiply(_q.setFromAxisAngle(Y, Math.atan2(Math.sin(twist), Math.cos(twist)) * 0.6));
      b.fore.updateMatrixWorld(true);

      // Hand: set its control bone so the hand lands exactly on the target.
      const handLocal = new THREE.Matrix4().compose(b.hand.position, b.hand.quaternion, b.hand.scale);
      const target = new THREE.Matrix4().compose(wrist, handQ, b.hand.getWorldScale(new THREE.Vector3()));
      const ctrlLocal = b.control.parent.matrixWorld.clone().invert().multiply(target.multiply(handLocal.invert()));
      ctrlLocal.decompose(b.control.position, b.control.quaternion, _v);

      // Fingers. An override may name a preset instead of passing one.
      const curl = g.curl;
      for (const f of FINGERS) b.fingers[f].forEach((bone, i) => bone.quaternion.multiply(_q.setFromAxisAngle(X, curl[f][i])));
      b.fingers.thumb.forEach((bone, i) => bone.quaternion.multiply(_q.setFromAxisAngle(X, curl.thumb[i])));
      b.fingers.thumb[0].quaternion.multiply(_q.setFromAxisAngle(Z, (s === "R" ? -1 : 1) * curl.thumbOut));
      if (this.collider) {
        this.root.updateMatrixWorld(true);
        this.collider.begin(this.holder);
        const left = this._clearFingers(s, curl, dt > 0 && retry === 0);
        if (left < this._best[s].left) this._best[s] = { at: this._try[s], off: [...rawOff], left };
        if (left > 0 && this._try[s] < HAND_TRIES.length - 1) {
          this._try[s] = this._try[s] < 0 ? 1 : this._try[s] + 1;
          again = true;
        }
      }
    }
    this.root.updateMatrixWorld(true);
    if (!this.collider || retry === 99) return;
    if (again && retry < (dt > 0 ? FRAME_TRIES : HAND_TRIES.length)) return this.pose(fovScale, override, dt, retry + 1);
    // Out of tries: settle on the placement that left the fewest samples inside.
    if (this._try.R !== this._best.R.at || this._try.L !== this._best.L.at) {
      this._try = { R: this._best.R.at, L: this._best.L.at };
      this.pose(fovScale, override, dt, 99);
    }
    this._tryOff = { R: [...this._best.R.off], L: [...this._best.L.off] };
  }

  // Eases a hand's target (holder space, so it stays attached to the gun)
  // toward `g`: contact, palm normal, finger direction and finger curls.
  // dt = 0 (tests, equip) snaps.
  _smoothed(s, g, dt) {
    const curlOf = (c) => (typeof c === "string" ? CURLS[c] : c) ?? CURLS.open;
    const target = { contact: g.contact, normal: g.normal, fingers: g.fingers, curl: curlOf(g.curl) };
    this.smooth ??= {};
    const prev = this.smooth[s];
    if (!prev || dt <= 0) {
      this.smooth[s] = {
        kind: g.kind,
        contact: target.contact.clone(), normal: target.normal.clone(), fingers: target.fingers.clone(),
        curl: JSON.parse(JSON.stringify(target.curl)),
      };
      return this.smooth[s];
    }
    const k = 1 - Math.exp(-dt / HAND_SMOOTH_SEC);
    prev.kind = g.kind;
    prev.contact.lerp(target.contact, k);
    // A (near-)opposite direction cannot be lerped (it never turns, or passes
    // through zero): snap it instead (T15-r1 S-4).
    for (const key of ["normal", "fingers"]) {
      if (prev[key].dot(target[key]) < -0.9) prev[key].copy(target[key]);
      else prev[key].lerp(target[key], k).normalize();
    }
    for (const f of [...FINGERS, "thumb"]) prev.curl[f] = prev.curl[f].map((v, i) => v + (target.curl[f][i] - v) * k);
    prev.curl.thumbOut += (target.curl.thumbOut - prev.curl.thumbOut) * k;
    return prev;
  }

  // World positions of a few bones, for tools/debug_hands.js.
  getDebugState() {
    if (!this.root) return null;
    const out = {};
    for (const name of ["hand.R", "hand.L", "upper_arm.R", "upper_arm.L", "forearm.R", "forearm.L"]) {
      const bone = this.root.getObjectByName(name.replace(".", ""));
      if (bone) out[name] = bone.getWorldPosition(new THREE.Vector3()).toArray();
    }
    return { weapon: this.weapon?.id, profile: this.profile, bones: out, grip: this.grip };
  }
}

export const CURL_PRESETS = CURLS;
