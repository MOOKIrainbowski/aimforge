# R1 — Which 2025–26 game/SaaS UI-UX patterns should AimonSite's landing page, app home and HUD adopt?

Author: lead (Antigravity unavailable: account eligibility check failed). Date: 2026-11-28.

## Answer
Show the product, not prose. The landing page should open with a **live, lazy-loaded 3D hero** (a weapon in the
range, a target being hit) and one CTA, followed by a **bento grid of 4 visual tiles** (drills, weapons, skins,
stats), and cut text to captions. The app home should become a **"get-in-fast" card launcher**: large drill tiles,
the selected weapon+skin preview beside them, start in one click. The HUD stays **minimal**: crosshair, ammo
near the weapon, timer/score in a single top strip; hit feedback via sound + subtle marker, not clutter.
Dark default, reduced-motion and contrast media queries honoured everywhere.

## Impact on this repo
| area | files | effort |
|------|-------|--------|
| landing hero + bento | `index.html` (45.9 KB, 7 text-heavy sections today: drills, weapons, targets, measure, how, yours) | L |
| app home launcher | `app/index.html` (4 `.mode-card`s), `app/style.css`, `core/ui/home.js` | M |
| HUD restyle | `core/ui/hud.js`, `app/style.css` | S |
| tokens | `app/style.css` already has a token set (`--bg-*`, `--text-*`, `--accent*`, `--positive/warning/info`); extend, don't replace | S |

## Patterns to adopt / avoid
| pattern | adopt? | where | why |
|---------|--------|-------|-----|
| Interactive/live product in hero (not illustration) | ADOPT | landing | SaaS pages replaced static art with real product UI / micro-demos; visitors scan the hero in seconds |
| 3D hero, lazy-loaded, static poster first | ADOPT | landing | 3D heroes are mainstream, but load cost decides the whole page; poster → three.js on idle keeps Lighthouse ≥85 |
| Bento grid, mixed tile sizes | ADOPT | landing features, app home drill tiles | mixed sizes set hierarchy; must read as curated, not a dashboard |
| Kinetic / oversized type in hero | ADOPT (one line only) | landing | trend, but motion must point at the message, not compete |
| Outcome-first headline + proof under CTA | ADOPT | landing | largest documented lifts (vendor data) |
| Subtle ambient motion in menus | ADOPT, gated by `prefers-reduced-motion` | app home | menus are the most static screen; motion adds life |
| Glassmorphism / soft shadows | LIGHT USE | panels over the 3D range only | depth without losing readability; avoid on text-heavy panels |
| Fast path to play (≤1 click from home) | ADOPT | app home | crowded menus slow players down (Black Ops 4 cautionary example) |
| Minimal HUD, info placed by type | ADOPT | HUD | no single display type is best: ammo reads best near the weapon/world, status via HUD |
| Heavy hit markers everywhere | AVOID | HUD | criticised as a crutch; keep marker small, sound carries feedback |
| Long feature prose, FAQ walls | AVOID | landing | target ≤40% of current text volume (T1 acceptance) |
| Saturated accent on dark base | ADOPT | tokens | bright saturated palettes are back; one accent + semantic colours already exist |

## Concrete specs for D1
- Landing: hero = canvas (poster image until `requestIdleCallback`), H1 ≤ 8 words, sub ≤ 15 words, one primary CTA
  ("Start training" → `/app/`), secondary ghost link. Bento: 4 tiles (2×2 desktop, 1-col ≤ 640 px), each = visual + ≤ 12-word caption.
- App home: left = drill tiles (gridshot, tracking, switching, reaction) as large image tiles; right = weapon card with
  3D thumbnail + skin swatch; Start button always visible.
- Motion: 150–250 ms ease-out for UI; ambient loops off under `prefers-reduced-motion: reduce`.
- Respect `prefers-color-scheme` (light theme kept) and `prefers-contrast: more` (drop glass, solid borders).

## Evidence
- Landing trends: bento grids, 3D heroes (Spline-era), kinetic type, dark backgrounds, saturated palettes —
  https://store.muz.li/articles/landing-page-design-trends-2026 ,
  https://www.figma.com/resource-library/web-design-trends/ ,
  https://www.b12.io/resource-center/website-design/web-design-guide-bento-grids-and-kinetic-typography/ ,
  https://www.designrush.com/agency/website-design-development/trends/web-design-trends ,
  https://theswiftk.it.com/blog/app-landing-page-design-trends-2026
- Show product early, real UI over illustration, interactive demos, scanned heroes —
  https://www.saasframe.io/blog/10-saas-landing-page-trends-for-2026-with-real-examples ,
  https://mockflow.com/blog/saas-website-design-trends ,
  https://www.krishaweb.com/blog/saas-homepage-conversion-best-practices/ ,
  https://dev.to/uianimation/why-saas-websites-are-moving-to-interactive-hero-animations-in-2026-16l4 ,
  https://www.saashero.net/design/top-landing-page-design-trends/ ,
  https://userpilot.com/blog/saas-landing-pages/ (24.35% vs 3.05% demo conversion — vendor data, UNVERIFIED)
- Game menus: subtle motion, clarity, fast access, overcrowding risk —
  https://barrettmedia.com/2026/01/21/graphic-design-for-video-games-trends-players-notice-in-2026/ ,
  https://dev.to/red_apple_technologies/game-uiux-design-trends-and-best-practices-for-2025-e25 ,
  https://gamesradar.com/the-hidden-value-of-video-game-main-menus-and-the-design-secrets-that-compel-you-to-hit-play
- HUD: display type depends on information (ammo near weapon/world, health on HUD) —
  https://www.yorku.ca/mack/ec2018.html , https://www.csit.carleton.ca/~rteather/pdfs/GEM2015_HUDs.pdf ;
  minimalism — https://www.gfinityesports.com/article/the-less-things-you-see-in-a-video-games-ui-the-better ;
  hit markers critique — https://www.pcgamer.com/games/fps/hit-markers-are-an-fps-crutch/
- Aim trainer peers: Aimlabs 2.0 "overhauled user experience" — https://gamesbeat.com/?p=333831 ;
  KovaaK's top bar with player info — https://steamdb.info/patchnotes/12218293
- Motion accessibility — https://web.dev/articles/prefers-reduced-motion ,
  https://developer.mozilla.org/en-US/docs/Web/CSS/Media_Queries/Using_media_queries_for_accessibility
- Repo: `index.html` sections, `app/index.html` `.mode-card` ×4, `app/style.css` token names (read 2026-11-28).

## Unknowns
- No primary source found for Riot/Valorant client card layouts or a dated Aimlabs/KovaaK's home redesign (UNVERIFIED).
- All conversion numbers are vendor-reported (UNVERIFIED). No WCAG 2.2 contrast figures gathered; D1 uses 4.5:1 text / 3:1 UI as the standard baseline.
