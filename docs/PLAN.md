# PLAN — "Viewmodel v2" update (2026-11-28, second batch)

Status: DONE 2026-11-29 (F4, F5, T9–T14 merged on main; waiting for H3 push/deploy). APPROVED at H1 on 2026-11-28. Skin models: lead first compares CC0 models found online with what we can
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
