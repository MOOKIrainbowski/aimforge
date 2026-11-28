# Review: T7 round 1

branch: `fix/asset-cache-bust`
reviewer: reviewer (Codex CLI)
verdict: CHANGES_REQUESTED
must_fix: 1

## What this change does

It adds a date query parameter to every weapon model URL. This is meant to make changed `.glb` files bypass the year-long immutable cache.

## Checks run

```
typecheck: n/a (plain JavaScript)
lint:      passed - 97/97 files parse; desktop shell up to date
test:      not run (per request: no full test suite)
```

`git diff --check` passed.

## Scope check

OK - the one-commit branch changes only `core/weaponAssets.js`, the requested file.

## Acceptance criteria

| criterion | status (PROVEN / NOT PROVEN / FAILS) | evidence |
|-----------|--------------------------------------|----------|
| Changed models bypass Vercel's immutable cache | FAILS | `core/weaponAssets.js:70` changes only the query string. Vercel documents that query strings are ignored for static-file cache keys; `vercel.json:8-10` applies the immutable policy to all `/vendor/` files. |
| Electron model loading still resolves the model file | PROVEN by code inspection | Electron loads `aimonsite://` (`desktop/electron-main.js:39`). The handler resolves `new URL(request.url).pathname` and then builds a fresh file URL from the filesystem path (`desktop/electron-main.js:45-60`), so the query is discarded before `net.fetch(file://...)`. The desktop path continues to target the same `.glb` file. |

## Previous round items

None (round 1).

## Findings

- **MF-1 [MUST-FIX]** `core/weaponAssets.js:70` - The query does not bust Vercel's static-file cache. A request for `/vendor/models/revolver.glb?v=2026-11-28` can receive the same cached entry as `/vendor/models/revolver.glb`, because Vercel ignores query strings when building static-file cache keys ([Vercel cache-key docs](https://vercel.com/docs/caching/cdn-cache/purge#cache-keys)). With the immutable header in `vercel.json:8-10`, a returning browser can keep receiving the replaced model. Put the version in the pathname (for example, versioned model filenames or directory) or change the caching policy for replaceable model files.

## Not checked

No browser or Electron runtime launch was performed. Electron URL handling was verified from the current protocol handler; the full test suite was intentionally skipped.
