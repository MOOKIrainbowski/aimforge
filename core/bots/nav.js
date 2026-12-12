// recast-navigation navmesh over the arena (GDD §12.1). Resolved through the import map in app/bots/index.html.
import { init, NavMeshQuery } from "@recast-navigation/core";
import { generateSoloNavMesh } from "@recast-navigation/generators";
import { HALF, SOLIDS, HINGED } from "./arena.js";

const CORNERS = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 6, 2], [3, 7, 6], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];

export async function createNav() {
  await init();
  const positions = [-HALF, 0, -HALF, HALF, 0, -HALF, HALF, 0, HALF, -HALF, 0, HALF];
  const indices = [0, 2, 1, 0, 3, 2];
  // Closed doors/shutters are obstacles: the P4 bot never opens them (GDD §14.1 item 5).
  const boxes = SOLIDS.map((s) => ({ c: s.c, s: s.s }));
  for (const h of HINGED) {
    const dx = Math.cos(h.closed), dz = Math.sin(h.closed);
    const alongX = Math.abs(dx) > Math.abs(dz);
    boxes.push({ c: [h.hinge[0] + (dx * h.len) / 2, h.y0 + h.h / 2, h.hinge[1] + (dz * h.len) / 2], s: alongX ? [h.len, h.h, 0.5] : [0.5, h.h, h.len] });
  }
  for (const b of boxes) {
    const base = positions.length / 3;
    for (const k of CORNERS) positions.push(b.c[0] + (k[0] * b.s[0]) / 2, b.c[1] + (k[1] * b.s[1]) / 2, b.c[2] + (k[2] * b.s[2]) / 2);
    for (const f of FACES) indices.push(base + f[0], base + f[1], base + f[2]);
  }
  const { success, navMesh, error } = generateSoloNavMesh(positions, indices, {
    cs: 0.25, ch: 0.2, walkableSlopeAngle: 45, walkableHeight: 9, walkableClimb: 2, walkableRadius: 2,
    maxEdgeLen: 12, maxSimplificationError: 1.3, minRegionArea: 4, mergeRegionArea: 20, maxVertsPerPoly: 6,
    detailSampleDist: 6, detailSampleMaxError: 1,
  });
  if (!success) throw new Error(`navmesh build failed: ${error}`);
  const query = new NavMeshQuery(navMesh);
  const halfExtents = { x: 2, y: 2, z: 2 };
  return {
    navMesh,
    // Path from -> to as [{x, z}] (empty when either end is off the mesh).
    path(from, to) {
      const r = query.computePath({ x: from.x, y: 0, z: from.z }, { x: to.x, y: 0, z: to.z }, { halfExtents });
      return r.success ? r.path.map((p) => ({ x: p.x, z: p.z })) : [];
    },
    // True when (x, z) lies within reach of the walkable mesh.
    onMesh(x, z) {
      const r = query.findClosestPoint({ x, y: 0, z }, { halfExtents: { x: 0.5, y: 2, z: 0.5 } });
      return r.success && Math.hypot(r.point.x - x, r.point.z - z) < 0.5;
    },
  };
}
