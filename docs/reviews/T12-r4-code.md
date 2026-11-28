# Review: T12 round 4 — code part

branch: feat/t12-skin-models
worktree: C:\Users\hanse\OneDrive\Desktop\aimforge-t12
reviewer: worker-a (OpenCode cross-review; Codex reviewer out of quota)
date: 2026-11-29
verdict: CHANGES_REQUESTED
must_fix: 1

Scope of this review: implementation and test code only. The visual verdict in `docs/reviews/T12-r4.md`
(APPROVE) is not re-litigated here.

## Checks run

```
typecheck: n/a (plain JS; npm run lint is the substitute)
lint:      npm run lint → lint: 98/98 files parse; desktop shell up to date
test:      PORT=8169 npm test -- debug_skins debug_home debug_weapons → Tests: 3 passed, 0 failed
```

`git status --short` was clean after the runs. No push, deploy, commit or implementation edit was made.

## Scope check

OK. Direct T12 commits touch only the task row paths: `tools/blender/build_skins.py`,
`vendor/models/skins/**`, `core/weaponPbr.js`, `core/weaponThumb.js`, `core/ui/weaponSelect.js`,
`core/ui/home.js` (loadout preview only), `vendor/CREDITS.md`, `tools/debug_skins.js`, plus T12
handoff/review records. `core/skins.js` is listed in the task row but is unchanged on this branch
(the storage API already existed in T6). The first-parent history also contains merges of
`feat/t9-hands-ik` and `feat/t11-model-parts`; those files are outside T12's row but are intentional
dependency merges, recorded as such in `docs/handoff/T12.md`, and are reviewed on their own branches.

## Acceptance criteria

| criterion | status (PROVEN / NOT PROVEN / FAILS) | evidence |
|-----------|--------------------------------------|----------|
| 12 skin GLBs exist, are < 200 KB and credited | PROVEN | `debug_skins` §6 checks 12 files, size budget and `vendor/CREDITS.md` entries |
| Each skin keeps its reload parts and changes silhouette ≥ 15% | PROVEN | §6 `hasParts` and mask diff 17.5–26.5% for all 12 (`r.maskDiff`) |
| Distinct palette/slots, procedural pattern where specified | PROVEN | §6 colors ≥ 3, slots ≥ 3, `patternMaps > 0` for non-solid skins |
| Skin-only parts touch the base, muzzle growth ≤ 3%, hands clear | PROVEN | §6 island distances < 0.004, muzzle +1.5–2.95%, §7 grip/ADS checks on all 12 |
| Picker card and home loadout preview show the equipped skin | PROVEN | §2 `#loadout-thumb` data-skin + PNG after click/reload; §3 lmg card PNG after picker choice |
| Range uses the skin model and the skin's animation profile | PROVEN | §4 `skinModel=lmg_iron`, `profile=heavy`, distinct reload pose; §5 default restored on clear |
| Four skins have emissive accents | NOT PROVEN | `debug_skins.js:368` compares weapon ids with skin ids, so no emissive check is ever emitted (see MF-1). Direct probe found emissive materials on all four, but the suite does not assert it |
| Thumbnail WebGL context is released once previews are done | FAILS (all-skins state) | `weaponThumb.js:145`; see S-1. Reproduced with an instrumented page: all 12 skins selected → 2 contexts created, 0 `WEBGL_lose_context` calls even after another thumbnail request; default state → teardown runs |

## Previous round items (visual rounds r1–r4)

| id | resolved? | note |
|----|-----------|------|
| r1 MF-1 slabs over the gun | yes | `build_skins.py` now adds shaped accessories only; §6 accessory/overlap checks pass |
| r1 MF-2 single colour | yes | `recolor_source_materials` per-slot palettes; §6 colors/slots pass |
| r1 MF-3/MF-4 sheet | yes | 384 px-per-card contact sheet written by `debug_skins.js:342–358` |
| r2 MF-1 floating muzzle devices | yes | `connect_skin_islands`; §6 island-distance check passes for every skin |
| r3 MF-1 wasp magazine/palette | yes | `restore_wasp_magazine` + stripe/band/emissive checks pass |
| r3 MF-2 oak finish | yes | oak material/panel checks pass |
| r4 visual | approve | lead's verdict stands; no visual change proposed |

## Findings

- **MF-1 [MUST-FIX]** `tools/debug_skins.js:368` — `r.id` is a weapon id (`rifle`, `smg`, `pistol2`,
  `smg2`), but the array contains skin ids (`rifle_ember`, `smg_neon`, `pistol2_venom`, `smg2_wasp`).
  `.includes(r.id)` is always false, so the "has its emissive accent" check never runs for those four
  skins and the suite reports green without covering the requirement. A verbose `debug_skins` run
  confirms the lines are absent; only the separate smg2 amber-line check executes. Suggested fix:
  expose the skin id in each result (e.g. `skinId: weapon.skin.id`) and compare that, or compare
  `r.id` against a weapon→skin-id map. Verified with a read-only probe that all four skins do carry
  emissive materials (`#ff762d`, `#bdff37`, `#c8ff38`, `#ff682d` on `skin_accent_*`), so the corrected
  check should pass. `tools/blender/build_skins.py:182` already sets emission on exactly those skins —
  the defect is in the assertion, not in the models.

- **S-1 [SHOULD]** `core/weaponThumb.js:145` — the teardown predicate was changed from "every weapon
  has a cached thumbnail" to `WEAPON_ORDER.every(id => cache.has(\`${id}:default\`))`. When a player
  equips a skin on every weapon, no `:default` keys are ever created, so `pending` reaches 0 but
  teardown never runs and the throwaway renderer keeps a second WebGL context alive for the rest of
  the session — against the stated intent at lines 16–19. Instrumented run: all skins selected →
  `created=2, lost=0, loseCalls=0`; default state → `loseCalls=2` after the next request. Suggested
  fix: track rendered weapon ids (or accept any cached key for each weapon) rather than requiring
  the default key specifically, and keep the `pending === 0` guard.

No other code defects found. `weaponPbr.js` keeps per-mesh material ownership across clones,
`applySkin` disposes only its own pattern clones, the UI guards against stale thumbnail promises,
and the build script preserves reload nodes/pivots and bounds-checks the result.

VERDICT: CHANGES_REQUESTED task=T12 report=docs/reviews/T12-r4-code.md must_fix=1
