import { getAudioContext, getReverbBus, isSoundEnabled, scheduleNoise, scheduleTone, setSoundEnabled, vary } from "../audio/engine.js";
import { playGunshot } from "../audio/gunshot.js";
import { FOLEY_SAMPLES, UI_SAMPLES, playSample } from "../audio/samples.js";
import { initMenuMusic } from "../audio/music.js";

// Shot and UI feedback: a brief crosshair flash plus synthesized audio. The
// WebAudio graph, its primitives and the gunshot synthesizer itself live in
// core/audio/ — this module is the UI-facing surface: what a kill, a miss, a
// reload or a button press sounds like.
//
// Muted independently via rangeConfig.soundEnabled; the crosshair flash
// always plays since it costs nothing and reads as instant confirmation the
// click registered.
export { setSoundEnabled };

function ui(fn) {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  fn(ctx, ctx.currentTime);
}

// Every UI/foley cue tries its recorded clip first. The synth voice passed to
// sampleOr() is the fallback while the clip loads (or if it fails to decode),
// so an interaction never produces silence just because a fetch is in flight.
function sampled(path, gain, options = {}) {
  if (!isSoundEnabled()) return false;
  return playSample(path, { gain, rate: vary(0.03), ...options });
}

function sampleOr(path, gain, options, synth) {
  if (sampled(path, gain, options)) return true;
  ui(synth);
  return false;
}

function beep(freq, durationMs, peakGain, type = "sine") {
  ui((ctx, now) => scheduleTone(ctx, now, freq, durationMs, peakGain, { type }));
}

function sweep(freqStart, freqEnd, durationMs, peakGain, type = "sine") {
  ui((ctx, now) => scheduleTone(ctx, now, freqStart, durationMs, peakGain, { freqEnd, type }));
}

function chime(notes, stepMs, durationMs, peakGain, type = "sine") {
  ui((ctx, now) => {
    notes.forEach((freq, i) => {
      scheduleTone(ctx, now + (i * stepMs) / 1000, freq, durationMs, peakGain, { type });
    });
  });
}

// Fires on every trigger pull, voiced from the weapon's own `sound` block.
export function playShotSound(weapon) {
  playGunshot(weapon);
}

// Four distinct kill sounds, advanced in rotation so consecutive kills never
// repeat, each detuned per play. `streak` lifts the pitch a little as a
// streak builds, so a run of kills climbs instead of flatlining.
const KILL_VARIANTS = [
  // Bright two-note confirm.
  (ctx, now, p, g) => {
    scheduleTone(ctx, now, 880 * p, 60, g, { type: "triangle" });
    scheduleTone(ctx, now + 0.045, 1320 * p, 90, g * 0.8, { type: "triangle" });
  },
  // Glassy shatter: a short noise tick under a fast upward chirp.
  (ctx, now, p, g) => {
    scheduleNoise(ctx, now, 55, g * 0.5, { type: "highpass", freq: 2600 * p, q: 0.6 });
    scheduleTone(ctx, now, 640 * p, 110, g, { freqEnd: 1560 * p });
  },
  // Hollow "thock" — low body with a quick click on top.
  (ctx, now, p, g) => {
    scheduleTone(ctx, now, 420 * p, 95, g, { freqEnd: 210 * p });
    scheduleNoise(ctx, now, 30, g * 0.45, { type: "bandpass", freq: 1900 * p, q: 1.4 });
  },
  // Metallic ping with a short overtone.
  (ctx, now, p, g) => {
    scheduleTone(ctx, now, 1180 * p, 130, g * 0.9, { type: "square" });
    scheduleTone(ctx, now + 0.02, 1770 * p, 70, g * 0.35);
  },
];
let killVariantIndex = 0;

export function playKillSound(streak = 0) {
  const variant = KILL_VARIANTS[killVariantIndex % KILL_VARIANTS.length];
  killVariantIndex++;
  // Capped so a long streak brightens the tone without turning it shrill.
  const streakLift = 1 + Math.min(streak, 12) * 0.018;
  sampleOr(
    UI_SAMPLES.hit,
    0.2 * vary(0.1),
    { rate: streakLift * vary(0.04), send: getReverbBus() ? 0.25 : 0 },
    (ctx, now) => variant(ctx, now, streakLift * vary(0.02), 0.17 * vary(0.1))
  );
}

// A headshot replaces the rotating kill sound rather than layering over it:
// two sounds at once would just read as a louder kill. This one is a single
// fixed voice on purpose — it has to be recognisable the first time, which
// is the opposite of the variation the ordinary kill sounds want.
export function playHeadshotSound(streak = 0) {
  const p = (1 + Math.min(streak, 12) * 0.018) * vary(0.015);
  sampleOr(
    UI_SAMPLES.headshot,
    0.28,
    { rate: p, send: getReverbBus() ? 0.3 : 0 },
    (ctx, now) => {
      // A bright metallic ring over a hard tick: the tick places it as an
      // impact, the ring is what carries over a burst of fire.
      scheduleNoise(ctx, now, 26, 0.13, { type: "bandpass", freq: 3200 * p, q: 2.2 });
      scheduleTone(ctx, now, 1480 * p, 70, 0.16, { type: "square" });
      scheduleTone(ctx, now + 0.035, 2220 * p, 200, 0.1, { type: "triangle" });
      scheduleTone(ctx, now + 0.035, 2960 * p, 160, 0.045, { type: "sine" });
    }
  );
}

export function playMissSound() {
  // A dull thud into the wall rather than a tone, so a miss doesn't compete
  // with the kill sounds for attention. Sent lightly into the room so it
  // lands in the same space the gunshot did.
  ui((ctx, now) => {
    scheduleNoise(ctx, now, 85 * vary(0.15), 0.09, {
      type: "lowpass",
      freq: 700 * vary(0.15),
      freqEnd: 180,
      send: getReverbBus() ? 0.35 : 0,
    });
  });
}

// A target's exposure window ran out unhit (currently only Reaction mode —
// Gridshot/Switching targets only ever leave play via a hit).
export function playTargetExpireSound() {
  sampleOr(UI_SAMPLES.expire, 0.11, {}, () => sweep(500 * vary(0.04), 280, 110, 0.09));
}

// The manual action between shots on a bolt/pump weapon: the mechanism
// unlocking and travelling back, then slamming home. Two clacks with real
// space between them, because that wait is the mechanic.
export function playCycleSound() {
  const send = getReverbBus() ? 0.35 : 0;
  sampleOr(FOLEY_SAMPLES.cycle, 0.17, { send }, (ctx, now) => {
    const verb = getReverbBus() ? 0.4 : 0;
    scheduleNoise(ctx, now, 26, 0.1, { type: "bandpass", freq: 1900 * vary(0.1), q: 3.2, send: verb });
    scheduleNoise(ctx, now + 0.045, 40, 0.07, { type: "bandpass", freq: 1150 * vary(0.1), q: 2.4, send: verb });
    scheduleNoise(ctx, now + 0.115, 55, 0.12, { type: "bandpass", freq: 780 * vary(0.08), q: 1.8, send: verb });
    scheduleTone(ctx, now + 0.115, 190, 70, 0.06, { freqEnd: 90 });
  });
}

// One reload foley event: its recorded clip and the synthesized twin for the
// frames before the clip decodes.
const RELOAD_CUES = {
  magOut: [FOLEY_SAMPLES.magOut, 0.17, true, (ctx, at, send) => scheduleNoise(ctx, at, 30, 0.08, { type: "bandpass", freq: 1450, q: 2.6, send })],
  shell: [FOLEY_SAMPLES.shell, 0.12, false, (ctx, at, send) => scheduleNoise(ctx, at, 70, 0.05, { type: "lowpass", freq: 620, freqEnd: 180, send })],
  magIn: [FOLEY_SAMPLES.magIn, 0.2, true, (ctx, at, send) => {
    scheduleNoise(ctx, at, 45, 0.11, { type: "bandpass", freq: 900, q: 2.0, send });
    scheduleTone(ctx, at, 160, 60, 0.06, { freqEnd: 80 });
  }],
  belt: [FOLEY_SAMPLES.belt, 0.1, false, (ctx, at, send) => scheduleNoise(ctx, at, 35, 0.1, { type: "bandpass", freq: 1750, q: 3.0, send })],
  cycle: [FOLEY_SAMPLES.cycle, 0.17, true, (ctx, at, send) => scheduleNoise(ctx, at, 40, 0.1, { type: "bandpass", freq: 1500, q: 2.4, send })],
};
const DEFAULT_RELOAD_CUES = [[0.05, "magOut"], [0.28, "shell"], [0.62, "magIn"], [0.88, "belt"]];

// A reload's foley, spread across its real duration. `cues` ([t 0..1, name])
// come from the weapon's choreography (core/reloadAnim.js, T10), so each sound
// lands on the frame where the hand does that thing.
export function playReloadSound(durationMs, cues = DEFAULT_RELOAD_CUES) {
  const d = durationMs / 1000;
  const send = getReverbBus() ? 0.35 : 0;
  const at = isSoundEnabled() ? getAudioContext()?.currentTime ?? 0 : 0;
  for (const [t, name] of cues) {
    const cue = RELOAD_CUES[name];
    if (!cue) continue;
    const [sample, gain, reverb, synth] = cue;
    sampleOr(sample, gain, { when: at + d * t, ...(reverb ? { send } : {}) }, (ctx, now) => synth(ctx, now + d * t, send));
  }
}

// Trigger pulled with an empty magazine.
export function playDryFireSound() {
  sampleOr(FOLEY_SAMPLES.dry, 0.13, {}, (ctx, now) => {
    scheduleNoise(ctx, now, 22, 0.09, { type: "bandpass", freq: 2400 * vary(0.08), q: 3.4 });
  });
}

// A drill finished and the summary screen is about to show.
export function playCompletionSound() {
  sampleOr(UI_SAMPLES.complete, 0.2, {}, () => chime([660, 880, 1320], 90, 130, 0.14, "triangle"));
}

// Leaving a session/screen back to the home menu.
export function playMenuSound() {
  sampleOr(UI_SAMPLES.back, 0.14, {}, () => sweep(380, 160, 160, 0.09));
}

// Generic light tick for button presses in general — see
// initGlobalClickSounds() below. A softer two-note confirm every third press
// keeps a settings-heavy session from sounding like one repeated click.
let clickVariantIndex = 0;
export function playClickSound() {
  const path = clickVariantIndex++ % 3 === 0 ? UI_SAMPLES.confirm : UI_SAMPLES.click;
  sampleOr(path, 0.12, {}, () => beep(500 * vary(0.03), 35, 0.06));
}

// One delegated listener covers every button on the page instead of wiring
// each ui/*.js module individually. Buttons that also trigger a more
// specific sound (e.g. Quit to Menu also firing playMenuSound()) just layer
// the light click under it — a common, deliberate pattern for UI feedback.
export function initGlobalClickSounds(root = document) {
  // Called from main.js at boot, which makes this the one wiring point the
  // menu bed and its settings toggle can hang off without touching main.js.
  initMenuMusic();
  root.addEventListener("click", (e) => {
    if (e.target.closest("button")) playClickSound();
  });
}

export function flashCrosshair(el, hit) {
  el.classList.remove("crosshair-flash-hit", "crosshair-flash-miss");
  // Force a reflow so re-adding the same class restarts the animation on
  // back-to-back shots instead of being a no-op.
  void el.offsetWidth;
  el.classList.add(hit ? "crosshair-flash-hit" : "crosshair-flash-miss");
}

// A more pronounced "confirmed kill" marker layered on top of the subtle
// flashCrosshair() glow — the classic FPS X hit-marker, not tied to sound
// (the caller decides whether to also play a hit sound).
export function showHitMarker(el, { headshot = false } = {}) {
  el.classList.remove("hitmarker-pop");
  void el.offsetWidth;
  el.classList.toggle("hitmarker-headshot", headshot);
  el.classList.add("hitmarker-pop");
}
