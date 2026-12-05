import * as THREE from "three";

const BURST_LIFETIME_MS = 520;
const FLASH_LIFETIME_MS = 190;
const BASE_PARTICLE_COUNT = 16;
const STREAK_BONUS_CAP = 18;
const SHARD_MIN_SCALE = 0.15;
const SHARD_SCALE_RANGE = 0.13;
const FLASH_RADIUS_MULT = 4.2;
const GRAVITY = -2.6;

// Procedural sprite textures keyed by shape name so kill bursts, muzzle flashes,
// and equip bursts share one canvas cache without image assets.
const textureCache = new Map();

function drawShape(ctx, size, shape) {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);

  if (shape === "ring") {
    const grad = ctx.createRadialGradient(c, c, c * 0.45, c, c, c);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.58, "rgba(255,255,255,0.85)");
    grad.addColorStop(0.8, "rgba(255,255,255,0.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return;
  }

  // Soft white-hot centre shared across muzzle flash shapes for readability.
  const core = ctx.createRadialGradient(c, c, 0, c, c, c * 0.65);
  core.addColorStop(0, "rgba(255,255,255,1)");
  core.addColorStop(0.35, "rgba(255,255,255,0.55)");
  core.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(c, c);
  ctx.fillStyle = "rgba(255,255,255,0.92)";

  const rays = (count, outerR, innerR, rot = 0) => {
    ctx.beginPath();
    for (let i = 0; i < count * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = rot + (i * Math.PI) / count;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  };

  if (shape === "star") {
    rays(6, c * 0.96, c * 0.16);
  } else if (shape === "diamond") {
    rays(4, c * 0.95, c * 0.14);
  } else if (shape === "slit" || shape === "needle") {
    const w = shape === "needle" ? c * 0.12 : c * 0.22;
    ctx.beginPath();
    ctx.ellipse(0, 0, c * 0.96, w, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "fan") {
    for (let i = -2; i <= 2; i++) {
      ctx.save();
      ctx.rotate(i * 0.36);
      ctx.beginPath();
      ctx.ellipse(c * 0.35, 0, c * 0.56, c * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (shape === "ragged" || shape === "blast") {
    rays(shape === "blast" ? 8 : 7, c * 0.96, c * 0.26, 0.25);
  } else if (shape === "crescent") {
    ctx.beginPath();
    ctx.arc(0, 0, c * 0.86, -Math.PI * 0.72, Math.PI * 0.72);
    ctx.arc(-c * 0.22, 0, c * 0.62, Math.PI * 0.68, -Math.PI * 0.68, true);
    ctx.closePath();
    ctx.fill();
  } else if (shape === "fang") {
    rays(3, c * 0.94, c * 0.18, -Math.PI / 6);
  } else if (shape === "square") {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-c * 0.58, -c * 0.58, c * 1.16, c * 1.16);
  } else {
    // "dot" / "round": smooth radial glow
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, c);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(-c, -c, size, size);
  }
  ctx.restore();
}

export function getFlashTexture(shape = "dot") {
  const key = shape || "dot";
  if (textureCache.has(key)) return textureCache.get(key);
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  drawShape(canvas.getContext("2d"), size, key);
  const tex = new THREE.CanvasTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

const active = [];
let activeSkinKillSpec = null;

export function setKillBurstSkinSpec(spec) {
  activeSkinKillSpec = spec ?? null;
}

export function getKillBurstSkinSpec() {
  return activeSkinKillSpec;
}

const _color = new THREE.Color();
const _hot = new THREE.Color();
const _skinColor = new THREE.Color();

export function makeEffectSprite(shape, color, opacity = 1) {
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getFlashTexture(shape),
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity,
    })
  );
}

export function spawnKillBurst(scene, position, streak = 0, color = "#ff5c5c", radius = 0.35, killSpecOverride = null) {
  if (!position) return;
  const killSpec = killSpecOverride ?? activeSkinKillSpec;
  const count = BASE_PARTICLE_COUNT + Math.min(streak, STREAK_BONUS_CAP) + (killSpec?.count ?? 0);
  _color.set(color);
  _hot.copy(_color).lerp(new THREE.Color(0xffffff), 0.65);
  if (killSpec?.color) _skinColor.set(killSpec.color);

  const flashColor = killSpec?.color ? _skinColor.clone().lerp(new THREE.Color(0xffffff), 0.45).getHex() : _hot.getHex();
  const flash = makeEffectSprite("dot", flashColor, 0.9);
  flash.position.copy(position);
  flash.scale.setScalar(radius * 1.6);
  scene.add(flash);
  active.push({
    sprite: flash,
    velocity: new THREE.Vector3(),
    bornAt: performance.now(),
    lifetime: FLASH_LIFETIME_MS,
    startScale: radius * 1.6,
    endScale: radius * FLASH_RADIUS_MULT,
    gravity: 0,
  });

  // T4 Apex finisher ring (visual-only, gameplay-neutral).
  if (killSpec?.ring) {
    const ring = makeEffectSprite("ring", _skinColor.getHex(), 0.95);
    ring.position.copy(position);
    ring.scale.setScalar(radius * 1.2);
    ring.userData.skinKillRing = true;
    scene.add(ring);
    active.push({
      sprite: ring,
      velocity: new THREE.Vector3(),
      bornAt: performance.now(),
      lifetime: 340,
      startScale: radius * 1.2,
      endScale: radius * 5.8,
      gravity: 0,
    });
  }

  for (let i = 0; i < count; i++) {
    const mix = Math.random();
    const baseShard = killSpec?.color && i % 2 === 0 ? _skinColor : _color;
    const sprite = makeEffectSprite("dot", baseShard.clone().lerp(_hot, mix).getHex(), 1);
    sprite.position.copy(position);
    const scale = SHARD_MIN_SCALE + Math.random() * SHARD_SCALE_RANGE;
    sprite.scale.setScalar(scale);
    scene.add(sprite);

    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 2 - 1);
    const speed = 1.6 + Math.random() * 2.4;
    const velocity = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
      Math.cos(phi) * 0.6 + 0.6
    )
      .normalize()
      .multiplyScalar(speed);

    active.push({
      sprite,
      velocity,
      bornAt: performance.now(),
      lifetime: BURST_LIFETIME_MS,
      startScale: scale,
      endScale: scale * 0.35,
      gravity: GRAVITY,
    });
  }
}

export function updateParticles(dt) {
  if (active.length === 0) return;
  const now = performance.now();

  for (let i = active.length - 1; i >= 0; i--) {
    const p = active[i];
    const age = now - p.bornAt;
    if (age >= p.lifetime) {
      p.sprite.parent?.remove(p.sprite);
      p.sprite.material.dispose();
      active.splice(i, 1);
      continue;
    }

    const t = age / p.lifetime;
    p.velocity.y += p.gravity * dt;
    p.sprite.position.addScaledVector(p.velocity, dt);
    p.velocity.multiplyScalar(1 - Math.min(1, dt * 3.4));
    p.sprite.scale.setScalar(p.startScale + (p.endScale - p.startScale) * t);
    p.sprite.material.opacity = (1 - t) * (1 - t);
  }
}

export function clearParticles() {
  for (const p of active) {
    p.sprite.parent?.remove(p.sprite);
    p.sprite.material.dispose();
  }
  active.length = 0;
}
