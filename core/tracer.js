import * as THREE from "three";
import { getActiveTracerSpec, resolveSkinSpec } from "./skinFx.js";

// A brief glowing beam from the gun to wherever the shot landed. Two thin
// concentric cylinders, no image asset, same "cheap procedural VFX" approach
// as core/particles.js.
const TRACER_LIFETIME_MS = 130;
const CORE_RADIUS = 0.012;
const GLOW_RADIUS = 0.035;
const CORE_OPACITY = 0.95;
const GLOW_OPACITY = 0.55;
const FALLBACK_COLOR = 0xfff2b0;

const UP = new THREE.Vector3(0, 1, 0);
const active = [];

function coreColor(color, explicitCore = null) {
  if (explicitCore) return new THREE.Color(explicitCore);
  return new THREE.Color(color ?? FALLBACK_COLOR).lerp(new THREE.Color(0xffffff), 0.6);
}

function buildCylinder(radius, length, material, startOffset = 0) {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 6, 1, true);
  geometry.translate(0, startOffset + length / 2, 0);
  return new THREE.Mesh(geometry, material);
}

export function spawnTracer(scene, start, end, color, skinOverride = null) {
  const offset = new THREE.Vector3().subVectors(end, start);
  const length = offset.length();
  if (length < 0.01) return;

  const spec = skinOverride ? resolveSkinSpec(skinOverride)?.vfx?.tracer : getActiveTracerSpec();
  const beamColor = spec?.color ?? color ?? FALLBACK_COLOR;
  const widthScale = spec?.width ?? 1;
  const lifetime = spec?.ms ?? TRACER_LIFETIME_MS;
  const style = spec?.style ?? "plain";

  const orientation = new THREE.Quaternion().setFromUnitVectors(UP, offset.normalize());

  const coreMat = new THREE.MeshBasicMaterial({
    color: coreColor(beamColor, spec?.core),
    transparent: true,
    opacity: CORE_OPACITY,
    depthWrite: false,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: beamColor,
    transparent: true,
    opacity: GLOW_OPACITY,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const group = new THREE.Group();
  group.position.copy(start);
  group.quaternion.copy(orientation);
  group.userData.tracerColor = new THREE.Color(beamColor).getHexString();
  group.userData.tracerStyle = style;

  const coreR = CORE_RADIUS * widthScale;
  const glowR = GLOW_RADIUS * widthScale;

  if (style === "dashed") {
    // Two distinct pulse segments along the shot line.
    const seg = length * 0.36;
    group.add(buildCylinder(glowR, seg, glowMat, 0));
    group.add(buildCylinder(coreR, seg, coreMat, 0));
    group.add(buildCylinder(glowR, seg, glowMat, length * 0.54));
    group.add(buildCylinder(coreR, seg, coreMat, length * 0.54));
  } else if (style === "double") {
    // Twin parallel filaments for rifle2_slate's white-blue precision beam.
    for (const sx of [-coreR * 1.4, coreR * 1.4]) {
      const mesh = buildCylinder(coreR * 0.72, length, coreMat);
      mesh.position.x = sx;
      group.add(mesh);
    }
    group.add(buildCylinder(glowR * 1.1, length, glowMat));
  } else {
    group.add(buildCylinder(glowR, length, glowMat));
    group.add(buildCylinder(coreR, length, coreMat));
    if (style === "spark" || style === "drip") {
      // Secondary trailing ember/venom beads along the first half of the ray.
      const accentMat = new THREE.MeshBasicMaterial({
        color: spec?.color2 ?? beamColor,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      for (const frac of [0.14, 0.32, 0.52]) {
        const spark = buildCylinder(glowR * 1.35, Math.min(0.45, length * 0.06), accentMat, length * frac);
        group.add(spark);
      }
      group.userData.extraMat = accentMat;
    } else if (style === "tip") {
      const tipMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      group.add(buildCylinder(coreR * 1.4, Math.min(0.9, length * 0.15), tipMat, length * 0.12));
      group.userData.extraMat = tipMat;
    }
  }

  scene.add(group);
  active.push({ group, coreMat, glowMat, extraMat: group.userData.extraMat ?? null, lifetime, spawnedAt: performance.now() });
}

export function updateTracers() {
  if (active.length === 0) return;
  const now = performance.now();

  for (let i = active.length - 1; i >= 0; i--) {
    const t = active[i];
    const age = now - t.spawnedAt;
    if (age >= t.lifetime) {
      t.group.parent?.remove(t.group);
      t.group.children.forEach((child) => child.geometry.dispose());
      t.coreMat.dispose();
      t.glowMat.dispose();
      t.extraMat?.dispose();
      active.splice(i, 1);
      continue;
    }
    const fade = 1 - age / t.lifetime;
    t.coreMat.opacity = CORE_OPACITY * fade;
    t.glowMat.opacity = GLOW_OPACITY * fade;
    if (t.extraMat) t.extraMat.opacity = 0.8 * fade;
  }
}

export function getActiveTracerCount() {
  return active.length;
}
