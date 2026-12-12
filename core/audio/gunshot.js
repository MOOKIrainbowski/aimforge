import { getAudioContext, getMasterBus, getReverbBus, isSoundEnabled, saturationCurve, scheduleNoise, scheduleTone, vary } from "./engine.js";
import { playWeaponSample } from "./samples.js";
import { getActiveSoundSpec, resolveSkinSpec } from "../skinFx.js";

const busCache = new Map();
let lastSkinFireId = null;

// Recorded lmg_*.ogg files are 10-round full-auto strings (~110 ms apart)
// and pistol_1/2.ogg carry a second bang at ~950 ms; slice each to one round
// from its onset so one bullet never plays multiple gunshots (T28; smg is
// already sliced in samples.js).
const SINGLE_SHOT_SEC = Object.freeze({
  lmg: 0.085,
  pistol: 0.4,
});

function getWeaponBus(ctx, weapon, sound, fireSpec) {
  const filterSpec = fireSpec?.filter ?? null;
  const key = `${weapon.id}:${filterSpec ? `${filterSpec.type}_${filterSpec.freq}_${filterSpec.gain ?? 0}` : "base"}`;
  const cached = busCache.get(key);
  if (cached && cached.ctx === ctx) return cached.input;

  const input = ctx.createGain();
  input.gain.value = 1 + sound.drive * 2.2;

  const shaper = ctx.createWaveShaper();
  shaper.curve = saturationCurve(sound.drive);
  shaper.oversample = "2x";

  const trim = ctx.createGain();
  trim.gain.value = sound.gain / (1 + sound.drive * 1.5);

  if (filterSpec) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterSpec.type;
    filter.frequency.value = filterSpec.freq;
    if (filterSpec.q != null) filter.Q.value = filterSpec.q;
    if (filterSpec.gain != null) filter.gain.value = filterSpec.gain;
    input.connect(shaper).connect(filter).connect(trim).connect(getMasterBus());
  } else {
    input.connect(shaper).connect(trim).connect(getMasterBus());
  }
  busCache.set(key, { ctx, input });
  return input;
}

const FALLBACK = {
  gain: 0.9,
  drive: 0.35,
  reverb: 0.5,
  click: { hz: 5000, ms: 9, gain: 0.45 },
  crack: { hz: 2000, hzEnd: 600, ms: 50, gain: 0.9, q: 0.8 },
  body: { hz: 700, hzEnd: 180, ms: 120, gain: 0.9 },
  punch: { hz: 110, hzEnd: 42, ms: 170, gain: 0.85 },
  tail: { hz: 1100, hzEnd: 200, ms: 460, gain: 0.35 },
  mech: null,
};

function scaleLayer(layer, mod) {
  if (!layer || !mod) return layer;
  return {
    ...layer,
    hz: layer.hz * (mod.hz ?? 1),
    ...(layer.hzEnd != null ? { hzEnd: layer.hzEnd * (mod.hz ?? 1) } : {}),
    ms: layer.ms * (mod.ms ?? 1),
    gain: layer.gain * (mod.gain ?? 1),
  };
}

function playExtraLayer(ctx, now, extra, bus, send, p, level) {
  if (!extra) return;
  const gain = extra.gain * level;
  if (extra.kind === "glass" || extra.kind === "blip" || extra.kind === "bell" || extra.kind === "gong" || extra.kind === "anvil") {
    scheduleTone(ctx, now, extra.hz * p, extra.ms, gain, {
      freqEnd: extra.hzEnd ? extra.hzEnd * p : null,
      type: extra.kind === "blip" ? "triangle" : "sine",
      dest: bus,
      attack: 0.002,
      send,
    });
    if (extra.kind === "glass" || extra.kind === "anvil") {
      scheduleNoise(ctx, now, extra.ms * 0.6, gain * 0.65, {
        type: "bandpass",
        freq: extra.hz * p,
        q: 2.2,
        dest: bus,
        send,
      });
    }
  } else {
    scheduleNoise(ctx, now, extra.ms, gain, {
      type: extra.kind === "hiss" ? "highpass" : "bandpass",
      freq: extra.hz * p,
      freqEnd: extra.hzEnd ? extra.hzEnd * p : null,
      q: extra.kind === "crackle" ? 1.4 : 2.0,
      dest: bus,
      send,
    });
  }
}

export function playGunshot(weapon) {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const fireSpec = getActiveSoundSpec(weapon)?.fire ?? null;
  lastSkinFireId = fireSpec ? weapon?.skin?.id ?? "skin" : null;

  const base = { ...FALLBACK, ...(weapon?.sound ?? {}) };
  const s = fireSpec ? {
    ...base,
    click: scaleLayer(base.click, fireSpec.click),
    crack: scaleLayer(base.crack, fireSpec.crack),
    body: scaleLayer(base.body, fireSpec.body),
    punch: scaleLayer(base.punch, fireSpec.punch),
    tail: scaleLayer(base.tail, fireSpec.tail),
    mech: scaleLayer(base.mech, fireSpec.mech),
  } : base;

  const bus = getWeaponBus(ctx, weapon ?? { id: "_fallback" }, s, fireSpec);
  const verb = getReverbBus();
  const now = ctx.currentTime;
  const p = vary(0.045);
  const level = vary(0.07);

  // Recorded shot first: one sample source routed through the weapon bus (with
  // any skin filter/rate) and into the shared reverb bus so tails overlap
  // without layering synth bursts or extra onsets on top of the recording.
  if (playWeaponSample(weapon, {
    dest: bus,
    gain: s.gain * level * 0.9,
    send: verb ? s.reverb * 0.45 : 0,
    rate: fireSpec?.rate ?? 1,
    duration: SINGLE_SHOT_SEC[weapon?.id] ?? null,
  })) {
    return;
  }

  // Synth fallback (before clips decode or on decode failure): schedule every
  // layer at `now` so each shot produces exactly one onset on the audio graph.
  if (s.click) {
    scheduleNoise(ctx, now, s.click.ms, s.click.gain * level, {
      type: "highpass",
      freq: s.click.hz * p,
      q: 0.5,
      dest: bus,
      attack: 0.0004,
    });
  }

  if (s.crack) {
    scheduleNoise(ctx, now, s.crack.ms * vary(0.08), s.crack.gain * level, {
      type: "bandpass",
      freq: s.crack.hz * p,
      freqEnd: s.crack.hzEnd,
      q: s.crack.q ?? 0.8,
      dest: bus,
      send: verb ? s.reverb * 0.35 : 0,
    });
  }

  if (s.body) {
    scheduleNoise(ctx, now, s.body.ms * vary(0.08), s.body.gain * level, {
      type: "lowpass",
      freq: s.body.hz * p,
      freqEnd: s.body.hzEnd,
      q: 1.1,
      dest: bus,
      send: verb ? s.reverb * 0.5 : 0,
    });
  }

  if (s.punch) {
    scheduleTone(ctx, now, s.punch.hz * p, s.punch.ms * vary(0.06), s.punch.gain * level, {
      freqEnd: s.punch.hzEnd,
      type: "sine",
      dest: bus,
      attack: 0.002,
      send: verb ? s.reverb * 0.3 : 0,
    });
  }

  if (s.tail) {
    scheduleNoise(ctx, now, s.tail.ms * vary(0.12), s.tail.gain * level, {
      type: "lowpass",
      freq: s.tail.hz * p,
      freqEnd: s.tail.hzEnd,
      q: 0.4,
      dest: bus,
      attack: 0.018,
      send: verb ? s.reverb : 0,
    });
  }

  if (s.mech) {
    scheduleNoise(ctx, now, s.mech.ms, s.mech.gain * level, {
      type: "bandpass",
      freq: s.mech.hz * vary(0.12),
      q: 2.6,
      dest: bus,
    });
  }

  if (fireSpec?.extra) playExtraLayer(ctx, now, fireSpec.extra, bus, verb ? s.reverb * 0.4 : 0, p, level);
}

// Signature equip audio shimmer for T3/T4 skins (gated on user activation by caller).
export function playEquipSound(skin) {
  if (!isSoundEnabled() || !skin) return;
  const spec = resolveSkinSpec(skin);
  if (!spec || (spec.tier ?? 2) < 3) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const accent = spec.sound?.reload?.accent;
  const send = getReverbBus() ? 0.25 : 0;
  if (accent) {
    scheduleTone(ctx, now + 0.04, accent.hz, Math.max(40, accent.ms * 1.4), 0.06, {
      freqEnd: accent.hz * 1.25,
      type: "triangle",
      send,
    });
  }
  if (spec.vfx?.equip?.pulseCount > 1) {
    scheduleTone(ctx, now + 0.16, (accent?.hz ?? 1400) * 1.25, 65, 0.05, { type: "sine", send });
  }
}

export function getLastSkinFireId() {
  return lastSkinFireId;
}

export function resetGunshotBuses() {
  busCache.clear();
}
