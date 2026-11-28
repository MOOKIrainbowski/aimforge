import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { getWeapon } from "./weapons.js";
import { applyPbr } from "./weaponPbr.js";

export { applySkin, SKIN_PATTERNS } from "./weaponPbr.js";

// Real, CC0 low-poly weapon models (Quaternius via poly.pizza, one kitbashed
// in Blender; see vendor/CREDITS.md), PBR-textured at load by weaponPbr.js.
// Generic/original designs, not replicas of any branded weapon. Resolved against this module's own URL (not the page's) so the
// same relative path works whether this loads from app/index.html or
// desktop/renderer/index.html.
const MODEL_DIR = "../vendor/models/";
// vercel.json serves /vendor/ as immutable for a year, and T3 replaced
// revolver.glb and breacher.glb under the same names. Bump this whenever a
// model file changes in place, or returning players keep the old one.
const MODEL_VERSION = "2026-11-28";

// Every model is normalised to length 1 along its barrel, pointing down -Z
// (camera-forward) and centred on its own bounding box. Each weapon's
// `viewLength` then scales it to a size that reads correctly *relative to
// the others* - a pistol should not fill the same screen space as a sniper,
// which one shared constant for all of them could never express.
const loadCache = new Map();

function normalize(root, weapon) {
  root.traverse((child) => {
    // A camera-attached viewmodel casting a shadow onto the world would
    // read as a shadow appearing from empty space - suppress it.
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });

  // The per-weapon yaw correction that turns the source file's own barrel
  // axis into -Z. Baked into a wrapper here rather than applied at render
  // time so everything downstream (bounding box, muzzle anchor, ejection
  // port) can assume one consistent orientation.
  const oriented = new THREE.Group();
  oriented.rotation.y = weapon.modelYaw;
  oriented.add(root);
  oriented.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(oriented);
  const size = box.getSize(new THREE.Vector3());
  const length = size.z || 1;
  root.scale.multiplyScalar(1 / length);

  oriented.updateMatrixWorld(true);
  const scaled = new THREE.Box3().setFromObject(oriented);
  const center = scaled.getCenter(new THREE.Vector3());
  root.position.sub(center.applyQuaternion(oriented.quaternion.clone().invert()));

  oriented.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(oriented);
  const finalSize = finalBox.getSize(new THREE.Vector3());

  return { object: oriented, width: finalSize.x, height: finalSize.y };
}

// Loads (and caches) one weapon's model. Weapons load on demand rather than
// all at once: eight models is ~620KB, and a player who only ever picks the
// rifle should not pay for the other seven before the range opens.
export function loadWeaponModel(id) {
  const weapon = getWeapon(id);
  if (loadCache.has(weapon.id)) return loadCache.get(weapon.id);

  const loader = new GLTFLoader();
  const url = new URL(`${MODEL_DIR}${weapon.model}.glb?v=${MODEL_VERSION}`, import.meta.url).href;
  const promise = loader
    .loadAsync(url)
    .then((gltf) => {
      const model = normalize(gltf.scene, weapon);
      applyPbr(model.object);
      return model;
    })
    .catch((err) => {
      // A missing/corrupt model must not take the range down with it - the
      // session stays playable, just without a visible gun.
      console.warn(`AimonSite: could not load weapon model "${weapon.id}"`, err);
      loadCache.delete(weapon.id);
      return null;
    });
  loadCache.set(weapon.id, promise);
  return promise;
}

// Warms the cache in the background without blocking anything on the result.
export function prefetchWeaponModels(ids) {
  for (const id of ids) loadWeaponModel(id);
}
