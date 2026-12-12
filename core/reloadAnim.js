import * as THREE from "three";
import { resolveSkinSpec } from "./skinFx.js";

// Per-weapon reload choreography (T10, human report 2026-11-28: "a reload is
// only the gun dipping and coming back"). Each `reload.kind` in weapons.js is
// a set of keyframed tracks over the reload's 0..1 progress:
//   gun    extra pose of the whole viewmodel (tilt/roll/yaw rad, dx/dy/dz
//          units). Every kind first brings the gun in and up toward the
//          centre of the frame and rolls its underside toward the eye (negative
//          roll), so the work happens on screen rather than below the frame.
//   parts  the v2 models' named parts (T11: mag, slide, bolt, pump, barrels,
//          cylinder, box, cover), moved or turned about their own pivots
//   left   the support hand's path: keys pinned to the grip, to a point on a
//          part (so the hand carries the magazine), or to a point in space
//   cues   foley, played on the same timeline (core/ui/feedback.js)
// The tracks are authored in the gun's normalised frame (length 1, muzzle −Z,
// y up), so one track fits every weapon of a kind; part anchors (a magazine's
// bottom, a slide's rear) are measured from the equipped model at equip time.

const smooth = (x) => x * x * (3 - 2 * x);

// [[t, value], ...] → value at t, eased between neighbouring keys. Values are
// numbers or arrays of numbers.
function sample(keys, t) {
  if (!keys?.length) return null;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const k = smooth((t - t0) / Math.max(1e-6, t1 - t0));
      return Array.isArray(v0) ? v0.map((v, j) => v + (v1[j] - v) * k) : v0 + (v1 - v0) * k;
    }
  }
  return keys[keys.length - 1][1];
}

// Last key at or before t (for on/off tracks).
function step(keys, t) {
  let v = keys[0][1];
  for (const [kt, kv] of keys) if (t >= kt) v = kv;
  return v;
}

// Hand orientations: palm normal and finger direction in the gun's frame.
const FACING = {
  up: { normal: [0, 1, 0], fingers: [0.3, 0, -1], curl: "under" }, // palm up, holding from below
  down: { normal: [0, -1, 0], fingers: [0.3, 0, -1], curl: "side" }, // palm down on top
  right: { normal: [1, 0, 0], fingers: [0, -0.2, -1], curl: "side" }, // left palm on the gun's left side
  open: { normal: [0, 1, 0], fingers: [0.2, 0.3, -1], curl: "open" }, // empty hand in the air
  pinch: { normal: [-0.4, -0.9, 0], fingers: [-0.2, 0, -1], curl: "side" }, // right hand on a bolt handle from above-right
};

// T29 (B3): the breacher's barrels hinge on a pin under the front of the receiver (the model's own
// pivot is the barrels' rear end, which made the whole breech swing like a door). Holder rest frame.
const HINGE = { barrels: [0, 0.04, -0.04] };

// Where the support hand reaches while it is away from the gun (off frame).
const AWAY = [-0.1, -0.85, 0.2];

// Magazine swap (rifles, SMGs, DMR, pistols). `rack` is the charging step:
// the slide on a pistol, a side charging handle otherwise.
const MAG = {
  cues: [[0.14, "magOut"], [0.62, "magIn"], [0.84, "cycle"]],
  gun: {
    roll: [[0, 0], [0.12, -0.6], [0.62, -0.6], [0.72, -0.2], [0.82, 0.25], [0.92, 0], [1, 0]],
    tilt: [[0, 0], [0.12, 0.16], [0.62, 0.16], [0.66, 0.22], [0.72, 0.12], [0.9, 0], [1, 0]],
    dx: [[0, 0], [0.12, -0.13], [0.72, -0.13], [0.92, 0], [1, 0]],
    dy: [[0, 0], [0.12, 0.15], [0.62, 0.15], [0.65, 0.19], [0.7, 0.15], [0.92, 0], [1, 0]],
  },
  parts: {
    mag: {
      move: [[0, [0, 0, 0]], [0.12, [0, 0, 0]], [0.3, [0, -0.3, 0.03]], [0.38, [0.02, -0.9, 0.1]], [0.39, [0, -0.9, 0.1]], [0.56, [0, -0.1, 0.01]], [0.64, [0, 0, 0]]],
      show: [[0, 1], [0.37, 0], [0.4, 1]],
    },
    slide: { move: [[0, [0, 0, 0]], [0.78, [0, 0, 0]], [0.84, [0, 0, 0.09]], [0.88, [0, 0, 0]]] },
  },
  left: [
    [0, "grip"], [0.1, "mag", "up"], [0.3, "mag", "up"], [0.38, "away", "open"],
    [0.42, "mag", "up"], [0.64, "mag", "up"], [0.7, "rack", "down"], [0.78, "rack", "down"],
    [0.84, "rack", "down", [0, 0, 0.09]], [0.92, "grip"], [1, "grip"],
  ],
};

// Bolt-action with a detachable magazine (sniper): the mag swap, then the
// bolt turned up, drawn back, pushed home and turned down.
const BOLT_MAG = {
  ...MAG,
  cues: [[0.14, "magOut"], [0.58, "magIn"], [0.8, "cycle"]],
  parts: {
    mag: { move: MAG.parts.mag.move.map(([t, v]) => [t * 0.92, v]), show: [[0, 1], [0.34, 0], [0.37, 1]] },
    bolt: { turnZ: [[0, 0], [0.7, 0], [0.74, -1.0], [0.86, -1.0], [0.9, 0]], move: [[0, [0, 0, 0]], [0.74, [0, 0, 0]], [0.8, [0, 0, 0.1]], [0.86, [0, 0, 0]]] },
  },
  // The support hand swaps the magazine; the strong hand works the bolt, as a
  // shooter does (T15: the left arm used to cross the whole gun to reach it).
  left: [
    [0, "grip"], [0.1, "mag", "up"], [0.28, "mag", "up"], [0.35, "away", "open"],
    [0.39, "mag", "up"], [0.59, "mag", "up"], [0.66, "grip"], [1, "grip"],
  ],
  right: [
    [0, "grip"], [0.64, "grip"], [0.7, "bolt", "pinch"], [0.86, "bolt", "pinch"], [0.93, "grip"], [1, "grip"],
  ],
};

// Tube magazine (pump shotgun): rolled to show the loading port, four shells
// pushed in from below, then the pump racked.
const TUBE = (() => {
  const left = [[0, "grip"], [0.08, "port", "up"]];
  const cues = [];
  const shells = [];
  for (let i = 0; i < 4; i++) {
    const t0 = 0.1 + i * 0.17;
    left.push([t0 + 0.05, "pouch", "open"], [t0 + 0.11, "port", "up"], [t0 + 0.15, "port", "up", [0, 0.02, 0]]);
    cues.push([t0 + 0.13, "shell"]);
    shells.push([t0 + 0.055, t0 + 0.11]); // T24: in the hand from the pouch until it reaches the port; hidden there so it never rides up out of the receiver (review r1 MF-1)
  }
  left.push([0.82, "grip"], [1, "grip"]);
  cues.push([0.88, "cycle"]);
  return {
    cues,
    shells,
    gun: {
      roll: [[0, 0], [0.08, -1.1], [0.8, -1.1], [0.86, 0], [1, 0]],
      tilt: [[0, 0], [0.08, 0.14], [0.8, 0.14], [0.86, 0.05], [1, 0]],
      dx: [[0, 0], [0.08, -0.14], [0.82, -0.14], [0.92, 0], [1, 0]],
      dy: [[0, 0], [0.08, 0.16], [0.8, 0.16], [0.92, 0], [1, 0]],
    },
    parts: { pump: { move: [[0, [0, 0, 0]], [0.84, [0, 0, 0]], [0.89, [0, 0, 0.1]], [0.94, [0, 0, 0]]] } },
    left,
  };
})();

// Break action (breacher, T29 B3). Real sequence: the lever is thumbed, the barrels drop on the
// hinge pin, the extractor lifts the two spent shells and they are flicked out, two fresh shells
// are pushed into the chambers one by one, the barrels are snapped shut.
//   breakShells.spent  [chamber, lift t0, flick t0, gone t1, sideways sign]
//   breakShells.fresh  [chamber, in hand t0, insertion t0, seated t1]; stays seated until the barrels shut
const BREAK = {
  cues: [[0.1, "magOut"], [0.52, "shell"], [0.68, "shell"], [0.86, "cycle"]],
  gun: {
    tilt: [[0, 0], [0.1, -0.12], [0.2, 0.0], [0.3, 0.16], [0.4, 0.1], [0.72, 0.1], [0.84, -0.08], [0.92, 0], [1, 0]],
    roll: [[0, 0], [0.1, -0.35], [0.8, -0.35], [0.9, 0], [1, 0]],
    dx: [[0, 0], [0.1, -0.12], [0.84, -0.12], [0.94, 0], [1, 0]],
    dy: [[0, 0], [0.1, 0.14], [0.84, 0.14], [0.94, 0], [1, 0]],
  },
  parts: { barrels: { turnX: [[0, 0], [0.06, 0], [0.18, -0.6], [0.78, -0.6], [0.86, 0]] } },
  breakShells: {
    spent: [["chamberL", 0.2, 0.3, 0.46, -1], ["chamberR", 0.2, 0.3, 0.46, 1]],
    fresh: [["chamberL", 0.4, 0.5, 0.56], ["chamberR", 0.58, 0.66, 0.72]],
  },
  left: [
    [0, "grip"], [0.06, "barrels", "down"], [0.18, "barrels", "down"], [0.3, "barrels", "down"], [0.37, "pouch", "open"],
    [0.4, "pouch", "open"], [0.5, "chamberLFar", "down", [0, -0.035, 0]], [0.56, "chamberL", "down", [0, -0.035, 0]],
    [0.6, "pouch", "open"], [0.66, "chamberRFar", "down", [0, -0.035, 0]], [0.72, "chamberR", "down", [0, -0.035, 0]],
    [0.78, "barrels", "up"], [0.84, "barrels", "up"], [0.92, "grip"], [1, "grip"],
  ],
};

// Revolver: cylinder swung out, muzzle up to eject, a speed-loader pushed in
// muzzle down, cylinder flicked shut.
const REVOLVER = {
  cues: [[0.18, "magOut"], [0.32, "shell"], [0.62, "magIn"], [0.85, "cycle"]],
  gun: {
    tilt: [[0, 0], [0.12, 0.1], [0.22, 0.55], [0.36, 0.55], [0.46, -0.25], [0.72, -0.25], [0.84, 0.05], [0.92, 0], [1, 0]],
    roll: [[0, 0], [0.12, -0.3], [0.8, -0.3], [0.9, 0], [1, 0]],
    dx: [[0, 0], [0.12, -0.1], [0.84, -0.1], [0.94, 0], [1, 0]],
    dy: [[0, 0], [0.12, 0.12], [0.84, 0.12], [0.94, 0], [1, 0]],
  },
  parts: { cylinder: { turnZ: [[0, 0], [0.1, 0], [0.2, 0.9], [0.78, 0.9], [0.86, 0]] } },
  left: [
    [0, "grip"], [0.1, "cylinder", "right"], [0.22, "cylinder", "right"], [0.3, "cylinder", "down", [0, 0, -0.06]],
    [0.4, "away", "open"], [0.56, "cylinder", "down", [0, 0, 0.06]], [0.64, "cylinder", "down", [0, 0, 0.04]],
    [0.74, "cylinder", "right"], [0.86, "cylinder", "right"], [0.93, "grip"], [1, "grip"],
  ],
};

// Belt-fed (LMG): top cover up, belt box out, new box in, belt laid, cover down.
const BOX = {
  cues: [[0.14, "cycle"], [0.3, "magOut"], [0.58, "magIn"], [0.7, "belt"], [0.86, "cycle"]],
  gun: {
    roll: [[0, 0], [0.1, -0.4], [0.8, -0.4], [0.9, 0], [1, 0]],
    tilt: [[0, 0], [0.1, 0.12], [0.8, 0.12], [0.88, 0.02], [1, 0]],
    dx: [[0, 0], [0.1, -0.12], [0.84, -0.12], [0.94, 0], [1, 0]],
    dy: [[0, 0], [0.1, 0.14], [0.82, 0.14], [0.92, 0], [1, 0]],
  },
  parts: {
    cover: { turnX: [[0, 0], [0.08, 0], [0.18, 0.5], [0.76, 0.5], [0.86, 0]] },
    box: {
      move: [[0, [0, 0, 0]], [0.2, [0, 0, 0]], [0.34, [0, -0.35, 0.04]], [0.4, [0, -0.9, 0.1]], [0.42, [0, -0.9, 0.1]], [0.52, [0, -0.12, 0.01]], [0.58, [0, 0, 0]]],
      show: [[0, 1], [0.39, 0], [0.43, 1]],
    },
  },
  left: [
    [0, "grip"], [0.08, "cover", "up"], [0.18, "cover", "up"], [0.22, "box", "up"], [0.34, "box", "up"],
    [0.4, "away", "open"], [0.44, "box", "up"], [0.58, "box", "up"], [0.64, "feed", "down"], [0.72, "feed", "down", [0, 0, -0.05]],
    [0.76, "cover", "down"], [0.86, "cover", "down"], [0.93, "grip"], [1, "grip"],
  ],
};

// A 12-gauge shell in the gun's normalised frame (length 1): a little oversized so it reads on screen.
const SHELL_LEN = 0.08;
const SHELL_R = 0.011;
const SHELL_LIFT = 0.04; // the shell rides this far above the palm

export const RELOAD_KINDS = { mag: MAG, boltMag: BOLT_MAG, tube: TUBE, breakOpen: BREAK, revolver: REVOLVER, box: BOX };

// Inspect (T20, PLAN §4.3, R1): the same machinery as a reload, played on V.
// Five phases on t 0..1: lift (0-.15) → right side held (.15-.40) → left side
// (.40-.65) → a per-kind check (.60-.85) → settle with a little overshoot.
// The gun's turns are shared; only the check differs per reload kind.
const INSPECT_GUN = {
  tilt: [[0, 0], [0.15, 0.15], [0.55, 0.12], [0.72, 0.22], [0.85, 0.08], [1, 0]],
  roll: [[0, 0], [0.15, -0.1], [0.3, -0.5], [0.4, -0.5], [0.52, 0.7], [0.65, 0.7], [0.85, 0.05], [0.93, -0.05], [1, 0]],
  yaw: [[0, 0], [0.15, 0], [0.3, -0.6], [0.4, -0.6], [0.52, 0.4], [0.65, 0.4], [0.85, 0], [1, 0]],
  dx: [[0, 0], [0.15, -0.1], [0.85, -0.1], [1, 0]],
  dy: [[0, 0], [0.15, 0.12], [0.85, 0.12], [1, 0]],
};
const GRIP_ONLY = [[0, "grip"], [1, "grip"]];
const inspectKind = (k) => ({ gun: INSPECT_GUN, left: GRIP_ONLY, ...k });
const INSPECT_KINDS = {
  // Press-check: the slide on a pistol, a tug at the charging handle otherwise.
  mag: inspectKind({
    parts: { slide: { move: [[0, [0, 0, 0]], [0.7, [0, 0, 0]], [0.76, [0, 0, 0.04]], [0.82, [0, 0, 0]]] } },
    left: [[0, "grip"], [0.58, "grip"], [0.64, "rack", "down"], [0.7, "rack", "down"], [0.76, "rack", "down", [0, 0, 0.04]], [0.82, "rack", "down"], [0.9, "grip"], [1, "grip"]],
  }),
  // Bolt lifted and closed again, worked by the strong hand.
  boltMag: inspectKind({
    parts: { bolt: { turnZ: [[0, 0], [0.6, 0], [0.66, -1.0], [0.78, -1.0], [0.84, 0]], move: [[0, [0, 0, 0]], [0.66, [0, 0, 0]], [0.72, [0, 0, 0.1]], [0.78, [0, 0, 0]]] } },
    right: [[0, "grip"], [0.56, "grip"], [0.62, "bolt", "pinch"], [0.84, "bolt", "pinch"], [0.9, "grip"], [1, "grip"]],
  }),
  // Pump short-stroke; the support grip rides the pump.
  tube: inspectKind({ parts: { pump: { move: [[0, [0, 0, 0]], [0.62, [0, 0, 0]], [0.7, [0, 0, 0.04]], [0.78, [0, 0, 0]]] } } }),
  // Barrels cracked open and shut.
  breakOpen: inspectKind({
    parts: { barrels: { turnX: [[0, 0], [0.6, 0], [0.7, -0.25], [0.78, -0.25], [0.85, 0]] } },
    left: [[0, "grip"], [0.56, "grip"], [0.62, "barrels", "down"], [0.8, "barrels", "down"], [0.88, "grip"], [1, "grip"]],
  }),
  // Cylinder swung partway out, then spun shut (a full turn lands on rest).
  revolver: inspectKind({
    parts: { cylinder: { turnZ: [[0, 0], [0.6, 0], [0.68, 0.5], [0.72, 0.5], [0.84, 2 * Math.PI]] } },
    left: [[0, "grip"], [0.56, "grip"], [0.62, "cylinder", "right"], [0.82, "cylinder", "right"], [0.9, "grip"], [1, "grip"]],
  }),
  // Top cover lifted a little.
  box: inspectKind({
    parts: { cover: { turnX: [[0, 0], [0.6, 0], [0.7, 0.35], [0.78, 0.35], [0.86, 0]] } },
    left: [[0, "grip"], [0.56, "grip"], [0.62, "cover", "up"], [0.8, "cover", "up"], [0.9, "grip"], [1, "grip"]],
  }),
};

// Seconds per inspect, one table (R1: tuning starts, UNVERIFIED against the reference games).
const INSPECT_SEC = {
  pistol: 2.0, pistol2: 2.0, revolver: 2.2, smg: 2.6, smg2: 2.6, carbine: 2.6, rifle: 2.6, rifle2: 2.6,
  shotgun: 2.8, breacher: 2.8, sniper: 3.0, lmg: 3.2,
};
export const inspectSec = (weapon) => INSPECT_SEC[weapon?.id] ?? 2.6;

// The foley timeline for a weapon's reload: [[t 0..1, cue name], ...].
export function reloadCues(weapon) {
  return (RELOAD_KINDS[weapon?.reload?.kind] ?? MAG).cues;
}

// Bounds of an object's vertices in `space`'s local frame (exact, unlike a
// world AABB pushed through a rotation).
function localBox(object, space) {
  const inv = space.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  object.updateWorldMatrix(true, true);
  object.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const m = o.matrixWorld.clone().premultiply(inv);
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
  });
  return box;
}

// Binds a kind's tracks to one equipped model: finds its parts, measures the
// anchors, and poses them per frame. Built by the viewmodel after the hands
// have fitted their grips.
export class ReloadRig {
  constructor(weapon, gunMesh, holder, grip, skin = null) {
    this.weapon = weapon;
    this.skin = skin ?? null;
    this.kind = RELOAD_KINDS[weapon.reload?.kind] ?? MAG;
    this.inspectKind = INSPECT_KINDS[weapon.reload?.kind] ?? INSPECT_KINDS.mag;
    this.holder = holder;
    this.grip = grip;
    holder.updateWorldMatrix(true, true);
    const gunBox = localBox(gunMesh, holder);
    this.parts = {};
    for (const name of ["mag", "slide", "bolt", "pump", "barrels", "cylinder", "box", "cover"]) {
      const part = gunMesh.getObjectByName(name);
      if (!part) continue;
      // holder-local → part-parent-local, for directions (translations, axes).
      const toParent = new THREE.Matrix3().setFromMatrix4(part.parent.matrixWorld.clone().invert().multiply(holder.matrixWorld));
      this.parts[name] = { node: part, rest: { p: part.position.clone(), q: part.quaternion.clone() }, toParent, box: localBox(part, holder) };
    }
    this.skinParts = {};
    for (const name of ["skin_aegis_plate_L", "skin_aegis_plate_R"]) {
      const part = gunMesh.getObjectByName(name);
      if (!part) continue;
      const toParent = new THREE.Matrix3().setFromMatrix4(part.parent.matrixWorld.clone().invert().multiply(holder.matrixWorld));
      this.skinParts[name] = { node: part, rest: { p: part.position.clone(), q: part.quaternion.clone() }, toParent, box: localBox(part, holder) };
    }
    // Anchors: holder-local rest points, pinned to a part when they belong to one.
    const P = this.parts;
    const centre = (b) => b.getCenter(new THREE.Vector3());
    const anchors = {};
    const pin = (name, point, partName) => {
      const part = P[partName];
      anchors[name] = part ? { part, local: part.node.worldToLocal(holder.localToWorld(point.clone())) } : { point };
    };
    const gripL = grip?.L?.contact ?? new THREE.Vector3(0, gunBox.min.y, -0.1);
    const magBox = P.mag?.box ?? P.box?.box;
    if (P.mag) pin("mag", new THREE.Vector3(centre(P.mag.box).x, P.mag.box.min.y, centre(P.mag.box).z), "mag");
    if (P.box) pin("box", new THREE.Vector3(centre(P.box.box).x, P.box.box.min.y, centre(P.box.box).z), "box");
    // Charging: the slide's rear top on a pistol, else the receiver's left side above the mag well.
    if (P.slide) pin("rack", new THREE.Vector3(0, P.slide.box.max.y, P.slide.box.max.z - 0.03), "slide");
    else {
      const z = magBox ? centre(magBox).z + 0.04 : gripL.z + 0.2;
      pin("rack", new THREE.Vector3(gunBox.min.x, (magBox ? magBox.max.y : 0) + 0.03, z));
    }
    if (P.bolt) pin("bolt", new THREE.Vector3(P.bolt.box.max.x, P.bolt.box.max.y, P.bolt.box.max.z), "bolt");
    if (P.barrels) {
      pin("barrels", new THREE.Vector3(centre(P.barrels.box).x, P.barrels.box.max.y, gripL.z), "barrels");
      pin("breech", new THREE.Vector3(centre(P.barrels.box).x, P.barrels.box.max.y, P.barrels.box.max.z - 0.02), "barrels");
      // Chamber mouths (rear faces of the two tubes) and a point behind/above each, pinned to the barrels.
      const rear = P.barrels.box.max.z;
      const tubeY = (P.barrels.box.max.y + 0.061) / 2;
      for (const [n, x] of [["L", -0.028], ["R", 0.028]]) {
        pin("chamber" + n, new THREE.Vector3(x, tubeY, rear - SHELL_LEN / 2 + 0.01), "barrels");
        pin("chamber" + n + "Far", new THREE.Vector3(x, tubeY + 0.05, rear + 0.08), "barrels");
      }
      this.barrelRestRel = this._relQuat(P.barrels.node);
    }
    if (P.cylinder) pin("cylinder", new THREE.Vector3(P.cylinder.box.min.x, centre(P.cylinder.box).y, centre(P.cylinder.box).z), "cylinder");
    if (P.cover) {
      pin("cover", new THREE.Vector3(0, P.cover.box.max.y, P.cover.box.min.z + 0.02), "cover");
      pin("feed", new THREE.Vector3(0, P.cover.box.min.y + 0.01, centre(P.cover.box).z), null);
    }
    // Shotgun loading port (T24, B3): the receiver's underside just ahead of the trigger guard,
    // measured on the mesh (lowest vertex of the pump-free receiver in a z band ahead of the
    // strong grip), not on the gun's bounding box (that is the stock toe / pump).
    const gripR = grip?.R?.contact ?? new THREE.Vector3(0, 0, 0.2);
    const portZ = gripR.z - 0.2;
    const under = this._undersideY(gunMesh, portZ - 0.035, portZ + 0.035);
    const port = new THREE.Vector3(0, Number.isFinite(under) ? under : gunBox.min.y + 0.02, portZ);
    // The palm waits below the port; the shell rides on top of it and goes up into the port.
    pin("port", port.clone().add(new THREE.Vector3(0, -SHELL_LIFT, 0)), null);
    this.portPoint = port;
    // A support grip that sits on a moving part (the shotgun's pump) rides it.
    for (const [name, part] of Object.entries(P)) {
      if (grip?.L && part.box.clone().expandByScalar(0.02).containsPoint(grip.L.contact)) pin("grip", grip.L.contact, name);
    }
    anchors.grip ??= { point: gripL.clone() };
    anchors.away = { point: new THREE.Vector3(...AWAY) };
    // Shotgun shells come from a carrier just under the receiver, not off screen (shell stays inside the gun's box).
    anchors.pouch = { point: new THREE.Vector3(-0.03, port.y - 0.1, portZ + 0.05) };
    this.anchors = anchors;
    this._v = new THREE.Vector3();
    // T24: a visible shell for the kinds that load through a port (tube).
    for (const old of holder.children.filter((c) => c.name === "reloadShell")) holder.remove(old);
    this.shell = null;
    this.breakShells = [];
    for (const old of holder.children.filter((c) => c.name === "reloadShell")) holder.remove(old);
    if (this.kind.breakShells && P.barrels) {
      const spec = this.kind.breakShells;
      for (const [i, row] of [...spec.fresh.map((r) => ["fresh", r]), ...spec.spent.map((r) => ["spent", r])].entries()) {
        const g = this._makeShell(row[0] === "spent" ? 0x7a2a1c : 0xc0392b);
        this.breakShells.push({ mesh: g, spent: row[0] === "spent", row: row[1], i });
        holder.add(g);
      }
    }
    if (this.kind.shells) {
      this.shell = this._makeShell(0xc0392b);
      holder.add(this.shell);
    }
  }

  // A 12-gauge shell, hull towards +y, brass base at -y, hidden.
  _makeShell(colour) {
    const body = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.4, metalness: 0.8 });
    const g = new THREE.Group();
    g.name = "reloadShell";
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(SHELL_R, SHELL_R, SHELL_LEN * 0.7, 12), body);
    hull.position.y = SHELL_LEN * 0.15;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(SHELL_R * 1.05, SHELL_R * 1.05, SHELL_LEN * 0.3, 12), brass);
    base.position.y = -SHELL_LEN * 0.35;
    g.add(hull, base);
    g.visible = false;
    return g;
  }

  // Orientation of a node in the holder's frame.
  _relQuat(node) {
    return this.holder.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(node.getWorldQuaternion(new THREE.Quaternion()));
  }

  // Break-action shells at progress t: spent ones lifted by the extractor and flicked out, fresh ones
  // carried to the chambers and left seated until the barrels shut. The shell axis follows the barrels.
  _poseBreakShells(t, left) {
    const barrels = this.parts.barrels.node;
    this.holder.updateWorldMatrix(false, true);
    const delta = this._relQuat(barrels).multiply(this.barrelRestRel.clone().invert());
    const axis = delta.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    for (const s of this.breakShells) {
      const [chamber, a, b, c, side] = s.row;
      const m = s.mesh;
      m.visible = false;
      const home = this._anchor(chamber);
      const far = this._anchor(chamber + "Far");
      if (s.spent) {
        if (t < a || t >= c) continue;
        m.visible = true;
        m.quaternion.copy(axis);
        if (t < b) {
          // extractor: slides out along the tube a little
          m.position.copy(home).lerp(far, 0.35 * smooth((t - a) / (b - a)));
        } else {
          const u = (t - b) / (c - b);
          const p0 = home.clone().lerp(far, 0.35);
          m.position.set(p0.x + side * 0.5 * u, p0.y + 0.7 * u - 1.6 * u * u, p0.z + 0.45 * u);
          m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0.4, 0).normalize(), 9 * u * side));
        }
      } else {
        // a: shell appears in hand; b: insertion begins; c: seated (the hand lets go)
        if (t < a || t >= 0.8) continue;
        m.visible = true;
        m.quaternion.copy(axis);
        if (t < b) m.position.copy(left.contact).add(new THREE.Vector3(0, 0.035, 0));
        else if (t < c) m.position.copy(far).lerp(home, smooth((t - b) / (c - b)));
        else m.position.copy(home);
      }
    }
  }

  // Lowest vertex y of the gun's static meshes (not the pump) with z in [z0, z1] and |x| < 0.03.
  _undersideY(gunMesh, z0, z1) {
    const inv = this.holder.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    let low = Infinity;
    gunMesh.updateWorldMatrix(true, true);
    gunMesh.traverse((o) => {
      if (!o.isMesh || this._inPart(o)) return;
      const pos = o.geometry.attributes.position;
      const m = o.matrixWorld.clone().premultiply(inv);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        if (v.z >= z0 && v.z <= z1 && Math.abs(v.x) < 0.03) low = Math.min(low, v.y);
      }
    });
    return low;
  }

  _inPart(o) {
    for (let n = o; n; n = n.parent) if (Object.hasOwn(this.parts, n.name)) return true;
    return false;
  }

  _anchor(name) {
    const a = this.anchors[name] ?? this.anchors.grip;
    if (a.point) return a.point.clone();
    return this.holder.worldToLocal(a.part.node.localToWorld(a.local.clone()));
  }

  // Parts back at rest (when not reloading).
  rest() {
    for (const p of [...Object.values(this.parts), ...Object.values(this.skinParts)]) {
      p.node.position.copy(p.rest.p);
      p.node.quaternion.copy(p.rest.q);
      p.node.visible = true;
    }
    if (this.shell) this.shell.visible = false;
    for (const s of this.breakShells) s.mesh.visible = false;
  }

  _posePart(part, { move = null, turnX = 0, turnZ = 0, show = 1 }) {
    const node = part.node;
    node.position.copy(part.rest.p);
    node.quaternion.copy(part.rest.q);
    if (move) node.position.add(new THREE.Vector3(...move).applyMatrix3(part.toParent));
    const turn = new THREE.Quaternion();
    for (const [angle, axis] of [[turnX, [1, 0, 0]], [turnZ, [0, 0, 1]]]) {
      if (!angle) continue;
      const a = new THREE.Vector3(...axis).applyMatrix3(part.toParent).normalize();
      turn.premultiply(new THREE.Quaternion().setFromAxisAngle(a, angle));
    }
    node.quaternion.premultiply(turn);
    // T29 (B3): a part may hinge about a point other than its own origin (the barrels' hinge pin).
    if (part.hinge) node.position.sub(part.hinge).applyQuaternion(turn).add(part.hinge);
    node.visible = show > 0.5;
  }

  // The bolt/pump worked between shots (setActionProgress), t 0..1.
  action(t) {
    const w = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
    if (this.parts.pump) this._posePart(this.parts.pump, { move: [0, 0, 0.1 * w] });
    if (this.parts.bolt) this._posePart(this.parts.bolt, { turnZ: -1.0 * Math.min(1, w * 2), move: [0, 0, 0.1 * Math.max(0, w * 2 - 1)] });
    if (this.parts.slide) this._posePart(this.parts.slide, { move: [0, 0, 0.06 * w] });
  }

  // Poses the parts for reload progress t and returns the gun's extra pose
  // and the support hand's target: { gun, left: { contact, normal, fingers, curl } }.
  reload(t) {
    const out = this.pose(this.kind, t);
    const fl = resolveSkinSpec(this.skin)?.flourish?.reload;
    if (!fl) return out;
    out.gun.roll += Math.sin(t * Math.PI * 2) * (fl.roll ?? 0);
    out.gun.yaw += Math.sin(t * Math.PI) * (fl.yaw ?? 0);
    if (fl.id === "baton" && this.parts.mag && t > 0.28 && t < 0.56) {
      const k = smooth((t - 0.28) / 0.24);
      const tracks = this.kind.parts.mag;
      this._posePart(this.parts.mag, {
        move: sample(tracks.move, t),
        turnZ: Math.min(1, k) * (fl.magSpin ?? Math.PI * 2),
        show: tracks.show ? step(tracks.show, t) : 1,
      });
    } else if (fl.id === "gilded_spin" && t > 0.78 && t < 0.96) {
      const k = smooth((t - 0.78) / 0.18);
      out.gun.roll += k * (fl.spin ?? Math.PI * 2);
      if (this.parts.cylinder) this._posePart(this.parts.cylinder, { turnZ: k * Math.PI * 2 });
    }
    return out;
  }

  // The inspect choreography at progress t (same return shape as reload()).
  inspect(t) {
    const out = this.pose(this.inspectKind, t);
    const fl = resolveSkinSpec(this.skin)?.flourish?.inspect;
    if (!fl) return out;
    out.gun.yaw += Math.sin(t * Math.PI) * (fl.yaw ?? 0);
    out.gun.roll += Math.sin(t * Math.PI * 2) * (fl.roll ?? 0);
    if (fl.slidePlate && this.skinParts.skin_aegis_plate_L && this.skinParts.skin_aegis_plate_R) {
      const slide = sample([[0, 0], [0.56, 0], [0.64, fl.slidePlate], [0.80, fl.slidePlate], [0.88, 0], [1, 0]], t) ?? 0;
      this._posePart(this.skinParts.skin_aegis_plate_L, { move: [-slide, 0, 0] });
      this._posePart(this.skinParts.skin_aegis_plate_R, { move: [slide, 0, 0] });
    }
    if (fl.id === "gilded_twirl" && this.parts.cylinder && t > 0.58 && t < 0.88) {
      const k = smooth((t - 0.58) / 0.30);
      this._posePart(this.parts.cylinder, { turnZ: k * Math.PI * 4 });
    }
    return out;
  }

  pose(k, t) {
    for (const [name, tracks] of Object.entries(k.parts ?? {})) {
      const part = this.parts[name];
      if (!part) continue;
      this._posePart(part, {
        move: sample(tracks.move, t),
        turnX: sample(tracks.turnX, t) ?? 0,
        turnZ: sample(tracks.turnZ, t) ?? 0,
        show: tracks.show ? step(tracks.show, t) : 1,
      });
    }
    // Parts may have moved: update their matrices before anchors are read.
    this.holder.updateWorldMatrix(false, true);
    const gun = {};
    for (const ch of ["tilt", "roll", "yaw", "dx", "dy", "dz"]) gun[ch] = sample(k.gun?.[ch], t) ?? 0;

    // Each hand's track: the two keys around t, each resolved where its anchor
    // is now. The support hand always has one; the strong hand only when the
    // kind gives it one (boltMag), else it stays on its grip.
    const track = (keys, side) => {
      let i = 1;
      while (i < keys.length - 1 && keys[i][0] < t) i++;
      const own = this.grip?.[side];
      const resolve = ([, anchor, facing, offset]) => {
        // The support grip may ride a part (the pump), so it resolves through the anchors.
        const contact = anchor === "grip" && side === "R" && own ? own.contact.clone() : this._anchor(anchor);
        if (offset) contact.add(new THREE.Vector3(...offset));
        if (anchor === "grip" || !facing) {
          return { contact, normal: own?.normal ?? new THREE.Vector3(0, 1, 0), fingers: own?.fingers ?? new THREE.Vector3(0, 0, -1), curl: own?.curl ?? null };
        }
        const f = FACING[facing];
        return { contact, normal: new THREE.Vector3(...f.normal), fingers: new THREE.Vector3(...f.fingers), curl: f.curl };
      };
      const a = resolve(keys[i - 1]);
      const b = resolve(keys[i]);
      const span = keys[i][0] - keys[i - 1][0];
      const w = smooth(Math.min(1, Math.max(0, span > 0 ? (t - keys[i - 1][0]) / span : 1)));
      // T29 (B6): slerp, not lerp. "up" -> "down" is a 180 degree flip; a straight lerp passes through
      // zero length and snapped to the target mid-way (the Venom/pistol reload stutter). Opposite
      // vectors turn about the gun's long axis (the hand rolls over).
      const mix = (u, v) => {
        const q = new THREE.Quaternion().setFromUnitVectors(u, v);
        if (u.dot(v) < -0.999) q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
        return u.clone().applyQuaternion(new THREE.Quaternion().slerp(q, w)).normalize();
      };
      return {
        kind: own?.kind,
        contact: a.contact.lerp(b.contact, w),
        normal: mix(a.normal, b.normal),
        fingers: mix(a.fingers, b.fingers),
        curl: w < 0.5 ? a.curl : b.curl,
      };
    };
    const left = track(k.left, "L");
    if (this.shell) {
      const on = k.shells?.some(([a, b]) => t >= a && t < b);
      this.shell.visible = Boolean(on);
      if (on) this.shell.position.copy(left.contact).add(new THREE.Vector3(0, SHELL_LIFT, 0));
    }
    if (k === this.kind && this.breakShells.length) this._poseBreakShells(t, left);
    const right = k.right ? track(k.right, "R") : null;
    return { gun, left, right };
  }
}
