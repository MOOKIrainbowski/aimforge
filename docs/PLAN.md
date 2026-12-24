# PLAN — "Bocage Sweep native" (2026-12-25, eighth batch) — PRD

Status: APPROVED at H1 2026-12-25 (UE 5.9, C:/dev/bocage, CC0 + Fab, allocation §4; human doing §3 installs). Work continues in C:/dev/bocage (its own docs/TASKS.md). Human 2026-12-25: not a browser game — a heavy native PC game with UE5-class tech, replanned from
the current work, roles per agent_rules; agy and codex have little credit. Decisive research: docs/research/native-engine.md (R5).
Supersedes batch 7 (web bot mode; B0/M2–M5 parked). The web site (aim trainer) stays; T30 finishes there.

## 1. Goal
A packaged Windows game "Bocage Sweep" (GDD loop A): drop into Saint-Clair-des-Haies, loot 12 weapons / armour / heals /
food, clear 6/9/12 bots of three tiers, victory summary. Realistic look: Nanite, Lumen, Megascans, PCG hedgerows.

## 2. Decisions proposed (H1)
- Engine: **Unreal Engine 5.9**, C++ gameplay + editor Python; text is the source of truth (Data/*.json → DataTables,
  Scripts/*.py build levels/imports); Blueprints only as thin data-only subclasses. Fallback if the spike fails: Godot 4.8.
- Repo: new private repo **C:/dev/bocage** (outside OneDrive), git-lfs + lockable .uasset/.umap, World Partition +
  One File Per Actor. Same kit (AGENTS.md, roles, TASKS) copied in at bootstrap, plus: UE_EDITOR lock (one live
  editor on this PC), MCP port = task PORT, shared DDC, LFS lock rules.
- Asset rule: CC0 **or Fab Standard License** (Megascans), logged in CREDITS; Fab assets never in a public repo.
- Quality targets on this PC (Arc B390 iGPU): "Epic" 30–45 fps, "Performance" 60 fps at 1080p with TSR; verified by
  the G2 spike before any art work.
- Release = packaged Win64 Shipping build zip (later Steam/itch is a separate H3 decision).

## 3. Human steps before work starts (agents cannot: GUI, accounts, EULA, global installs)
1. Epic Games Launcher + Epic account → install UE 5.9, accept its EULA.
2. Visual Studio 2026 Community: workloads "Desktop development with C++" and "Game development with C++"
   (incl. Unreal Engine installer, Windows SDK 10.0.26100), .NET 10.
3. Latest Intel Arc driver; laptop on AC + "Best performance" for shader compiles.
4. Fab account (claim Megascans). 5. A private GitHub repo for bocage (only when we first push, H3).

## 4. Allocation under the credit limits
| role | tool | used for |
|---|---|---|
| lead | Claude Opus (this session) | plan, integrate, gates; implements nothing |
| worker-core | Claude Opus 5.5 (paid, separate session) | core C++: character, weapons, AI, foundation |
| worker-a / worker-b | Claude Sonnet 5.5 (paid) | data port, pipelines, UI, audio, tests |
| reviewer | Claude Sonnet 5.5 fresh agent; **Codex only for core C++ reviews** (≤ 1 review per core task) | P2 independent review |
| research | Claude (agy only for short lookups while > 15 %) | engine/licence questions |
Antigravity: no implementation (17.6 %, near LOW). OpenCode: unused (free limit). Max 3 workers at once
(31 GB RAM, C++ builds); only one task may drive the UE editor at a time.

## 5. Tasks
| ID | what | tier | owner | depends |
|---|---|---|---|---|
| G1 | Bootstrap C:/dev/bocage: kit docs, LFS attrs, .gitignore, C++ project skeleton (Bocage.uproject, Source/Bocage, BocageTests), Build.bat + headless test command green | core | worker-core | human §3 |
| G2 | Hardware spike: test map with Megascans hedgerow + Nanite/Lumen, automated `stat unit` capture at 1080p, Lumen on/off → quality presets decision (H2) | core | worker-core | G1 |
| G3 | Data port: core/weapons.js + GDD §4–§8 tables → Data/*.json → DataTables; golden test vs JS export | standard | worker-a | G1 |
| G4 | Player: Character Movement speeds (walk 5.0 / sneak 2.6 / crouch 2.1), eye heights, HP ≤ 35 rules, F interact (doors, crates); automation tests = GDD M1 | core | worker-core | G1, G3 |
| G5 | Weapons: fire modes, RPM with frame-remainder carry (T21 lesson), spread/bloom, recoil patterns, ADS, reload; 1P arms + hands IK; tests per weapon | core | worker-core | G4 |
| G6 | Weapon asset pipeline: Blender → FBX + baked PBR for 12 guns (+ skins later), editor-Python import with sockets from parts.json | standard | worker-b | G1 |
| G7 | Combat + loot + inventory + armour/heal/food + HUD (UMG via C++) = GDD M2 tests | core | worker-a | G5 |
| G8 | Village level from a text spec via editor Python + PCG + Megascans; Recast navmesh, door nav links (editor lock) | core | worker-core | G2 |
| G9 | Bot AI Easy/Normal/Hard: perception, FSM, cover, doors, 6/9/12 clear = GDD M3 tests | core | worker-core | G4, G8 |
| G10 | Audio: MetaSounds gunshots from the synth recipes, spatial + occlusion, footsteps silent on sneak | standard | worker-b | G5 |
| G11 | Menus, settings (sensitivity, FOV, scalability presets), summary/stats, KO/EN | standard | worker-a | G7 |
| G12 | Perf + QA: frame-time budget test on this PC, Shipping package via RunUAT, smoke test of the .exe → release zip (H3) | core | worker-core | all |
Waves: G1 → G2 ∥ G3 ∥ G6 → G4 → G5 ∥ G8 → G7 ∥ G9 ∥ G10 → G11 → G12.

## 6. Risks
- iGPU below Epic's recommended spec (8 GB VRAM): G2 decides; fallback = Lumen off / lower targets / Godot.
- Binary assets resist review: levels and imports are rebuilt from scripts; reviewers read the text.
- UE MCP is Experimental: not on the critical path (headless Python + commandlets are).
- Long first shader compile / large DDC: one shared DDC path; one editor at a time.

## 7. Questions (H1)
Q1 UE 5.9 (recommended) or Godot 4.8? Q2 Repo at C:/dev/bocage, private? Q3 Asset rule CC0 + Fab Standard?
Q4 Allocation in §4 (Claude carries almost all; Codex only for core reviews)? Q5 Will you do the §3 installs now?

---

# PLAN — "Bocage Sweep complete + release" (2026-12-24, sixth batch) — PRD

Status: APPROVED at H1 2026-12-24 (human: approve; deploy twice — after T30 merges and after M5; both pushes pre-approved when lint + full suite are green). Human 2026-12-24: "finish everything and deploy". Scope = T30 (in flight) + Bot FPS mode
milestones M2–M5 from docs/game/GDD.md §15, then one release. M1 = P4 (merged).

## 1. Goal
Bocage Sweep playable end to end: drop in, loot 12 weapons / armour / heals / food, clear 6/9/12 bots of three
tiers in the 140 × 140 m village Saint-Clair-des-Haies, victory/defeat summary with stats, entered from the Home
as the 5th mode, same on desktop. Existing range modes unchanged. Then deploy (Vercel via push, H3).

## 2. Non-goals
Multiplayer/PvP, jumping (GDD §4 default off), new weapons, real insignia, paid assets, package.json changes.

## 3. Design (decided here; workers do not change these interfaces)
- B0 foundation splits `core/bots/game.js` (387 lines, everything inline) into modules with fixed APIs, wired with
  minimal stubs so M2/M3 tasks never edit the same file:
  - `player.js` `createPlayer(cfg)` → { hp, armour, eye, speedMult(), damage(amount, zone), heal(n), update(dt) }
  - `inventory.js` `createInventory()` → { primary, sidearm, armour, heals[], food[], ammo{caliber:n}, pick(item), use(slot) }
  - `weaponStats.js` `statsFor(weaponId)` → { torso, head, legs, falloff:[m0,m1,minMult], caliber }
  - `loot.js` `rollLoot(spawnKind, rng)` → item[]; item = { kind: weapon|ammo|armour|heal|food, id, n }
  - `interact.js` `createInteract(world)` → { target(camera), use(target) } (F prompt, doors, shutters, crates, pickups)
  - `hud.js` `createHud(root)` → { hp(), slots(), prompt(), killfeed(), summary() }
  - `botManager.js` `createBots({ scene, physics, nav, map, tier, count })` → { update(dt, player), hit(ray), alive() }
  - `map/` data: `map/village.js` exports { SOLIDS, HINGED, BUSHES, SPAWNS, LOOT_POINTS, ZONES, HALF } — same shape as
    today's `arena.js`, so physics/nav/world read either.
  - `core/audio/spatial.js` `createSpatial(ctx, camera)` → { play(name, pos, opts), footstep(surface, pos) } (stub: no-op).
- Deterministic test hooks stay behind `?debug` on localhost (P4-r1 S-2).
- Assets: CC0 only, new file names under /vendor (immutable), lazy-loaded only in Bocage Sweep.

## 4. Tasks (files disjoint inside each wave)
Wave 0: T30 (in flight) → merge → B0.
Wave 1 (parallel after B0): M2 combat ∥ M3a village map ∥ M3b bot AI.
Wave 2 (parallel after M3a, M3b): M4a art pass ∥ M4b spatial audio.
Wave 3: M5 integration + QA → release (H3).

## 5. Risks
- Download size (GDD §16.2): budget 12 MB lazy for the mode; harness checks total transferred bytes.
- WASM init freeze: preload during loading screen (M5).
- Bot AI fairness tuning needs human play feel → contact video/screens at M3b review.
- Credits: Codex LOW (1 %) → reviews on agy / paid Sonnet; same-family reviews noted.

## 6. Questions (H1)
- Q1 Approve the wave plan and file split?
- Q2 Deploy: once at the very end (after M5), or also now right after T30 (6 merged fixes waiting)? Recommendation: both.

---

# PLAN — "Fixes 6 + Bot FPS mode pre-production" (2026-12-11, fifth batch) — PRD

Status: APPROVED at H1 2026-12-11 (human: go with every recommendation → engine three.js + Rapier + recast-navigation-js; map A Normandy bocage village motif; start T28–T30 and P1–P2 now).

## 1. Human reports (2026-12-11) and first findings (lead)
| # | Report | Finding (lead, to be confirmed by the worker) |
|---|--------|-----------------------------------------------|
| B1 | Full-auto: more shot sounds play than shots fired | One call site: `core/ui/feedback.js:55` → `playGunshot` (`core/audio/gunshot.js:94`). Suspects: frame-quantised catch-up in `tryFire` (T21 follow-up "one shot per frame"), skin `extra` layer / tail re-triggering, sample + synth both playing. Needs an onset count test. |
| B2 | Revolver left elbow bends like "ㄱ" | T26 (wristMax 50 for the revolver support hand) is in review and not deployed; the human's report may be the live build. T26 acceptance is tightened: natural elbow angle in a close-up render the human can see. |
| B3 | Breacher should reload like a real break-action | `reload.kind: "breakOpen"` (`core/weapons.js:408`). Real sequence: thumb lever, barrels drop on the hinge, extractor lifts spent shells (flick out), two fresh shells pressed into the chambers one by one, barrels snapped shut. |
| B4 | Gun sizes must follow real size (pistol about a hand, sniper 1–1.5 m) | `viewLength` is 3.0 units/m except handguns at 1.8x (`core/weapons.js:128`) and handgun hands shrunk to 0.75 (T23 `grips.scale`). Arms use `ARM_SCALE` 3.75 (`core/hands.js:41`). Fix: one real-scale rule for every gun and the hand (hand ≈ 0.19 m), no handgun bonus. |
| B5 | SMG / Wasp: magazine mesh breaks during reload | `smg` and `smg2` (skin `smg2_wasp`) use `reload.kind: "mag"`; the mag part split of the v3/v4 .glb or the skin mag mapping likely tears. |
| B6 | Venom (pistol2 skin) reload stutters | Skin flourish `venom_flick` (`core/skinFx.js:229`) on the `mag` reload; suspects: flourish track fighting the base track, a per-frame clone/allocation, or a model reload. Needs a frame-time trace. |

## 2. Bot FPS mode — pre-production first (human 2026-12-11)
The human wants a real FPS mode against bots, planned through four pre-production steps before development:
1. **Concept** — keywords (genre, target, core fun) → several loglines + core-loop drafts → pick one.
2. **GDD draft** — combat, movement, bots, items, HP/armour, map, UI/UX, audio, engine, rules; structured doc.
3. **Concept art** — character model sheet, map/background mood board, UI/UX mock-ups (soldier-themed HP bar
   bottom-left), so art work can start without guessing.
4. **Playable prototype** — greybox map + movement + shooting + one bot to check the fun first.
Then a staged development plan (milestones) and development (a later H1).

Human constraints (verbatim summary): realistic models; ONE map inspired by a real historical battlefield, with
bushes, supply crates, buildings; bots Easy/Normal/Hard; WASD with footsteps, Shift+WASD quiet walk (slower, no
footsteps), Ctrl crouch (much slower, much higher accuracy), F interacts (doors, windows…) with a small "F" prompt
over the object in range; HP 100, ≤35 → slightly slower + light red screen tint; soldier-themed HP bar bottom-left;
items: ammo, several guns, heal packs, food, armour with different durability/protection.

### 2.1 Engine (human: Unreal, Source, or better ones → report first)
| option | fits | blockers for this repo |
|--------|------|------------------------|
| **three.js (current) + Rapier (physics, Apache-2.0) + recast-navigation-js (navmesh, MIT)** — recommended | reuses every gun model, hands IK, reload/inspect, audio, skins, settings, Vercel deploy and the 36 Playwright tests; agents can read/diff/test all of it | "realistic" is capped by WebGL: needs baked lighting, PBR textures and LODs to look good; no built-in navmesh/physics (added libraries) |
| Godot 4 (MIT) | real editor, Jolt physics, navmesh, text scene files agents can edit, web export | new codebase: hands/IK/reloads/audio rewritten in GDScript; web export needs extra headers; second test stack |
| Unreal Engine 5 | best realism out of the box (Lumen, Nanite, MetaHuman), Behaviour Trees for bots | no browser build (separate ~100 GB desktop game); assets are binary .uasset that agents cannot diff or review; C++/Blueprint builds on this PC; nothing of the current game is reused; royalty terms |
| Source / Source 2 (s&box) | classic FPS feel | Source SDK 2013 licence and old tools; Source 2 only via s&box/Hammer under Valve/Facepunch terms; same agent/binary problems |
Recommendation: stay on three.js and add Rapier + recast-navigation-js (vendored, CC0/MIT/Apache, CREDITS.md),
with a realism budget (baked lightmaps, PBR, LOD, post-processing). If the human wants AAA realism over the web
build, Unreal 5 is the honest alternative, as a separate desktop project.

### 2.2 Map motif (proposal, human picks)
- **A. Normandy bocage village, 1944 (Carentan/Saint-Lô)** — recommended: hedgerows (bushes), stone farmhouses with
  doors/windows, airborne supply containers, church tower; mid-range fights fit all three bot tiers.
- B. Stalingrad factory district, 1942 — ruins, rubble, close quarters; few bushes.
- C. Ortona street fighting, 1943 — narrow streets, mouse-holing through houses.
The map is a motif (no real people, units or insignia, no gore); fictional place name.

## 3. Tasks
| ID | what | tier | tool |
|----|------|------|------|
| T26 | (in review) revolver elbow; acceptance tightened with B2 | core | Sonnet (running) |
| T27 | (in progress) tracer from muzzle | core | Sonnet (running) |
| T28 | B1 one shot = one gunshot sound | core | worker-a |
| T29 | B3+B5+B6 reload fixes: breacher break-action, SMG/Wasp mag intact, Venom smooth | core | worker-core after T26 |
| T30 | B4 real-scale guns and hands | core | worker-b after T27, T26, T29 |
| P1 | Concept: loglines + core loops (docs/game/concept.md) | research | research (agy) |
| P2 | GDD draft (docs/game/GDD.md) incl. bot AI tiers, items/armour tables | core research | research (agy, Claude model) |
| P3 | Concept art: Blender renders of soldier + map blockout, HTML/SVG UI mock-ups (docs/game/art/) | core | worker on agy |
| P4 | Playable prototype `app/bots/` greybox (movement keys, F interact, HP, 1 bot) | core | worker-core |
Order: T28 ∥ T26/T27 finish → T29 → T30; P1 → P2 → (human reads, H1-b) → P3 ∥ P4 → milestone plan (H1-c).

## 4. Risks
- R-credit: Claude weekly 46 %; Antigravity Gemini 100 % → pre-production docs on agy, code on Claude only where needed.
- R-scope: a full FPS is months of work; pre-production keeps it honest, the prototype tests the fun before art.
- R-realism: WebGL realism needs an art budget (textures, lighting bake); flagged in the GDD.

## 5. Questions
- Q1 (H2) Engine: three.js + Rapier + recast (recommended) / Godot 4 / Unreal 5 / Source?
- Q2 Map motif: A Normandy bocage (recommended) / B Stalingrad / C Ortona?
- Q3 (H1) Start the bug fixes T28–T30 and pre-production P1–P2 now?

---

# PLAN — "Fixes + Skins v4" (2026-12-01, fourth batch) — PRD

Status: DONE and deployed 2026-12-06 (T22-T25). APPROVED at H1 2026-12-02 (human: do everything now on the Claude reserve; shotgun loads like a real pump-action).

## 1. Human reports / requests (2026-12-01) and findings
| # | Report / request | Finding (lead) |
|---|------------------|----------------|
| B1 | Landing "How it works" images do not load | `#how-vis` gets a `<canvas>` (`index.html:468`) but no CSS sizes it: it renders at the default 300×150 in the top-left of a 320 px+ dark panel, so the pinned visual looks empty. The three steps have no picture of their own (PLAN §4.4 asked for one visual per step). |
| B2 | Handguns (revolver, Viper/pistol2, pistol): fingers and thumb go through the grip | Hand IK wraps fingers once per fit (`core/hands.js`); handgun grips are short/raked, the curl is tuned on rifles. Needs a per-finger penetration check on all three handguns (hip, ADS, reload, inspect). |
| B3 | Shotgun reload puts shells in a strange place | The `port` anchor is `gunBox.min.y + 0.02` at `gripR.z - 0.16` (`core/reloadAnim.js:307`): the lowest point of the whole gun (stock toe/pump), not the receiver. The hand goes into empty space under the gun, and no shell is visible. A real pump shotgun is loaded through the loading port under the receiver, just ahead of the trigger guard (not the muzzle). |
| S1 | Skins feel like the same gun recoloured; research Valorant skin features (look, effects, reload/inspect animation, sound, VFX) and rebuild every skin | Today a skin = kitbash parts + recolour (T12) + an `anim` profile. No VFX, no sound, no custom animation. |

## 2. Goals
- G1 Pinned "How it works" visual fills its panel and changes per step (pick drill → shoot → read numbers), using
  real captures; no empty box at any width; reduced-motion safe.
- G2 No finger/thumb vertex inside any handgun grip (≤ 2 % per finger) at hip, ADS, reload phases and inspect;
  thumb rests on the grip's side, fingers wrap the front strap.
- G3 Shotgun: the support hand carries a visible shell to the loading port on the receiver underside (anchor measured
  on the mesh, not the bounding box), shell disappears into it; one shell per cue; pump at the end.
- G4 Skins v4: each of the 12 skins is a themed "collection piece" with its own silhouette and materials, plus
  per-skin muzzle flash / tracer colour, a fire + reload sound variant, a signature reload/inspect flourish and an
  equip effect. Original designs only: Valorant is studied for *what makes a skin feel premium* (tiers, VFX,
  sound, animation, finisher), never copied (no names, art, models or sounds from it).

## 3. Non-goals
Kill finishers that change gameplay, paid tiers/shop, new weapons, copying any Riot asset or skin line.

## 4. Design (S1, decided after research R4)
Skin data grows from `{ model, material, anim }` to `{ model, material, anim, vfx: { flash, tracer, equip }, sound:
{ fire, reload }, flourish }` in `core/weapons.js`; runtime hooks in viewmodel/tracer/particles/audio read it; models
rebuilt in Blender (`tools/blender/build_skins.py`, new names `-v4`). Exact schema written by F7 after R4.

## 5. Tasks (resource note: Claude weekly 22 %, Codex LOW to 12-28, Antigravity LOW to 12-06, OpenCode at its free limit)
| ID | what | tier | tool |
|----|------|------|------|
| T22 | B1 landing how-it-works visual | standard | OpenCode, else paid Sonnet |
| T23 | B2 handgun grips/fingers | core | paid Sonnet (worker-core) |
| T24 | B3 shotgun loading port + visible shell | core | paid Sonnet (worker-core), after T23 if both need hands.js |
| R4 | Valorant skin features + premium-skin design patterns (research) | core research | Antigravity after 12-06, else paid Sonnet |
| F7 | skin v4 schema + runtime hooks (VFX, sound, flourish) | core | worker-core |
| T25 | 12 skin models v4 (Blender) | core | worker-core / Antigravity |
| T26 | skin picker shows effects/sound preview | standard | OpenCode |
Order: T22 ∥ T23 → T24 → (after 12-06 or with budget) R4 → F7 → T25 ∥ T26 → H3.

## 6. Risks
- R-credit: S1 is large; on Claude alone it would cross the 15 % weekly reserve. Proposal: do B1–B3 now, S1 from
  12-06 when Antigravity resets (or with the human's OK to spend Claude).
- R-art: skin looks judged by eye → contact sheets to the human before merge.

## 7. Questions (H1)
- Q1 Shotgun: load through the loading port under the receiver (real pump-action), not the muzzle — OK?
- Q2 Skins: start S1 now on paid Claude (uses most of the weekly budget) or after Antigravity resets on 12-06?

---

# PLAN — "Inspect & Glass" update (2026-11-29, third batch) — PRD

Status: DONE and deployed 2026-12-01 (T16-T21). APPROVED at H1 2026-11-29 (Q1: V only; Q2: world FOV becomes horizontal; agy/OpenCode credits read while assigning). Research: `docs/research/inspect-animation.md` (R1), `docs/research/landing-glass-scroll.md` (R2).

## 1. Problem statement (human requests 2026-11-29) and what the code shows

| # | Human request (paraphrased) | Measured cause (lead, 2026-11-29) |
|---|-----------------------------|-----------------------------------|
| P1 | Warden (rifle2) and the sniper still look too small; make guns bigger and more realistic | T15 sizes are 2.4 units/m with the grip anchored at `HIP_GRIP_Z -0.62` (`core/viewmodel.js:31`); at 1280×720 the sniper's visible length is ~25 % of the screen width and it sits far from the eye, pointing up-left (lead screenshot). |
| P2 | Models look squashed: scope and muzzle are ovals | Mesh data is round: sniper/Warden scope tube section 0.249 × 0.249, barrels W/V = 1.00 (Blender island scan). Cause 1 = projection: the viewmodel is a child of the world camera whose `fov` 96 is **vertical** (three.js) → ~125° horizontal at 16:9, so everything off-centre is stretched (rectilinear distortion). Cause 2 = `pistol2` node scale `(100, 88.9, 100)` squashes that whole model vertically (GLB scan). |
| P3 | Revolver (and several other guns) "break" during reload | T11 split reload parts out of one mesh by box cuts and left the cut faces open. Open edges after the split: revolver body 155 (source 126) + cylinder 29, pistol slide 220, smg 102+8, lmg 133+14, breacher 32+16, smg2 44+28 (+non-manifold), carbine 62. With back-face culling the gun turns see-through where a part leaves (revolver frame looks hollow mid-reload). |
| P4 | Inspect: press V to play an inspect motion per gun (research FPS references first) | Only a 1.6 s symmetric sine wave exists on F (`core/hands.js:463`, `core/viewmodel.js:302-320`); nothing cancels it (R1). |
| P5 | Landing page = same as the home; show what the site does and why it is good, current UI/UX, glassmorphism mandatory, CSS scroll-driven gimmicks; raise landing + home design quality | `index.html` = hero + 4-tile bento + band; nav already blurred; no scroll motion. App home = flat white cards. |

## 2. Goals (product-level acceptance)
- G1 Guns read at a realistic, larger size; long guns clearly long. Sizes stay ordered by real length.
- G2 No visible squash: round parts render round at hip and in ADS at any user FOV (70–110).
- G3 No see-through or missing faces on any of the 12 guns or 12 skins at any reload phase.
- G4 V plays a per-class inspect (lift → show right → turn to left → class check → settle), cancelled by
  fire / ADS / reload / weapon switch / pointer-lock loss; firing is never delayed.
- G5 The landing tells the story visually (what · how · why · proof · CTA) with glass surfaces over a designed
  backdrop and CSS scroll-driven gimmicks; the home becomes a glass launcher in the same theme; KO/EN, dark/light,
  a11y kept.

## 3. Non-goals
New weapons/drills, gameplay/balance changes, new sound recordings (inspect reuses foley cues), JS scroll libraries (no new dependencies), Apple "liquid glass" SVG refraction.

## 4. Design

### 4.1 Viewmodel projection and size (T16)
- **Own viewmodel camera.** Render the world with the world camera, clear depth, then render the viewmodel
  (gun + arms) with a second camera that copies the world camera's transform/aspect but has a fixed vertical
  `VIEWMODEL_FOV` (start ~54°, one constant, tuned by eye). Shipping FPS games do this to stop wide-angle
  stretching of the gun. The FOV compensation (`fovScale`) then reads the viewmodel camera, so the ADS pose and
  the lens-clear rule keep working; the world's ADS zoom (`adsFov`) no longer touches the gun.
- Viewmodel → world mapping (muzzle → tracer, flash, casings; `viewmodel.getMuzzleWorld`, `core/main.js:559`)
  goes through NDC (project with the viewmodel camera, unproject with the world camera) so tracers still leave the
  visible muzzle. Desktop post-processing (composer) keeps working.
- **World FOV is horizontal** (human, H1 Q2): the setting (70–110, default 96) means the horizontal FOV like
  CS2/Valorant; the world camera gets `vFov = 2·atan(tan(h/2)/aspect)`, recomputed on resize. ADS keeps today's
  magnification relative to the hip view (zoom ratio unchanged) and the ADS sensitivity scaling keeps matching it.
  Hit/spread math that reads `camera.fov` keeps using the real vertical value.
- **Bigger guns.** Units/m raised for all (2.4 → ~3.0, tuned) and long guns (sniper, Warden, LMG) held closer to
  the eye (grip depth per class) so they fill a realistic share of the frame; handguns keep the 1.8× rule; arms
  (`ARM_SCALE`) follow. The size contact sheet goes to the human before merge (H2, R-art).

### 4.2 Model repair v3 (T17)
- `tools/blender/build_models.py` → `vendor/models/<id>-v3.glb` (new names: /vendor/ is immutable-cached): after
  each part split, cap every boundary loop the cut created (fill, normals outward, dark interior material on caps
  where a cavity shows: mag well, cylinder window, ejection port); weld duplicate verts at cut seams; make every
  node scale uniform (pistol2: geometry rebuilt so the round parts are round, length unchanged). Part names,
  pivots and the `vendor/models/parts.json` schema stay the same (file re-emitted).
- Skins rebuilt from the v3 bases (`build_skins.py`) → `vendor/models/skins/<skin>-v3.glb`.
- `core/weapons.js` `model` / `skin.model` switch to v3 names, only after T16 is merged (§6).

### 4.3 Inspect (T20) — R1 option A
Inspect = a fourth choreography played by `ReloadRig` (`core/reloadAnim.js`) with the same `[[t, value]]` keys,
`gun` channels, `parts` and `left` hand track; a profile per reload kind (mag, boltMag, tube, breakOpen,
revolver, box); durations pistol 2.0 s · SMG/rifle 2.6 s · shotgun 2.8 s · sniper/LMG 3.0–3.2 s (one table); skin
anim profiles scale yaw/roll/dip. Phases: lift (0–.15) → show the right side + hold (.15–.40) → turn to the left
side (.40–.65) → class check (.60–.85: press-check / bolt lift / pump short-stroke / barrels crack / cylinder
out-and-spin / LMG cover lift) → settle with a small overshoot (.85–1).
Rules: start only when idle (not reloading, cycling, equipping or aimed); cancel on fire, ADS, reload, weapon
switch, pointer-lock loss → 0.15 s blend-out (switch: instant); re-press ignored. Key: **V** only (human, H1 Q1); the old F binding is removed.
Key handling moves to `core/main.js` next to R/B. Foley: existing cue names on the check phase.

### 4.4 Theme "Glass over the range" (T18, T19) — R2 option A
- Tokens: D1 palette and type unchanged (`docs/design/DESIGN.md`) + `--glass-bg` 70 %, `--glass-bg-strong` 80 %,
  `--glass-border`, `--glass-highlight`, `--glass-blur` 16 px, `--glass-glow-alpha` (.35 dark / .25 light);
  `.glass` utility with a 3 % noise layer, `@supports` fallback, `prefers-contrast: more` and
  `prefers-reduced-transparency` → solid. Backdrop = range dark + floor grid + 1–2 accent radial glows.
  ≤ 3 blurred surfaces in view; `--target` orange never on glass; contrast ≥ 4.5:1 text / 3:1 UI (R2 table).
- **Landing (`index.html`)**, sections: (1) glass nav that tints on scroll + top scroll-progress bar; (2) hero:
  live range canvas + H1 + CTA on a strong-glass plate + readouts; (3) "How it works" sticky scrollytelling:
  pick drill → shoot → read your numbers, visual pinned, active step driven by `view-timeline`; (4) "Why
  AimonSite" glass bento (drills, 12 weapons with real recoil, skins, per-shot stats heatmap, coach, no install /
  KO-EN / desktop app) revealed on scroll; (5) weapon showcase: vertical scroll drives a horizontal pan + slight
  rotation/scale of weapon renders (`scroll()`/`view()` timelines); (6) proof panel (real summary screen) + CTA
  band + footer. All scroll motion is CSS only, inside `@supports (animation-timeline: view())` and
  `prefers-reduced-motion: no-preference`, with the final state as default (content never hidden without
  support); animate `opacity`/`transform` only. Copy is short captions (≤ 12 words each).
- **Home (`app/`)**: same tokens; glass on the sidebar, loadout panel and drill cards over a subtle range backdrop
  (dark + light), clearer hierarchy, hover/selection motion only, no scroll animation (launcher). The controls
  hint lists **V Inspect**. Desktop shell regenerated.

## 5. Interfaces fixed here
- `Viewmodel` keeps its public API (`setWeapon`, `update`, `setReloadProgress`, `getMuzzleWorld`, `kick`,
  `setZoomed`). T16 adds `viewmodel.camera` (the viewmodel camera) and a two-pass render owned by `core/main.js`.
  T20 adds `viewmodel.inspect()`, `viewmodel.cancelInspect(reason)`, `viewmodel.isInspecting`.
- `ReloadRig` gets a choreography-generic entry (`play(choreo, t)`); `INSPECT[kind]` lives in `core/reloadAnim.js`.
- Part names and the `parts.json` schema are unchanged by T17.
- i18n: new `landing.*` keys (T18), `home.*` / `controls.inspect` keys (T19); KO and EN both filled.

## 6. Order
Snapshot `backups/2026-11-29-inspect-glass` → T16 ∥ T17 (Blender part) ∥ T18 → T16 merged → T17 wires the v3
names in `core/weapons.js` → T20 (after T16) ∥ T19 (after T18) → lead QA (full suite, contact sheets) → **H3**.

## 7. Risks
- R-art: size, inspect and design are judged by eye → every task attaches screenshots/contact sheets; the human
  sees the size sheet (T16) and landing/home screenshots (T18/T19) before merge (H2).
- R-proj: a two-pass render can desync tracers/muzzle flash → T16 test: muzzle projected by both passes ≤ 4 px apart.
- R-glass-perf: backdrop-filter over the WebGL hero → small plate only; the hero already pauses off-screen.
- R-agents: Codex LOW (1 %), Antigravity unverified → reviewer and research are fresh Claude Opus agents (same
  vendor as Claude workers: weaker independence). OpenCode quota unknown → asked at H1.

## 8. Open questions (H1)
- Q1 Inspect keys: V only, or V + F (recommended: both)?
- Q2 World FOV: the setting is vertical (96 → ~125° horizontal at 16:9). Keep it (recommended for this batch; the
  viewmodel camera already removes the gun squash) or reinterpret it as horizontal like CS2/Valorant?

---

# PLAN — "Viewmodel v2" update (2026-11-28, second batch)

Status: DONE and deployed 2026-11-29 (F4, F5, T9–T14; https://aimonsite.vercel.app). APPROVED at H1 on 2026-11-28. Skin models: lead first compares CC0 models found online with what we can
kitbash; use the online ones only if clearly better, otherwise build them (human, H1).

## 1. Human requirements (7) and what the code shows

| # | Requirement | Finding in the code (measured) |
|---|-------------|--------------------------------|
| 1 | Reload looks like "gun dips and comes back" | `viewmodel.js` reload = one sine dip/roll of the whole group; `hands.js` blends one `reload_<id>` pose (support hand off). Models are a single mesh (no separate magazine), so nothing can move on the gun. |
| 2 | Skins barely change anything ("Temu quality") | A skin is only a tint + procedural pattern on the same mesh (`weaponPbr.js`); tints are close to the default palette. Preview cards always render the default finish. |
| 3 | Hands overlap the gun / float | Poses are baked once in Blender with the arm root fixed to the gun; support hand sits *on top* of the handguard, palms intersect, pistols float. |
| 4 | ADS: arm covers the scope | Screenshots: in ADS the forearm/elbow fills the centre for 10 of 12 weapons (sniper lens fully covered). Cause: arms ride on the gun holder; when the gun moves to the lens the elbow swings to the camera. |
| 5 | Rifles/sniper look paper-thin in ADS | Normalised models are length 1 with width ≈ 0.03–0.05; nothing scales width. |
| 6 | SMG sound plays a beat late | `vendor/audio/guns/smg_{1,2,3}.ogg` are each a **5-shot full-auto burst** (hits at ~10/100/185/270/355 ms, 1.3 s long). Every shot replays the whole burst out of phase with 950 rpm. Other clips also start 10–35 ms late (leading silence). |
| 7 | "Enter the Range" stuck in the corner | `.start-bar` is a fixed bottom-right bar (T2 review fix) that floats over the config panel. |

## 2. Design

- **Hands v3 = runtime two-bone IK.** The shoulders hang from the *camera* (fixed, outside the frame); each hand is
  solved every frame to a grip anchor on the gun (`grips.right` on the pistol grip, `grips.left` under the handguard,
  palm up and wrapped), elbows pulled down/outward with pole targets. Finger curls stay baked in Blender (one
  `fingers_<grip type>` clip). Because the hands follow anchors, recoil, ADS and every reload keyframe move the hands
  correctly by construction, and in ADS the elbows stay low and wide → nothing enters the lens (#3, #4).
- **Weapon parts.** Blender splits each model into named parts: `mag` (or `cylinder`, `pump`, `bolt`, `barrels`,
  `box`/`cover` for the LMG). Re-exported under new file names (`*-v2.glb`, /vendor/ is immutable-cached).
- **Reload choreography per weapon** (`core/reloadAnim.js`, data in `weapons.js` `reload.kind` + timings): a keyframe
  track drives the gun pose, the part transforms and the left-hand target. Kinds:
  mag swap (rifle, carbine, smg, smg2, rifle2, pistol, pistol2: tilt, mag out + drop, new mag in, slap, charge/slide),
  bolt + mag (sniper), tube feed (shotgun: shells one by one, pump), break-open (breacher: barrels open, two shells, close),
  revolver (cylinder swing-out, eject, speed-loader, flick shut), box-mag (LMG: cover up, box out/in, belt, cover down).
  Foley (mag out/in, shell, cycle, belt) fires on the keyframes. Skin `anim` profiles keep shaping speed/flair.
- **Skins = own models.** Per skin a kitbashed `.glb` built in Blender from the base gun plus skin-only parts
  (shrouds, muzzle devices, stocks, fins, rails, optics covers…) with a bold multi-material scheme (two-tone,
  emissive accents, gradients, engraving). Sourced parts only if CC0 (credited). `skin.model` in `weapons.js`;
  loader swaps the model, not just the material. Picker cards, the home loadout preview and the range all show the
  skinned gun.
- **Width.** `viewWidth` per weapon (sniper/rifles ~1.6–1.8×) applied in `weaponAssets.js` normalise, so anchors and
  hands follow.
- **Audio.** Gun clips start at their measured onset (no leading silence); SMG clips cut to the first shot with a
  short fade (`sound.sampleMs`), synth tail kept. Test asserts first-shot onset ≤ 5 ms after the trigger.
- **Home CTA.** "Enter the Range" moves into the loadout panel as its primary button (under the gun preview),
  full width; mobile keeps a sticky bottom bar.

## 3. Non-goals
New weapons, new drills, gameplay/balance changes, new sound recordings.

## 4. Risks
- **R-art**: hand/gun fit and skin looks are judged by eye → each task attaches a contact sheet; the human sees
  screenshots before merge (H2) for T9 and T12.
- **R-ik**: runtime IK can flip elbows → pole targets + a test that samples arm vertices against the lens circle and the
  gun's bounds (penetration) for all 12 weapons at hip, ADS and 5 reload phases.
- **R-size**: 12 skin models + 12 v2 models ≈ +1.5 MB; loaded on demand, budget checked in debug_models.
- **R-agents**: codex quota low → codex only reviews small tasks; opencode reviews lead tasks, lead reviews opencode tasks.

## 5. Order
F4 → (T13 ∥ T11) → T9 → T10 → T12 → QA (T14) → **H3** push/deploy → cleanup (worktrees, branches).

## 6. Task briefs

**T11 — model parts (worker-a).** Input: the current `vendor/models/<model>.glb` (all 12). Output:
`vendor/models/<weapon id>-v2.glb` (new names: /vendor/ is immutable-cached), built by
`tools/blender/build_models.py` (add a `parts` mode; keep the T3 mode working). Each v2 file:
- keeps the rest look identical to v1 (same materials, same bounds; pixel diff of a fixed render ≤ 1%);
- splits the parts below into their own named child mesh nodes (separate by loose parts, classify by position;
  cut by a box only where a part is not loose), with each part's node **origin at its pivot** so a plain
  rotation/translation in three.js animates it:

| weapon | parts (node names) | pivot |
|--------|--------------------|-------|
| rifle, carbine, smg, smg2, rifle2 | `mag` | top centre of the mag well |
| pistol, pistol2 | `mag`, `slide` | mag: top of the grip well; slide: its centre |
| sniper | `mag`, `bolt` | bolt: its axis at the rear of the receiver |
| shotgun | `pump` | centre of the fore-end |
| breacher | `barrels` | hinge under the front of the receiver |
| revolver | `cylinder` | the crane axis (below-left of the cylinder, parallel to the bore) |
| lmg | `box` (the belt box), `cover` (top cover) | box: its top centre; cover: rear hinge |

- the build prints, per weapon, every part's pivot and bounds in the weapon's normalised frame (length 1, muzzle −Z)
  as JSON into `vendor/models/parts.json` (T9/T10 read it for anchors);
- `tools/debug_models.js` checks each v2 file loads, has its parts, and that the rest-pose render matches v1.
Do not edit `core/**` (T9 switches `weapons.js` to the v2 files).

**T12 — skin models (codex, worker).** Decision (H1 + docs/research/skin-models.md): build our own. Output:
`tools/blender/build_skins.py` (Blender 5.3 headless) → `vendor/models/skins/<skin id>.glb` for the 12 skins in
`core/weapons.js` (`skin.model` = `skins/<skin id>`). Each skin model:
- starts from the weapon's v2 model (`vendor/models/<id>-v2.glb` from T11; until T11 merges, from the current v1
  file — the script takes the base path as an argument) and **keeps its named parts and their pivots** (`mag`,
  `slide`, `bolt`, `pump`, `barrels`, `cylinder`, `box`, `cover`) so reloads still animate;
- changes the **silhouette** with skin-only parts (at least 2 per skin: shroud / muzzle device / stock / fins /
  rails / optic cover / grip panels / spikes …) themed on the skin name (ember, glacier, neon, dune, oak, rust,
  ivory, gilded, venom, wasp, slate, iron);
- uses a **bold palette**: ≥ 2 contrasting materials plus an accent; neon/ember/venom/wasp get emissive accents;
  gilded is metallic gold with engraving-like trim; must read clearly different from the default at thumbnail size;
- stays within the same bounds ±10% (hands and ADS framing depend on the length/height) and < 200 KB each.
Runtime: `core/weaponAssets.js`-style loading for skin models lives in `core/weaponPbr.js`/`core/skins.js` (T12 files):
when a skin is equipped the viewmodel, the picker card (`core/weaponThumb.js`) and the home loadout preview show the
skin's model; the default finish shows the base model. Do not edit `core/viewmodel.js`, `core/hands.js` or
`core/weapons.js` — if the viewmodel needs a hook, ask lead (NEEDS_LEAD). `tools/debug_skins.js` proves: each skin
model loads, has the base's parts, differs in silhouette (mask diff vs default ≥ 15%) and palette, and the three
places show it. Contact sheet `tools/aimonsite_skins.png` (default vs skin, 12 pairs) for the human (H2).

---

# PLAN — "Overhaul" update (2026-11-28)

Status: APPROVED at H1 on 2026-11-28 (mode A: herdr team — lead=Claude Code, workers=OpenCode, reviewer=Codex, research=agy).

## 1. What AimonSite is today (analysis)

- Free browser aim trainer. Static site on Vercel, no build step.
  - `index.html` — self-contained marketing landing page (1.5k lines, inline CSS/JS, long-form copy, 7 text sections).
  - `app/index.html` + `app/style.css` + `core/**` — the game: home screen (sidebar + drill cards + config),
    weapon picker, 3D range (three.js), HUD, summary, history, crosshair editor, sensitivity calculator,
    settings, suggestion box (Supabase), admin, first-run tutorial.
  - `desktop/` — Electron shell over the same `core/` at a higher quality preset.
- Weapons: 8 in `core/weapons.js` (pistol, revolver, smg, rifle, carbine, shotgun, breacher, sniper), single source of truth
  for fire mode, rpm, magazine, accuracy/bloom, recoil pattern, view pose, synthesized sound.
  Models are CC0 low-poly `.glb` (Quaternius / Zsky via poly.pizza), flat colours, no textures, no hands.
- Audio: 100% synthesized WebAudio (noise/tone layers + generated reverb). No audio files.
- Tests: ~35 Playwright scripts `tools/debug_*.js` against `npm run serve` (port 8123); no runner, no lint;
  6 of them are known broken (never take pointer lock — see `conversation.md` "Still open").
- Records: `conversation.md` (pre-kit history). From now on: this file + `docs/TASKS.md`.

## 2. Requirement → kit conflicts and how they are resolved

| # | Requirement as written | Kit / global rule | Resolution |
|---|------------------------|-------------------|------------|
| C1 | "build the agent_rules workspace, then develop" | herdr orchestration only inside herdr (`HERDR_ENV=1`); session is outside herdr | Kit docs are installed (Phase 0 done). Team execution needs the human to start `herdr` → `claude`. Otherwise solo mode under the same contract. Human picks at H1. |
| C2 | "write the plan, review it, then develop" | H1: plan + task split must be approved before any implementation | Stop at H1. No feature code before approval. |
| C3 | "fix bugs / test everything" then done | DoD §5: lint/test must pass; "done" = what was run | Add `npm run lint` / `npm test` (F1) so DoD is checkable; QA task T7 at the end. |
| C4 | "use internet models/sounds without copyright restriction" | secrets/legal hygiene; no invented facts | CC0 only (or licence with no permission/attribution burden), each asset logged in `vendor/CREDITS.md` with URL + licence. Real gun *brand/model names* and trademarked designs are not used: weapons get generic names (existing policy in `weaponModel.js`). |
| C5 | "realistic gun sounds" | same | CC0 field recordings as the transient layer, existing synth kept for tail/variation. If no usable CC0 recording exists for a class, it is synthesized and the gap is reported. |
| C6 | Implicit: ship it | H3: never push/deploy without the human's yes | Work ends merged on local `main`; push/Vercel deploy waits for H3. |
| C7 | Commit history uses prose messages | DoD: `<type>(<scope>): <summary> [<ID>]` | New commits follow the kit format. |
| C8 | Code comments currently English | Files/code English, human messages Korean | Unchanged. |

## 3. Goals

1. **G1 Design system + research** — research current game/SaaS UI trends, write a design handoff (`docs/design/DESIGN.md`):
   tokens, type, colour, motion, components, wireframes for landing and app home.
2. **G2 Landing page rebuild** — image/3D-led, far less text: hero with live 3D weapon/target scene, 3–4 visual feature
   tiles (bento), one CTA. Dark default, light theme kept, KO/EN kept.
3. **G3 App home redesign** — same design system: drill cards as large visual tiles, weapon/skin preview, cleaner sidebar,
   HUD/summary restyle.
4. **G4 Four new weapons** (one per class; "기관총" = new LMG class):
   | id | class | identity (trait) |
   |----|-------|------------------|
   | `pistol2` "Viper" | pistol | 3-round burst handgun: burst mode, low ADS error, small mag |
   | `smg2` "Hornet" | smg | very high rpm (~950), fast reload, strong bloom, best hip-fire |
   | `rifle2` "Warden" | rifle | DMR-style semi-auto rifle, 1.5x zoom, high precision, slow follow-up |
   | `lmg` "Anvil" | lmg (new) | 100-round belt, spin-up (first shots slower), long reload, heavy but stable pattern |
   New fire mode `burst` and a `spinUpMs` field are added to `weaponRuntime.js`; `tools/tune_weapons.js` asserts identities.
   Final names/traits are open to change at H1.
5. **G5 Model & texture quality** — replace or upgrade all 12 models: CC0 higher-detail models where licence-clean ones
   exist (research R2), otherwise procedural PBR texturing of the current meshes (generated metal/polymer/wood
   albedo + roughness + normal maps, env-map reflections, edge wear). Same normalisation contract (`modelYaw`, -Z barrel).
6. **G6 First-person hands** — CC0 rigged FPS arms (OpenGameArt candidates in R2), loaded once, posed per weapon
   via grip data (`grip.right`, `grip.left` anchors + finger curl) in `weapons.js`. Animations driven in code:
   idle sway, fire, reload (mag out/in, charge), bolt/pump cycle, equip, inspect (F key).
7. **G7 Skins** — exactly one skin per weapon (12). A skin = material/colour/pattern override of that weapon's texture set
   **plus** a different animation profile (e.g. flip-reload, spin-chamber, tactical slap). Selected in the weapon picker,
   persisted in localStorage. No currency, no unlocks (avoids economy/save risk).
8. **G8 Audio** — per-weapon gunshot from CC0 recordings (2–3 variations each, round-robin + pitch jitter), mechanical
   foley (mag out/in, bolt, pump, belt), richer hit/kill/headshot confirms, UI sounds, optional ambient menu music
   (CC0, toggle in settings, off in range). Files as `.ogg`/`.mp3` in `vendor/audio/`, lazy-loaded, synth fallback.
9. **G9 Quality gate** — `npm run lint` + `npm test` green, the 6 broken debug tools fixed, new debug scripts for
   weapons/skins/hands/audio/landing, zero console errors, desktop shell rebuilt and smoke-tested.

## 4. Non-goals

- No PvP/multiplayer, no animated target figures, no currency/unlock economy, no backend schema change.
- No real-world gun brand names, logos or trademarked replicas.
- No build tooling (bundler/TS) introduced; site stays static.
- No push/deploy (H3).

## 5. Data model / shared contracts (foundation F2)

`core/weapons.js` (one source of truth) gains:
```js
class: "pistol" | "smg" | "rifle" | "lmg" | "shotgun" | "sniper",
fireMode: "auto" | "semi" | "burst" | "bolt" | "pump",
burst: { count, intervalMs } | null,      // burst only
spinUpMs: 0,                              // lmg: time from first shot to full rpm
grip: { right: [x,y,z], left: [x,y,z], leftPose: "handguard"|"support"|"magwell", curl: {...} },
anim: "standard" | "<profile id>",        // default animation profile
sound: { samples: ["vendor/audio/guns/<id>_1.ogg", ...], ...existing synth layers as fallback/tail },
skin: { id, material: { albedoTint, pattern, metalness, roughness, emissive? }, anim: "<profile id>" }
```
`core/weaponModel.js` is split (F2) into `core/weaponAssets.js` (load, normalise, materials, skins)
and `core/viewmodel.js` (pose, hands, recoil, animation profiles) so T3 and T4 never share a file.
`core/skins.js` (T6): `getSelectedSkin(weaponId)`, `setSelectedSkin(weaponId, skinIdOrNull)`; localStorage key `aimonsite:skins`.

## 6. Risks (stated up front)

- **R-asset**: licence-clean, *realistic* CC0 gun models and rigged arms are scarce; most are low-poly.
  Blender 5.3 is installed (`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`, headless `-b --python`),
  so models are refined/textured (baked PBR maps) and hands are rigged and animated in Blender, exported as `.glb`
  with named actions (`idle`, `fire`, `reload`, `reload_<skin>`, `cycle`, `equip`, `inspect`) per weapon.
  Every Blender step is a committed Python script under `tools/blender/` so the asset is reproducible.
  Expected result: clearly better, still stylised rather than AAA.
- **R-audio**: CC0 machine-gun recordings are thin; LMG may reuse a rifle recording with heavier processing.
- **R-size**: textures + audio + hands may add several MB; budget: total new assets ≤ 8 MB, lazy-loaded, KTX/compressed where possible.
- **R-test**: pointer lock is not available headless; tests drive drills directly (existing pattern).
- **R-time**: this is a large batch (≈ 12 tasks). Merges happen task by task; each is usable on its own.

## 7. Order

F1 → (R1 ∥ R2) → D1 → **H2: design direction approval (artifact link)** → F2 → F3 → (T1 ∥ T2) → T3 → T4 → T5 → T6 → T7 → **H3** (push/deploy) → T8 cleanup → **H3** (deletions).

**T8 — Final cleanup (added 2026-11-28 at the human's request).** After all development and the deploy are done,
keep only the latest `aimforge` code folder: remove the task worktrees (`aimforge-f1`, `-f2`, `-f3`, `-d1`, `-t1`…`-t8`)
with `git worktree remove`, delete merged feature branches, and delete development files no longer needed (old
screenshots and one-off artifacts in `tools/`, superseded code and orphan i18n keys, scratch files). Lead first lists every
path/branch to delete and the human confirms (H3: branch deletion / destructive change) before anything is removed.
Kept: the app/landing/desktop code, `vendor/`, tests that `npm test` runs, and `docs/` (records).
