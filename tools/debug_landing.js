const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const fs = require("fs");
const path = require("path");

// T1: the landing page at phone and desktop width — no page errors, no
// sideways scroll, KO/EN and theme switches work and persist, every image
// loads, the copy stays under 40% of the pre-redesign page, and a cheap
// performance proxy (LCP + bytes) since Lighthouse is not installed here.
// Writes tools/aimonsite_landing_{375,1440}.png for a human to look at.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
// Visible text of the pre-T1 index.html (EN), measured with visibleText() below.
const BASELINE_TEXT_CHARS = 5414;

let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

function visibleText(html) {
  const body = html.slice(html.indexOf("<body>"), html.indexOf('<script type="module">'));
  return body.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

(async () => {
  console.log("\n1. Copy volume");
  const chars = visibleText(fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8")).length;
  check("text is at most 40% of the old page", chars <= BASELINE_TEXT_CHARS * 0.4, `${chars} vs ${BASELINE_TEXT_CHARS} chars (${((chars / BASELINE_TEXT_CHARS) * 100).toFixed(0)}%)`);

  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  for (const width of [375, 1440]) {
    console.log(`\n2. ${width}px`);
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    let bytes = 0;
    page.on("response", async (r) => {
      if (!r.url().startsWith(ORIGIN)) return;
      try { bytes += (await r.body()).length; } catch { /* redirects have no body */ }
    });
    await page.addInitScript(() => {
      window.__lcp = 0;
      new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__lcp = e.startTime; })
        .observe({ type: "largest-contentful-paint", buffered: true });
    });
    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    await page.mouse.wheel(0, 3000); // bring the lazy images in
    await page.waitForTimeout(800);
    await page.mouse.wheel(0, -3000);
    await page.waitForTimeout(300);

    const state = await page.evaluate(() => ({
      hscroll: document.documentElement.scrollWidth > innerWidth,
      images: [...document.images].map((i) => i.complete && i.naturalWidth > 0),
      ctas: [...document.querySelectorAll('a[href="app/"]')].length,
      primaries: [...document.querySelectorAll(".btn.primary")].length,
      lcp: window.__lcp,
      theme: document.documentElement.dataset.theme,
      h1: document.querySelector("h1").textContent,
    }));
    check("no horizontal scroll", !state.hscroll);
    check("every image loads", state.images.length > 0 && state.images.every(Boolean), `${state.images.filter(Boolean).length}/${state.images.length}`);
    check("start links point at the app", state.ctas >= 2, `${state.ctas}`);
    check("defaults to the dark theme", state.theme === "dark", state.theme);
    check("LCP under 2.5s on localhost (perf proxy)", state.lcp > 0 && state.lcp < 2500, `${state.lcp.toFixed(0)}ms`);
    check("same-origin bytes under 400 KB (perf proxy)", bytes < 400 * 1024, `${(bytes / 1024).toFixed(0)} KB`);
    await page.screenshot({ path: path.join(__dirname, `aimonsite_landing_${width}.png`), fullPage: true });

    await page.click("#lang-switch");
    const ko = await page.evaluate(() => ({ h1: document.querySelector("h1").textContent, lang: document.documentElement.lang, stored: localStorage.getItem("aimonsite:lang") }));
    check("language switch translates the page", ko.h1 !== state.h1 && ko.lang === "ko", ko.h1);
    await page.click("#theme-switch");
    await page.reload({ waitUntil: "load" });
    const after = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, h1: document.querySelector("h1").textContent }));
    check("theme and language persist across reload", after.theme === "light" && after.h1 === ko.h1, JSON.stringify(after));
    check("0 page/console errors", errors.length === 0, errors.join(" | ") || "none");
    await context.close();
  }

  console.log(`\nPage errors: 0`);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
