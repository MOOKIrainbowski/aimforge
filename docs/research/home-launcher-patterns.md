# R3 — Aim trainer & 2025–2026 launcher home screen patterns for the `app/` glass redesign (T19)

Question (one line): how do current aim trainers (Aim Lab, KovaaK's, Aimbeast, 3D Aim Trainer) and 2025–2026 game launchers lay out their home/launcher screen (drill selection, loadout/weapon preview, stats, primary start action, key hints), and what should the glass home redesign of `app/` (task T19, `PLAN.md` §4.4) borrow?

## Answer
Current aim trainers and 2025–2026 FPS/platform launchers converge on a **two-zone "get-in-fast" launcher**: a left icon/nav rail keeping the center clear, a visual drill/mode grid with **only at-a-glance personal-best readouts** (deep charts stay in a dedicated Stats/History tab), a persistent right-hand **loadout/weapon preview card** anchored directly above a single high-contrast **Play / Start CTA**, and a compact **keycap (`<kbd>`) hint legend** rather than prose. **Recommendation (Option A):** keep `app/`'s existing 8/4 grid (`DESIGN.md` §6, T13 sticky CTA), apply the T18 "glass over the range" layer (`.glass` on sidebar, loadout card, and drill cards over a `--bg-range` + `--grid-line` + `--accent` glow backdrop), and add a single compact key-hint strip featuring **V Inspect** in both the home launcher and `#start-prompt`. Remaining Antigravity quota could not be read from this session (see Unknowns).

## Impact on this repo
| area | files / lines | effort |
|---|---|---|
| Range backdrop + `.glass` on sidebar, `.home-loadout`, `.mode-card` (keeping `.home-config` solid so ≤ 3 blurred surface groups sit in view) | `app/style.css:1139-1149, 2151-2236` (extending T18 `--glass-*` tokens) | S |
| Controls keycap legend (`R`, `RMB`, `B`, `V`, `Esc`) on home + `#start-prompt` update (`V Inspect`) | `app/index.html:47-53, 224-238`, `app/style.css` | S |
| KO/EN i18n keys (`controls.inspect` + `home.*` hint labels) | `core/i18n.js:83-99, 281-284, 409-425, 600-603` | S |
| Desktop shell regeneration (must preserve `build_desktop_shell.js` 5 match rules) | `desktop/renderer/index.html` via `tools/build_desktop_shell.js:26-46` | S |
| Existing home flow + contrast + viewport (`1440×900`, `900×900`, `390×844`) checks | `tools/debug_home.js:97-135` | S |

## Options compared
| option | pros | cons | risk |
|---|---|---|---|
| **A. Keep D1 8/4 split + glass on 3 surface groups + compact `<kbd>` legend (recommended)** | Preserves T13 sticky CTA & `debug_home.js` contract; fast 1-click launch; respects R2 ≤ 3 blurred surfaces budget | 4 `.mode-card`s share one blur type (must avoid heavy per-card shadows/large blur radius); `.home-config` stays solid below | low |
| B. Full AAA lobby (fullscreen 3D rotating gun backdrop + floating bottom-right Start + drawer drills) | Dramatic CS2/Apex showcase look | Breaks `DESIGN.md` §6, hides drill grid behind a drawer (adds clicks), re-blurs WebGL every frame | med |
| C. Stats-heavy home dashboard (inline trend chart + heatmap + leaderboards on home) | Mirrors KovaaK's/Aimbeast deep analytics upfront | Crowds the launch viewport; duplicates `#home-history`; fails R1/D1 "get-in-fast" goal | med |
| D. Glass on all containers incl. `.home-config` & modals | Visually uniform | Exceeds R2 ≤ 3 blurred surfaces rule; blurs stacked panels; mobile GPU cost | med |

## What to borrow for T19 (pattern → `app/` mapping)
| element | peer / 2025–2026 launcher pattern | borrow in `app/` (T19) |
|---|---|---|
| **Shell & nav** | Left vertical rail (Riot Client, Epic, Xbox PC App, Aimbeast) keeps center uncluttered | Keep `.app-sidebar` (`app/index.html:75`, `style.css:1139`) with `.glass`, translucent hairline `--glass-border`, and existing mobile bottom-bar collapse (`style.css:2210-2212`) |
| **Drill selection** | Categorized visual tiles with PB/rank badge on selection (Aimlabs 2.0 widgets, 3D Aim Trainer academies, Steam Big Picture continue tiles) | Keep 2×2 `.mode-card` grid (`app/index.html:197-222`) with live `.mode-vis` canvas, 1-line caption, tabular `.mode-best`; upgrade to `.glass` + luminous `--accent` border & `--glass-highlight` on `.selected` (`120–200 ms` `--ease-out`) |
| **Loadout / weapon preview** | Persistent weapon/character stage paired with specs & skins (CS2 equipped stage, FPS Armory 3-column preview + finish swatches) | Keep `.home-loadout` (`app/index.html:224-238`) as sticky `.glass` right card: skinned 16:9 `#loadout-thumb` over `--bg-range` stage, weapon name + class chip, mono tabular `rpm · mag`, `#loadout-skins` swatches, ghost `#loadout-change` |
| **Stats** | Deep graphs & sensitivity breakdowns live in dedicated Stats/Career tab (KovaaK's 3.9 Stats tab, Valorant Career, Aimbeast Progress); home shows only PB/rank | Keep `#home-history` for charts/heatmap (`core/stats.js`); show only `.mode-best` per drill card on home—no inline charts |
| **Primary start CTA** | Single dominant filled CTA anchored bottom-right or foot of ready column (Apex, CoD, Marvel Rivals, Riot Client, CS2) | Keep `#home-start` (`app/index.html:236`) full-width at bottom of `.home-loadout` (sticky desktop, fixed bottom bar ≤ 900 px; `debug_home.js:117-125`) |
| **Key hints** | Compact footer/corner action legend with `<kbd>` keycaps for state-specific actions, never prose (2025–2026 game UI legend pattern; Aimlabs `R` quick-restart) | Add compact `<kbd>` hint strip (`R` Reload · `RMB` Aim · `B` Weapons · `V` Inspect · `Esc` Unlock) in `.home-loadout` footer (or `.home-hero` meta) and add `<kbd>V</kbd> <span data-i18n="controls.inspect">` to `#start-prompt-keys` (`app/index.html:51`) |

## Evidence
- **Aim Lab (Aimlabs / Aimlabs 2.0):** Home centers quick-launch widgets, trending/recent/favorite drills; top-right Settings gear; bottom-left search; drill preview panel shows PBs, recent scores, and leaderboards before Play; `R`/custom quick-restart hotkey; weapon skin & visibility toggles — search summaries citing `aimlabs.com`, `steampowered.com`, `reddit.com` (exact home card placement of weapon preview `UNVERIFIED`).
- **KovaaK's (v3.5.0–v3.9.3+):** v3.5.0 moved pause/navigation to a horizontal top bar with mode dropdown and direct `STATS` shortcut; v3.9.0 overhauled Stats into a dedicated tab/overview (most-played scenarios, best sensitivities, per-second graphs, PB lines, sticky filters) separate from scenario browsing — search summaries citing `steamdb.info`, `steampowered.com`, `reddit.com`.
- **Aimbeast & 3D Aim Trainer:** Aimbeast uses a minimalist dark sidebar/top-nav splitting Scenarios/Routines/Ranked/Workshop and places historical graphs in a dedicated progress tab; 3D Aim Trainer uses a modern tile dashboard with Skill Academies, game-matching loadouts, and separate Analytics/Assessments — search summaries citing `aimbeast.com`, `3daimtrainer.com`, `steelseries.com`.
- **2025–2026 Game Launchers & FPS Lobbies:** Riot Client, Epic Games Launcher, and Xbox PC App use a left navigation rail + central stage; Valorant, CS2, Overwatch 2, Apex Legends, and Marvel Rivals keep deep stats in Career/Stats tabs, surface a single dominant bottom-right/center filled **Play** CTA, showcase equipped weapon/operator in the lobby (CS2/FPS Armory), and anchor contextual `<kbd>` button-prompt legends in corners/footers — search summaries citing `riotgames.com`, `blizzard.com`, `steamcommunity.com`, `coherent-labs.com`, `uichallenges.design`, `gameuidatabase.com`.
- **Repo contracts & baseline:** `PLAN.md:67-85` (T19 "Glass over the range" tokens, ≤ 3 blurred surfaces, `V Inspect` hint, desktop shell regen), `TASKS.md:40` (T19 files & acceptance), `DESIGN.md:105-119` (8/4 grid, mobile bottom rail), `app/index.html:47-53, 74-299` (current home + `#start-prompt-keys` missing `V`), `app/style.css:1139-1149, 2151-2236` (sidebar, 8/4 layout, sticky CTA), `core/ui/home.js:50-123` (`renderBestScores`, `renderLoadout`), `tools/debug_home.js:97-135` (DOM & viewport assertions), `tools/build_desktop_shell.js:26-46` (5 required HTML match rules).
- **Glass & contrast rules (already verified in R2):** `docs/research/landing-glass-scroll.md:27-78` (70% tint passes D1 4.5:1 text / 3:1 UI in dark & light; `prefers-contrast: more` + `prefers-reduced-transparency` fallback to solid `--bg-card`).

## Unknowns
- **Antigravity remaining quota:** `UNVERIFIED` — no tool, file, or environment variable in this `research` session exposes Antigravity `/usage`, and running `paseo` commands is forbidden for non-`lead` roles (`AGENTS.md` §2 rule 7, `docs/agents/roles/research.md`).
- **Exact current 2026 layout screenshots** for Aimlabs 2.0, KovaaK's 3.9+, Aimbeast, and 3D Aim Trainer were not directly rendered/inspected (findings come from `search_web` summaries of official pages/patch notes, not direct visual inspection of each client's latest build).
- **GPU frame cost of 4 glass `.mode-card`s** alongside `.app-sidebar` and `.home-loadout` on low-end laptops (`UNVERIFIED` — verify visually and check `debug_home.js` / desktop shell after T19 builds).
