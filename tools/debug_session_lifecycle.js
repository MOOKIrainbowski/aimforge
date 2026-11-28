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

  const messages = [];
  page.on("pageerror", (err) => messages.push(`[pageerror] ${err.message}`));

  await page.goto((process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`) + "/app/index.html?duration=3000", { waitUntil: "load" });
  await page.waitForTimeout(300);

  // The range opens from the home screen now; the canvas click then takes pointer lock.
  await page.click(".mode-card[data-mode=\"gridshot\"]");
  await page.click("#home-start");
  await page.mouse.click(640, 400);
  await page.waitForTimeout(200);

  // Fire a few shots at slightly different points to exercise handleShot,
  // hit or miss doesn't matter for this test — we're checking the
  // session-end -> summary -> retry lifecycle.
  for (const [x, y] of [[640, 400], [600, 380], [680, 420]]) {
    await page.mouse.move(x, y, { steps: 3 });
    await page.mouse.down();
    await page.waitForTimeout(50);
    await page.mouse.up();
  }

  // Wait past the 3s session duration.
  await page.waitForTimeout(3200);

  const summaryVisible = await page.evaluate(() => {
    const el = document.getElementById("summary-screen");
    return el && !el.classList.contains("hidden");
  });
  messages.push(`Summary screen visible after duration elapsed: ${summaryVisible}`);

  const summaryText = await page.evaluate(() => document.getElementById("summary-stats").textContent.trim());
  messages.push(`Summary content: ${summaryText.replace(/\s+/g, " ")}`);

  await page.screenshot({ path: __dirname + "/aimonsite_summary.png" });

  // Click Retry and confirm a new session starts (pointer re-locks, HUD resets).
  await page.click("#summary-retry");
  await page.waitForTimeout(400);

  const relocked = await page.evaluate(() => document.pointerLockElement !== null);
  const summaryHiddenAgain = await page.evaluate(() => {
    const el = document.getElementById("summary-screen");
    return el.classList.contains("hidden");
  });
  messages.push(`Re-locked after Retry click: ${relocked}`);
  messages.push(`Summary hidden again after Retry: ${summaryHiddenAgain}`);

  console.log("---- RESULTS ----");
  for (const m of messages) console.log(m);
  console.log("---- END ----");

  await browser.close();
})();
