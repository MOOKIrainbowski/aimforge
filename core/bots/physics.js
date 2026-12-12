// Rapier world for the bot FPS prototype (GDD §12): static arena colliders, hinged door/shutter
// colliders that follow their meshes, the player's KinematicCharacterController and ray queries.
import RAPIER from "../../vendor/rapier/rapier-0.21.0.mjs";
import { HALF, SOLIDS, HINGED } from "./arena.js";

export const PLAYER_RADIUS = 0.35;
export const STAND_HEIGHT = 1.75;
export const CROUCH_HEIGHT = 1.15;
const SKIN = 0.01;

export async function createPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });

  // Ground: top face at y = 0, plus boundary walls so nobody leaves the arena.
  world.createCollider(RAPIER.ColliderDesc.cuboid(HALF + 2, 0.5, HALF + 2).setTranslation(0, -0.5, 0));
  for (const [x, z, sx, sz] of [[0, -HALF - 0.5, HALF + 1, 0.5], [0, HALF + 0.5, HALF + 1, 0.5], [-HALF - 0.5, 0, 0.5, HALF + 1], [HALF + 0.5, 0, 0.5, HALF + 1]]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(sx, 4, sz).setTranslation(x, 4, z));
  }
  const solidColliders = new Map();
  for (const s of SOLIDS) {
    solidColliders.set(s.id, world.createCollider(RAPIER.ColliderDesc.cuboid(s.s[0] / 2, s.s[1] / 2, s.s[2] / 2).setTranslation(...s.c)));
  }
  const hinged = new Map();
  for (const h of HINGED) {
    hinged.set(h.id, world.createCollider(RAPIER.ColliderDesc.cuboid(h.len / 2, h.h / 2, h.thick / 2)));
  }

  // Player capsule (no rigid body: the character controller moves it by hand).
  const playerCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule((STAND_HEIGHT - 2 * PLAYER_RADIUS) / 2, PLAYER_RADIUS).setTranslation(0, STAND_HEIGHT / 2, 0),
  );
  const kcc = world.createCharacterController(SKIN);
  kcc.setUp({ x: 0, y: 1, z: 0 });
  kcc.enableSnapToGround(0.2);
  kcc.setMaxSlopeClimbAngle(Math.PI / 4);

  const api = {
    RAPIER,
    world,
    playerCollider,
    // Panel pose from the hinge angle `a` (direction in the xz plane) and `t` blend, see arena.js.
    setHinged(h, a) {
      const c = hinged.get(h.id);
      const half = h.len / 2;
      c.setTranslation({ x: h.hinge[0] + Math.cos(a) * half, y: h.y0 + h.h / 2, z: h.hinge[1] + Math.sin(a) * half });
      const th = -a / 2;
      c.setRotation({ x: 0, y: Math.sin(th), z: 0, w: Math.cos(th) });
    },
    // Moves the player's capsule by `desired` (metres) through the world; returns feet position + grounded flag.
    movePlayer(feet, desired, height) {
      const half = (height - 2 * PLAYER_RADIUS) / 2;
      playerCollider.setHalfHeight(half);
      playerCollider.setTranslation({ x: feet.x, y: feet.y + height / 2, z: feet.z });
      kcc.computeColliderMovement(playerCollider, desired);
      const m = kcc.computedMovement();
      return { x: feet.x + m.x, y: Math.max(0, feet.y + m.y), z: feet.z + m.z, grounded: kcc.computedGrounded() };
    },
    // Distance to the first static hit along a ray (Infinity if none within maxToi). The player capsule is ignored.
    castRay(origin, dir, maxToi) {
      const hit = world.castRay(new RAPIER.Ray(origin, dir), maxToi, true, undefined, undefined, playerCollider);
      return hit ? hit.timeOfImpact : Infinity;
    },
    step() {
      world.step();
    },
  };
  for (const h of HINGED) api.setHinged(h, h.closed);
  world.step();
  return api;
}
