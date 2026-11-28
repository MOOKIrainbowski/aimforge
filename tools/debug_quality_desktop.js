const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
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
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") pageErrors.push(`console: ${msg.text()}`);
  });

  // Simulates what desktop/renderer/index.html will do: set the quality
  // flag before core/main.js is imported, so the postProcessing + envMap
  // dynamic-import paths actually run (they're skipped entirely on the web
  // build's default "web" preset).
  await page.addInitScript(() => {
    window.__AIMONSITE_QUALITY__ = "desktop";
  });

  await page.goto((process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`) + "/app/index.html?debug=1&duration=3000", { waitUntil: "load" });
  await page.waitForTimeout(700);
  await page.click('.mode-card[data-mode="gridshot"]');
  await page.click("#home-start");
  await page.waitForTimeout(600);

  const state = await page.evaluate(() => {
    const d = window.__aimonsiteDebug;
    return { hasTarget: !!d.drill?.currentTarget, cameraFov: d.camera.fov };
  });
  console.log("Desktop-quality live state:", JSON.stringify(state));
  console.log("Console/log message:", (await page.title()) ? "title ok" : "no title");
  await page.screenshot({ path: __dirname + "/aimonsite_desktop_quality.png" });

  console.log(`Page errors: ${pageErrors.length}`);
  for (const e of pageErrors) console.log(e);
  await browser.close();
})();
