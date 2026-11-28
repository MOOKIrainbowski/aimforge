# Review: asset cache-bust round 2

branch: `fix/asset-cache-bust` (tip 2b59f01; merge-base with main = ac04f00)
reviewer: reviewer (Codex CLI)
verdict: APPROVE
must_fix: 0

## Previous round item

`cachebust-r1.md` **MF-1** said the `?v=2026-11-28` query string could not bust Vercel's static-file cache, because query strings are ignored for the `/vendor/` immutable cache key. Round 2 removes that approach entirely: `core/weaponAssets.js` is byte-identical to `main` again (no `MODEL_VERSION`, no `?v=`), and the two replaced models are shipped under new pathnames.

**MF-1 is RESOLVED.**

## Checks run

```
typecheck: n/a (plain JavaScript)
lint:      npm run lint → lint: 97/97 files parse; lint: desktop shell up to date
targeted:  PORT=8171 npm test -- debug_models debug_weapons debug_desktop_shell
           → Tests: 3 passed, 0 failed
full:      PORT=8171 npm test → Tests: 32 passed, 0 failed
probe:     independent HTTP+Playwright probe on 8171:
           GET /vendor/models/revolver-cc0.glb and /breacher-cc0.glb → 200, models loaded;
           query-string requests 0; old-name requests 0; failed/page errors 0.
git:       git diff --check main...HEAD → clean
```

## Scope check

OK for the requested fix. `git diff --name-status main...HEAD` is:

```
M  core/weapons.js
M  vendor/CREDITS.md
R100 vendor/models/breacher.glb → vendor/models/breacher-cc0.glb
R100 vendor/models/revolver.glb → vendor/models/revolver-cc0.glb
```

`core/weaponAssets.js` (the only file in round 1) is unchanged relative to `main`; the query-string commit was fully reverted. The extra paths are the necessary consequences of the r1 instruction to "put the version in the pathname": the weapon definitions must point at the new names and the CC0 credits must name the actual files. Two rename entries are `R100`, so the model bytes are unchanged — only the cache key changed. No reviewer commits or implementation edits.

## Acceptance criteria

| criterion | status (PROVEN / NOT PROVEN / FAILS) | evidence |
|-----------|--------------------------------------|----------|
| MF-1: changed models bypass the immutable cache (no query string) | PROVEN | `core/weapons.js:359,437` now reference `breacher-cc0` / `revolver-cc0`; `core/weaponAssets.js:66` builds `${weapon.model}.glb` with no suffix. Independent probe saw only the `-cc0.glb` URLs, zero `?` queries, zero old-name requests. |
| Replaced files actually exist under the new names | PROVEN | `vendor/models/revolver-cc0.glb` (78,828 B) and `breacher-cc0.glb` (55,676 B) present; old `revolver.glb`/`breacher.glb` absent; `R100` in git confirms byte-identical renames. |
| All references and credits updated | PROVEN | Repo-wide grep finds no old `.glb` filename in JS/HTML/JSON; `vendor/CREDITS.md:18-19,25` names the new files and explains why. `debug_models` "every model file is credited" passes. |
| No regression | PROVEN | Full suite 32/32, including `debug_models` (all 12 models load <1.5 s, PBR, skins), `debug_weapons`, `debug_desktop_shell`, `debug_i18n`. `git diff --check` clean. |

## Findings

No MUST-FIX items. Non-blocking suggestions:

- **S-1 [SHOULD]** `tools/blender/build_models.py:15,113` — the regeneration pipeline still exports `wid + ".glb"`, so rerunning it would recreate `revolver.glb` / `breacher.glb` while `core/weapons.js` now expects the `-cc0` names. That would silently undo this cache-bust and break those two models. Suggested fix: add an output-name map (e.g. `OUT_NAMES = {"revolver": "revolver-cc0", "breacher": "breacher-cc0"}`) and export with `OUT_NAMES.get(wid, wid) + ".glb"`, keeping the report keyed by weapon id. Do this before anyone regenerates models.
- **S-2 [SHOULD]** no `docs/handoff/<ID>.md` and no `docs/TASKS.md` Log row for this small fix. The branch commits are tagged `[T7]`, but T7 is already merged and has its own handoff. Suggested fix: lead records the rename decision in the task board Log so a future session knows why the filenames differ from the source asset names.

VERDICT: APPROVE task=cachebust report=docs/reviews/cachebust-r2.md must_fix=0
