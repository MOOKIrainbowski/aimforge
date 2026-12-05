import { getAudioContext, getReverbBus, getUiBus, isSoundEnabled, scheduleNoise, scheduleTone, vary } from "./engine.js";
import { getActiveSoundSpec } from "../skinFx.js";

const AUDIO_DIR = "../../vendor/audio/";
const FILES = Object.freeze({
  guns: Object.freeze({
    pistol: ["guns/pistol_1.ogg", "guns/pistol_2.ogg", "guns/pistol_3.ogg"],
    pistol2: ["guns/pistol2_1.ogg", "guns/pistol2_2.ogg", "guns/pistol2_3.ogg"],
    revolver: ["guns/revolver_1.ogg", "guns/revolver_2.ogg", "guns/revolver_3.ogg"],
    smg: ["guns/smg_1.ogg", "guns/smg_2.ogg", "guns/smg_3.ogg"],
    smg2: ["guns/smg2_1.ogg", "guns/smg2_2.ogg", "guns/smg2_3.ogg"],
    rifle: ["guns/rifle_1.ogg", "guns/rifle_2.ogg", "guns/rifle_3.ogg"],
    carbine: ["guns/carbine_1.ogg", "guns/carbine_2.ogg", "guns/carbine_3.ogg"],
    rifle2: ["guns/rifle2_1.ogg", "guns/rifle2_2.ogg", "guns/rifle2_3.ogg"],
    sniper: ["guns/sniper_1.ogg", "guns/sniper_2.ogg", "guns/sniper_3.ogg"],
    shotgun: ["guns/shotgun_1.ogg", "guns/shotgun_2.ogg", "guns/shotgun_3.ogg"],
    breacher: ["guns/breacher_1.ogg", "guns/breacher_2.ogg", "guns/breacher_3.ogg"],
    lmg: ["guns/lmg_1.ogg", "guns/lmg_2.ogg", "guns/lmg_3.ogg"],
  }),
  foley: Object.freeze({
    magOut: "foley/mag_out.ogg",
    magIn: "foley/mag_in.ogg",
    shell: "foley/shell.ogg",
    cycle: "foley/cycle.ogg",
    belt: "foley/belt.ogg",
    dry: "foley/dry.ogg",
  }),
  ui: Object.freeze({
    click: "ui/click.ogg",
    confirm: "ui/confirm.ogg",
    back: "ui/back.ogg",
    complete: "ui/complete.ogg",
    expire: "ui/expire.ogg",
    hit: "ui/hit.ogg",
    headshot: "ui/headshot.ogg",
  }),
  music: "music/menu.ogg",
});

const SINGLE_SHOT_MS = Object.freeze({ smg: 80 });
const FADE_MS = 15;

export const GUN_SAMPLES = FILES.guns;
export const FOLEY_SAMPLES = FILES.foley;
export const UI_SAMPLES = FILES.ui;
export const MUSIC_SAMPLE = FILES.music;

const buffers = new Map();
const onsets = new Map();
const pending = new Map();
const errors = new Map();
const playCounts = new Map();
const roundRobin = new Map();
let skinReloadAccentCount = 0;

function urlFor(path) {
  return new URL(AUDIO_DIR + path, import.meta.url).href;
}

export function loadSample(path) {
  const url = urlFor(path);
  if (buffers.has(url)) return Promise.resolve(buffers.get(url));
  if (pending.has(url)) return pending.get(url);
  const task = (async () => {
    try {
      const ctx = getAudioContext();
      if (!ctx) throw new Error("no WebAudio context");
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = await response.arrayBuffer();
      const buffer = await ctx.decodeAudioData(bytes);
      buffers.set(url, buffer);
      onsets.set(url, findOnset(buffer));
      errors.delete(url);
      return buffer;
    } catch (err) {
      buffers.set(url, null);
      errors.set(url, String(err?.message ?? err));
      return null;
    } finally {
      pending.delete(url);
    }
  })();
  pending.set(url, task);
  return task;
}

function findOnset(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  let peak = 0;
  for (const data of channels) for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const threshold = peak * 0.1;
  for (let i = 0; i < buffer.length; i++) {
    if (channels.some((data) => Math.abs(data[i]) > threshold)) return Math.max(0, i / buffer.sampleRate - 0.001);
  }
  return 0;
}

export function getSampleOnset(path) {
  return onsets.get(urlFor(path)) ?? 0;
}

export function preloadAudio(paths) {
  return Promise.all(paths.map((path) => loadSample(path)));
}

export function peekSample(path) {
  return buffers.get(urlFor(path)) ?? null;
}

export function isSampleFailed(path) {
  return errors.has(urlFor(path));
}

function triggerSkinReloadAccent(ctx, path, when, send) {
  if (!isSoundEnabled() || !path.startsWith("foley/") || path === FILES.foley.dry) return 1;
  const reloadSpec = getActiveSoundSpec()?.reload;
  if (!reloadSpec) return 1;
  const at = when ?? ctx.currentTime;
  const accent = reloadSpec.accent;
  if (accent) {
    skinReloadAccentCount++;
    if (accent.kind === "chime" || accent.kind === "synth" || accent.kind === "tick" || accent.kind === "coin") {
      scheduleTone(ctx, at, accent.hz * vary(0.03), accent.ms, accent.gain, {
        type: accent.kind === "coin" ? "sine" : "triangle",
        send,
      });
    } else {
      scheduleNoise(ctx, at, accent.ms, accent.gain, {
        type: "bandpass",
        freq: accent.hz * vary(0.05),
        q: 2.6,
        send,
      });
    }
  }
  return reloadSpec.rate ?? 1;
}

export function playSample(path, options = {}) {
  const ctx = getAudioContext();
  if (!ctx) return false;
  const rateScale = triggerSkinReloadAccent(ctx, path, options.when, options.send ?? 0);
  const buffer = peekSample(path);
  if (!buffer) {
    if (!pending.has(urlFor(path))) loadSample(path);
    return false;
  }
  const {
    dest = null, gain = 1, rate = 1, send = 0, when = null, offset = 0, duration = null, trimSilence = false,
  } = options;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = Math.max(0.25, rate * rateScale);
  const level = ctx.createGain();
  level.gain.value = gain;
  source.connect(level);
  level.connect(dest ?? getUiBus());
  if (send > 0) {
    const verb = getReverbBus();
    if (verb) {
      const tap = ctx.createGain();
      tap.gain.value = send;
      level.connect(tap).connect(verb);
    }
  }
  const start = when ?? ctx.currentTime;
  const from = offset + (trimSilence ? getSampleOnset(path) : 0);
  if (duration != null) {
    const end = start + duration / source.playbackRate.value;
    const fade = Math.min(FADE_MS / 1000, (end - start) / 2);
    level.gain.setValueAtTime(gain, end - fade);
    level.gain.linearRampToValueAtTime(0, end);
    source.start(start, from, duration);
  } else source.start(start, from);
  playCounts.set(path, (playCounts.get(path) ?? 0) + 1);
  return true;
}

export function playWeaponSample(weapon, options = {}) {
  const id = weapon?.id ?? weapon?.class ?? "rifle";
  const paths = GUN_SAMPLES[id] ?? GUN_SAMPLES.rifle;
  const index = roundRobin.get(id) ?? 0;
  roundRobin.set(id, index + 1);
  const path = paths[index % paths.length];
  const spread = weapon?.class === "lmg" || weapon?.class === "shotgun" ? 0.055 : 0.035;
  const single = SINGLE_SHOT_MS[id];
  return playSample(path, {
    ...options,
    rate: vary(spread) * (options.rate ?? 1),
    trimSilence: true,
    duration: single ? single / 1000 : options.duration ?? null,
  });
}

export function getPlayCount(path) {
  return playCounts.get(path) ?? 0;
}

export function getRoundRobinIndex(weaponId) {
  return roundRobin.get(weaponId) ?? 0;
}

export function getSkinReloadAccentCount() {
  return skinReloadAccentCount;
}

export function getAudioAssetStatus() {
  const paths = [
    ...Object.values(GUN_SAMPLES).flat(),
    ...Object.values(FOLEY_SAMPLES),
    ...Object.values(UI_SAMPLES),
    MUSIC_SAMPLE,
  ];
  return {
    total: paths.length,
    loaded: paths.filter((p) => Boolean(peekSample(p))).length,
    failed: [...errors.entries()].map(([url, message]) => ({ url, message })),
    gunWeapons: Object.keys(GUN_SAMPLES).length,
  };
}
