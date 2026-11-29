# R1 — How do modern FPS games design the weapon inspect, and how do we build it procedurally here?

Question (one line): phases, timing, camera/hand motion, interrupt rules and per-class variation of the inspect
(key F/V) in CS2 / Valorant / CoD / Apex / Tarkov, and how to build it in three.js with
`core/viewmodel.js`, `core/hands.js`, `core/reloadAnim.js`.

## Answer
Shipping games treat inspect as a purely cosmetic **action-layer clip** played over the base hold, with the
procedural layers (sway, recoil springs, arm IK) still running underneath, and **any gameplay input cancels it**
(fire, ADS, reload, weapon switch). The clip is a short story in 4–5 phases: *lift → show one side → turn / show
the other side → (class-specific "check": mag, slide, bolt, cylinder) → settle back to the hold*.
**Recommendation:** make inspect a fourth `reloadAnim.js`-style choreography — keyed `gun` channels, `parts` and a
`left` hand track per weapon class, played by `ReloadRig` with the exact machinery reloads already use — plus a
cancel rule with a ~0.15 s blend-out. Do not keep the current single `sin` wave.

## Impact on this repo (effort: M)
Current inspect is a minimum: `hands.inspect()` starts a fixed 1.6 s timer (`core/hands.js:38`, `:463-473`) and the
viewmodel adds one symmetric wave to the whole gun's rotation (`core/viewmodel.js:302-320`: pitch 0.25, yaw 0.9,
roll 0.35 rad × `sin(πt)`). Gaps:
- No phases or hold: the gun turns and immediately returns; no part moves; the support hand never leaves its grip
  (the hand override at `viewmodel.js:324` is only fed by a reload).
- No cancel: F is blocked only while reloading (`viewmodel.js:110`); firing (`main.js:601` `viewmodel.kick()`),
  ADS (`main.js:193` `setZoomed`), a bolt/pump cycle (`actionT`), equip (`equipT`) or a weapon switch
  (`viewmodel.setWeapon`, `viewmodel.js:156`) leave it running.
- Skin profiles are said to shape the inspect (`hands.js:25-28`, `viewmodel.js:290-291`) but the inspect terms do
  not read `prof` at all.
- The key handler lives in the viewmodel constructor, not with the other keys in `main.js:641-647` (R, B).

Files the change touches: `core/reloadAnim.js` (INSPECT tracks per class + `ReloadRig.inspect(t)`, generalising
`reload(t)` to take a choreography object — the body is already kind-agnostic, `reloadAnim.js:302-361`),
`core/hands.js` (timer → per-class duration, `cancelInspect()`, blend weight), `core/viewmodel.js` (apply the
inspect pose like the reload pose; scale by `prof`), `core/main.js` (cancel calls), `core/weapons.js` only if a
per-weapon `inspect: { kind, sec }` override is wanted (default: derive from `reload.kind`),
`core/ui/feedback.js` optional foley cues (reuse `RELOAD_CUES` names), `tools/debug_hands.js:206-228` (extend the
existing inspect check). No new assets.

## Proposed design (concrete, for PLAN.md)
Phases on t ∈ 0..1 (same `[[t, value]]` keys and `smooth()` easing as reloads):

| phase | t | gun (rad / units, gun frame) | hands |
|---|---|---|---|
| 1 lift | 0–0.15 | dx −0.10, dy +0.12 (into frame centre), tilt +0.15 | both on grips |
| 2 show right side | 0.15–0.40 | yaw +0.6, roll −0.5 (top toward eye), **hold** 0.2–0.4 | grips |
| 3 turn / show left | 0.40–0.65 | yaw −0.4, roll +0.7 (ejection side / receiver), small hold | support hand may slide to the handguard top |
| 4 check (class) | 0.60–0.85 | small dip toward the hand doing the check | `left` track to a part anchor (see below) |
| 5 settle | 0.85–1 | back to 0 with a little overshoot on roll (e.g. −0.05 at 0.93) | back to grip |

Per class, reusing the anchors and parts `ReloadRig` already measures (`reloadAnim.js:228-268`):
- `mag` (rifle/SMG/DMR/pistol): phase 4 = press-check — `rack` anchor pulled `[0,0,0.03]` (slide/charging handle
  ~1 cm), or tap the `mag` bottom. Pistols: shorter (≈2.0 s), more roll, less yaw.
- `boltMag` (sniper): lift the `bolt` (`turnZ` −0.6, no travel) and close it. ≈3.0 s, slower turns (heavy).
- `tube` (shotgun): pump short-stroke `pump` `[0,0,0.04]`. `breakOpen`: crack `barrels` `turnX` ~0.25 and close.
- `revolver`: swing `cylinder` out partway (reuse its reload turn at ~50%) and spin it back.
- `box` (LMG): raise `cover` slightly; long and heavy, ≈3.2 s.
- Default duration by class: pistol 2.0 s, SMG/rifle 2.6 s, shotgun 2.8 s, sniper/LMG 3.0–3.2 s (UNVERIFIED
  against the reference games; these are tuning starts, keep them in one table).
- Skin profile (`ANIM_PROFILES`): multiply gun yaw by `1 + prof.yaw`, roll by `prof.roll`, dy by `prof.dip`
  (so `flourish` swings wider, `tactical` stays tight), consistent with how reloads use them (`viewmodel.js:297-300`).

Interrupt rules (match the genre convention; all cosmetic, never delay gameplay):
- Start only when idle: not reloading, not cycling (`actionT === null`), not equipping (`equipT === 0`), not ADS.
- Cancel on: shot fired, ADS pressed, reload started, weapon switch/equip, pointer-lock lost. Firing must never
  be blocked or delayed by inspect.
- Cancel = blend out: freeze the sampled pose and fade its weight 1→0 over ~0.15 s (equip already fades the same
  way, `viewmodel.js:306-307`); reload/aim layers start immediately underneath. Weapon switch: drop instantly.
- Re-press while inspecting: ignore (current behaviour, `hands.js:464`). Holding the key does nothing extra.
- Key: keep F (CS2's), optionally also V if the human wants; both are unbound in `main.js` today.

## Options compared
| option | pros | cons | risk |
|---|---|---|---|
| A. Keyframed choreography in `reloadAnim.js` (recommended) | reuses `sample`, anchors, parts, hand IK; per-class for free; same authoring as T10 | ~150 lines of tracks to tune by eye | low; tunable in `debug_hands.js` |
| B. Keep wave, add phases/holds procedurally | smallest diff | no hand or part motion; every gun looks the same — the human's T10 complaint about reloads | low tech, high "looks cheap" |
| C. Blender-authored clips per weapon (glTF animations) | best fidelity, like the shipping games | arms are runtime IK now (`hands.js:15` "clips no longer played"); clips per weapon×skin; vendor-file churn | high |

## Evidence
- Layering model: Crysis 3/CryEngine drives the weapon through IK with persistent additive layers for sway/idle and
  a separate action layer for reload-type clips →
  https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1605638
- Kinemation FPS packs: dedicated actions layer for draw/holster, reload, mag check, **inspect**, over a procedural
  IK/aim pass → https://kinemation.gitbook.io/tactical-shooter-pack-unity/animations/character ,
  https://kinemation.gitbook.io/fps-animation-framework/introduction
- Overwatch first-person: base pose + additive layers + spring models (GDC talk, M. Boehm, via secondary source)
  → https://sreitich.github.io/fpp-animation (talk itself not read: UNVERIFIED detail)
- Default inspect keys: Apex **N** (EA help, current) → https://help.ea.com/en/articles/apex-legends/pc-and-controller-settings/ ;
  CoD MW3 **I**, controller hold D-pad left, and inspect "can be interrupted if you need to take action quickly"
  → https://www.videogamer.com/guides/modern-warfare-3-inspect-weapon-how-to ;
  Valorant **Y** (older guide) → https://shacknews.com/article/117434/valorant-pc-controls-and-keybindings ;
  Tarkov **L** inspect, plus separate check-chamber (Shift+T) / check-mag (Alt+T)
  → https://dotesports.com/general/news/best-keybinds-for-escape-from-tarkov .
  CS2 default **F** (`+lookatweapon`): UNVERIFIED by source in this session.
- CS2 replaced all first-person animations incl. inspects in a July 2025 update; animation-cancel behaviour is
  something players actively rely on → https://www.gfinityesports.com/article/a-new-cs2-update-replaces-all-first-person-animations-makes-several-map-changes-
- Tarkov splits "inspect" from functional checks (chamber, magazine) — a model for our phase 4 "check" being
  cosmetic only → same dotesports source.
- Repo facts: `core/hands.js:38,463-473`; `core/viewmodel.js:107-111,290-320`; `core/reloadAnim.js:20-41,55-79,
  186-361`; `core/main.js:193,601,641-647,717-718`; `tools/debug_hands.js:206-228` (all at HEAD 7dbdd8b).

## Unknowns
- Exact durations and phase timings of inspects in the five games: not published; the numbers above are
  starting values, UNVERIFIED.
- Whether CS2/Valorant cancel inspect on ADS specifically (CS2 has no ADS on most guns) and whether Valorant's
  cancel blends or snaps: UNVERIFIED.
- Whether the human wants V as well as F, and whether inspect should also play a foley cue (product decisions).
