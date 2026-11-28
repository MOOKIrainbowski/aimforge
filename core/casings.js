import * as THREE from "three";

// Spent brass thrown clear of the ejection port on every shot. The case is a
// lathed bottleneck profile built here (T3: replaces the CC-BY casing.glb, so
// nothing to load or credit). Casings live in world space rather than on the
// camera, so they arc away, tumble, hit the floor and stay where they land
// instead of following the player's view around.
//
// Deliberately cheap: no collision beyond a floor plane, no bounce physics
// past a single damped rebound, and a hard cap on how many exist at once.
const CASING_LENGTH = 0.085; // world units ~= metres; a rifle case is ~7cm
const GRAVITY = -11.5;
const LIFETIME_MS = 2600;
const FADE_MS = 500;
const MAX_LIVE = 40;
const FLOOR_Y = 0.012;
const RESTITUTION = 0.34;

let template = null;
let templatePromise = null;
const active = [];

// Built once, lazily, and shared: every casing is a clone of this. Kept as a
// promise so callers written against the old loaded model work unchanged.
export function loadCasingModel() {
  if (templatePromise) return templatePromise;
  // Rifle-case profile (radius, height), base to mouth, in units of length.
  const profile = [
    [0, 0], [0.155, 0], [0.165, 0.02], [0.13, 0.05], [0.16, 0.08], [0.16, 0.7],
    [0.105, 0.8], [0.09, 0.84], [0.09, 1], [0.075, 1],
  ].map(([r, y]) => new THREE.Vector2(r * CASING_LENGTH, (y - 0.5) * CASING_LENGTH));
  const geometry = new THREE.LatheGeometry(profile, 14);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xc9922f, roughness: 0.3, metalness: 0.9 })
  );
  // Lying along X so it tumbles the way the old model did.
  mesh.rotation.z = Math.PI / 2;
  const root = new THREE.Group();
  root.add(mesh);
  template = root;
  templatePromise = Promise.resolve(root);
  return templatePromise;
}

function disposeCasing(c) {
  c.mesh.parent?.remove(c.mesh);
  c.mesh.traverse((child) => {
    if (child.isMesh) child.material.dispose();
  });
}

const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _forward = new THREE.Vector3();

// Ejects one casing from `position`, thrown to the shooter's right and up
// relative to `camera`'s current orientation, so it always flies away from
// the weapon regardless of which way the player is facing.
export function ejectCasing(scene, camera, position) {
  if (!template || !position) return;

  if (active.length >= MAX_LIVE) {
    disposeCasing(active.shift());
  }

  camera.matrixWorld.extractBasis(_right, _up, _forward);

  const mesh = template.clone();
  // Object3D.clone() shares material references, but each casing fades on
  // its own schedule - without a private material every casing on screen
  // would fade together as soon as the first one aged out.
  mesh.traverse((child) => {
    if (child.isMesh) child.material = child.material.clone();
  });
  mesh.position.copy(position);
  mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  scene.add(mesh);

  const velocity = new THREE.Vector3()
    .addScaledVector(_right, 1.5 + Math.random() * 0.9)
    .addScaledVector(_up, 1.5 + Math.random() * 0.7)
    // `_forward` is the camera's +Z, i.e. behind the player, so a small
    // positive term throws the brass slightly back past the shoulder.
    .addScaledVector(_forward, 0.25 + Math.random() * 0.35);

  active.push({
    mesh,
    velocity,
    spin: new THREE.Vector3(
      (Math.random() - 0.5) * 22,
      (Math.random() - 0.5) * 22,
      (Math.random() - 0.5) * 22
    ),
    bornAt: performance.now(),
    settled: false,
  });
}

export function updateCasings(dt) {
  if (active.length === 0) return;
  const now = performance.now();

  for (let i = active.length - 1; i >= 0; i--) {
    const c = active[i];
    const age = now - c.bornAt;
    if (age >= LIFETIME_MS) {
      disposeCasing(c);
      active.splice(i, 1);
      continue;
    }

    if (!c.settled) {
      c.velocity.y += GRAVITY * dt;
      c.mesh.position.addScaledVector(c.velocity, dt);
      c.mesh.rotation.x += c.spin.x * dt;
      c.mesh.rotation.y += c.spin.y * dt;
      c.mesh.rotation.z += c.spin.z * dt;

      if (c.mesh.position.y <= FLOOR_Y && c.velocity.y < 0) {
        c.mesh.position.y = FLOOR_Y;
        c.velocity.y *= -RESTITUTION;
        c.velocity.x *= 0.55;
        c.velocity.z *= 0.55;
        c.spin.multiplyScalar(0.4);
        // Below this the rebound is imperceptible and only costs frames.
        if (c.velocity.y < 0.45) {
          c.settled = true;
          c.velocity.set(0, 0, 0);
          c.mesh.rotation.x = Math.PI / 2;
        }
      }
    }

    // Fade out at the end of the lifetime instead of vanishing mid-view.
    const remaining = LIFETIME_MS - age;
    if (remaining < FADE_MS) {
      const opacity = remaining / FADE_MS;
      c.mesh.traverse((child) => {
        if (!child.isMesh) return;
        child.material.transparent = true;
        child.material.opacity = opacity;
      });
    }
  }
}

// Called when a session ends or the range is cleared.
export function clearCasings() {
  for (const c of active) disposeCasing(c);
  active.length = 0;
}
