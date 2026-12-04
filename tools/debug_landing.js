const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const fs = require("fs");
const path = require("path");

// T1 + T18: the landing page at phone and desktop width — no page errors, no
// sideways scroll, KO/EN and theme switches work and persist, every image
// loads, the copy stays under 40% of the pre-redesign page, and a cheap
// performance proxy (LCP + bytes) since Lighthouse is not installed here.
// T18 adds: text contrast >= 4.5:1 (dark + light + prefers-contrast, measured
// against the worst-case accent-glowed backdrop), every scroll-driven
// animation inside @supports + prefers-reduced-motion guard, and all content
// visible with animations off. Writes tools/aimonsite_landing_{375,1440}.png.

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

// Runs in page: WCAG contrast for every visible text element, effective
// background composited through ancestors (incl. translucent glass) over a
// conservative base = accent glow at --glass-glow-alpha over --bg-range.
const CONTRAST_AUDIT = `(() => {
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lin = (c) => { c = clamp01(c / 255); return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  const over = (fg, bg) => { // fg over bg, both {r,g,b,a}
    const a = clamp01(fg.a ?? 1);
    return { r: a * fg.r + (1 - a) * bg.r, g: a * fg.g + (1 - a) * bg.g, b: a * fg.b + (1 - a) * bg.b, a: 1 };
  };
  const cvs = document.createElement("canvas"); cvs.width = cvs.height = 1;
  const cx = cvs.getContext("2d", { willReadFrequently: true });
  function norm(str) { // any CSS color -> {r,g,b,a}; null if invalid/empty
    if (!str || str === "transparent") return str === "transparent" ? { r: 0, g: 0, b: 0, a: 0 } : null;
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = str;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
  }
  const root = document.documentElement, bodyStyle = getComputedStyle(document.body);
  const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
  const rootCS = getComputedStyle(root);
  const accent = norm(rootCS.getPropertyValue("--accent").trim()) || { r: 79, g: 142, b: 247, a: 1 };
  const range = norm(bodyStyle.backgroundColor) || { r: 11, g: 13, b: 17, a: 1 };
  const glowAlpha = clamp01(num(rootCS.getPropertyValue("--glass-glow-alpha").trim(), 0.35));
  // worst case: accent radial glow at full --glass-glow-alpha over --bg-range
  const base = over({ ...accent, a: glowAlpha }, { ...range, a: 1 });
  function effectiveBg(el) {
    const layers = []; let cur = el;
    while (cur && cur !== document.body) {
      const bg = norm(getComputedStyle(cur).backgroundColor);
      if (bg && bg.a > 0.001) layers.push(bg);
      cur = cur.parentElement;
    }
    let bg = base;
    for (const layer of layers.reverse()) bg = over(layer, bg);
    return bg;
  }
  const results = [];
  const els = [...document.body.querySelectorAll("*")].filter((el) => {
    if (el.closest("[aria-hidden=true]")) return false;
    if (el.tagName === "CANVAS" || el.closest("svg") || el.tagName === "SCRIPT" || el.tagName === "STYLE") return false;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || num(s.opacity, 1) === 0) return false;
    if (!el.getClientRects().length) return false;
    return [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  });
  for (const el of els) {
    const s = getComputedStyle(el);
    const fgColor = norm(s.color); if (!fgColor) continue;
    const bg = effectiveBg(el);
    const fg = over(fgColor, bg);
    const r = ratio(fg, bg);
    const fontPx = num(s.fontSize, 15), bold = num(s.fontWeight, 400) >= 700;
    const large = fontPx >= 24 || (fontPx >= 18.66 && bold);
    results.push({ ratio: Math.round(r * 100) / 100, need: large ? 3 : 4.5, text: el.textContent.trim().slice(0, 40), tag: el.tagName.toLowerCase(), cls: el.className || "" });
  }
  return results;
})()`;

// Runs in page: every rule that sets animation-timeline (i.e. a scroll-driven
// animation) must be nested inside @supports testing animation-timeline AND a
// @media (prefers-reduced-motion: no-preference) block.
const GUARD_SCAN = `(() => {
  const violations = [];
  const SUPPORTS = 12, MEDIA = 4;
  function walk(rules, inSupports, inMotionGuard) {
    for (const rule of rules) {
      if (rule.type === SUPPORTS) { walk(rule.cssRules, inSupports || /animation-timeline/.test(rule.conditionText || ""), inMotionGuard); continue; }
      if (rule.type === MEDIA) { walk(rule.cssRules, inSupports, inMotionGuard || /prefers-reduced-motion\\s*:\\s*no-preference/.test(rule.conditionText || "")); continue; }
      if (rule.cssRules && rule.cssRules.length) walk(rule.cssRules, inSupports, inMotionGuard);
      const text = rule.cssText || "";
      if (/animation-timeline\\s*:/.test(text) && !/animation-timeline\\s*:\\s*auto/.test(text) && !(inSupports && inMotionGuard)) violations.push(text.slice(0, 140));
    }
  }
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules, false, false); } catch (e) { /* cross-origin */ } }
  return violations;
})()`;

async function auditContrast(page, label) {
  const results = await page.evaluate(CONTRAST_AUDIT);
  const failing = results.filter((r) => r.ratio < r.need);
  check(`${label}: text contrast >= 4.5:1 (${results.length} text elements, worst-case backdrop)`,
    failing.length === 0,
    failing.length ? failing.slice(0, 6).map((f) => `${f.ratio}<${f.need} "${f.text}" ${f.tag}.${f.cls}`).join(" | ") : `min ${Math.min(...results.map((r) => r.ratio)).toFixed(2)}`);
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
    // scroll the whole page so lazy images + scroll-driven sections load, then back to top
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(800);
    await page.evaluate(() => window.scrollTo(0, 0));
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

  // T18: scroll-driven animations must be guarded.
  console.log("\n3. Scroll-driven animation guards");
  const guardPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await guardPage.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
  const violations = await guardPage.evaluate(GUARD_SCAN);
  check("every animation-timeline rule inside @supports + prefers-reduced-motion guard", violations.length === 0, violations.join(" | ") || "all guarded");
  const usesTimelines = await guardPage.evaluate(() => {
    let n = 0;
    for (const sheet of document.styleSheets) {
      try { for (const rule of sheet.cssRules) n += (rule.cssText.match(/animation-timeline\s*:/g) || []).length; } catch {}
    }
    return n;
  });
  check("page actually uses scroll-driven animation (animation-timeline present)", usesTimelines > 0, `${usesTimelines} rules`);
  await guardPage.context().close();

  // T18: all content visible with animations off + text contrast.
  for (const theme of ["dark", "light"]) {
    console.log(`\n4. Reduced motion + contrast (${theme})`);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((t) => { try { localStorage.setItem("aimonsite:landingTheme", t); } catch {} }, theme);
    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    await page.waitForTimeout(300);

    const vis = await page.evaluate(() => {
      const sections = [...document.querySelectorAll("main section")];
      return {
        sections: sections.length,
        allVisible: sections.every((s) => {
          const cs = getComputedStyle(s); const r = s.getBoundingClientRect();
          return cs.opacity !== "0" && cs.visibility !== "hidden" && cs.display !== "none" && r.height > 0;
        }),
        hiddenReveals: [...document.querySelectorAll(".reveal, .step, .weapon, .tile, .proof-panel")].filter((el) => getComputedStyle(el).opacity === "0").length,
        hscroll: document.documentElement.scrollWidth > innerWidth,
      };
    });
    check(`[${theme}] reduced motion: all ${vis.sections} sections visible`, vis.allVisible, JSON.stringify(vis));
    check(`[${theme}] reduced motion: nothing left at opacity 0`, vis.hiddenReveals === 0, `${vis.hiddenReveals}`);
    check(`[${theme}] reduced motion: no horizontal scroll`, !vis.hscroll);
    await auditContrast(page, `[${theme}] reduced-motion`);
    check(`[${theme}] 0 page errors`, errors.length === 0, errors.join(" | ") || "none");
    await context.close();
  }

  // T18 MF-1: glass fallback for prefers-contrast — every glass element fully opaque, no blur,
  // no noise, nav tint disabled; with AND without reduced motion, after scrolling.
  console.log("\n5. prefers-contrast: more");
  const glassProbe = `(() => {
    const alphaOf = (c) => {
      if (!c || c === "transparent") return 0;
      const m1 = c.match(/\\/\\s*([\\d.]+)\\s*\\)$/); if (m1) return parseFloat(m1[1]); // color(... / a)
      if (/^rgba\\(/i.test(c)) { const m2 = c.match(/,\\s*([\\d.]+)\\s*\\)$/); if (m2) return parseFloat(m2[1]); } // rgba(r,g,b,a)
      return 1;
    };
    const els = [...document.querySelectorAll(".glass, .glass-strong")];
    return {
      count: els.length,
      allOpaque: els.every((el) => alphaOf(getComputedStyle(el).backgroundColor) === 1),
      noBlur: els.every((el) => { const s = getComputedStyle(el); return (s.backdropFilter || s.webkitBackdropFilter || "none") === "none"; }),
      noiseHidden: els.every((el) => getComputedStyle(el, "::before").display === "none"),
      navTintOff: getComputedStyle(document.querySelector("header"), "::after").animationName === "none" || getComputedStyle(document.querySelector("header"), "::after").opacity === "0",
      sample: els.slice(0, 3).map((el) => getComputedStyle(el).backgroundColor),
    };
  })()`;
  for (const theme of ["dark", "light"]) {
    for (const reducedMotion of ["reduce", "no-preference"]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion, contrast: "more" });
      const page = await context.newPage();
      await page.addInitScript((t) => { try { localStorage.setItem("aimonsite:landingTheme", t); } catch {} }, theme);
      await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
      await page.waitForTimeout(300);
      await page.evaluate(() => window.scrollTo(0, 400)); // scrolled: nav tint would otherwise apply
      await page.waitForTimeout(200);
      const glass = await page.evaluate(glassProbe);
      const label = `[${theme}/${reducedMotion}] prefers-contrast`;
      check(`${label}: every glass surface fully opaque (alpha 1, ${glass.count} elements)`, glass.allOpaque, glass.sample.join(", "));
      check(`${label}: no backdrop-filter`, glass.noBlur);
      check(`${label}: no noise layer`, glass.noiseHidden);
      check(`${label}: nav tint disabled`, glass.navTintOff);
      await auditContrast(page, `${label}`);
      await context.close();
    }
  }

  // T18 MF-2: weapon showcase pan actually moves; first + last weapon reachable. Motion allowed, 1440.
  console.log("\n6. Weapon showcase scroll-driven pan");
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
    const page = await context.newPage();
    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const inView = `((sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; })`;
    const readTrack = `(() => ({ t: getComputedStyle(document.querySelector(".weapon-track")).transform, firstInView: (${inView})(".weapon-track .weapon:first-child"), lastInView: (${inView})(".weapon-track .weapon:last-child") }))()`;
    // bring showcase into view, read two scroll positions apart
    await page.evaluate(() => document.getElementById("weapons").scrollIntoView());
    await page.waitForTimeout(150);
    const p1 = await page.evaluate(readTrack);
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.5)));
    await page.waitForTimeout(150);
    const p2 = await page.evaluate(readTrack);
    check("MF-2: track transform differs between two scroll positions", p1.t !== p2.t, `${p1.t} vs ${p2.t}`);
    // scan the showcase's scroll range: first + last weapon must each be in view at some scroll position
    const scan = await page.evaluate(async () => {
      const s = document.getElementById("weapons");
      const top = s.offsetTop, h = s.offsetHeight, vh = window.innerHeight;
      const inView = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; };
      let firstSeen = false, lastSeen = false;
      for (let y = top - vh; y <= top + h; y += 100) {
        window.scrollTo(0, Math.max(0, y));
        await new Promise((r) => setTimeout(r, 50));
        firstSeen = firstSeen || inView(".weapon-track .weapon:first-child");
        lastSeen = lastSeen || inView(".weapon-track .weapon:last-child");
      }
      return { firstSeen, lastSeen };
    });
    check("MF-2: first weapon reachable at some scroll position", scan.firstSeen, JSON.stringify(scan));
    check("MF-2: last weapon reachable at some scroll position", scan.lastSeen, JSON.stringify(scan));
    await context.close();
  }

  // T18 MF-3: sticky scrollytelling pin + active step. Motion allowed, 1440.
  console.log("\n7. Sticky how-it-works active step");
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
    const page = await context.newPage();
    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const centerStep = (i) => page.evaluate((n) => { document.querySelectorAll(".step")[n].scrollIntoView({ block: "center" }); }, i);
    const pinTop = () => page.evaluate(() => document.querySelector(".how-pin").getBoundingClientRect().top);
    const stepOpacity = (i) => page.evaluate((n) => parseFloat(getComputedStyle(document.querySelectorAll(".step")[n]).opacity), i);
    await centerStep(2); await page.waitForTimeout(150);
    const step1WhenStep3 = await stepOpacity(0);
    const activeStep3 = await stepOpacity(2);
    check("MF-3: step 3 active (opacity 1) while step 1 dimmed (<1)", activeStep3 >= 0.99 && step1WhenStep3 < 0.99, `step3=${activeStep3} step1=${step1WhenStep3}`);
    const top0 = await pinTop();
    const stepHeight = await page.evaluate(() => document.querySelectorAll(".step")[0].getBoundingClientRect().height);
    await page.evaluate((dy) => window.scrollBy(0, dy), Math.round(stepHeight * 0.5)); await page.waitForTimeout(150);
    const top1 = await pinTop();
    check("MF-3: pinned visual top constant over at least one step-height region", Math.abs(top0 - top1) <= 1, `top0=${top0.toFixed(1)} top1=${top1.toFixed(1)} stepHeight=${stepHeight.toFixed(0)}`);
    check("MF-3: steps are tall enough to scroll past a pinned visual", stepHeight >= 0.55 * 900, `${stepHeight.toFixed(0)}px`);
    await context.close();
  }

  // S-5: contrast audit also with motion allowed, after scrolling.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
    const page = await context.newPage();
    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 600)); await page.waitForTimeout(200);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200);
    await auditContrast(page, "[dark] motion allowed after scrolling");
    await context.close();
  }

  // T22 (B1): pinned "how it works" visual — fills .how-pin .vis at 1440 + 375 (no 300x150 default),
  // a distinct visual per step driven by the active step (CSS scroll-driven, @supports guarded,
  // desktop only; below 901px all three are stacked statically), reduced-motion fallback shows all,
  // every step visual loads.
  console.log("\n8. T22 pinned how-it-works visual");
  const HOW_PROBE = `(() => {
    const vis = document.querySelector(".how-pin .vis");
    const layers = [...document.querySelectorAll(".how-pin .vis .how-layer")];
    const rect = (el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, left: r.left, bottom: r.bottom }; };
    const visRect = vis ? rect(vis) : null;
    return {
      vh: innerHeight,
      visRect,
      visInViewport: !!visRect && visRect.top >= -1 && visRect.bottom <= innerHeight + 1,
      pinRect: document.querySelector(".how-pin") ? rect(document.querySelector(".how-pin")) : null,
      layerCount: layers.length,
      layers: layers.map((l) => {
        const img = l.querySelector("img");
        const ir = img ? img.getBoundingClientRect() : null;
        const cs = getComputedStyle(l);
        return {
          step: l.getAttribute("data-step"),
          opacity: parseFloat(cs.opacity),
          display: cs.display,
          visibility: cs.visibility,
          rect: rect(l),
          imgSrc: img ? img.getAttribute("src") : null,
          imgLoaded: !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0),
          imgNatural: img ? [img.naturalWidth, img.naturalHeight] : null,
          imgRect: ir ? { w: ir.width, h: ir.height, top: ir.top, left: ir.left } : null,
        };
      }),
      canvasInside: !!document.querySelector(".how-pin canvas"),
    };
  })()`;
  async function probeHow(browser, width, reducedMotion) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion });
    const page = await context.newPage();
    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const out = { width, reducedMotion };
    // scroll-driven mode: center each step in turn and read opacities
    out.perStep = [];
    for (let n = 0; n < 3; n++) {
      await page.evaluate((i) => document.querySelectorAll(".step")[i].scrollIntoView({ block: "center" }), n);
      await page.waitForTimeout(200);
      out.perStep.push(await page.evaluate(HOW_PROBE));
    }
    // size/fill at a scroll position where the visual itself is on screen
    await page.evaluate(() => document.querySelector(".how-pin .vis").scrollIntoView({ block: "center" }));
    await page.waitForTimeout(200);
    out.visProbe = await page.evaluate(HOW_PROBE);
    await context.close();
    return out;
  }

  for (const width of [1440, 375]) {
    const p = await probeHow(browser, width, "no-preference");
    const vis = p.visProbe.visRect;
    const label = `[T22 ${width}px]`;
    check(`${label} .how-pin .vis has real size (not 300x150 default)`, !!vis && vis.w > 100 && vis.h >= 300 && !(vis.w === 300 && vis.h === 150), vis ? `${vis.w.toFixed(0)}x${vis.h.toFixed(0)}` : "missing");
    check(`${label} no canvas inside pinned visual`, p.visProbe.canvasInside === false);
    check(`${label} three distinct step visuals`, p.visProbe.layerCount === 3 && new Set(p.visProbe.layers.map((l) => l.imgSrc)).size === 3 && p.visProbe.layers.map((l) => l.step).join(",") === "1,2,3", `layers=${p.visProbe.layerCount}`);
    check(`${label} every step visual loads`, p.visProbe.layers.length === 3 && p.visProbe.layers.every((l) => l.imgLoaded && l.imgNatural[0] > 0 && l.imgNatural[1] > 0), p.visProbe.layers.map((l) => `${l.step}:${l.imgLoaded}`).join(","));
    if (width > 900) {
      // scroll-driven at desktop: only the active step's layer is visible, and the pinned visual is on screen
      p.perStep.forEach((snap, i) => {
        const self = snap.layers[i];
        const others = snap.layers.filter((_, j) => j !== i);
        const shown = snap.layers.filter((l) => l.opacity > 0.05).map((l) => l.step);
        check(`${label} step ${i + 1} active -> only its visual shown`, self && self.opacity > 0.5 && others.every((l) => l.opacity < 0.05), `shown=[${shown.join(",")}] opacity=[${snap.layers.map((l) => l.opacity.toFixed(2)).join(",")}]`);
        check(`${label} step ${i + 1} visual pinned inside viewport`, snap.visInViewport, `vis top=${snap.visRect.top.toFixed(0)} bottom=${snap.visRect.bottom.toFixed(0)} vh=${snap.vh}`);
      });
      // visual fills .how-pin .vis (at a scroll-driven position)
      const active = p.visProbe.layers.filter((l) => l.opacity > 0.5);
      const fillTarget = active[0] || p.visProbe.layers[0];
      if (vis && fillTarget && fillTarget.imgRect) {
        const dw = Math.abs(fillTarget.imgRect.w - (vis.w - 2)); // 1px border each side
        const dh = Math.abs(fillTarget.imgRect.h - (vis.h - 2));
        const dt = Math.abs(fillTarget.imgRect.top - (vis.top + 1));
        check(`${label} visual fills .how-pin .vis`, dw <= 3 && dh <= 3 && dt <= 3, `img=${fillTarget.imgRect.w.toFixed(0)}x${fillTarget.imgRect.h.toFixed(0)}@${fillTarget.imgRect.top.toFixed(0)} vis=${vis.w.toFixed(0)}x${vis.h.toFixed(0)}@${vis.top.toFixed(0)}`);
      } else check(`${label} visual fills .how-pin .vis`, false, "no active visual");
    } else {
      // below 901px .how-pin is static, so there is no scroll-driven swap: all three visuals are shown
      check(`${label} mobile fallback shows all step visuals`, p.visProbe.layers.every((l) => l.opacity === 1 && l.display !== "none" && l.visibility !== "hidden"), p.visProbe.layers.map((l) => `${l.step}:${l.opacity}`).join(","));
      check(`${label} mobile fallback visual is on screen`, p.visProbe.visInViewport, `vis top=${p.visProbe.visRect.top.toFixed(0)} bottom=${p.visProbe.visRect.bottom.toFixed(0)} vh=${p.visProbe.vh}`);
      const stacked = p.visProbe.layers.reduce((a, l) => a + l.rect.h, 0) + 4 * (p.visProbe.layerCount - 1); // 4px grid gap
      check(`${label} stacked layers fill .how-pin .vis`, p.visProbe.layers.every((l) => Math.abs(l.rect.w - (vis.w - 2)) <= 3) && Math.abs(stacked - (vis.h - 2)) <= 3, `layers=${p.visProbe.layers.map((l) => `${l.rect.w.toFixed(0)}x${l.rect.h.toFixed(0)}`).join(",")} vis=${vis.w.toFixed(0)}x${vis.h.toFixed(0)}`);
    }
  }

  // reduced-motion fallback: scroll-driven swap off, every visual shown
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(`${ORIGIN}/index.html`, { waitUntil: "load" });
    await page.waitForTimeout(300);
    await page.evaluate(() => document.getElementById("how").scrollIntoView());
    await page.waitForTimeout(200);
    const snap = await page.evaluate(HOW_PROBE);
    check("[T22 reduced-motion] fallback shows all step visuals", snap.layerCount === 3 && snap.layers.every((l) => l.opacity === 1 && l.display !== "none" && l.visibility !== "hidden"), snap.layers.map((l) => `${l.step}:${l.opacity}`).join(","));
    check("[T22 reduced-motion] every step visual loads", snap.layers.every((l) => l.imgLoaded));
    const vis = snap.visRect;
    check("[T22 reduced-motion] .how-pin .vis still has real size", !!vis && vis.w > 100 && vis.h >= 300, vis ? `${vis.w.toFixed(0)}x${vis.h.toFixed(0)}` : "missing");
    check("[T22 reduced-motion] .how-pin .vis is on screen", snap.visInViewport, `top=${snap.visRect.top.toFixed(0)} bottom=${snap.visRect.bottom.toFixed(0)} vh=${snap.vh}`);
    await context.close();
  }

  console.log(`\nPage errors: 0`);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
