// Greybox scene for the P4 arena: meshes only, built from arena.js.
import * as THREE from "three";
import { HALF, SOLIDS, HINGED, BUSHES, PICKUPS, CRATE } from "./arena.js";

const COLORS = { hedge: 0x3f5a2a, stone: 0x8a8578, wall: 0xb8ae98, crate: 0x7a5c32 };

export function buildWorld(scene) {
  scene.background = new THREE.Color(0xa9bdd0);
  scene.fog = new THREE.Fog(0xa9bdd0, 30, 80);
  scene.add(new THREE.HemisphereLight(0xdde8ff, 0x4a5a3a, 1.2));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.4);
  sun.position.set(-12, 24, -8);
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ color: 0x5d7a45, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const grid = new THREE.GridHelper(HALF * 2, HALF * 2, 0x44603a, 0x4f6d40);
  grid.position.y = 0.01;
  scene.add(grid);

  const meshes = new Map();
  for (const s of SOLIDS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...s.s), new THREE.MeshStandardMaterial({ color: COLORS[s.kind], roughness: 0.95 }));
    m.position.set(...s.c);
    scene.add(m);
    meshes.set(s.id, m);
  }

  // Hinged door/shutter: group at the hinge, rotated to the panel direction.
  const hinged = {};
  for (const h of HINGED) {
    const g = new THREE.Group();
    g.position.set(h.hinge[0], h.y0, h.hinge[1]);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(h.len, h.h, h.thick), new THREE.MeshStandardMaterial({ color: h.id === "door" ? 0x6b4a2b : 0x3f6b5a, roughness: 0.8 }));
    panel.position.set(h.len / 2, h.h / 2, 0);
    g.add(panel);
    scene.add(g);
    hinged[h.id] = { def: h, group: g, angle: h.closed, t: 0, target: 0 };
    g.rotation.y = -h.closed;
  }

  // Concealment bushes: translucent green clusters, no collision.
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x2f7a35, transparent: true, opacity: 0.55, roughness: 1 });
  for (const b of BUSHES) {
    for (const [dx, dz, r] of [[0, 0, 1.0], [0.9, 0.5, 0.8], [-0.7, 0.7, 0.75]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), bushMat);
      m.position.set(b.c[0] + dx, r * 0.85, b.c[2] + dz);
      scene.add(m);
    }
  }

  // Crate lid pivots on its back edge when opened.
  const crateMesh = meshes.get(CRATE.id);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 1.04), new THREE.MeshStandardMaterial({ color: 0x5c4426 }));
  lid.position.set(0, 0, 0.52);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(CRATE.pos[0], 0.9, CRATE.pos[2] - 0.5);
  lidPivot.add(lid);
  scene.add(lidPivot);

  // Pickups: a red-cross box for the bandage, an olive bar for the rifle.
  const pickups = {};
  for (const p of PICKUPS) {
    const g = new THREE.Group();
    g.position.set(...p.pos);
    if (p.kind === "bandage") {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0xf2f2ee })));
      const cross = new THREE.MeshBasicMaterial({ color: 0xc02020 });
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.04), cross));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.16), cross));
    } else {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.12), new THREE.MeshStandardMaterial({ color: 0x4a5230 })));
    }
    g.visible = !p.hidden;
    scene.add(g);
    pickups[p.id] = { def: p, group: g, taken: false };
  }

  return { hinged, lidPivot, pickups, crateMesh };
}

// Animates every hinged panel toward its target (0 closed, 1 open) in `dt` seconds.
// `onMove(def, angle)` lets physics follow.
export function updateHinged(world, dt, onMove) {
  for (const h of Object.values(world.hinged)) {
    if (h.t === h.target) continue;
    h.t += Math.sign(h.target - h.t) * Math.min(Math.abs(h.target - h.t), dt / 0.35);
    h.angle = h.def.closed + (h.def.open - h.def.closed) * h.t;
    h.group.rotation.y = -h.angle;
    onMove(h.def, h.angle);
  }
}
