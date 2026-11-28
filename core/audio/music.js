import { getAudioContext, getMasterBus, isSoundEnabled } from "./engine.js";
import { isSampleFailed, loadSample, MUSIC_SAMPLE, peekSample } from "./samples.js";
import { getLanguage, onLanguageChange, t } from "../i18n.js";

// Optional menu bed. It is OFF by default, persisted independently of the SFX
// switch, and is stopped the moment the player enters the range: an aim
// trainer's target mouse should not have to fight a soundtrack. No main.js or
// settings-panel edit is needed — the range is detected from the home screen's
// `hidden` class and the toggle is inserted next to the existing Sound switch.

const STORAGE_KEY = "aimonsite:musicEnabled";
const FADE_IN_SEC = 1.2;
const FADE_OUT_SEC = 0.35;
const LEVEL = 0.16;

let enabled = readEnabled();
let inRange = false;
let source = null;
let initDone = false;

function readEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Storage unavailable — the toggle still works for this session.
  }
}

export function isMusicEnabled() {
  return enabled;
}

export function setMusicEnabled(value) {
  enabled = Boolean(value);
  persist();
  paintToggle();
  syncMenuMusic();
}

export function getMusicStatus() {
  return {
    enabled,
    inRange,
    playing: Boolean(source),
    soundEnabled: isSoundEnabled(),
    loaded: Boolean(peekSample(MUSIC_SAMPLE)),
    failed: isSampleFailed(MUSIC_SAMPLE),
  };
}

let fadeGain = null;

export function stopMusic() {
  if (!source) return;
  const ctx = getAudioContext();
  const old = source;
  const oldGain = fadeGain;
  source = null;
  fadeGain = null;
  if (!ctx) return;
  const now = ctx.currentTime;
  if (oldGain) {
    // Fade before stopping so toggling the switch never produces a click.
    oldGain.gain.cancelScheduledValues(now);
    oldGain.gain.setValueAtTime(oldGain.gain.value, now);
    oldGain.gain.linearRampToValueAtTime(0, now + FADE_OUT_SEC);
  }
  old.onended = () => {
    // A toggled-on-again bed must not leave the previous gain connected.
    old.disconnect();
    oldGain?.disconnect();
  };
  old.stop(now + FADE_OUT_SEC + 0.02);
}

export function syncMenuMusic() {
  if (enabled && !inRange && isSoundEnabled()) startMusic();
  else stopMusic();
}

async function startMusic() {
  if (source || inRange || !enabled || !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const buffer = await loadSample(MUSIC_SAMPLE);
  if (!buffer || source || inRange || !enabled || !isSoundEnabled()) return;

  fadeGain = ctx.createGain();
  fadeGain.gain.value = 0;
  fadeGain.connect(getMasterBus());
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.loop = true;
  node.connect(fadeGain);
  node.start();
  source = node;
  const now = ctx.currentTime;
  fadeGain.gain.linearRampToValueAtTime(LEVEL, now + FADE_IN_SEC);
}

let toggleButton = null;
let toggleLabel = null;

function paintToggle() {
  if (!toggleButton) return;
  toggleButton.setAttribute("aria-checked", String(enabled));
  toggleButton.classList.toggle("on", enabled);
  const state = toggleButton.querySelector(".switch-state");
  if (state) state.textContent = t(enabled ? "common.on" : "common.off");
  if (toggleLabel) toggleLabel.textContent = getLanguage() === "ko" ? "메뉴 음악" : "Menu Music";
}

function buildToggle() {
  const soundSwitch = document.getElementById("sound-switch");
  const settingsCard = soundSwitch?.closest(".settings-card");
  if (!settingsCard || document.getElementById("music-switch")) return;

  const row = document.createElement("div");
  row.className = "option-row";
  row.id = "music-option";
  toggleLabel = document.createElement("span");
  toggleLabel.className = "option-label";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "switch";
  button.id = "music-switch";
  button.setAttribute("role", "switch");
  button.innerHTML = '<span class="switch-state"></span><span class="switch-track"><span class="switch-thumb"></span></span>';
  button.addEventListener("click", () => setMusicEnabled(!enabled));
  row.append(toggleLabel, button);
  toggleButton = button;

  const soundRow = soundSwitch.closest(".option-row");
  if (soundRow) soundRow.insertAdjacentElement("afterend", row);
  else settingsCard.append(row);
  paintToggle();
}

function detectRange() {
  const home = document.getElementById("home-screen");
  const next = Boolean(home && home.classList.contains("hidden"));
  if (next !== inRange) {
    inRange = next;
    syncMenuMusic();
  }
}

export function initMenuMusic() {
  if (initDone) return;
  initDone = true;
  const home = document.getElementById("home-screen");
  if (home) {
    new MutationObserver(detectRange).observe(home, { attributes: true, attributeFilter: ["class"] });
  }
  inRange = Boolean(home && home.classList.contains("hidden"));
  buildToggle();
  onLanguageChange(paintToggle);

  // The SFX switch lives in lead-owned settingsPanel.js; observing its click
  // keeps the music in step with it without editing that file.
  document.getElementById("sound-switch")?.addEventListener("click", () => setTimeout(syncMenuMusic, 0));

  // Browsers block audio until a gesture. If the player had music on last
  // session, the first click/keypress is enough to bring it back.
  const onGesture = () => {
    syncMenuMusic();
    document.removeEventListener("pointerdown", onGesture);
    document.removeEventListener("keydown", onGesture);
  };
  document.addEventListener("pointerdown", onGesture);
  document.addEventListener("keydown", onGesture);
  syncMenuMusic();
}
