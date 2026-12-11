// Renders docs/game/art/src/*.html to PNG sheets in docs/game/art/. Playwright via tools/playwright.js (AGENTS.md §0).
const path = require("path");
const { chromium } = require("../../playwright");
const SRC = path.join(__dirname, "../../../docs/game/art/src");
const OUT = path.join(__dirname, "../../../docs/game/art");
const SHEETS = { soldier: "soldier_sheet", map: "map_blockout", mood: "mood_board", ui: "ui_mockups" };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1700, height: 900 } });
  for (const [src, name] of Object.entries(SHEETS)) {
    await page.goto("file:///" + path.join(SRC, src + ".html").replace(/\\/g, "/"));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, name + ".png"), fullPage: true });
    console.log("wrote", name + ".png");
  }
  await browser.close();
})();
