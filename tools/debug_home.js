const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js

// Covers the home screen's own surface: that starting a drill goes straight
// into the range, the two range switches mirrored from Settings, and the
// account control — including the thing that prompted it, which is that
// signing out used to leave no trace on screen at all. Run `npm run serve`
// first.
//
// The account half reuses the mocked Supabase from tools/debug_auth.js so it
// runs without a project.

const BASE = (process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`) + "/app/index.html?debug=1";
const FAKE_URL = "https://project.supabase.test";

let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

const USER = {
  id: "11111111-2222-3333-4444-555555555555",
  email: "player@example.com",
  user_metadata: { full_name: "Test Player" },
};

let configured = false;
let loggedOut = false;

function json(route, body, status = 200) {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function installRoutes(page) {
  await page.route("**/core/backend/config.js", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: configured
        ? `export const SUPABASE_URL = ${JSON.stringify(FAKE_URL)};
export const SUPABASE_ANON_KEY = "anon-key";
export function isConfigured() { return true; }
`
        : `export const SUPABASE_URL = "";
export const SUPABASE_ANON_KEY = "";
export function isConfigured() { return false; }
`,
    })
  );

  await page.route(`${FAKE_URL}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/auth/v1/authorize") {
      const back = new URL(url.searchParams.get("redirect_to"));
      back.searchParams.set("code", "auth-code-123");
      return route.fulfill({ status: 302, headers: { location: back.toString() } });
    }
    if (url.pathname === "/auth/v1/token") {
      return json(route, { access_token: "access-token-1", refresh_token: "r1", expires_in: 3600, user: USER });
    }
    if (url.pathname === "/auth/v1/logout") {
      loggedOut = true;
      return json(route, {}, 204);
    }
    if (url.pathname === "/rest/v1/profiles") return json(route, [{ display_name: "Test Player", is_admin: false }]);
    return json(route, []);
  });
}

async function open(page) {
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  await page.waitForTimeout(500);
}

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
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
  page.on("pageerror", (err) => {
    failures++;
    console.log(`  [FAIL] page error — ${err.message}`);
  });
  await installRoutes(page);

  console.log("\n1. The loadout panel shows the equipped weapon (D1 §6)");
  await open(page);
  // T2 brought the loadout back as a read-out beside the drills: the weapon is
  // still changed in the range with B (debug_weapons.js section 9) or, once T6
  // wires it, from this panel.
  await page.waitForFunction(() => document.getElementById("loadout-thumb").getAttribute("src"), null, { timeout: 10000 }).catch(() => {});
  const loadout = await page.evaluate(() => ({
    name: document.getElementById("loadout-name").textContent,
    cls: document.getElementById("loadout-class").textContent,
    specs: document.getElementById("loadout-specs").textContent,
    swatches: document.querySelectorAll("#loadout-skins .loadout-swatch").length,
    thumb: Boolean(document.getElementById("loadout-thumb").getAttribute("src")),
    previews: [...document.querySelectorAll(".mode-vis")].filter((c) => c.width > 1).length,
  }));
  check("names the equipped weapon and its class", loadout.name.length > 0 && loadout.cls.length > 0, `${loadout.name} / ${loadout.cls}`);
  check("shows rate and magazine", /rpm/.test(loadout.specs), loadout.specs);
  check("offers the default finish and the skin", loadout.swatches === 2, String(loadout.swatches));
  check("shows a rendered thumbnail", loadout.thumb);
  check("every drill tile has a live preview", loadout.previews === 4, String(loadout.previews));
  // D1 §6: Start is on screen without scrolling, at desktop and narrow widths.
  for (const [w, h] of [[1440, 900], [900, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    const box = await page.evaluate(() => {
      const r = document.getElementById("home-start").getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, vh: innerHeight };
    });
    check(`Start is visible without scrolling at ${w}×${h}`, box.top >= 0 && box.bottom <= box.vh, JSON.stringify(box));
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  console.log("\n2. Starting a drill goes straight into the range");
  await page.click('.mode-card[data-mode="gridshot"]');
  await page.click("#home-start");
  await page.waitForTimeout(500);
  check("the picker does not stand in the way", await page.$eval("#weapon-screen", (el) => el.classList.contains("hidden")));
  check("the home screen is left", await page.$eval("#home-screen", (el) => el.classList.contains("hidden")));
  check("and the range is waiting to be clicked into", await page.$eval("#start-prompt", (el) => !el.classList.contains("hidden")));

  await open(page);

  console.log("\n3. The two range switches live here and only here");
  await page.click("#home-human-switch");
  await page.waitForTimeout(150);
  check(
    "turning Human Targets on from the home screen persists",
    await page.evaluate(() => JSON.parse(localStorage.getItem("aimonsite:rangeConfig")).humanTargets === true)
  );
  await page.click("#home-magazine-switch");
  await page.waitForTimeout(150);
  check(
    "so does the Magazine Limit",
    await page.evaluate(() => JSON.parse(localStorage.getItem("aimonsite:rangeConfig")).magazineLimit === true)
  );

  // They used to be duplicated under Settings, which meant two switches for
  // one setting and two places to have to look for it.
  await page.click("#home-settings-btn");
  await page.waitForTimeout(200);
  check(
    "Settings no longer carries a second copy of either",
    await page.$eval("#settings-screen", (el) => el.querySelector("#human-targets-switch") === null && el.querySelector("#magazine-switch") === null)
  );

  await page.click("#settings-back");
  await page.waitForTimeout(250);
  check(
    "and the home screen still reads them back correctly",
    (await page.$eval("#home-human-switch", (el) => el.getAttribute("aria-checked"))) === "true" &&
      (await page.$eval("#home-magazine-switch", (el) => el.getAttribute("aria-checked"))) === "true"
  );

  console.log("\n4. With no backend, the account control is absent");
  check("no account row", await page.$eval("#account-row", (el) => el.classList.contains("hidden")));

  console.log("\n5. Signed in, the account sits above Settings");
  configured = true;
  await open(page);
  check(
    "the sign-in button is in the sidebar footer",
    await page.$eval("#account-signin", (el) => el.closest(".sidebar-footer") !== null)
  );
  check(
    "directly above Settings",
    await page.evaluate(() => {
      const footer = document.querySelector(".sidebar-footer");
      const kids = [...footer.children];
      return kids.indexOf(document.getElementById("account-row")) < kids.indexOf(document.getElementById("home-settings-btn"));
    })
  );

  await page.click("#account-signin");
  await page.waitForTimeout(900);
  check("signing in shows the account chip", await page.$eval("#account-signed-in", (el) => !el.classList.contains("hidden")));
  check("with the account name", (await page.$eval("#account-name", (el) => el.textContent)) === "Test Player");
  check(
    "and says so",
    (await page.$eval("#toast-host", (el) => el.textContent)).includes("Test Player"),
    await page.$eval("#toast-host", (el) => el.textContent)
  );

  console.log("\n6. Signing out is visible");
  await page.click("#account-menu-button");
  await page.waitForTimeout(200);
  check("the menu opens with the address in it", await page.$eval("#account-menu-email", (el) => el.textContent === "player@example.com"));

  await page.click("#account-signout");
  await page.waitForTimeout(600);
  check("the server session is revoked", loggedOut);
  check("the chip is replaced by the sign-in button", await page.$eval("#account-signin", (el) => !el.classList.contains("hidden")));
  check("the menu is closed", await page.$eval("#account-menu", (el) => el.classList.contains("hidden")));
  const toast = await page.$eval("#toast-host", (el) => el.textContent.trim());
  check("and a confirmation is shown — the whole point of this pass", toast.length > 0, toast);

  // ---------------------------------------------------------------- T19: glass
  console.log("\n7. T19 home glass: T18 tokens, glass surfaces, dark + light, contrast");

  // WCAG contrast, effective background composited through ancestors incl.
  // translucent glass over a worst-case accent-glowed --bg-range base; scoped
  // to the home screen. (Same model as tools/debug_landing.js T18 audit.)
  const CONTRAST_AUDIT_HOME = `(() => {
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    const lin = (c) => { c = clamp01(c / 255); return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const lum = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    const over = (fg, bg) => { const a = clamp01(fg.a ?? 1); return { r: a * fg.r + (1 - a) * bg.r, g: a * fg.g + (1 - a) * bg.g, b: a * fg.b + (1 - a) * bg.b, a: 1 }; };
    const cvs = document.createElement("canvas"); cvs.width = cvs.height = 1;
    const cx = cvs.getContext("2d", { willReadFrequently: true });
    function norm(str) {
      if (!str || str === "transparent") return str === "transparent" ? { r: 0, g: 0, b: 0, a: 0 } : null;
      cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = str; cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    }
    const root = document.documentElement;
    const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
    const rootCS = getComputedStyle(root);
    const accent = norm(rootCS.getPropertyValue("--accent").trim()) || { r: 79, g: 142, b: 247, a: 1 };
    const range = norm(rootCS.getPropertyValue("--bg-range").trim()) || { r: 11, g: 13, b: 17, a: 1 };
    const glowAlpha = clamp01(num(rootCS.getPropertyValue("--glass-glow-alpha").trim(), 0.35));
    const base = over({ ...accent, a: glowAlpha }, { ...range, a: 1 });
    const home = document.getElementById("home-screen");
    function effectiveBg(el) {
      const layers = []; let cur = el;
      while (cur && cur !== document.body) { const bg = norm(getComputedStyle(cur).backgroundColor); if (bg && bg.a > 0.001) layers.push(bg); cur = cur.parentElement; }
      let bg = base; for (const layer of layers.reverse()) bg = over(layer, bg); return bg;
    }
    const results = [];
    const els = [...home.querySelectorAll("*")].filter((el) => {
      if (el.closest("[aria-hidden=true]")) return false;
      if (el.tagName === "CANVAS" || el.closest("svg") || el.tagName === "SCRIPT" || el.tagName === "STYLE") return false;
      const s = getComputedStyle(el);
      if (s.visibility === "hidden" || s.display === "none" || num(s.opacity, 1) === 0) return false;
      if (!el.getClientRects().length) return false;
      return [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    });
    for (const el of els) {
      const s = getComputedStyle(el); const fgColor = norm(s.color); if (!fgColor) continue;
      const bg = effectiveBg(el); const fg = over(fgColor, bg); const r = ratio(fg, bg);
      const fontPx = num(s.fontSize, 15), bold = num(s.fontWeight, 400) >= 700;
      const large = fontPx >= 24 || (fontPx >= 18.66 && bold);
      results.push({ ratio: Math.round(r * 100) / 100, need: large ? 3 : 4.5, text: el.textContent.trim().slice(0, 40), tag: el.tagName.toLowerCase(), cls: el.className || "" });
    }
    return results;
  })()`;

  const GLASS_TOKENS = ["--glass-bg", "--glass-bg-strong", "--glass-border", "--glass-highlight", "--glass-blur", "--glass-glow-alpha"];
  const countBlurred = () =>
    page.evaluate(() => {
      const home = document.getElementById("home-screen");
      return [...home.querySelectorAll("*")]
        .filter((el) => {
          const s = getComputedStyle(el);
          if (s.visibility === "hidden" || s.display === "none") return false;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return false;
          if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
          const bf = s.backdropFilter || s.webkitBackdropFilter || "none";
          return bf && bf !== "none";
        })
        .map((el) => el.id || el.className || el.tagName);
    });

  async function auditHomeContrast(label) {
    const results = await page.evaluate(CONTRAST_AUDIT_HOME);
    const failing = results.filter((r) => r.ratio < r.need);
    check(`${label}: text contrast >= 4.5:1 (${results.length} text elements, worst-case backdrop)`,
      failing.length === 0,
      failing.length ? failing.slice(0, 6).map((f) => `${f.ratio}<${f.need} "${f.text}" ${f.tag}.${f.cls}`).join(" | ") : `min ${Math.min(...results.map((r) => r.ratio)).toFixed(2)}`);
  }

  for (const theme of ["dark", "light"]) {
    await open(page);
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    await page.waitForTimeout(150);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);

    const tokens = await page.evaluate((names) => {
      const cs = getComputedStyle(document.documentElement);
      return Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()]));
    }, GLASS_TOKENS);
    check(`${theme}: six T18 glass tokens are defined`, Object.values(tokens).every((v) => v.length > 0), JSON.stringify(tokens));

    const glass = await page.evaluate(() => {
      const bf = (sel) => { const el = document.querySelector(sel); return el ? (getComputedStyle(el).backdropFilter || "none") : null; };
      const bg = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).backgroundColor : null; };
      const card = document.querySelector(".home-mode-grid .mode-card");
      return {
        sidebar: bf(".app-sidebar"),
        loadout: bf(".home-loadout"),
        grid: bf(".home-mode-grid"),
        cardBlur: bf(".home-mode-grid .mode-card"),
        cardBg: bg(".home-mode-grid .mode-card"),
        cardBorder: card ? getComputedStyle(card).borderColor : null,
        configBlur: bf(".home-config"),
        configBg: bg(".home-config"),
        screenBg: bg("#home-screen"),
      };
    });
    check(`${theme}: glass blur on sidebar`, glass.sidebar && glass.sidebar !== "none", String(glass.sidebar));
    check(`${theme}: glass blur on loadout`, glass.loadout && glass.loadout !== "none", String(glass.loadout));
    check(`${theme}: drill cards are glass (translucent tint + border, shared blur)`, !!glass.cardBg && !/transparent|rgba\(0, 0, 0, 0\)/.test(glass.cardBg) && !!glass.cardBorder, `${glass.cardBg} / ${glass.cardBorder}`);
    check(`${theme}: drill-card group shares one blurred surface`, glass.grid && glass.grid !== "none" && glass.cardBlur === "none", `${glass.grid} / card ${glass.cardBlur}`);
    check(`${theme}: home-config stays solid (not glass)`, glass.configBlur === "none", String(glass.configBlur));

    const blurred = await countBlurred();
    check(`${theme}: at most 3 blurred surfaces in view`, blurred.length <= 3, `${blurred.length}: ${blurred.join(", ")}`);
    check(`${theme}: sidebar + loadout + drill-card group are the blurred surfaces`,
      blurred.some((c) => /app-sidebar/.test(c)) && blurred.some((c) => /home-loadout/.test(c)) && blurred.some((c) => /home-mode-grid/.test(c)),
      blurred.join(", "));

    // No scroll-driven animation on the launcher home (PLAN §4.4).
    const homeMotion = await page.evaluate(() => {
      const home = document.getElementById("home-screen");
      return [...home.querySelectorAll("*")].some((el) => {
        const s = getComputedStyle(el);
        return s.animationTimeline && s.animationTimeline !== "auto" && s.animationName !== "none";
      });
    });
    check(`${theme}: no scroll-driven animation on home`, !homeMotion);

    await auditHomeContrast(`${theme}`);
  }

  // MF-1 (T19-r1): solid fallback under prefers-contrast: more (shares the block
  // with prefers-reduced-transparency: reduce). Every glass surface — incl.
  // `.home-mode-grid .mode-card.selected` — is fully opaque (alpha 1), unblurred,
  // noise `::before` hidden; selected drill card border is `--border-ui`.
  const SOLID_FALLBACK = `(() => {
    const norm = (str) => {
      if (!str || str === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
      const cvs = document.createElement("canvas"); cvs.width = cvs.height = 1;
      const cx = cvs.getContext("2d", { willReadFrequently: true });
      cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = str; cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    };
    const surfaces = [".app-sidebar", ".home-loadout", ".home-mode-grid", ".home-mode-grid .mode-card", ".home-mode-grid .mode-card.selected"];
    const borderUi = norm(getComputedStyle(document.documentElement).getPropertyValue("--border-ui").trim());
    const near = (a, b) => Math.abs(a - b) <= 1;
    return {
      contrastMore: matchMedia("(prefers-contrast: more)").matches,
      surfaces: surfaces.map((sel) => {
        const el = document.querySelector(sel);
        if (!el) return { sel, missing: true };
        const s = getComputedStyle(el);
        const before = getComputedStyle(el, "::before");
        const bg = norm(s.backgroundColor);
        const border = norm(s.borderTopColor);
        const noiseHidden = before.display === "none" || before.content === "none" || before.content === "normal" || before.backgroundImage === "none" || before.opacity === "0";
        const borderMatchesUi = !!borderUi && border.a >= 1 && near(border.r, borderUi.r) && near(border.g, borderUi.g) && near(border.b, borderUi.b);
        return { sel, alpha: bg.a, backgroundColor: s.backgroundColor, backdropFilter: s.backdropFilter || s.webkitBackdropFilter || "none", noiseHidden, borderMatchesUi, borderTopColor: s.borderTopColor };
      }),
    };
  })()`;

  await page.emulateMedia({ contrast: "more", reducedMotion: "reduce" }); // reducedMotion kills transitions for a stable read
  for (const theme of ["dark", "light"]) {
    await open(page);
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    const solid = await page.evaluate(SOLID_FALLBACK);
    check(`prefers-contrast: more (${theme}): prefers-contrast active`, solid.contrastMore);
    for (const s of solid.surfaces) {
      check(`prefers-contrast: more (${theme}): ${s.sel} solid (alpha 1, no blur, no noise)`,
        !s.missing && s.alpha === 1 && s.backdropFilter === "none" && s.noiseHidden, JSON.stringify(s));
    }
    const selected = solid.surfaces.find((s) => s.sel === ".home-mode-grid .mode-card.selected");
    check(`prefers-contrast: more (${theme}): selected drill card border is --border-ui`, !!selected && !selected.missing && selected.borderMatchesUi, JSON.stringify(selected));
  }
  await page.emulateMedia({ contrast: "no-preference", reducedMotion: "no-preference" });

  // V Inspect controls hint, KO + EN.
  await open(page);
  const inspectEN = await page.evaluate(() => {
    const key = document.querySelector('[data-i18n="controls.inspect"]');
    const kbdV = [...document.querySelectorAll("kbd")].some((k) => k.textContent.trim() === "V");
    const startKeys = document.querySelector(".start-prompt-keys");
    const homeControls = document.querySelector(".home-controls");
    return {
      key: key ? key.textContent.trim() : null,
      kbdV,
      startPromptHasV: !!startKeys && startKeys.textContent.includes("V"),
      startPromptHasInspect: !!startKeys && !!startKeys.querySelector('[data-i18n="controls.inspect"]'),
      homeHasV: !!homeControls && [...homeControls.querySelectorAll("kbd")].some((k) => k.textContent.trim() === "V"),
      homeHasInspect: !!homeControls && !!homeControls.querySelector('[data-i18n="controls.inspect"]'),
      homeInspectLabel: homeControls ? (homeControls.querySelector('[data-i18n="controls.inspect"]') || {}).textContent : null,
    };
  });
  check("EN: <kbd>V</kbd> keycap present", inspectEN.kbdV);
  check("EN: controls.inspect key used", inspectEN.key === "Inspect" && inspectEN.homeHasInspect, String(inspectEN.key));
  check("EN: home controls hint lists V Inspect", inspectEN.homeHasV && inspectEN.homeHasInspect && /Inspect/.test(inspectEN.homeInspectLabel || ""), JSON.stringify(inspectEN));
  check("EN: #start-prompt keys list V Inspect", inspectEN.startPromptHasV && inspectEN.startPromptHasInspect, JSON.stringify(inspectEN));

  // KO: switch language via i18n storage + reload.
  await page.evaluate(() => localStorage.setItem("aimonsite:lang", "ko"));
  await open(page);
  const inspectKO = await page.evaluate(() => {
    const home = document.querySelector(".home-controls [data-i18n='controls.inspect']");
    const start = document.querySelector(".start-prompt-keys [data-i18n='controls.inspect']");
    return { home: home ? home.textContent.trim() : null, start: start ? start.textContent.trim() : null, lang: document.documentElement.lang };
  });
  check("KO: controls.inspect translated", !!inspectKO.home && inspectKO.home !== "Inspect" && !/controls\./.test(inspectKO.home), JSON.stringify(inspectKO));
  check("KO: #start-prompt uses same key", !!inspectKO.start && inspectKO.start === inspectKO.home, JSON.stringify(inspectKO));
  await page.evaluate(() => localStorage.setItem("aimonsite:lang", "en"));

  // Desktop shell is generated from app/index.html (T19 keys + hint carry over).
  const desktop = await page.evaluate(() => document.documentElement.dataset.theme); // sanity after reloads
  check("reloads still fine", typeof desktop === "string");

  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
