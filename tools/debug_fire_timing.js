// T21: held full-auto must keep the weapon's rpm at any frame rate. Drives WeaponRuntime
// with a simulated frame clock (the page only supplies the import map for "three").
const { chromium } = require("./playwright");

(async () => {
  const browser = await chromium.launch({
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  const page = await browser.newPage();
  await page.addInitScript(() => {
    localStorage.setItem("aimonsite:tutorialSeen", "1");
    const spy = { sources: [], oscillators: 0, decoded: new Set() };
    window.__audioSpy = spy;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    const origDecode = Ctor.prototype.decodeAudioData;
    Ctor.prototype.decodeAudioData = function (...args) {
      return origDecode.apply(this, args).then((buf) => {
        spy.decoded.add(buf);
        return buf;
      });
    };
    const origOsc = Ctor.prototype.createOscillator;
    Ctor.prototype.createOscillator = function (...args) {
      spy.oscillators++;
      return origOsc.apply(this, args);
    };
    const origSource = Ctor.prototype.createBufferSource;
    Ctor.prototype.createBufferSource = function (...args) {
      const node = origSource.apply(this, args);
      const start = node.start.bind(node);
      node.start = (...a) => {
        spy.sources.push({ decoded: spy.decoded.has(node.buffer) });
        return start(...a);
      };
      return node;
    };
  });
  await page.goto((process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`) + "/app/index.html", { waitUntil: "load" });
  const out = await page.evaluate(async () => {
    const { WeaponRuntime } = await import("/core/weaponRuntime.js");
    const { WEAPONS, shotIntervalMs } = await import("/core/weapons.js");
    const { playShotSound } = await import("/core/ui/feedback.js");
    const { preloadAudio, GUN_SAMPLES } = await import("/core/audio/samples.js");
    const { setActiveSkin } = await import("/core/skinFx.js");
    await preloadAudio(Object.values(GUN_SAMPLES).flat());

    const rows = [];
    for (const id of ["smg", "smg2", "rifle", "carbine", "lmg"]) {
      const w = WEAPONS[id];
      setActiveSkin(w.skin, id);
      for (const fps of [20, 30, 60, 144]) {
        const rt = new WeaponRuntime(w);
        const dt = 1000 / fps;
        const src0 = window.__audioSpy.sources.length;
        const osc0 = window.__audioSpy.oscillators;
        let shots = 0, maxPerFrame = 0;
        for (let t = dt; t <= 2600; t += dt) {
          let n = 0;
          // Several rounds may be due in one frame at low fps; fire each while due.
          while (rt.canFire(t) && n < 10) {
            rt.consume(t);
            playShotSound(w);
            n++;
          }
          shots += n; maxPerFrame = Math.max(maxPerFrame, n);
        }
        const added = window.__audioSpy.sources.slice(src0);
        const decodedOnsets = added.filter((s) => s.decoded).length;
        const synthOnsets = added.filter((s) => !s.decoded).length;
        const oscOnsets = window.__audioSpy.oscillators - osc0;

        // Pause rule: after a long idle the first frame fires once, no catch-up burst.
        const rt2 = new WeaponRuntime(w);
        rt2.canFire(0) && rt2.consume(0);
        let burst = 0;
        while (rt2.canFire(5000) && burst < 10) { rt2.consume(5000); burst++; }
        rows.push({
          id,
          fps,
          shots,
          expected: w.spinUpMs > 0 ? null : 2600 / shotIntervalMs(w),
          maxPerFrame,
          burst,
          decodedOnsets,
          synthOnsets,
          oscOnsets,
        });
      }
    }
    setActiveSkin(null, null);
    return rows;
  });
  await browser.close();
  let bad = 0;
  for (const r of out) {
    const rateOk = r.expected == null ? r.shots >= 24 && r.shots <= 32 : Math.abs(r.shots - r.expected) <= 1.5;
    const audioOk = r.decodedOnsets === r.shots && r.synthOnsets === 0 && r.oscOnsets === 0;
    const ok = rateOk && r.burst === 1 && audioOk;
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${r.id} ${r.fps}fps shots=${r.shots} expected=${r.expected == null ? "spinUp" : r.expected.toFixed(1)} maxPerFrame=${r.maxPerFrame} pauseBurst=${r.burst} onsets=${r.decodedOnsets}+${r.synthOnsets}/${r.oscOnsets}`);
  }
  process.exit(bad ? 1 : 0);
})();
