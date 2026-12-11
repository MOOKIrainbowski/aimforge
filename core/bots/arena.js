// P4 greybox arena (GDD §14.1): single source of truth for world.js (meshes),
// physics.js (Rapier colliders) and nav.js (navmesh input). Units are metres, y up,
// the arena spans x,z in [-20, 20]. Every solid is an axis-aligned box:
// { id, c: [x, y, z] centre, s: [sx, sy, sz] size, kind }.

export const HALF = 20;

const box = (id, kind, x, y0, z, sx, sy, sz) => ({ id, kind, c: [x, y0 + sy / 2, z], s: [sx, sy, sz] });

// Farmhouse shell: footprint x 6..14, z -3..3, walls 3 m high, 0.3 m thick, no roof.
// Front wall (x = 6) has a 1 m door gap at z -0.5..0.5, the z = +3 wall a 1.2 m window at x 9.4..10.6.
const T = 0.3;
const WALL_H = 3;
export const SOLIDS = [
  // Two earthen hedgerow lanes (leave a 4 m gap between them and the arena edge for flanking).
  box("hedge1", "hedge", -8, 0, -6, 16, 1.4, 1.4),
  box("hedge2", "hedge", -6, 0, 8, 14, 1.4, 1.4),
  // Two low stone cover walls (1 m: lets you crouch behind, shoot over while standing).
  box("stone1", "stone", 0, 0, 3, 5, 1.0, 0.4),
  box("stone2", "stone", 15, 0, -8, 5, 1.0, 0.4),
  // Farmhouse.
  box("fh-back", "wall", 14 - T / 2, 0, 0, T, WALL_H, 6),
  box("fh-north", "wall", 10, 0, -3 + T / 2, 8, WALL_H, T),
  box("fh-front-a", "wall", 6 + T / 2, 0, -1.75, T, WALL_H, 2.5),
  box("fh-front-b", "wall", 6 + T / 2, 0, 1.75, T, WALL_H, 2.5),
  box("fh-door-lintel", "wall", 6 + T / 2, 2.1, 0, T, WALL_H - 2.1, 1),
  box("fh-south-a", "wall", 7.7, 0, 3 - T / 2, 3.4, WALL_H, T),
  box("fh-south-b", "wall", 12.3, 0, 3 - T / 2, 3.4, WALL_H, T),
  box("fh-sill", "wall", 10, 0, 3 - T / 2, 1.2, 1.0, T),
  box("fh-win-lintel", "wall", 10, 2.2, 3 - T / 2, 1.2, WALL_H - 2.2, T),
  // Supply crate (opened with F).
  box("crate", "crate", -4, 0, -10, 1, 0.9, 1),
];

// Hinged panels: swing about the hinge in the xz plane. Direction angle a: dir = (cos a, sin a).
export const HINGED = [
  { id: "door", label: "door", hinge: [6 + T / 2, -0.5], len: 1.0, y0: 0, h: 2.1, thick: 0.08, closed: Math.PI / 2, open: 0 },
  { id: "shutter", label: "shutter", hinge: [9.4, 3 - T / 2], len: 1.2, y0: 1.0, h: 1.2, thick: 0.06, closed: 0, open: -Math.PI / 2 },
];

// Concealment volumes (no collision): x, z, radius.
export const BUSHES = [
  { c: [-14, 0, 0], r: 1.8 },
  { c: [2, 0, 13], r: 1.8 },
  { c: [16, 0, -14], r: 1.8 },
];

export const PLAYER_SPAWN = { x: -2, z: -16, yaw: Math.PI }; // yaw PI looks along +z
export const BOT_SPAWN = { x: -10, z: 16 };
export const BOT_PATROL = [{ x: -10, z: 16 }, { x: 4, z: 16 }, { x: 4, z: 12 }, { x: -12, z: 12 }];

export const PICKUPS = [
  { id: "bandage", kind: "bandage", label: "Bandage", pos: [2, 0.15, -14] },
  // The rifle is revealed when the crate is opened.
  { id: "rifle", kind: "weapon", weapon: "rifle", label: "Rifle", pos: [-4, 1.05, -10], hidden: true },
];

export const CRATE = { id: "crate", pos: [-4, 0.45, -10] };

export function inBush(x, z) {
  return BUSHES.some((b) => Math.hypot(x - b.c[0], z - b.c[2]) < b.r);
}
