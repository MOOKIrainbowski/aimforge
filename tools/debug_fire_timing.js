// T21: held full-auto must keep the weapon's rpm at any frame rate. Drives WeaponRuntime
// with a simulated frame clock (the page only supplies the import map for "three").
const { chromium } = require("./playwright");

(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.addInitScript(() => localStorage.setItem("aimonsite:tutorialSeen", "1"));
  await page.goto((process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`) + "/app/index.html", { waitUntil: "load" });
  const out = await page.evaluate(async () => {
    const { WeaponRuntime } = await import("/core/weaponRuntime.js");
    const { WEAPONS, shotIntervalMs } = await import("/core/weapons.js");
    const rows = [];
    for (const id of ["smg", "rifle", "carbine"]) {
      const w = WEAPONS[id];
      for (const fps of [20, 30, 60, 144]) {
        const rt = new WeaponRuntime(w);
        const dt = 1000 / fps;
        let shots = 0, maxPerFrame = 0;
        for (let t = dt; t <= 2600; t += dt) {
          let n = 0;
          // Several rounds may be due in one frame at low fps; fire each while due.
          while (rt.canFire(t) && n < 10) { rt.consume(t); n++; }
          shots += n; maxPerFrame = Math.max(maxPerFrame, n);
        }
        // Pause rule: after a long idle the first frame fires once, no catch-up burst.
        const rt2 = new WeaponRuntime(w);
        rt2.canFire(0) && rt2.consume(0);
        let burst = 0;
        while (rt2.canFire(5000) && burst < 10) { rt2.consume(5000); burst++; }
        rows.push({ id, fps, shots, expected: 2600 / shotIntervalMs(w), maxPerFrame, burst });
      }
    }
    return rows;
  });
  await browser.close();
  let bad = 0;
  for (const r of out) {
    const ok = Math.abs(r.shots - r.expected) <= 1.5 && r.burst === 1;
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${r.id} ${r.fps}fps shots=${r.shots} expected=${r.expected.toFixed(1)} maxPerFrame=${r.maxPerFrame} pauseBurst=${r.burst}`);
  }
  process.exit(bad ? 1 : 0);
})();
