const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js

// Exercises the recorded-audio layer end to end in a real browser: every file
// decodes, every weapon fires a round-robin sample with per-play pitch jitter,
// the synthesizers still voice a shot when the sample layer is unavailable,
// and the menu bed is persisted and silent in the range. Run `npm run serve`
// first (any static server on PORT works); like the other debug_* tools this
// script does not start its own server, so `npm test` can host it.
//
// Decoding needs a browser: Node has no WebAudio, and a HEAD request only
// proves the bytes exist, not that Chromium accepts the Vorbis stream.

const BASE = (process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`) + "/app/index.html?duration=30000&debug=1";
const WEAPON_IDS = ["pistol", "pistol2", "revolver", "smg", "smg2", "rifle", "carbine", "rifle2", "lmg", "shotgun", "breacher", "sniper"];

let failures = 0;
function check(label, condition, detail) {
  const status = condition ? "PASS" : "FAIL";
  if (!condition) failures++;
  console.log(`  [${status}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

// Installed before any app module runs. Tagging buffers returned by
// decodeAudioData lets the spy tell a recorded sample apart from the shared
// noise buffer the synthesizers use (both are AudioBufferSourceNodes). The
// failDecode flag gives the fallback section a genuine decode error to recover
// from, without adding a test-only switch to the shipped code.
function installAudioSpy() {
  try {
    localStorage.setItem("aimonsite:tutorialSeen", "1");
  } catch {
    // Nothing to do; the tour will open and the run will say so.
  }
  const spy = { sources: [], oscillators: 0, oscStarts: [], decoded: new Set(), failDecode: false };
  window.__audioSpy = spy;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  const origDecode = Ctor.prototype.decodeAudioData;
  Ctor.prototype.decodeAudioData = function (...args) {
    if (spy.failDecode) return Promise.reject(new Error("synthetic decode failure"));
    return origDecode.apply(this, args).then((buffer) => {
      spy.decoded.add(buffer);
      return buffer;
    });
  };
  const origOsc = Ctor.prototype.createOscillator;
  Ctor.prototype.createOscillator = function (...args) {
    spy.oscillators++;
    const osc = origOsc.apply(this, args);
    const start = osc.start.bind(osc);
    osc.start = (...a) => {
      spy.oscStarts.push({ when: a[0] ?? this.currentTime, ctxTime: this.currentTime });
      return start(...a);
    };
    return osc;
  };
  const origSource = Ctor.prototype.createBufferSource;
  Ctor.prototype.createBufferSource = function (...args) {
    const node = origSource.apply(this, args);
    const start = node.start.bind(node);
    node.start = (...a) => {
      spy.sources.push({
        rate: node.playbackRate.value,
        decoded: spy.decoded.has(node.buffer),
        duration: node.buffer ? node.buffer.duration : 0,
        buffer: node.buffer,
        when: a[0] ?? this.currentTime,
        ctxTime: this.currentTime,
        offset: a[1] ?? 0,
        playFor: a[2] ?? null,
      });
      return start(...a);
    };
    return node;
  };
}

(async () => {
  const browser = await chromium.launch({
    args: ["--use-gl=swiftshader", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await page.addInitScript(installAudioSpy);

  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    console.log(`  [FAIL] uncaught page error — ${err.message}`);
    failures++;
  });

  console.log("\n1. Every vendored clip decodes in the browser");
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });

  const decode = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const s = await import(`${base}audio/samples.js`);
    const paths = [
      ...Object.values(s.GUN_SAMPLES).flat(),
      ...Object.values(s.FOLEY_SAMPLES),
      ...Object.values(s.UI_SAMPLES),
      s.MUSIC_SAMPLE,
    ];
    await s.preloadAudio(paths);
    return { expected: paths.length, status: s.getAudioAssetStatus() };
  });
  check(
    "all 50 clips decode",
    decode.status.total === decode.expected && decode.status.loaded === decode.expected,
    `${decode.status.loaded}/${decode.expected} loaded`
  );
  check("zero decode failures", decode.status.failed.length === 0, decode.status.failed.map((f) => f.url).join(", ") || "none");
  check("a sample map exists for all 12 weapons", decode.status.gunWeapons === WEAPON_IDS.length, `maps=${decode.status.gunWeapons}`);
  const audioConsoleErrors = consoleErrors.filter((line) => /audio|decode|ogg|vendor\/audio/i.test(line));
  check("no console errors while loading audio", audioConsoleErrors.length === 0, audioConsoleErrors.join(" | ") || "none");

  console.log("\n2. Every weapon fires a recorded shot, varied three ways");
  const shots = await page.evaluate(async (ids) => {
    const base = new URL("../core/", location.href).href;
    const s = await import(`${base}audio/samples.js`);
    const { playShotSound } = await import(`${base}ui/feedback.js`);
    const { getWeapon } = await import(`${base}weapons.js`);
    const beforeSources = window.__audioSpy.sources.length;
    const out = {};
    for (const id of ids) {
      const paths = s.GUN_SAMPLES[id];
      const counts0 = paths.map((p) => s.getPlayCount(p));
      const rr0 = s.getRoundRobinIndex(id);
      for (let i = 0; i < 6; i++) playShotSound(getWeapon(id));
      out[id] = {
        used: paths.map((p, i) => s.getPlayCount(p) - counts0[i]),
        rr: s.getRoundRobinIndex(id) - rr0,
      };
    }
    const sources = window.__audioSpy.sources.slice(beforeSources).filter((r) => r.decoded && r.duration < 2);
    return { out, rates: sources.map((r) => r.rate) };
  }, WEAPON_IDS);

  for (const id of WEAPON_IDS) {
    const r = shots.out[id];
    const even = r.used.length === 3 && r.used.every((n) => n === 2);
    check(`${id}: cycles all three clips`, even && r.rr === 6, `uses=${r.used.join("/")} rr=${r.rr}`);
  }
  const rates = shots.rates;
  check("every shot starts a decoded buffer source", rates.length === WEAPON_IDS.length * 6, `sources=${rates.length}`);
  check(
    "per-play jitter actually changes playback rate",
    rates.length > 0 && Math.min(...rates) < 0.995 && Math.max(...rates) > 1.005 &&
      rates.every((r) => r >= 0.94 && r <= 1.06),
    `range=${Math.min(...rates).toFixed(4)}..${Math.max(...rates).toFixed(4)} distinct=${new Set(rates.map((r) => r.toFixed(4))).size}`
  );

  console.log("\n2b. Shots land on the trigger (T13: SMG reported a beat late)");
  const timing = await page.evaluate(async (ids) => {
    const base = new URL("../core/", location.href).href;
    const { playShotSound } = await import(`${base}ui/feedback.js`);
    const { getWeapon } = await import(`${base}weapons.js`);
    const spy = window.__audioSpy;
    // What is actually played, from the start offset: onset = first sample
    // past 10% of the window's peak; hits = 10 ms bins jumping past 50% of
    // peak after a quiet bin (the SMG recordings are five-round strings).
    const measure = (r) => {
      const channels = Array.from({ length: r.buffer.numberOfChannels }, (_, c) => r.buffer.getChannelData(c));
      const sr = r.buffer.sampleRate;
      const from = Math.round(r.offset * sr);
      const to = r.playFor == null ? r.buffer.length : Math.min(r.buffer.length, from + Math.round(r.playFor * sr));
      let peak = 0;
      for (const d of channels) for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(d[i]));
      let onset = to;
      for (let i = from; i < to; i++) if (channels.some((d) => Math.abs(d[i]) > peak * 0.1)) { onset = i; break; }
      const bin = Math.round(sr * 0.01);
      let hits = 0, quiet = true;
      for (let b = from; b < to; b += bin) {
        let m = 0;
        for (const d of channels) for (let i = b; i < Math.min(to, b + bin); i++) m = Math.max(m, Math.abs(d[i]));
        if (m > peak * 0.5 && quiet) {
          hits++;
          quiet = false;
        } else if (m < peak * 0.1) {
          quiet = true;
        }
      }
      return { onsetMs: ((onset - from) / sr) * 1000, playMs: ((to - from) / sr) * 1000, hits };
    };
    const out = {};
    for (const id of ids) {
      const before = spy.sources.length;
      for (let i = 0; i < 3; i++) playShotSound(getWeapon(id));
      const played = spy.sources.slice(before).filter((r) => r.decoded && r.duration < 2).map(measure);
      out[id] = {
        worstOnsetMs: Math.max(...played.map((x) => x.onsetMs)),
        maxPlayMs: Math.max(...played.map((x) => x.playMs)),
        maxHits: Math.max(...played.map((x) => x.hits)),
      };
    }
    return out;
  }, WEAPON_IDS);
  for (const id of WEAPON_IDS) {
    const r = timing[id];
    check(`${id}: report starts within 5 ms of the trigger`, r.worstOnsetMs <= 5, `${r.worstOnsetMs.toFixed(1)} ms`);
    check(`${id}: plays one round per shot, not a multi-shot string`, r.maxHits === 1, JSON.stringify(r));
  }
  check("smg: sliced to a single shot window", timing.smg.maxPlayMs <= 100, JSON.stringify(timing.smg));
  check("lmg: sliced to a single shot window", timing.lmg.maxPlayMs <= 100, JSON.stringify(timing.lmg));

  console.log("\n3. Synthesizers still voice a shot when files fail to decode");
  // A second, isolated page where every decodeAudioData call rejects. This is
  // the real failure path: loadSample records the error, playSample returns
  // false, and the synth layers in gunshot.js/feedback.js take over.
  const failPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await failPage.addInitScript(installAudioSpy);
  await failPage.addInitScript(() => { window.__audioSpy.failDecode = true; });
  failPage.on("pageerror", (err) => {
    console.log(`  [FAIL] uncaught page error — ${err.message}`);
    failures++;
  });
  await failPage.goto(BASE, { waitUntil: "load" });
  await failPage.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  const fallback = await failPage.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const s = await import(`${base}audio/samples.js`);
    const { playShotSound, playClickSound, playReloadSound } = await import(`${base}ui/feedback.js`);
    const { getWeapon } = await import(`${base}weapons.js`);
    const osc0 = window.__audioSpy.oscillators;
    const decoded0 = window.__audioSpy.sources.filter((r) => r.decoded).length;
    const paths = s.GUN_SAMPLES.pistol;
    const counts0 = paths.map((p) => s.getPlayCount(p));
    playShotSound(getWeapon("pistol"));
    playClickSound();
    playReloadSound(1200);
    // The loads are fire-and-forget from the firing path; wait until they settle.
    const deadline = performance.now() + 2000;
    while (performance.now() < deadline && s.getAudioAssetStatus().failed.length === 0) {
      await new Promise((r) => setTimeout(r, 50));
    }
    return {
      oscillators: window.__audioSpy.oscillators - osc0,
      decodedSources: window.__audioSpy.sources.filter((r) => r.decoded).length - decoded0,
      samplePlays: paths.reduce((sum, p, i) => sum + s.getPlayCount(p) - counts0[i], 0),
      failures: s.getAudioAssetStatus().failed.length,
    };
  });
  await failPage.close();
  check("the failed files are actually recorded", fallback.failures > 0, `failures=${fallback.failures}`);
  check("synth oscillators still voice the shot and cues", fallback.oscillators > 0, `oscillators=${fallback.oscillators}`);
  check("no recorded clip is consumed after a failure", fallback.samplePlays === 0, `plays=${fallback.samplePlays}`);
  check("no decoded source is started after a failure", fallback.decodedSources === 0, `sources=${fallback.decodedSources}`);

  console.log("\n4. Menu music is opt-in, persisted, and off in the range");
  const music = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const m = await import(`${base}audio/music.js`);
    const initial = m.getMusicStatus();
    const toggleExists = Boolean(document.getElementById("music-switch"));
    m.setMusicEnabled(true);
    // startMusic() awaits its decode even when the clip is already cached, so
    // the source is attached on the next microtask rather than synchronously.
    await new Promise((r) => setTimeout(r, 100));
    const on = {
      ...m.getMusicStatus(),
      stored: localStorage.getItem("aimonsite:musicEnabled"),
      aria: document.getElementById("music-switch")?.getAttribute("aria-checked"),
    };
    document.getElementById("home-screen").classList.add("hidden");
    await new Promise((r) => setTimeout(r, 150));
    const range = m.getMusicStatus();
    document.getElementById("home-screen").classList.remove("hidden");
    await new Promise((r) => setTimeout(r, 150));
    const home = m.getMusicStatus();
    m.setMusicEnabled(false);
    const off = { ...m.getMusicStatus(), stored: localStorage.getItem("aimonsite:musicEnabled") };
    return { initial, toggleExists, on, range, home, off };
  });
  check("menu music is off on a fresh profile", music.initial.enabled === false && music.initial.playing === false);
  check("settings panel exposes the toggle", music.toggleExists);
  check("switching it on persists and starts playback", music.on.enabled && music.on.playing && music.on.stored === "1" && music.on.aria === "true", JSON.stringify(music.on));
  check("entering the range stops it", music.range.inRange === true && music.range.playing === false, JSON.stringify(music.range));
  check("returning home resumes it", music.home.playing === true, JSON.stringify(music.home));
  check("switching it off persists and stops it", !music.off.enabled && !music.off.playing && music.off.stored === "0", JSON.stringify(music.off));

  await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const m = await import(`${base}audio/music.js`);
    m.setMusicEnabled(true);
  });
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  const persisted = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const m = await import(`${base}audio/music.js`);
    const enabled = m.getMusicStatus().enabled;
    m.setMusicEnabled(false);
    return enabled;
  });
  check("the choice survives a reload", persisted === true, `enabled=${persisted}`);

  console.log("\n5. T28: one shot = one gunshot onset for every weapon and skin (sample, synth, and live full-auto)");
  const sampledCounts = await page.evaluate(async (ids) => {
    const base = new URL("../core/", location.href).href;
    const { WEAPONS } = await import(`${base}weapons.js`);
    const { WeaponRuntime } = await import(`${base}weaponRuntime.js`);
    const { playShotSound } = await import(`${base}ui/feedback.js`);
    const { preloadAudio, GUN_SAMPLES } = await import(`${base}audio/samples.js`);
    const { setActiveSkin } = await import(`${base}skinFx.js`);
    await preloadAudio(Object.values(GUN_SAMPLES).flat());
    const spy = window.__audioSpy;
    const results = [];
    for (const id of ids) {
      const weapon = WEAPONS[id];
      for (const skin of [null, weapon.skin]) {
        setActiveSkin(skin, id);
        const w = skin ? weapon : { ...weapon, skin: null };
        const rt = new WeaponRuntime(w, { magazineLimit: false });
        const expected = w.fireMode === "auto" || w.fireMode === "burst" ? 6 : 3;
        const src0 = spy.sources.length;
        const osc0 = spy.oscStarts.length;
        let bullets = 0;
        let t = 0;
        while (bullets < expected && t < 15000) {
          if (rt.canFire(t)) {
            rt.consume(t);
            playShotSound(w);
            bullets++;
          }
          t += 1000 / 60;
        }
        const addedSrc = spy.sources.slice(src0);
        const addedOsc = spy.oscStarts.slice(osc0);
        const decoded = addedSrc.filter((r) => r.decoded).length;
        const synth = addedSrc.filter((r) => !r.decoded).length;
        results.push({
          id,
          skin: skin?.id ?? "default",
          bullets,
          decoded,
          synth,
          oscs: addedOsc.length,
        });
      }
    }
    setActiveSkin(null, null);
    return results;
  }, WEAPON_IDS);
  for (const r of sampledCounts) {
    check(
      `${r.id} (${r.skin}) sampled: N bullets = N sample onsets, 0 synth layer`,
      r.bullets > 0 && r.decoded === r.bullets && r.synth === 0 && r.oscs === 0,
      JSON.stringify(r)
    );
  }

  // Synth fallback onset check: failDecode forces synth path for every weapon and skin.
  const synthPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await synthPage.addInitScript(installAudioSpy);
  await synthPage.addInitScript(() => { window.__audioSpy.failDecode = true; });
  synthPage.on("pageerror", (err) => {
    console.log(`  [FAIL] uncaught page error — ${err.message}`);
    failures++;
  });
  await synthPage.goto(BASE, { waitUntil: "load" });
  await synthPage.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  const synthCounts = await synthPage.evaluate(async (ids) => {
    const base = new URL("../core/", location.href).href;
    const { WEAPONS } = await import(`${base}weapons.js`);
    const { getAudioContext } = await import(`${base}audio/engine.js`);
    const { playShotSound } = await import(`${base}ui/feedback.js`);
    const { setActiveSkin } = await import(`${base}skinFx.js`);
    const ctx = getAudioContext();
    // Wait until the WebAudio clock is ticking so consecutive shots get distinct timestamps.
    const t0 = performance.now();
    while (ctx.currentTime === 0 && performance.now() - t0 < 1500) {
      await new Promise((r) => setTimeout(r, 20));
    }
    const spy = window.__audioSpy;
    const results = [];
    for (const id of ids) {
      const weapon = WEAPONS[id];
      for (const skin of [null, weapon.skin]) {
        setActiveSkin(skin, id);
        const w = skin ? weapon : { ...weapon, skin: null };
        const shots = 3;
        const src0 = spy.sources.length;
        const osc0 = spy.oscStarts.length;
        for (let i = 0; i < shots; i++) {
          const prev = ctx.currentTime;
          playShotSound(w);
          const waitStart = performance.now();
          while ((ctx.currentTime - prev) < 0.025 && performance.now() - waitStart < 300) {
            await new Promise((r) => setTimeout(r, 20));
          }
        }
        const addedSrc = spy.sources.slice(src0);
        const addedOsc = spy.oscStarts.slice(osc0);
        const decoded = addedSrc.filter((r) => r.decoded).length;
        const events = [...addedSrc, ...addedOsc];
        const onsetBuckets = new Set(events.map((e) => Math.round(e.when * 1000)));
        results.push({
          id,
          skin: skin?.id ?? "default",
          shots,
          decoded,
          onsets: onsetBuckets.size,
          totalNodes: events.length,
        });
      }
    }
    setActiveSkin(null, null);
    return results;
  }, WEAPON_IDS);
  await synthPage.close();
  for (const r of synthCounts) {
    check(
      `${r.id} (${r.skin}) synth fallback: N shots = N onsets, 0 decoded`,
      r.decoded === 0 && r.onsets === r.shots && r.totalNodes > 0,
      JSON.stringify(r)
    );
  }

  // Live full-auto range test with skins equipped: hold mouse button in real session.
  for (const id of ["smg", "smg2", "rifle", "carbine", "lmg"]) {
    const livePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await livePage.addInitScript(installAudioSpy);
    await livePage.addInitScript((wid) => {
      localStorage.setItem("aimonsite:settings", JSON.stringify({ weaponId: wid }));
      localStorage.setItem("aimonsite:rangeConfig", JSON.stringify({ magazineLimit: false }));
    }, id);
    livePage.on("pageerror", (err) => {
      console.log(`  [FAIL] uncaught page error — ${err.message}`);
      failures++;
    });
    await livePage.goto(BASE, { waitUntil: "load" });
    await livePage.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
    await livePage.evaluate(async (wid) => {
      const base = new URL("../core/", location.href).href;
      const { WEAPONS } = await import(`${base}weapons.js`);
      const { setSelectedSkin } = await import(`${base}skins.js`);
      const { preloadAudio, GUN_SAMPLES } = await import(`${base}audio/samples.js`);
      setSelectedSkin(wid, WEAPONS[wid].skin.id);
      await preloadAudio(GUN_SAMPLES[wid]);
    }, id);
    await livePage.click('.mode-card[data-mode="gridshot"]');
    await livePage.click("#home-start");
    await livePage.waitForTimeout(200);
    await livePage.mouse.click(640, 400);
    await livePage.waitForTimeout(250);
    await livePage.evaluate(() => {
      window.__audioSpy.sources.length = 0;
      window.__audioSpy.oscStarts.length = 0;
    });
    await livePage.mouse.down();
    await livePage.waitForTimeout(1000);
    await livePage.mouse.up();
    await livePage.waitForTimeout(80);
    const liveRes = await livePage.evaluate(() => {
      const shots = window.__aimonsiteDebug.drill.shotsTotal;
      const decoded = window.__audioSpy.sources.filter((r) => r.decoded && r.duration < 2).length;
      const oscs = window.__audioSpy.oscStarts.length;
      return { shots, decoded, oscs };
    });
    await livePage.close();
    check(
      `live full-auto ${id} (skinned): bullets = gunshot onsets, 0 extra oscs`,
      liveRes.shots >= 3 && liveRes.decoded === liveRes.shots && liveRes.oscs === 0,
      JSON.stringify(liveRes)
    );
  }

  console.log(`\n${failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`}`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
