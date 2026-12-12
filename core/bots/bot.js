// One Normal-tier bot (GDD §8, §14.1 item 5): 100 HP humanoid with head/torso/legs hit zones,
// navmesh movement, sight cone + hearing, telegraphed bursts. FSM: PATROL -> INVESTIGATE -> ENGAGE -> DEAD.
import * as THREE from "three";
import { BOT_SPAWN, BOT_PATROL } from "./arena.js";

export const ZONE_MULT = { head: 2.0, torso: 1.0, legs: 0.75 };
const CFG = { hp: 100, sightCone: Math.PI * 0.3, sight: 55, sightBush: 30, eye: 1.45, patrolSpeed: 1.6, investigateSpeed: 2.4, engageSpeed: 3.2,
  engageRange: 14, telegraphS: 0.7, burstRounds: 3, burstGapS: 0.12, cooldownS: 1.2, lostSightS: 4, damage: 9 };

const LEGS = new THREE.Box3(new THREE.Vector3(-0.22, 0, -0.15), new THREE.Vector3(0.22, 0.85, 0.15));
const TORSO = new THREE.Box3(new THREE.Vector3(-0.27, 0.85, -0.17), new THREE.Vector3(0.27, 1.5, 0.17));
const HEAD = new THREE.Sphere(new THREE.Vector3(0, 1.64, 0), 0.16);

export class Bot {
  constructor(scene) {
    this.hp = CFG.hp;
    this.state = "PATROL";
    this.ai = true;
    this.x = BOT_SPAWN.x;
    this.z = BOT_SPAWN.z;
    this.yaw = Math.PI;
    this.patrolIdx = 0;
    this.path = [];
    this.pathAt = 0;
    this.target = null; // last heard / seen position {x, z}
    this.lastSeenAt = -1e9;
    this.phase = "cooldown";
    this.phaseT = 0;
    this.roundsLeft = 0;
    this.group = new THREE.Group();
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    const part = (geo, m, x, y, z) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };
    const khaki = mat(0x6b6a4a);
    part(new THREE.BoxGeometry(0.4, 0.85, 0.28), mat(0x4a4a3a), 0, 0.425, 0);
    part(new THREE.BoxGeometry(0.5, 0.65, 0.32), khaki, 0, 1.175, 0);
    part(new THREE.SphereGeometry(0.16, 12, 8), mat(0xc9a27e), 0, 1.64, 0);
    part(new THREE.BoxGeometry(0.34, 0.1, 0.34), mat(0x3b4030), 0, 1.76, 0); // helmet
    part(new THREE.BoxGeometry(0.06, 0.08, 0.7), mat(0x222222), 0.2, 1.2, 0.3); // rifle
    this.muzzle = new THREE.Vector3();
    scene.add(this.group);
    this.sync();
  }

  get alive() {
    return this.state !== "DEAD";
  }

  sync() {
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.yaw;
    this.group.updateMatrixWorld(true);
  }

  eye(out) {
    return out.set(this.x, CFG.eye, this.z);
  }

  // Ray (world) against the three zones; returns { zone, dist } of the nearest, or null.
  hitTest(origin, dir, maxDist = Infinity) {
    if (!this.alive) return null;
    const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    const ray = new THREE.Ray(origin.clone().applyMatrix4(inv), dir.clone().transformDirection(inv));
    const p = new THREE.Vector3();
    let best = null;
    const consider = (zone, hit) => {
      if (!hit) return;
      const d = hit.distanceTo(ray.origin);
      if (d <= maxDist && (!best || d < best.dist)) best = { zone, dist: d };
    };
    consider("head", ray.intersectSphere(HEAD, p) && p.clone());
    consider("torso", ray.intersectBox(TORSO, p) && p.clone());
    consider("legs", ray.intersectBox(LEGS, p) && p.clone());
    return best;
  }

  damage(amount, zone) {
    if (!this.alive) return 0;
    const dealt = amount * (ZONE_MULT[zone] ?? 1);
    this.hp = Math.max(0, this.hp - dealt);
    if (this.hp === 0) {
      this.state = "DEAD";
      this.group.rotation.x = -Math.PI / 2;
      this.group.position.y = 0.2;
    } else if (this.state !== "ENGAGE") {
      this.state = "INVESTIGATE"; // shot from somewhere: look at where the player was last known
    }
    return dealt;
  }

  // A noise at (x, z) audible within `radius` metres.
  hear(x, z, radius) {
    if (!this.alive || !this.ai || this.state === "ENGAGE") return;
    if (Math.hypot(x - this.x, z - this.z) <= radius) {
      this.state = "INVESTIGATE";
      this.target = { x, z };
      this.path = [];
    }
  }

  canSee(ctx) {
    const dx = ctx.player.x - this.x, dz = ctx.player.z - this.z;
    const dist = Math.hypot(dx, dz);
    const range = ctx.inBush(ctx.player.x, ctx.player.z) ? CFG.sightBush : CFG.sight;
    if (dist > range) return false;
    let da = Math.atan2(dx, dz) - this.yaw;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > CFG.sightCone) return false;
    const o = this.eye(new THREE.Vector3());
    const t = new THREE.Vector3(ctx.player.x, ctx.player.eyeY, ctx.player.z);
    const dir = t.clone().sub(o);
    const len = dir.length();
    return ctx.physics.castRay(o, dir.divideScalar(len), len) === Infinity;
  }

  update(dt, ctx) {
    if (!this.alive || !this.ai) return;
    const sees = this.canSee(ctx);
    if (sees) {
      if (this.state !== "ENGAGE") {
        this.state = "ENGAGE";
        this.phase = "telegraph";
        this.phaseT = 0;
      }
      this.lastSeenAt = ctx.now;
      this.target = { x: ctx.player.x, z: ctx.player.z };
    } else if (this.state === "ENGAGE" && ctx.now - this.lastSeenAt > CFG.lostSightS) {
      this.state = "INVESTIGATE";
      this.path = [];
    }

    let speed = 0;
    let goal = null;
    if (this.state === "PATROL") {
      goal = BOT_PATROL[this.patrolIdx];
      speed = CFG.patrolSpeed;
      if (Math.hypot(goal.x - this.x, goal.z - this.z) < 0.8) this.patrolIdx = (this.patrolIdx + 1) % BOT_PATROL.length;
    } else if (this.state === "INVESTIGATE") {
      goal = this.target;
      speed = CFG.investigateSpeed;
      if (!goal || Math.hypot(goal.x - this.x, goal.z - this.z) < 1.0) {
        this.state = "PATROL";
        this.path = [];
        goal = null;
      }
    } else if (this.state === "ENGAGE") {
      const dist = Math.hypot(ctx.player.x - this.x, ctx.player.z - this.z);
      if (!sees || dist > CFG.engageRange) {
        goal = this.target;
        speed = CFG.engageSpeed;
      }
      this.shoot(dt, ctx, sees);
    }
    if (goal && speed) this.follow(goal, speed, dt, ctx);
    if (this.state === "ENGAGE" && sees) this.turnToward(ctx.player.x - this.x, ctx.player.z - this.z, dt, 8);
    this.sync();
  }

  follow(goal, speed, dt, ctx) {
    if (ctx.now - this.pathAt > 0.6 || this.path.length === 0) {
      this.path = ctx.nav.path({ x: this.x, z: this.z }, goal);
      this.pathAt = ctx.now;
    }
    let next = this.path[0];
    while (next && Math.hypot(next.x - this.x, next.z - this.z) < 0.4) {
      this.path.shift();
      next = this.path[0];
    }
    if (!next) return; // off-mesh or arrived: stand still rather than walk through a wall
    const dx = next.x - this.x, dz = next.z - this.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, speed * dt);
    this.x += (dx / d) * step;
    this.z += (dz / d) * step;
    if (this.state !== "ENGAGE") this.turnToward(dx, dz, dt, 6);
  }

  turnToward(dx, dz, dt, rate) {
    let da = Math.atan2(dx, dz) - this.yaw;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    this.yaw += Math.sign(da) * Math.min(Math.abs(da), rate * dt);
  }

  // Telegraph (visible red line) -> burst -> cooldown.
  shoot(dt, ctx, sees) {
    this.phaseT += dt;
    const o = this.eye(new THREE.Vector3());
    this.muzzle.set(this.x + Math.sin(this.yaw) * 0.6, CFG.eye, this.z + Math.cos(this.yaw) * 0.6);
    const aim = new THREE.Vector3(ctx.player.x, ctx.player.eyeY - 0.3, ctx.player.z);
    if (this.phase === "cooldown") {
      if (this.phaseT >= CFG.cooldownS) { this.phase = "telegraph"; this.phaseT = 0; }
    } else if (this.phase === "telegraph") {
      if (!sees) { this.phaseT = 0; return; }
      ctx.telegraph(this.muzzle, aim);
      if (this.phaseT >= CFG.telegraphS) { this.phase = "burst"; this.phaseT = CFG.burstGapS; this.roundsLeft = CFG.burstRounds; }
    } else if (this.phase === "burst" && this.phaseT >= CFG.burstGapS) {
      this.phaseT = 0;
      const dist = o.distanceTo(aim);
      const hit = sees && Math.random() < Math.min(0.7, Math.max(0.15, 0.8 - dist / 60));
      const end = hit ? aim : aim.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5), (Math.random() - 0.5) * 2));
      ctx.fire(this.muzzle, end, hit ? CFG.damage : 0);
      if (--this.roundsLeft <= 0) { this.phase = "cooldown"; this.phaseT = 0; }
    }
  }
}
