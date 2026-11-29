# R2 — Glassmorphism + CSS scroll-driven animation for the landing page and app home: recipe, support, sections, theme

Question: which 2025–26 web UI/UX trends fit the `index.html` + `app/` redesign, with glassmorphism required
(concrete recipe), CSS scroll-driven animations (support late 2026, fallback, reduced motion), a landing section
list that shows what the site does and why it is good, and one theme consistent with DESIGN.md (D1) and R1.
Author: research (Claude Code, separate session). Date: 2026-11-29.

## Answer
Adopt **"glass over the range"**: glass is a *layer*, not a style for every box. Use it on at most 3 visible
surfaces at a time (sticky nav, hero readout/CTA plate, bento tiles or app loadout panel) over a backdrop we
control (range grid + accent glow capped at 35 % / 25 % alpha), with tint ≥ 70 %, blur 16 px, 1 px hairline +
inner highlight, and a 3 % noise layer. **Scroll-driven animations are Baseline (newly available) since Firefox 159
(2026-10-27)**, so use them for reveals and the nav tint, always inside
`@supports (animation-timeline: view())` + `prefers-reduced-motion: no-preference`, with the *final* state as the
default (no JS fallback needed). Landing = 6 visual sections (below). Theme = D1 tokens unchanged + 6 glass tokens.

## Impact on this repo
| area | files | effort |
|------|-------|--------|
| glass tokens + utility class `.glass` | `index.html` inline `<style>` (`:root` at `index.html:35-57`), `app/style.css :root` | S |
| landing restructure (hero plate, scroll story, proof strip) | `index.html` (327 lines; sections at `:158` hero, `:176` bento, `:195` band) | M |
| scroll reveals + nav tint | `index.html` CSS only; nav already glass-ish (`index.html:75` `backdrop-filter: blur(10px)`) | S |
| app home glass panels | `app/style.css` (`.home-loadout`, mode grid `:2160-2182`), `app/index.html:224` | S |
| existing blur overlay must stay consistent | `app/style.css:211-220` (`blur(14px)` overlay) | S |
| reduced-motion already present | `index.html:129,264`, `app/style.css:1530,1580` — extend, don't duplicate | S |

## Glass recipe (dark / light)
```css
:root {            /* dark */
  --glass-bg: color-mix(in srgb, var(--bg-card) 70%, transparent);
  --glass-bg-strong: color-mix(in srgb, var(--bg-card) 80%, transparent); /* over the live canvas */
  --glass-border: rgba(255,255,255,.10);
  --glass-highlight: inset 0 1px 0 rgba(255,255,255,.06);
  --glass-blur: 16px;
  --glass-glow-alpha: .35;      /* max alpha of accent glows behind glass */
}
[data-theme="light"] {
  --glass-bg: color-mix(in srgb, #fff 70%, transparent);
  --glass-bg-strong: color-mix(in srgb, #fff 80%, transparent);
  --glass-border: rgba(0,0,0,.08);
  --glass-highlight: inset 0 1px 0 rgba(255,255,255,.7);
  --glass-glow-alpha: .25;
}
.glass {
  position: relative; isolation: isolate;
  background: var(--glass-bg);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(140%);
          backdrop-filter: blur(var(--glass-blur)) saturate(140%);
  border: 1px solid var(--glass-border); border-radius: var(--r-l);
  box-shadow: var(--glass-highlight), 0 8px 24px rgba(0,0,0,.25);
}
.glass::before {   /* noise: kills banding in the blur, reads as "material" */
  content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
  opacity: .03; background-image: url("data:image/svg+xml,…feTurbulence baseFrequency='.9' numOctaves='2'…");
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: var(--bg-card); }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .glass { background: var(--bg-card); backdrop-filter: none; -webkit-backdrop-filter: none;
           border-color: var(--border-ui); }
  .glass::before { display: none; }
}
```
Rules:
- **Contrast** (computed 2026-11-29 with WCAG relative luminance, this session): backdrop = accent glow at
  `--glass-glow-alpha` over `--bg-range`, glass tint 70 % → dark: text-primary 13.83, text-secondary 6.07,
  text-muted 5.19, accent-text 6.00, border-ui 3.20; light (glow 25 %): 14.72 / 7.02 / 5.47 / 5.57 / 3.52 — all pass
  D1 (4.5:1 text, 3:1 UI). Tint 55 % fails as soon as a bright element is behind it (dark text-secondary 1.52 over white).
- **Over the live hero canvas** (white targets, hit flash = worst case pure white): use `--glass-bg-strong`
  (78–80 %) and only `--text-primary` on it (7.48:1 at 78 % vs white; text-secondary 3.29 fails). Body copy never sits on glass over the canvas.
- **Orange stays out of glass**: glows behind glass are `--accent` only; `--target` stays reserved (D1 §1).
- **Performance** (rules of thumb from practitioner sources, UNVERIFIED as thresholds): ≤ 3 blurred surfaces in view,
  blur ≤ 20 px, never `backdrop-filter` on a scrolling grid of many cards (bento has 4 → fine; app history list → no),
  and never animate the blur radius. Glass over an animating canvas re-blurs every frame: keep that plate small,
  and the hero already pauses off-screen / under reduced motion (`index.html:264`) — keep it so.
- Keep the `-webkit-` prefix (the repo already does at `app/style.css:220`; older Safari needs it).

## Scroll-driven animation recipe
```css
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) {
    .reveal { animation: rise linear both; animation-timeline: view();
              animation-range: entry 10% cover 30%; }
    @keyframes rise { from { opacity: 0; transform: translateY(24px) scale(.98); } }
    header { animation: navtint linear both; animation-timeline: scroll(root); animation-range: 0 120px; }
    @keyframes navtint { from { background: transparent; border-color: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; } }
  }
}
```
- Default (no support / reduced motion) = fully visible, final state. Keyframes use only `from`, so the element's own
  styles are the end state. No IntersectionObserver fallback: content is never hidden.
- Animate `opacity`/`transform` only (compositor-friendly per Chrome's performance case study). The nav-tint keyframe
  touches `backdrop-filter` once over 120 px; if it janks on low-end devices, animate an overlay's `opacity` instead.
- Uses on the landing: nav tint; bento tile reveal (staggered by `animation-range` offsets, not delays); "how it works"
  sticky story step highlight (`view-timeline` on each step); readout count-up via `@property --n { syntax:'<integer>' }`
  + `counter()` is optional polish.
- App home: **no scroll-driven animation** (it is a launcher, one viewport; D1 §6). Only `--dur-base` hover/selection transitions.
- Skip `animation-trigger` (scroll-*triggered* animations): Chrome 145 only, not cross-browser.

## Landing sections (show, don't tell)
| # | section | visual (what it shows) | why it is good (caption, ≤ 12 words) | glass / scroll |
|---|---------|------------------------|--------------------------------------|----------------|
| 1 | Nav | logo · Drills · Weapons · theme · KO/EN · [Start training] ghost | — | glass, tint on scroll |
| 2 | Hero | live range canvas (targets pop, crosshair settles, hit) + H1/sub + CTA + readout row | "Measure your aim. Then fix it." | readout + CTA on strong-glass plate; no scroll anim (one orchestrated moment, D1 §4) |
| 3 | How a drill works (3 sticky steps) | pick drill → shoot → read numbers; one screenshot/clip per step | "From click to score in under two seconds" (UNVERIFIED claim, measure first) | step cards glass; active step via `view()` |
| 4 | Bento (D1 §5) | Drills (4 looping thumbs) · Weapons 12 · Skins · Stats heatmap | facts as captions | 4 glass tiles; reveal |
| 5 | Proof strip | real summary screen: score, accuracy, avg ms, coach line; "0 installs · desktop app · KO/EN" | why: measured per shot, not guessed | one wide glass panel; reveal |
| 6 | CTA band + footer | one line + filled [Start training]; credits · suggestions · desktop download | "Two minutes a day. Watch the numbers move." | solid, no glass (keeps the primary clear) |

Note for lead: D1 §5 folds old `#how`/`#measure` into bento + band. Sections 3 and 5 re-add them as **visual-only**
(screenshots + ≤ 12-word captions), keeping T1's ≤ 40 % text rule. Drop them if the text budget is tight.

## Theme (one proposal, consistent with D1 + R1)
- Palette: D1 §2 unchanged (dark default `--bg-range #0b0d11`, accent blue, `--target` orange for targets only;
  light `#e9ebef`). Add only the 6 `--glass-*` tokens above. Backdrop = `--bg-range` + `--grid-line` floor grid +
  1–2 radial `--accent` glows at `--glass-glow-alpha` (gives glass something to refract; pure flat bg makes glass invisible).
- Type: D1 §3 unchanged (Chakra Petch 600 display, system UI body, mono tabular readouts).
- Motion: D1 durations/easing; scroll reveals are the only new motion; hero is the single orchestrated moment.

## Options compared
| option | pros | cons | risk |
|--------|------|------|------|
| A. Glass as layer (≤ 3 surfaces) + CSS scroll-driven reveals (recommended) | trend-current, no JS, no deps, degrades to static | glass needs a designed backdrop | low |
| B. Glass on every card + JS scroll library (GSAP/Lenis) | max control, older-browser parity | new dependency (lead-only), perf on mobile, scroll-jacking | med |
| C. No glass, solid D1 surfaces + scroll reveals | simplest, best contrast | fails the "glassmorphism required" brief | low |
| D. Apple "Liquid Glass" refraction (SVG displacement filters) | most 2025–26-current look | Chromium-only `backdrop-filter: url()`; costly; legibility | high |

## Evidence
- Firefox 159 enables scroll-driven animations by default; with Chrome + Safari → Baseline Newly available —
  https://web.dev/blog/web-platform-10-2026 (Oct 2026); Firefox 159 released 2026-10-27 —
  https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/159 ; ship plan, Chrome since 115, Safari since 26 —
  https://groups.google.com/a/mozilla.org/g/dev-platform/c/uLZPrpA5Ic0
- Safari 26.0 (2025-09-15) ships scroll-driven animations incl. `view()` + `animation-range` —
  https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ , https://www.webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/ ;
  26.5 fixed view-timeline progress at 0 %/100 % — https://developer.apple.com/documentation/safari-release-notes/safari-26_5-release-notes.md ;
  accelerated since 26.3 (27.3 beta notes) — https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes.md
- Caniuse (older snapshot) still shows Firefox ≤ 155 unsupported — https://caniuse.com/wf-scroll-driven-animations → `@supports` needed for older/ESR Firefox.
- Performance (compositor-only properties) — https://developer.chrome.com/blog/scroll-animation-performance-case-study ;
  `scroll()` / `animation-timeline` reference — https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline
- Scroll-triggered animations land in Chrome 145 only — https://developer.chrome.com/blog/scroll-triggered-animations
- `prefers-reduced-transparency`: Chromium only, not Baseline (Safari 26.5 / Firefox no) —
  https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency , https://caniuse.com/wf-prefers-reduced-transparency
  → pair it with `prefers-contrast: more` (D1 §2 already drops translucency there).
- Glass legibility / fallbacks / perf rules of thumb (contrast vs worst-case backdrop, raise opacity behind text,
  `@supports` fallback, few layers, blur ≤ 20 px) — https://www.nngroup.com/articles/glassmorphism/ ,
  https://axesslab.com/?p=5111 , https://blog.logrocket.com/use-css-backdrop-filter-property ,
  https://camoa.github.io/dev-guides/css/css-craft/glassmorphism-and-frosted-glass (practitioner blogs; numbers UNVERIFIED)
- Contrast figures: computed in this session from D1 token hex values (script, WCAG 2.x luminance formula).
- Repo: `index.html:35-57,75,129,158,176,195,264`; `app/style.css:211-220,1530,1580,2160-2182`; `app/index.html:224`;
  `docs/design/DESIGN.md` §1–5; `docs/research/ui-trends.md` (glass = light use, panels over the 3D range).

## Unknowns
- Exact low-end GPU cost of `backdrop-filter` over the animating WebGL hero: not measured (UNVERIFIED) — measure with
  the Lighthouse ≥ 85 budget (D1 §5) before keeping glass on the hero plate.
- Firefox ESR scroll-driven support (ESR lags release): not checked; the fallback covers it.
- Whether Safari will ever ship `prefers-reduced-transparency` (vendor position unknown).
- The "under two seconds" claim in section 3 is a placeholder, not measured.
