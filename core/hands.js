import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// First-person arms (T4). vendor/hands/arms.glb is the CC0 "fps arms" rig with
// one held pose per weapon, solved in Blender by vendor/hands/build_hands.py
// with the rig's own IK on that weapon's grip and handguard: `hold_<id>` and
// `reload_<id>` (support hand off the gun). Here the two clips are only played
// and blended — no posing happens at runtime, which is what kept the earlier
// fitted rig from ever wrapping a grip.
//
// The clips are authored in the viewmodel group's space with the weapon
// `viewLength` long, so the root sits under the viewmodel's holder (scaled by
// viewLength × FOV) at 1/viewLength: hands follow every recoil, ADS and reload
// motion of the gun and keep one real-world size across weapons.

const MODEL_URL = new URL("../vendor/hands/arms.glb", import.meta.url).href;

// Skin animation profiles (weapons.js `skin.anim`). They shape how the whole
// viewmodel moves through a reload, a bolt/pump cycle and an inspect; read by
// core/viewmodel.js.
export const ANIM_PROFILES = {
  standard: { roll: 1, dip: 1, yaw: 0, tilt: 0 },
  flourish: { roll: 1.5, dip: 0.7, yaw: 0.9, tilt: 0.1 },
  speed: { roll: 0.6, dip: 0.6, yaw: 0, tilt: 0.25 },
  tactical: { roll: 0.35, dip: 1.25, yaw: 0, tilt: -0.15 },
  heavy: { roll: 1.15, dip: 1.6, yaw: -0.25, tilt: 0.05 },
};
export const ANIM_PROFILE_IDS = Object.keys(ANIM_PROFILES);

const INSPECT_SEC = 1.6;

let loadPromise = null;
export function loadHands() {
  loadPromise ??= new GLTFLoader()
    .loadAsync(MODEL_URL)
    .catch((err) => {
      // No arms is a cosmetic loss; the range stays playable.
      console.warn("AimonSite: could not load hands", err);
      return null;
    });
  return loadPromise;
}

export class Hands {
  constructor(parent) {
    this.parent = parent;
    this.root = null;
    this.mixer = null;
    this.clips = [];
    this.hold = null;
    this.reload = null;
    this.weapon = null;
    this.profile = "standard";
    this.params = ANIM_PROFILES.standard;
    this.inspectT = null;
    this.ready = Promise.resolve();
  }

  setWeapon(weapon) {
    this.weapon = weapon;
    this.ready = this._setWeapon(weapon);
    return this.ready;
  }

  async _setWeapon(weapon) {
    const gltf = await loadHands();
    if (!gltf || this.weapon !== weapon) return;
    if (!this.root) {
      this.root = gltf.scene;
      this.root.name = "first-person-hands";
      this.root.traverse((o) => {
        if (!o.isMesh) return;
        // Skinned bounds are the bind pose's, not the held one; never cull.
        o.frustumCulled = false;
        // The exported material has no PBR block, which glTF reads as fully
        // metallic (black chrome under the viewmodel light). Matte skin instead.
        o.material = new THREE.MeshStandardMaterial({ color: 0xc09078, roughness: 0.78, metalness: 0 });
        o.castShadow = false;
        o.receiveShadow = false;
      });
      this.parent.add(this.root);
      this.mixer = new THREE.AnimationMixer(this.root);
      this.clips = gltf.animations;
    }
    this.root.scale.setScalar(1 / weapon.viewLength);

    this.mixer.stopAllAction();
    const find = (kind) => THREE.AnimationClip.findByName(this.clips, `${kind}_${weapon.id}`);
    const hold = find("hold");
    const reload = find("reload");
    this.root.visible = Boolean(hold);
    if (!hold) return;
    this.hold = this.mixer.clipAction(hold).play();
    this.reload = reload ? this.mixer.clipAction(reload).play() : null;
    this.setReloadProgress(null);
    this.setSkin(null);
    this.inspectT = null;
  }

  // The skin's profile, or the weapon's own when it wears its default finish.
  setSkin(skin) {
    const id = skin?.anim ?? this.weapon?.anim ?? "standard";
    this.profile = ANIM_PROFILES[id] ? id : "standard";
    this.params = ANIM_PROFILES[this.profile];
  }

  // 0..1 through a reload, or null: the support hand leaves the gun and comes back.
  setReloadProgress(t) {
    if (!this.hold) return;
    const w = t === null || !this.reload ? 0 : Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
    this.hold.setEffectiveWeight(1 - w);
    this.reload?.setEffectiveWeight(w);
    this.mixer.update(0);
  }

  inspect() {
    if (this.inspectT === null) this.inspectT = 0;
  }

  // Seconds-based inspect progress 0..1, or null when not inspecting.
  update(dt) {
    if (this.inspectT === null) return null;
    this.inspectT += dt / INSPECT_SEC;
    if (this.inspectT >= 1) this.inspectT = null;
    return this.inspectT;
  }

  setVisible(visible) {
    if (this.root) this.root.visible = visible && Boolean(this.hold);
  }

  // World positions of a few bones, for tools/debug_hands.js.
  getDebugState() {
    if (!this.root) return null;
    const out = {};
    for (const name of ["hand.R", "hand.L", "upper_arm.R", "upper_arm.L"]) {
      const bone = this.root.getObjectByName(name.replace(".", ""));
      if (bone) out[name] = bone.getWorldPosition(new THREE.Vector3()).toArray();
    }
    return { weapon: this.weapon?.id, profile: this.profile, bones: out };
  }
}
