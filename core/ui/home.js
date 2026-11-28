import { getAggregateStats } from "../stats.js";
import { loadRangeConfig, saveRangeConfig } from "../rangeConfig.js";
import { t, onLanguageChange } from "../i18n.js";
import { loadSettings } from "../settings.js";
import { getWeapon, isWeaponId, DEFAULT_WEAPON_ID } from "../weapons.js";
import { getWeaponThumbnail } from "../weaponThumb.js";
import { getSelectedSkin, setSelectedSkin } from "../skins.js";

const homeScreen = document.getElementById("home-screen");
const modeCards = Array.from(document.querySelectorAll(".mode-card"));
const difficultyButtons = Array.from(document.querySelectorAll("#difficulty-group button"));
const durationButtons = Array.from(document.querySelectorAll("#duration-group button"));
const recoilSwitch = document.getElementById("recoil-switch");
const startButton = document.getElementById("home-start");
const humanSwitch = document.getElementById("home-human-switch");
const magazineSwitch = document.getElementById("home-magazine-switch");

// A single difficulty knob drives per-mode parameters: target size for all
// modes, plus tracking speed and switching wave size for the modes that use
// them (Gridshot/Reaction ignore the fields that don't apply to them).
const DIFFICULTY_PRESETS = {
  easy: { targetRadius: 0.5, speedMultiplier: 0.7, waveSize: 3 },
  normal: { targetRadius: 0.35, speedMultiplier: 1.0, waveSize: 4 },
  hard: { targetRadius: 0.22, speedMultiplier: 1.4, waveSize: 5 },
};

let selectedMode = "gridshot";
let selectedDifficulty = "normal";
let selectedDurationMs = 60_000;
let recoilEnabled = false;

function setPressed(button, pressed) {
  button.classList.toggle("selected", pressed);
  button.setAttribute("aria-pressed", String(pressed));
}

function setSwitch(button, checked, onKey, offKey) {
  button.setAttribute("aria-checked", String(checked));
  button.classList.toggle("on", checked);
  const stateEl = button.querySelector(".switch-state");
  if (stateEl) stateEl.textContent = t(checked ? onKey : offKey);
}

// Tracking's score is seconds-on-target (already fractional); every other
// mode's score is a plain hit count.
function formatBestScore(mode, value) {
  return mode === "tracking" ? `${value.toFixed(1)}s` : String(Math.round(value));
}

function renderBestScores() {
  for (const card of modeCards) {
    const badge = card.querySelector(".mode-best");
    if (!badge) continue;
    const mode = badge.dataset.bestFor;
    const stats = getAggregateStats(mode);
    badge.textContent = stats.count > 0 ? t("home.best", { value: formatBestScore(mode, stats.bestScore) }) : "";
  }
}

// Human targets and the magazine limit live in rangeConfig and are mirrored
// here. They are read on every show rather than cached, so changing one in
// Settings is reflected the next time this screen is opened.
function renderRangeSwitches() {
  const config = loadRangeConfig();
  setSwitch(humanSwitch, config.humanTargets, "common.on", "common.off");
  setSwitch(magazineSwitch, config.magazineLimit, "common.on", "common.off");
}

function toggleRangeConfig(key, button) {
  const config = loadRangeConfig();
  config[key] = !config[key];
  saveRangeConfig(config);
  setSwitch(button, config[key], "common.on", "common.off");
}

// --- Loadout panel (D1 §6): the equipped weapon and its skin. Read from the
// saved settings each time home is shown, since the weapon is changed in the
// range (B) or from the picker and main.js persists it there.
const loadoutThumb = document.getElementById("loadout-thumb");
const loadoutName = document.getElementById("loadout-name");
const loadoutClass = document.getElementById("loadout-class");
const loadoutSpecs = document.getElementById("loadout-specs");
const loadoutSkins = document.getElementById("loadout-skins");
const loadoutChange = document.getElementById("loadout-change");

function equippedWeapon() {
  const id = loadSettings().weaponId;
  return getWeapon(isWeaponId(id) ? id : DEFAULT_WEAPON_ID);
}

function renderLoadout() {
  const weapon = equippedWeapon();
  loadoutName.textContent = t(`weapon.${weapon.id}`);
  loadoutClass.textContent = t(`weapon.class.${weapon.class}`);
  const mode = weapon.burst ? `${weapon.burst.count}× ${weapon.rpm}` : `${weapon.rpm}`;
  loadoutSpecs.textContent = `${mode} rpm · ${weapon.magazine}`;
  // T6: the swatches choose the finish (core/skins.js).
  const current = getSelectedSkin(weapon.id);
  loadoutSkins.replaceChildren(
    ...[null, weapon.skin].map((skin) => {
      const swatch = document.createElement("button");
      swatch.type = "button";
      swatch.className = "loadout-swatch";
      swatch.dataset.skin = skin ? skin.id : "default";
      const label = skin ? t(`skin.${skin.id}`) : t("home.loadout.skinDefault");
      swatch.title = label;
      swatch.setAttribute("aria-label", label);
      const on = (current?.id ?? null) === (skin?.id ?? null);
      swatch.classList.toggle("selected", on);
      swatch.setAttribute("aria-pressed", String(on));
      if (skin) swatch.style.background = skin.material.albedoTint;
      swatch.addEventListener("click", () => setSelectedSkin(weapon.id, skin?.id ?? null));
      return swatch;
    })
  );
  const id = weapon.id;
  loadoutThumb.dataset.weapon = id;
  const skinId = current?.id ?? "default";
  loadoutThumb.dataset.skin = skinId;
  getWeaponThumbnail(id, current).then((url) => {
    if (url && loadoutThumb.dataset.weapon === id && loadoutThumb.dataset.skin === skinId) loadoutThumb.src = url;
  });
}

// --- Drill previews: small 2D-canvas loops of each drill, the same language
// as the landing page. Run only while home is visible so they never cost a
// frame in the range.
const previews = Array.from(document.querySelectorAll(".mode-vis"));
const PREVIEW = {
  gridshot: { cross: true, targets: [[0.3, 0.38, 0.11], [0.56, 0.3, 0.11], [0.74, 0.6, 0.11]] },
  tracking: { move: true, targets: [[0.5, 0.45, 0.13]] },
  switching: { targets: [[0.22, 0.42, 0.09], [0.48, 0.28, 0.09], [0.76, 0.46, 0.09], [0.4, 0.66, 0.09]] },
  reaction: { pulse: true, targets: [[0.5, 0.48, 0.16]] },
};
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let previewFrame = 0;
let previewStart = null;

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function drawPreview(canvas, t) {
  const spec = PREVIEW[canvas.dataset.preview];
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = Math.max(1, Math.round(r.width * dpr));
  const H = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = cssVar("--bg-range");
  ctx.fillRect(0, 0, W, H);
  const n = spec.targets.length;
  const active = Math.floor(t / 1.1) % n;
  spec.targets.forEach(([x, y, rad], i) => {
    let px = x, py = y, rr = rad;
    if (spec.move) { px = 0.5 + 0.28 * Math.sin(t * 1.3); py = 0.45 + 0.08 * Math.sin(t * 2.1); }
    if (spec.pulse) rr = rad * (Math.sin(t * 2) > 0.6 ? 1 : 0.55);
    ctx.globalAlpha = spec.cross && i === active && t % 1.1 > 0.75 ? 0.35 : 1;
    ctx.fillStyle = cssVar("--target");
    ctx.beginPath();
    ctx.arc(px * W, py * H, rr * H, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  if (spec.cross) {
    const a = spec.targets[active], b = spec.targets[(active + n - 1) % n];
    const k = reducedMotion ? 1 : Math.min(1, (t % 1.1) / 0.6) ** 0.5;
    const x = (b[0] + (a[0] - b[0]) * k) * W, y = (b[1] + (a[1] - b[1]) * k) * H, s = H * 0.06;
    ctx.strokeStyle = cssVar("--text-primary");
    ctx.lineWidth = Math.max(1.5, H / 120);
    ctx.beginPath();
    ctx.moveTo(x - s, y); ctx.lineTo(x - s / 3, y); ctx.moveTo(x + s / 3, y); ctx.lineTo(x + s, y);
    ctx.moveTo(x, y - s); ctx.lineTo(x, y - s / 3); ctx.moveTo(x, y + s / 3); ctx.lineTo(x, y + s);
    ctx.stroke();
  }
}

function previewLoop(now) {
  if (previewStart === null) previewStart = now;
  const t = Math.max(0, (now - previewStart) / 1000);
  for (const canvas of previews) drawPreview(canvas, t);
  previewFrame = reducedMotion ? 0 : requestAnimationFrame(previewLoop);
}

function startPreviews() {
  if (!previewFrame) previewFrame = requestAnimationFrame(previewLoop);
}

function stopPreviews() {
  cancelAnimationFrame(previewFrame);
  previewFrame = 0;
}

export function initHome(onStart) {
  // The picker lives in main.js's state machine; T6 listens for this event.
  loadoutChange.addEventListener("click", () => document.dispatchEvent(new CustomEvent("aimonsite:openWeaponPicker")));
  onLanguageChange(renderLoadout);
  document.addEventListener("aimonsite:skinchange", renderLoadout);
  humanSwitch.addEventListener("click", () => toggleRangeConfig("humanTargets", humanSwitch));
  magazineSwitch.addEventListener("click", () => toggleRangeConfig("magazineLimit", magazineSwitch));

  for (const card of modeCards) {
    if (card.disabled) continue;
    card.addEventListener("click", () => {
      selectedMode = card.dataset.mode;
      for (const c of modeCards) setPressed(c, c === card);
    });
  }

  for (const btn of difficultyButtons) {
    btn.addEventListener("click", () => {
      selectedDifficulty = btn.dataset.difficulty;
      for (const b of difficultyButtons) setPressed(b, b === btn);
    });
  }

  for (const btn of durationButtons) {
    btn.addEventListener("click", () => {
      selectedDurationMs = Number(btn.dataset.duration);
      for (const b of durationButtons) setPressed(b, b === btn);
    });
  }

  recoilSwitch.addEventListener("click", () => {
    recoilEnabled = !recoilEnabled;
    setSwitch(recoilSwitch, recoilEnabled, "common.on", "common.off");
  });

  startButton.addEventListener("click", () => {
    onStart({
      mode: selectedMode,
      durationMs: selectedDurationMs,
      ...DIFFICULTY_PRESETS[selectedDifficulty],
      // Which weapon is carried is not decided here — it is whatever is
      // equipped, changed in the range with B. This only reports whether the
      // Recoil Control training pattern should be armed for it; main.js
      // combines the two.
      recoilEnabled,
    });
  });

  renderBestScores();
  renderRangeSwitches();
  renderLoadout();
  if (!homeScreen.classList.contains("hidden")) startPreviews();
}

export function showHome() {
  renderBestScores();
  renderRangeSwitches();
  renderLoadout();
  homeScreen.classList.remove("hidden");
  startPreviews();
}

export function hideHome() {
  homeScreen.classList.add("hidden");
  stopPreviews();
}
