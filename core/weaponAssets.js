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

  // `viewWidth` (v2): widen across the barrel only. An outer group so the
  // stretch is in the view's x, whatever the source file's own axes are.
  const widened = new THREE.Group();
  widened.scale.x = weapon.viewWidth ?? 1;
  widened.add(oriented);
  widened.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(widened);
  const finalSize = finalBox.getSize(new THREE.Vector3());

  return { object: widened, width: finalSize.x, height: finalSize.y };
}

// Loads (and caches) one weapon's model. Weapons load on demand rather than
// all at once: eight models is ~620KB, and a player who only ever picks the
// rifle should not pay for the other seven before the range opens.
//
// F5 (v2): with a skin that has its own model (`skin.model`, T12), that file
// is loaded instead, normalised by the same weapon rules — so a skin model is
// built in its base file's orientation. The object is marked
// `userData.skinModel` so the material override (applySkin) leaves its own
// palette alone. A missing skin file falls back to the weapon's own model.
export function loadWeaponModel(id, skin = null) {
  const weapon = getWeapon(id);
  if (skin?.model) return loadSkinModel(weapon, skin);
  if (loadCache.has(weapon.id)) return loadCache.get(weapon.id);

  const loader = new GLTFLoader();
  const url = new URL(`${MODEL_DIR}${weapon.model}.glb`, import.meta.url).href;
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

function loadSkinModel(weapon, skin) {
  const key = `${weapon.id}:${skin.id}`;
  if (loadCache.has(key)) return loadCache.get(key);
  const url = new URL(`${MODEL_DIR}${skin.model}.glb`, import.meta.url).href;
  const promise = new GLTFLoader()
    .loadAsync(url)
    .then((gltf) => {
      const model = normalize(gltf.scene, weapon);
      applyPbr(model.object);
      model.object.userData.skinModel = skin.id;
      return model;
    })
    .catch((err) => {
      console.warn(`AimonSite: skin model "${skin.id}" unavailable, using the weapon's own`, err);
      loadCache.delete(key);
      return loadWeaponModel(weapon.id);
    });
  loadCache.set(key, promise);
  return promise;
}

// Warms the cache in the background without blocking anything on the result.
export function prefetchWeaponModels(ids) {
  for (const id of ids) loadWeaponModel(id);
}
