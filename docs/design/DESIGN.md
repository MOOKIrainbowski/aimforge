# DESIGN.md — AimonSite overhaul design handoff [D1]

Source research: `docs/research/ui-trends.md` (R1). Mockup: `docs/design/mockup.html`, published at
https://claude.ai/artifact/6nUaFNUKpWFEwA7T7hAqNw (private to the owner).
Consumers: F3 (copy keys §8), T1 (landing §5), T2 (app home + HUD §6–7).

## 1. Direction
"Calibrated range." The product is a measuring instrument for aim, so the look borrows from the range itself:
dark matte surfaces, one cold signal blue for anything you can act on, a warm target orange only for things you
shoot, and numbers set like instrument readouts. Show the range, not paragraphs about it.

Rules:
- One filled primary action (blue) per viewport. The nav's "Start training" is a ghost button; the landing's
  closing CTA band is a separate viewport and may repeat the filled button. Everything else is ghost or text.
- Orange (`--target`) is reserved for targets, hits and headshot feedback: never on buttons, never as text, not in
  the logo (the logo is `--text-primary` with an `--accent-text` mark).
- Text is captions, not prose: landing body copy ≤ 40% of the current page (T1 acceptance).

## 2. Tokens (extend `app/style.css :root`; do not rename existing tokens)
Existing tokens stay (`--bg-page`, `--bg-card`, `--text-*`, `--accent`, `--positive`, `--warning`, …). Add:

| token | dark | light | use |
|-------|------|-------|-----|
| `--bg-range` | `#0b0d11` | `#e9ebef` | 3D/canvas backdrop, hero ground |
| `--bg-raised` | `#20242c` | `#ffffff` | hovered tile, popovers |
| `--target` | `#ff7a45` | `#e2571f` | targets, hit marks, headshot |
| `--target-soft` | `rgba(255,122,69,.14)` | `rgba(226,87,31,.12)` | target chips |
| `--grid-line` | `rgba(255,255,255,.05)` | `rgba(0,0,0,.06)` | range floor grid, tile hairlines |
| `--focus-ring` | `0 0 0 3px rgba(79,142,247,.55)` | `0 0 0 3px rgba(42,120,214,.45)` | keyboard focus everywhere |
| `--radius-s/m/l` | `6px / 10px / 16px` | same | chips / buttons, inputs / tiles, panels |
| `--space-1..7` | `4 8 12 16 24 40 64 px` | same | only these spacings |
| `--dur-fast/base/slow` | `120 / 200 / 360 ms` | same | hover / UI transitions / panel + hero entrance |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | same | all UI motion |

`--accent-2` (purple) is retired from new UI; keep the token for old screens until T2 removes its last use.
Contrast: body text ≥ 4.5:1, UI borders/icons/focus ≥ 3:1 on both themes. Review D1-r1 found several existing
values below that, so these overrides are part of the contract (verified by script, ratios against the worst
background the token sits on):

| token | dark | light | note |
|-------|------|-------|------|
| `--text-muted` (override) | `#8f97a8` | `#5f6068` | old values failed as text |
| `--text-secondary` (light override) | — | `#4f5057` | dark value unchanged |
| `--accent-text` (new) | `#6ea2ff` | `#1d5fae` | accent used *as text* (chips, links); `--accent` stays for fills |
| `--focus-ring` (replaces the table above) | `0 0 0 2px var(--bg-page), 0 0 0 4px #6ea2ff` | same shape with `#1d5fae` | solid ring |
| `--border-ui` (new) | `#6b7385` | `#7a7f89` | inputs, buttons, chips, focusable tile edges; `--border` stays for decorative hairlines |
| `prefers-contrast: more` | `--border` → `--border-ui` | same | and no translucency |

**Glass (PLAN §4.4 "Glass over the range", T18/T19; research R2).** D1 palette and type are unchanged; add
six tokens and one utility. Backdrop = `--bg-range` + `--grid-line` floor grid + 1–2 `--accent` radial
glows capped at `--glass-glow-alpha`; `--target` orange is never on glass; at most three blurred surfaces
in view; contrast ≥ 4.5:1 text / 3:1 UI (harness-measured against the worst-case glowed backdrop).

| token | dark | light | use |
|-------|------|-------|-----|
| `--glass-bg` | `color-mix(in srgb, var(--bg-card) 70%, transparent)` | `color-mix(in srgb, #fff 70%, transparent)` | `.glass` tint |
| `--glass-bg-strong` | `color-mix(in srgb, var(--bg-card) 80%, transparent)` | `color-mix(in srgb, #fff 80%, transparent)` | hero plate / scrolled nav; over live canvas only `--text-primary` |
| `--glass-border` | `rgba(255,255,255,.10)` | `rgba(0,0,0,.08)` | hairline |
| `--glass-highlight` | `inset 0 1px 0 rgba(255,255,255,.06)` | `inset 0 1px 0 rgba(255,255,255,.7)` | inner highlight |
| `--glass-blur` | `16px` | `16px` | `backdrop-filter: blur() saturate(140%)` (keep `-webkit-` prefix) |
| `--glass-glow-alpha` | `.35` | `.25` | max alpha of accent glows behind glass + backdrop |

`.glass` = `position:relative; isolation:isolate; background:var(--glass-bg); backdrop-filter:blur(var(--glass-blur)) saturate(140%); border:1px solid var(--glass-border); border-radius:var(--r-l); box-shadow:var(--glass-highlight), 0 8px 24px rgba(0,0,0,.25);`
plus a 3 % noise `::before` layer; `@supports not (backdrop-filter …)` → solid `--bg-card`;
`prefers-contrast: more` / `prefers-reduced-transparency: reduce` → solid `--bg-card`, no blur, no noise,
`--border-ui`. Orange `--target` stays reserved (§1).

| pair | colours | ratio | needs |
|------|---------|-------|-------|
| dark text-muted on bg-raised | `#8f97a8` on `#20242c` | 5.30:1 | ≥ 4.5:1 |
| dark text-muted on bg-card | `#8f97a8` on `#1a1d24` | 5.75:1 | ≥ 4.5:1 |
| dark text-secondary on bg-raised | `#9aa4b8` on `#20242c` | 6.20:1 | ≥ 4.5:1 |
| dark accent-text on bg-card | `#6ea2ff` on `#1a1d24` | 6.65:1 | ≥ 4.5:1 |
| dark focus ring on bg-range | `#6ea2ff` on `#0b0d11` | 7.66:1 | ≥ 3:1 |
| dark border-ui on bg-card | `#6b7385` on `#1a1d24` | 3.55:1 | ≥ 3:1 |
| light text-secondary on bg-range | `#4f5057` on `#e9ebef` | 6.72:1 | ≥ 4.5:1 |
| light text-muted on bg-range | `#5f6068` on `#e9ebef` | 5.24:1 | ≥ 4.5:1 |
| light accent-text on bg-range | `#1d5fae` on `#e9ebef` | 5.33:1 | ≥ 4.5:1 |
| light focus ring on bg-range | `#1d5fae` on `#e9ebef` | 5.33:1 | ≥ 3:1 |
| light border-ui on bg-range | `#7a7f89` on `#e9ebef` | 3.37:1 | ≥ 3:1 |

## 3. Type
- Display: **Chakra Petch** 600 (Google Fonts, `display=swap`), fallback `system-ui, sans-serif`. Headings and big numbers only.
- Body/UI: existing `system-ui, -apple-system, "Segoe UI", sans-serif` (no extra download).
- Data: existing `ui-monospace, SFMono-Regular, Menlo, monospace`, always `font-variant-numeric: tabular-nums`.

| role | size / line-height | weight | notes |
|------|--------------------|--------|-------|
| hero | `clamp(40px, 6vw, 72px)` / 1.0 | 600 display | ≤ 8 words, `text-wrap: balance` |
| h2 | 28 / 1.15 | 600 display | |
| h3 / tile title | 18 / 1.25 | 600 display | |
| body | 15 / 1.55 | 400 | max 60ch |
| caption | 13 / 1.4 | 400 | tiles, helper text |
| label | 11 / 1.2, `letter-spacing: .08em`, uppercase | 600 | section eyebrows that name real categories only |
| readout | 32–48 / 1 | 600 mono | scores, ms, accuracy % |

## 4. Motion
- UI: `--dur-base` + `--ease-out`; hover lifts tile 2px and swaps border to `--accent-border`.
- One orchestrated moment per page: landing hero (target pops in, crosshair settles, hit flash), app home (selected weapon slowly turns).
- `prefers-reduced-motion: reduce` → no ambient loops, no lifts, hero shows the static poster frame.
- `prefers-contrast: more` → no translucency; borders use `--border-strong` at full opacity.
- **Scroll-driven motion (T18, landing only; R2 / PLAN §4.4).** CSS only, no JS scroll libraries, no new
  dependencies; animate `opacity`/`transform` only. The final state is the default, so content is never
  hidden without support. Every scroll-driven animation lives inside
  `@media (prefers-reduced-motion: no-preference)` + `@supports (animation-timeline: view())`
  (`scroll(root)` for nav tint + top progress bar). Landing uses: glass nav tint on scroll + top
  scroll-progress bar, sticky "how it works" active-step `view-timeline`, scroll `reveal` on bento/proof,
  weapon showcase horizontal pan + slight rotation/scale on `scroll()`/`view()`. App home: no scroll
  animation (launcher).

## 5. Landing page (`index.html`, T1)
```
┌ nav: logo · Drills · Weapons · (theme) (KO/EN) ·········· [Start training] ┐
│ HERO  (left 5/12)                         (right 7/12)                       │
│  eyebrow: AIM TRAINER · BROWSER           live canvas: range, 3 targets,     │
│  H1  "Measure your aim. Then fix it."     weapon viewmodel, crosshair;      │
│  sub  ≤15 words                           poster <img> until idle           │
│  [Start training]  Watch a drill ▸                                           │
│  readout row: 4 drills · 12 weapons · 0 installs                             │
├ BENTO (4 tiles, 2×2 at ≥ 960px, 1 col < 640px) ──────────────────────────────┤
│ [ Drills — large, spans 2 rows: animated mode thumbnails ] [ Weapons: 12 ]   │
│                                                           [ Skins: 12 ]     │
│ [ Stats / history heatmap — wide ]                                           │
├ CTA band: one line + [Start training] ───────────────────────────────────────┤
└ footer: credits · suggestions · desktop download ────────────────────────────┘
```
- Hero canvas uses the real `core/` renderer only if it stays under the perf budget; otherwise a pre-rendered
  WebP/AVIF loop. Lighthouse desktop perf ≥ 85.
- Sections `#targets`, `#measure`, `#how`, `#yours` collapse into the bento + CTA band. Their facts become captions.
- Tile = visual (top, 16:10) + title (h3) + caption ≤ 12 words. No bullet lists on the landing page.

## 6. App home (`app/index.html`, T2)
```
┌ sidebar (64px icons, expands 220px on hover/focus): Home · History · Settings · Suggestions · (profile) ┐
│ main grid (12 col, gap 24)                                                                          │
│  drills 8/12: 2×2 large tiles (Gridshot, Tracking, Switching, Reaction)                             │
│     tile: preview loop/still, name (h3), 1-line caption, best score readout bottom-right            │
│     selected: 2px --accent border + --accent-soft fill                                              │
│  loadout 4/12: weapon card (3D thumb on --bg-range, name, class chip, 3 stat bars)                  │
│     skin swatch row (default + 1 skin), [Change weapon]                                             │
│  start bar (sticky bottom of main): duration chips · [Start ▸] (primary, always visible)           │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘
```
- One click from load to playing (select is remembered; Start is always on screen).
- < 900px: loadout stacks under drills. ≤ 640px: the sidebar becomes a bottom bar (rendered after main).

## 7. HUD + summary (`core/ui/hud.js`, `core/ui/summary.js`, T2)
- Top strip, centered: timer (mono readout) · score · accuracy. One `--bg-hud` pill, no other HUD panels.
- Ammo: bottom-right, next to the viewmodel, mono readout `24 / 30`; reload = thin ring around the count.
- Hit marker: 4 short strokes, 90 ms, white; headshot = `--target`. Sound carries the rest.
- Summary: big readout row (score, accuracy, avg ms), then coach panel, then [Again] primary + [Home] ghost.

## 8. Copy keys for F3 (`core/i18n.js`, KO + EN)
`landing.nav.drills`, `landing.nav.weapons`, `landing.cta.start`, `landing.cta.watch`,
`landing.hero.eyebrow`, `landing.hero.title`, `landing.hero.sub`,
`landing.readout.drills`, `landing.readout.weapons`, `landing.readout.installs`,
`landing.tile.drills.title|caption`, `landing.tile.weapons.title|caption`, `landing.tile.skins.title|caption`,
`landing.tile.stats.title|caption`, `landing.band.title`, `landing.footer.credits`, `landing.footer.desktop`,
`home.loadout.title`, `home.loadout.change`, `home.loadout.skin`, `home.start`, `home.best`,
`home.drill.<mode>.caption` (gridshot, tracking, switching, reaction),
`hud.ammo`, `summary.again`, `summary.home`.

EN reference copy: hero title "Measure your aim. Then fix it." · sub "Four drills, twelve weapons, real recoil. Runs in your browser." ·
band "Two minutes a day. Watch the numbers move." KO is written in F3 (natural Korean, not literal).

## 9. Accessibility checklist (T1, T2 acceptance)
- Every interactive element reachable by keyboard with `--focus-ring`; tiles are `<button>`/`<a>`, not divs.
- Canvas hero has `aria-hidden="true"`; its meaning is in the H1/sub.
- Text over canvas sits on a `--bg-page` → transparent gradient scrim.
- 375px and 1440px: no horizontal scroll, 0 console errors.

## Round 1 fixes (review D1-r1)
- MF-1 contrast: override/new tokens in §2 with script-verified ratios; `--accent-text`, `--border-ui`, solid `--focus-ring`.
- MF-2 mockup error: animation time clamped at 0 (the first rAF can predate t0); 0 page errors at 375/1440 px, no horizontal scroll.
- MF-3 primary actions: rule is one filled primary per viewport; nav CTA is ghost (mockup updated).
- MF-4 logo: no orange; `--text-primary` + `--accent-text` mark.
- MF-5 mobile: ≤ 640 px the sidebar is a bottom bar (mockup `.side { order: 1 }`).
- Artifact republished (version 2) at the same URL.
- r2 MF-1: `.tile` and `.drill` (focusable) use `--border-ui`; decorative frames keep `--border`.
