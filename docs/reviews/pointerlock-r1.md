# Review: pointer-lock test harness round 1

branch: fix/test-pointer-lock
reviewer: reviewer (OpenCode, cross-review per TASKS.md runtime note; Codex CLI unavailable)
verdict: APPROVE
must_fix: 0

## Checks run
```
typecheck: n/a (plain JS; npm run lint used instead)
lint:      npm run lint → lint: 98/98 files parse; desktop shell up to date
test:      $env:PORT='8181'; npm test → Tests: 32 passed, 0 failed
git:       git diff --check main...fix/test-pointer-lock → clean
```
No task row exists for this small direct fix; scope was judged against the request:
`tools/playwright.js` + harness import updates + the AGENTS.md rule.

Independent probes through the patched wrapper (`tools/playwright.js`) on PORT=8181:
- `browser.newPage()` and `browser.newContext().newPage()` both receive the fake: the `pointerLockElement`
  getter and `requestPointerLock`/`exitPointerLock` source contain the fake state.
- `requestPointerLock()` sets `document.pointerLockElement` synchronously (0.2 ms) and dispatches
  `pointerlockchange` on the next task (≈0.2 ms later in-page).
- `page.keyboard.press("Escape")` clears the lock synchronously and dispatches `pointerlockchange`
  asynchronously; in the real app flow the pause screen appears ~37 ms after Escape.
- All 36 browser harnesses import `./playwright`; the only raw `require("playwright")` in the repo
  is inside the wrapper itself (plus the AGENTS.md prohibition text).

## Scope check
OK. Every changed path is either `tools/**` or `AGENTS.md` (lead-owned docs). The extra AGENTS.md
vendor-immutability bullet is unrelated to pointer lock but is a lead-only documentation rule; see S-2.

## Acceptance criteria
| criterion | status | evidence |
|-----------|--------|----------|
| fake pointer lock stays inside the page (no OS ClipCursor) | PROVEN | `tools/playwright.js:15-33` overrides `Document.prototype.pointerLockElement`, `Element.prototype.requestPointerLock` and `Document.prototype.exitPointerLock`, so native `requestPointerLock` (which triggers Windows `ClipCursor`) is never reached. Probes confirm the overridden source in both page-creation paths. |
| Escape releases the lock | PROVEN | `tools/playwright.js:29-32` capture-phase `keydown` handler calls `document.exitPointerLock()`. Probe: `page.keyboard.press("Escape")` → `pointerLockElement === null` immediately, `pointerlockchange` event follows, pause screen visible. |
| `pointerlockchange` timing matches app expectations | PROVEN | `announce()` dispatches on `setTimeout(0)`; `core/controls.js:62,74-81` listens on `document` and resets pending mouse deltas. Probe recorded lock event ~0.2 ms after request and unlock event after keyboard round-trip; `debug_all_modes`, `debug_interaction`, `debug_session_lifecycle`, `debug_pause_and_edges` pass. |
| no harness left on raw Playwright | PROVEN | Grep across the worktree: 36 harnesses use `require("./playwright")`; only `tools/playwright.js:13` requires `"playwright"`. No `launchPersistentContext`, Firefox or WebKit paths exist. |
| no regression in existing suite | PROVEN | `npm test` 32/32 on PORT=8181, 0 page errors; `npm run lint` 98/98 + desktop shell up to date. |

## Findings
No MUST-FIX items. Non-blocking items:

- **S-1 [SHOULD]** `tools/debug_pause_and_edges.js:33-37` — the harness still calls `document.exitPointerLock()`
  directly and its comment says synthetic Escape is unreliable. That was true before this fix, but now the
  in-page Escape handler is the behaviour being shipped. Suggested fix: press `Escape` and assert the pause
  screen, so the suite locks in the path this branch adds.
- **S-2 [SHOULD]** `AGENTS.md:38` — the `/vendor/` immutable-cache rule is unrelated to pointer lock. It is
  lead-owned documentation, so it does not block, but a separate docs commit would keep this branch's
  review scope clean.
- **S-3 [SHOULD]** `tools/playwright.js:39-49` — `addInitScript` is attached after page/context creation and
  therefore only applies to later navigations. Every current harness navigates before using the page, but a
  tiny wrapper self-test (or a comment) would protect future harnesses that evaluate on `about:blank` first.
- **S-4 [SHOULD]** No committed assertion verifies that the OS was never asked to lock the cursor; the
  proof here is code inspection plus in-page probes. A `debug_pointerlock.js` self-test added to `SUITE`
  could assert all three overrides and the Escape event so a future revert fails the suite.

VERDICT: APPROVE task=pointerlock report=docs/reviews/pointerlock-r1.md must_fix=0
