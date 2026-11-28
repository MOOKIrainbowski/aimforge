const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  // deviceScaleFactor 1.5 mimics common Windows display-scaling setups.
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1.5 });
  // Every one of these harnesses opens a browser with nothing stored, which
  // is exactly what the guided tour is looking for — it would open over the
  // home screen and swallow the first click. Declaring it seen is the honest
  // way to say "this is not a first-time visitor"; debug_tutorial.js is where
  // the tour itself is driven.
  await page.addInitScript(() => {
    try {
      localStorage.setItem("aimonsite:tutorialSeen", "1");
    } catch {
      // Nothing to do; the tour will open and the run will say so.
    }
  });

  await page.goto((process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`) + "/app/index.html?duration=120000", { waitUntil: "load" });
  await page.waitForTimeout(300);
  // The range opens from the home screen now; the canvas click then takes pointer lock.
  await page.click(".mode-card[data-mode=\"gridshot\"]");
  await page.click("#home-start");
  await page.mouse.click(683, 384);
  await page.waitForTimeout(300);

  const lockedAfterClick = await page.evaluate(() => document.pointerLockElement !== null);
  console.log(`Locked after click: ${lockedAfterClick}`);

  await page.screenshot({ path: __dirname + "/aimonsite_dpr_locked.png" });

  // Playwright's synthetic Escape doesn't reliably trigger the browser's
  // native pointer-unlock in headless mode, so call the API directly —
  // this still exercises the same pointerlockchange handler a real Esc
  // press would.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(300);

  // The old #lock-hint overlay became the pause screen.
  const paused = await page.evaluate(() => !document.getElementById("pause-screen").classList.contains("hidden"));
  console.log(`  [${paused ? "PASS" : "FAIL"}] pause screen shown after Esc mid-session`);

  await page.screenshot({ path: __dirname + "/aimonsite_dpr_paused.png" });

  await browser.close();
})();
