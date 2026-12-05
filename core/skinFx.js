import * as THREE from "three";
import { makeEffectSprite, setKillBurstSkinSpec } from "./particles.js";

// R4 / T25: themed v4 skin effects (VFX, sound deltas, flourishes) for all 12 skins.
// Tier ladder: 2 = Accent (4), 3 = Signature (5), 4 = Apex (3). Original names/themes only.
export const SKIN_V4_SPECS = Object.freeze({
  rifle_ember: {
    tier: 4,
    tierName: "Apex",
    vfx: {
      flash: { color: "#ff7a2b", core: "#fff2cc", shape: "star", scale: 0.16, aspect: 1.0, ms: 58 },
      tracer: { color: "#ff7626", core: "#fff0c4", width: 0.85, ms: 155, style: "spark", color2: "#ffb347" },
      equip: { mode: "bottomUp", color: "#ff6a1a", ms: 720, burst: true, pulseCount: 1 },
      kill: { color: "#ff6a1a", ring: true, count: 6 },
    },
    sound: {
      fire: {
        rate: 0.96,
        filter: { type: "lowshelf", freq: 240, gain: 3.2 },
        body: { gain: 1.12 },
        punch: { hz: 0.92, gain: 1.16 },
        tail: { ms: 1.12, gain: 1.08 },
        extra: { kind: "crackle", hz: 2400, hzEnd: 900, ms: 70, gain: 0.22, delayMs: 8 },
      },
      reload: { rate: 0.95, accent: { kind: "metallic", hz: 1950, ms: 28, gain: 0.08 } },
    },
    flourish: {
      equip: { roll: 0.22, pitch: -0.07, yaw: 0.08, sec: 0.56 },
      reload: { id: "baton", magSpin: Math.PI * 2, roll: 0.14, yaw: 0.16 },
      inspect: { id: "crown", yaw: 0.18, roll: 0.16 },
    },
  },

  carbine_glacier: {
    tier: 3,
    tierName: "Signature",
    vfx: {
      flash: { color: "#58e7ff", core: "#f0fcff", shape: "diamond", scale: 0.14, aspect: 1.55, ms: 52 },
      tracer: { color: "#4fe3ff", core: "#ffffff", width: 0.78, ms: 140, style: "tip", color2: "#d8f8ff" },
      equip: { mode: "sweep", color: "#4ef2ff", ms: 660, burst: true, pulseCount: 1 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 1.04,
        filter: { type: "highshelf", freq: 2600, gain: 3.0 },
        click: { hz: 1.12, gain: 1.08 },
        tail: { ms: 0.78, gain: 0.9 },
        extra: { kind: "glass", hz: 3800, hzEnd: 2900, ms: 55, gain: 0.16, delayMs: 4 },
      },
      reload: { rate: 1.05, accent: { kind: "chime", hz: 2200, ms: 65, gain: 0.06 } },
    },
    flourish: {
      equip: { roll: -0.12, pitch: -0.04, yaw: 0.05, sec: 0.44 },
      reload: { id: "frost_snap", roll: -0.08, yaw: 0.08 },
      inspect: { id: "frost_glint", yaw: 0.1, roll: -0.1 },
    },
  },

  smg_neon: {
    tier: 3,
    tierName: "Signature",
    vfx: {
      flash: { color: "#b6ff2e", core: "#f6ffe0", shape: "ring", scale: 0.15, aspect: 1.0, ms: 46 },
      tracer: { color: "#b6ff2e", core: "#f4ffe0", width: 0.9, ms: 115, style: "dashed", color2: "#26e6c8" },
      equip: { mode: "pulse3", color: "#b6ff2e", ms: 680, burst: true, pulseCount: 3 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 1.05,
        filter: { type: "bandpass", freq: 1850, q: 0.6, gain: 2.5 },
        tail: { ms: 0.72, gain: 0.85 },
        extra: { kind: "blip", hz: 980, hzEnd: 540, ms: 38, gain: 0.14, delayMs: 0 },
      },
      reload: { rate: 1.06, accent: { kind: "synth", hz: 1240, ms: 35, gain: 0.06 } },
    },
    flourish: {
      equip: { roll: 0.18, pitch: -0.05, yaw: -0.08, sec: 0.42 },
      reload: { id: "pulse_flick", roll: 0.14, yaw: 0.12 },
      inspect: { id: "pulse_wave", yaw: 0.12, roll: 0.14 },
    },
  },

  sniper_dune: {
    tier: 2,
    tierName: "Accent",
    vfx: {
      flash: { color: "#ffbf4d", core: "#fff7dc", shape: "slit", scale: 0.17, aspect: 2.1, ms: 56 },
      tracer: { color: "#f5c55a", core: "#fff9e6", width: 0.72, ms: 200, style: "long", color2: "#e39b36" },
      equip: { mode: "sheen", color: "#f5c55a", ms: 420, burst: false, pulseCount: 1 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 0.95,
        filter: { type: "lowshelf", freq: 180, gain: 3.5 },
        punch: { hz: 0.88, gain: 1.18 },
        tail: { ms: 1.24, gain: 1.15 },
      },
      reload: { rate: 0.94, accent: { kind: "dry", hz: 900, ms: 24, gain: 0.05 } },
    },
    flourish: {
      equip: { roll: 0.06, pitch: -0.03, yaw: 0, sec: 0.38 },
      reload: { id: "desert_bolt", roll: 0.05, yaw: 0.04 },
      inspect: { id: "dune_steady", yaw: 0.05, roll: 0.04 },
    },
  },

  shotgun_oak: {
    tier: 2,
    tierName: "Accent",
    vfx: {
      flash: { color: "#ffae38", core: "#fff4d4", shape: "fan", scale: 0.19, aspect: 1.4, ms: 64 },
      tracer: { color: "#ffaa2b", core: "#fff2c2", width: 1.45, ms: 135, style: "pellet", color2: "#ff7d1a" },
      equip: { mode: "sheen", color: "#d4a63a", ms: 420, burst: false, pulseCount: 1 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 0.97,
        filter: { type: "lowpass", freq: 3400, gain: 0 },
        body: { hz: 0.88, gain: 1.14 },
        punch: { gain: 1.08 },
      },
      reload: { rate: 0.92, accent: { kind: "wood", hz: 540, ms: 32, gain: 0.07 } },
    },
    flourish: {
      equip: { roll: -0.08, pitch: -0.04, yaw: 0, sec: 0.40 },
      reload: { id: "oak_pump", roll: -0.06, yaw: 0.03 },
      inspect: { id: "oak_heft", yaw: 0.05, roll: -0.06 },
    },
  },

  breacher_rust: {
    tier: 2,
    tierName: "Accent",
    vfx: {
      flash: { color: "#ff6e24", core: "#ffe6bd", shape: "ragged", scale: 0.18, aspect: 1.2, ms: 62 },
      tracer: { color: "#ff6e24", core: "#ffe2b0", width: 1.55, ms: 105, style: "heavy", color2: "#b84018" },
      equip: { mode: "sheen", color: "#e06e2b", ms: 440, burst: false, pulseCount: 1 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 0.94,
        filter: { type: "lowshelf", freq: 200, gain: 3.0 },
        punch: { hz: 0.86, gain: 1.2 },
        extra: { kind: "rattle", hz: 1600, hzEnd: 700, ms: 65, gain: 0.18, delayMs: 14 },
      },
      reload: { rate: 0.93, accent: { kind: "rattle", hz: 1350, ms: 38, gain: 0.07 } },
    },
    flourish: {
      equip: { roll: 0.10, pitch: -0.05, yaw: 0, sec: 0.42 },
      reload: { id: "scrap_snap", roll: 0.08, yaw: 0.05 },
      inspect: { id: "scrap_tilt", yaw: 0.06, roll: 0.08 },
    },
  },

  pistol_ivory: {
    tier: 3,
    tierName: "Signature",
    vfx: {
      flash: { color: "#ffe184", core: "#ffffff", shape: "round", scale: 0.12, aspect: 1.0, ms: 48 },
      tracer: { color: "#f6de94", core: "#ffffff", width: 0.75, ms: 135, style: "pale", color2: "#fff8de" },
      equip: { mode: "flash2", color: "#ffd866", ms: 620, burst: true, pulseCount: 2 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 1.03,
        filter: { type: "highshelf", freq: 2200, gain: 2.8 },
        click: { hz: 1.15, gain: 1.14 },
        extra: { kind: "bell", hz: 2800, hzEnd: 2700, ms: 60, gain: 0.12, delayMs: 0 },
      },
      reload: { rate: 1.06, accent: { kind: "tick", hz: 2600, ms: 22, gain: 0.07 } },
    },
    flourish: {
      equip: { roll: 0.16, pitch: -0.06, yaw: 0.07, sec: 0.44 },
      reload: { id: "ivory_snap", roll: 0.12, yaw: 0.1 },
      inspect: { id: "ivory_gleam", yaw: 0.12, roll: 0.12 },
    },
  },

  revolver_gilded: {
    tier: 4,
    tierName: "Apex",
    vfx: {
      flash: { color: "#ffd447", core: "#fffbe6", shape: "crescent", scale: 0.17, aspect: 1.25, ms: 66 },
      tracer: { color: "#ffd447", core: "#fff9d6", width: 1.15, ms: 170, style: "flare", color2: "#ff9d1c" },
      equip: { mode: "gilded", color: "#ffe175", ms: 760, burst: true, pulseCount: 2 },
      kill: { color: "#ffd447", ring: true, count: 8 },
    },
    sound: {
      fire: {
        rate: 0.95,
        filter: { type: "peaking", freq: 950, q: 1.1, gain: 2.8 },
        tail: { ms: 1.18, gain: 1.15 },
        extra: { kind: "gong", hz: 680, hzEnd: 620, ms: 210, gain: 0.18, delayMs: 12 },
      },
      reload: { rate: 1.04, accent: { kind: "coin", hz: 3400, ms: 48, gain: 0.08 } },
    },
    flourish: {
      equip: { roll: 0.28, pitch: -0.08, yaw: 0.1, sec: 0.58 },
      reload: { id: "gilded_spin", spin: Math.PI * 2, roll: 0.18, yaw: 0.16 },
      inspect: { id: "gilded_twirl", yaw: 0.2, roll: 0.2 },
    },
  },

  pistol2_venom: {
    tier: 3,
    tierName: "Signature",
    vfx: {
      flash: { color: "#8dff29", core: "#f0ffd4", shape: "fang", scale: 0.13, aspect: 1.35, ms: 50 },
      tracer: { color: "#8dff29", core: "#ebffcf", width: 0.76, ms: 145, style: "drip", color2: "#3ad65a" },
      equip: { mode: "ripple", color: "#9eff2b", ms: 660, burst: true, pulseCount: 2 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 1.05,
        filter: { type: "highshelf", freq: 3000, gain: 3.0 },
        extra: { kind: "hiss", hz: 4200, hzEnd: 1800, ms: 65, gain: 0.16, delayMs: 4 },
      },
      reload: { rate: 1.02, accent: { kind: "wet", hz: 1400, ms: 34, gain: 0.06 } },
    },
    flourish: {
      equip: { roll: -0.14, pitch: -0.05, yaw: -0.06, sec: 0.44 },
      reload: { id: "venom_flick", roll: -0.1, yaw: 0.09 },
      inspect: { id: "venom_fang", yaw: 0.1, roll: -0.12 },
    },
  },

  smg2_wasp: {
    tier: 2,
    tierName: "Accent",
    vfx: {
      flash: { color: "#ffd22b", core: "#fff9db", shape: "needle", scale: 0.12, aspect: 1.8, ms: 44 },
      tracer: { color: "#ffd22b", core: "#fff7cc", width: 0.72, ms: 95, style: "dart", color2: "#ff7828" },
      equip: { mode: "sheen", color: "#f0c419", ms: 400, burst: false, pulseCount: 1 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 1.06,
        filter: { type: "peaking", freq: 2400, q: 1.0, gain: 2.8 },
        crack: { hz: 1.14, gain: 1.08 },
        mech: { hz: 1.18, gain: 1.2 },
        extra: { kind: "buzz", hz: 1900, hzEnd: 1500, ms: 30, gain: 0.12, delayMs: 6 },
      },
      reload: { rate: 1.07, accent: { kind: "snap", hz: 2100, ms: 20, gain: 0.05 } },
    },
    flourish: {
      equip: { roll: 0.1, pitch: -0.03, yaw: 0.04, sec: 0.36 },
      reload: { id: "wasp_zip", roll: 0.08, yaw: 0.05 },
      inspect: { id: "wasp_sting", yaw: 0.06, roll: 0.07 },
    },
  },

  rifle2_slate: {
    tier: 4,
    tierName: "Apex",
    vfx: {
      flash: { color: "#66ccff", core: "#f0fbff", shape: "square", scale: 0.15, aspect: 1.0, ms: 54 },
      tracer: { color: "#5ec8ff", core: "#ffffff", width: 0.95, ms: 160, style: "double", color2: "#dce5ec" },
      equip: { mode: "aegisSweep", color: "#5ec8ff", ms: 720, burst: true, pulseCount: 1 },
      kill: { color: "#5ec8ff", ring: true, count: 6 },
    },
    sound: {
      fire: {
        rate: 0.96,
        filter: { type: "lowshelf", freq: 280, gain: 3.0 },
        body: { hz: 0.9, gain: 1.16 },
        mech: { hz: 0.85, gain: 1.2 },
        extra: { kind: "anvil", hz: 1450, hzEnd: 1100, ms: 52, gain: 0.15, delayMs: 10 },
      },
      reload: { rate: 0.94, accent: { kind: "slam", hz: 760, ms: 42, gain: 0.08 } },
    },
    flourish: {
      equip: { roll: -0.14, pitch: -0.05, yaw: 0.08, sec: 0.54 },
      reload: { id: "aegis_lock", roll: -0.12, yaw: 0.12 },
      inspect: { id: "aegis_open", yaw: 0.16, roll: -0.12, slidePlate: 0.045 },
    },
  },

  lmg_iron: {
    tier: 3,
    tierName: "Signature",
    vfx: {
      flash: { color: "#ff661a", core: "#ffeacc", shape: "blast", scale: 0.19, aspect: 1.15, ms: 60 },
      tracer: { color: "#ff661a", core: "#ffe6bd", width: 1.4, ms: 120, style: "thick", color2: "#ffa833" },
      equip: { mode: "heatUp", color: "#ff5e14", ms: 780, burst: true, pulseCount: 1 },
      kill: null,
    },
    sound: {
      fire: {
        rate: 0.94,
        filter: { type: "lowshelf", freq: 170, gain: 3.6 },
        punch: { hz: 0.86, gain: 1.22 },
        extra: { kind: "clank", hz: 1100, hzEnd: 820, ms: 58, gain: 0.15, delayMs: 16 },
      },
      reload: { rate: 0.92, accent: { kind: "belt", hz: 1320, ms: 36, gain: 0.08 } },
    },
    flourish: {
      equip: { roll: 0.16, pitch: -0.06, yaw: -0.05, sec: 0.52 },
      reload: { id: "forge_belt", roll: 0.12, yaw: -0.08 },
      inspect: { id: "forge_heat", yaw: 0.1, roll: 0.1 },
    },
  },
});

export function resolveSkinSpec(skin) {
  if (!skin) return null;
  const fallback = SKIN_V4_SPECS[skin.id];
  if (!fallback) return skin;
  return {
    ...fallback,
    ...skin,
    vfx: { ...fallback.vfx, ...(skin.vfx ?? {}) },
    sound: {
      fire: { ...(fallback.sound?.fire ?? {}), ...(skin.sound?.fire ?? {}) },
      reload: { ...(fallback.sound?.reload ?? {}), ...(skin.sound?.reload ?? {}) },
    },
    flourish: { ...fallback.flourish, ...(skin.flourish ?? {}) },
  };
}

let activeSkin = null;
let activeSpec = null;
let activeWeaponId = null;

export function setActiveSkin(skin, weaponId = null) {
  activeSkin = skin ?? null;
  activeSpec = resolveSkinSpec(activeSkin);
  activeWeaponId = weaponId ?? null;
  setKillBurstSkinSpec(activeSpec?.vfx?.kill ?? null);
}

export function getActiveSkin() {
  return activeSkin;
}

export function getActiveSkinSpec() {
  return activeSpec;
}

export function getActiveWeaponId() {
  return activeWeaponId;
}

export function getActiveTracerSpec() {
  return activeSpec?.vfx?.tracer ?? null;
}

export function getActiveKillSpec() {
  return activeSpec?.vfx?.kill ?? null;
}

export function getActiveSoundSpec(weapon = null) {
  if (weapon?.skin && weapon.skin.id === activeSkin?.id) {
    return resolveSkinSpec(weapon.skin)?.sound ?? activeSpec?.sound ?? null;
  }
  if (weapon && activeWeaponId && weapon.id !== activeWeaponId) return null;
  return activeSpec?.sound ?? null;
}

export function getActiveFlourishSpec(weapon = null) {
  if (weapon?.skin && weapon.skin.id === activeSkin?.id) {
    return resolveSkinSpec(weapon.skin)?.flourish ?? activeSpec?.flourish ?? null;
  }
  return activeSpec?.flourish ?? null;
}

// Viewmodel-space procedural VFX controller (muzzle flash, equip sweep/burst, emissive heat).
export class SkinViewmodelFx {
  constructor() {
    this.flashes = [];
    this.sparks = [];
    this.emissives = [];
    this.equipElapsed = 0;
    this.equipDuration = 0;
    this.equipSpec = null;
    this.fireGlow = 0;
    this.elapsed = 0;
    this.lastSkinId = null;
    this.equipTriggerCount = 0;
    this.flashTriggerCount = 0;
  }

  _clearTransients() {
    for (const f of this.flashes) {
      f.group.parent?.remove(f.group);
      f.sprites.forEach((s) => s.material.dispose());
    }
    this.flashes.length = 0;
    for (const s of this.sparks) {
      s.sprite.parent?.remove(s.sprite);
      s.sprite.material.dispose();
    }
    this.sparks.length = 0;
  }

  onEquip(holder, rootMesh, muzzleLocal, skin) {
    this._clearTransients();
    this.emissives.length = 0;
    this.equipSpec = null;
    this.equipElapsed = 0;
    this.equipDuration = 0;
    this.fireGlow = 0;

    const spec = resolveSkinSpec(skin);
    this.lastSkinId = spec?.id ?? null;
    if (!spec || !rootMesh) return;

    rootMesh.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m?.emissive && m.emissive.getHex() !== 0) {
          const box = new THREE.Box3().setFromObject(o);
          const center = box.getCenter(new THREE.Vector3());
          this.emissives.push({
            material: m,
            base: m.emissiveIntensity || 1.5,
            y: center.y,
            z: center.z,
          });
        }
      }
    });

    const equip = spec.vfx?.equip;
    if (!equip) return;
    this.equipSpec = equip;
    this.equipDuration = (equip.ms ?? 600) / 1000;
    this.equipElapsed = 0;
    this.equipTriggerCount++;

    if (equip.burst && holder && muzzleLocal) {
      const count = 9;
      for (let i = 0; i < count; i++) {
        const sprite = makeEffectSprite("dot", equip.color ?? "#ffffff", 0.95);
        sprite.position.copy(muzzleLocal);
        const s = 0.018 + Math.random() * 0.016;
        sprite.scale.setScalar(s);
        holder.add(sprite);
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 0.35 + Math.random() * 0.55;
        this.sparks.push({
          sprite,
          vel: new THREE.Vector3(Math.cos(angle) * speed * 0.55, Math.sin(angle) * speed * 0.55 + 0.12, -0.45 - Math.random() * 0.4),
          age: 0,
          life: 0.34 + Math.random() * 0.12,
          startScale: s,
        });
      }
    }
  }

  onFire(holder, muzzleLocal, skin) {
    const spec = resolveSkinSpec(skin);
    const flash = spec?.vfx?.flash;
    if (!flash || !holder || !muzzleLocal) return;

    this.flashTriggerCount++;
    this.fireGlow = 1;

    const group = new THREE.Group();
    group.position.copy(muzzleLocal);
    const outer = makeEffectSprite(flash.shape, flash.color, 0.95);
    const baseScale = flash.scale ?? 0.14;
    const aspect = flash.aspect ?? 1.0;
    outer.scale.set(baseScale * aspect, baseScale, 1);
    outer.material.rotation = (Math.random() - 0.5) * 0.5;

    const core = makeEffectSprite("dot", flash.core ?? "#ffffff", 1.0);
    core.scale.setScalar(baseScale * 0.55);

    group.add(outer, core);
    holder.add(group);
    this.flashes.push({
      group,
      sprites: [outer, core],
      age: 0,
      life: (flash.ms ?? 55) / 1000,
      baseScale,
      aspect,
    });
  }

  update(dt) {
    this.elapsed += dt;
    this.fireGlow = Math.max(0, this.fireGlow - dt * 8);

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += dt;
      if (f.age >= f.life) {
        f.group.parent?.remove(f.group);
        f.sprites.forEach((s) => s.material.dispose());
        this.flashes.splice(i, 1);
        continue;
      }
      const t = f.age / f.life;
      const pop = 1 + t * 0.35;
      const fade = (1 - t) * (1 - t);
      f.sprites[0].scale.set(f.baseScale * f.aspect * pop, f.baseScale * pop, 1);
      f.sprites[0].material.opacity = 0.95 * fade;
      f.sprites[1].scale.setScalar(f.baseScale * 0.55 * (1 - t * 0.4));
      f.sprites[1].material.opacity = fade;
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        s.sprite.parent?.remove(s.sprite);
        s.sprite.material.dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      const t = s.age / s.life;
      s.sprite.position.addScaledVector(s.vel, dt);
      s.vel.multiplyScalar(1 - Math.min(1, dt * 3));
      s.sprite.scale.setScalar(s.startScale * (1 - t * 0.65));
      s.sprite.material.opacity = (1 - t) * (1 - t);
    }

    // Advance the equip timer even for skins without emissive parts (review S-3).
    const equipRunning = Boolean(this.equipSpec && this.equipElapsed < this.equipDuration);
    if (equipRunning) this.equipElapsed += dt;

    if (this.emissives.length > 0) {
      let mult = 1 + 0.14 * Math.sin(this.elapsed * 3.2) + this.fireGlow * 0.65;
      let equipWave = null;
      if (equipRunning) {
        const p = Math.min(1, this.equipElapsed / Math.max(1e-4, this.equipDuration));
        const mode = this.equipSpec.mode;
        if (mode === "pulse3" || mode === "flash2") {
          const n = this.equipSpec.pulseCount ?? 2;
          const wave = Math.sin(p * n * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
          mult = 0.35 + 1.55 * wave;
        } else if (mode === "heatUp") {
          mult = 0.25 + 1.65 * Math.sin(p * Math.PI * 0.85);
        } else {
          equipWave = { mode, p };
        }
      }
      for (const e of this.emissives) {
        let localMult = mult;
        if (equipWave) {
          const coord = equipWave.mode === "bottomUp" ? (e.y + 0.2) * 2.5 : (0.5 - e.z);
          const dist = Math.abs(coord - equipWave.p);
          const band = Math.max(0, 1 - dist * 2.4);
          localMult = 0.4 + 1.7 * band + (1 - equipWave.p) * 0.3;
        }
        e.material.emissiveIntensity = e.base * localMult;
      }
    }
  }

  getDebugState() {
    return {
      skinId: this.lastSkinId,
      activeFlashes: this.flashes.length,
      activeSparks: this.sparks.length,
      emissiveCount: this.emissives.length,
      equipActive: Boolean(this.equipSpec && this.equipElapsed < this.equipDuration),
      equipTriggerCount: this.equipTriggerCount,
      flashTriggerCount: this.flashTriggerCount,
    };
  }
}
