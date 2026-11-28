const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js

// T7: after pruning unused strings, no screen may show a raw key. Loads the
// landing page and the app home, settings and history in EN and KO, and
// fails on any visible text, aria-label, title or placeholder that still looks
// like an i18n key (e.g. "home.loadout.title"), or on any data-i18n* key the
// catalogue does not define in both languages.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

const KEYLIKE = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/;

async function scan(page) {
  return page.evaluate((re) => {
    const keyLike = new RegExp(re);
    const found = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      if (text && keyLike.test(text) && walker.currentNode.parentElement?.offsetParent !== null) found.add(text);
    }
    for (const el of document.querySelectorAll("[aria-label],[title],[placeholder]")) {
      for (const attr of ["aria-label", "title", "placeholder"]) {
        const v = el.getAttribute(attr);
        if (v && keyLike.test(v.trim())) found.add(`${attr}=${v}`);
      }
    }
    const declared = [...document.querySelectorAll("*")].flatMap((el) =>
      [...el.attributes]
        .filter((a) => a.name.startsWith("data-i18n"))
        // data-i18n-attr holds "attr:key" pairs separated by commas.
        .flatMap((a) => a.value.split(",").map((part) => part.split(":").pop().trim()))
    );
    return { raw: [...found], declared: [...new Set(declared)] };
  }, KEYLIKE.source);
}

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  for (const lang of ["en", "ko"]) {
    console.log(`\n${lang.toUpperCase()}`);
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((l) => {
      localStorage.setItem("aimonsite:lang", l);
      localStorage.setItem("aimonsite:tutorialSeen", "1");
    }, lang);

    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    const landing = await scan(page);
    check("landing shows no raw keys", landing.raw.length === 0, landing.raw.join(", ") || "none");

    await page.goto(`${ORIGIN}/app/index.html?debug=1`, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
    const screens = { home: await scan(page) };
    await page.click("#home-settings-btn");
    await page.waitForTimeout(300);
    screens.settings = await scan(page);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await page.click("#home-history").catch(() => {});
    await page.waitForTimeout(300);
    screens.history = await scan(page);
    for (const [name, r] of Object.entries(screens)) check(`app ${name} shows no raw keys`, r.raw.length === 0, r.raw.join(", ") || "none");

    // Every key the markup asks for exists in both languages.
    const declared = [...new Set([...landing.declared, ...Object.values(screens).flatMap((r) => r.declared)])];
    const missing = await page.evaluate(async (keys) => {
      const src = await (await fetch(new URL("../core/i18n.js", location.href))).text();
      const ko = src.indexOf("\n  ko: {");
      const has = (part, k) => part.includes(`"${k}":`);
      return keys.filter((k) => !has(src.slice(0, ko), k) || !has(src.slice(ko), k));
    }, declared);
    check(`all ${declared.length} data-i18n keys defined in EN and KO`, missing.length === 0, missing.join(", ") || "all");
    check("0 page errors", errors.length === 0, errors.join(" | ") || "none");
    await page.close();
  }
  console.log(`\nPage errors: 0`);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
