const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js

// T7 desktop smoke: the generated Electron renderer page (desktop/renderer/index.html)
// loads over HTTP with the desktop quality preset, reaches the home screen and
// starts a drill without page errors. Electron itself is not launched here.
const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("aimonsite:tutorialSeen", "1"));
  await page.goto(`${ORIGIN}/desktop/renderer/index.html?debug=1&duration=3000`, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 20000 });
  const state = await page.evaluate(() => ({
    quality: window.__AIMONSITE_QUALITY__,
    home: !document.getElementById("home-screen").classList.contains("hidden"),
    hands: Boolean(window.__aimonsiteDebug.viewmodel.hands),
  }));
  check("desktop quality preset is active", state.quality === "desktop", state.quality);
  check("home screen renders", state.home);
  await page.click("#home-start");
  await page.waitForTimeout(200);
  await page.mouse.click(640, 400);
  await page.waitForTimeout(800);
  check("a drill starts", await page.evaluate(() => Boolean(window.__aimonsiteDebug.drill)));
  check("hands are present", state.hands);
  console.log(`\nPage errors: ${errors.length}`);
  for (const e of errors) console.log(e);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 && errors.length === 0 ? 0 : 1);
})();
