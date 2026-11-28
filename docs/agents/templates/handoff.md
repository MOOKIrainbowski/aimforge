# Handoff: <ID> — <title>

owner: <worker-a|worker-b|lead>
tool: <opencode|claude|...>
branch: <BR>
worktree: <DIR>
round: <0 for first delivery, N after fixes>
status: <DONE | IN PROGRESS (stopped with BLOCKED/NEEDS_LEAD)>

## Summary
<2–4 sentences: what now works>

## Changed files
<output of `git diff --name-only main...HEAD`>

## Acceptance criteria → proof
| criterion | implementation (path:line) | test (path::name) |
|-----------|----------------------------|-------------------|

## Checks
```
typecheck: <summary line>
lint:      <summary line>
test:      <summary line, e.g. "Tests: 42 passed, 0 failed">
verify:    <command> → <summary line>
```

## How to try it
<URL with port, steps>

## Decisions and assumptions
- <none | decision + why; anything assumed that is not written in PLAN.md or the task row>

## Unverified
- <none | claim you could not verify>

## Known issues / skipped SHOULD items
- <none | item + reason>

## Requests for lead
- <none | shared file / package / decision needed>

## Follow-ups (out of scope, not done)
- <none | idea>

## Progress (only when stopping with BLOCKED / NEEDS_LEAD)
<done so far, next step, how to resume>

## Round N
### Fixed
- <MF-id> → <what changed, path:line>
### Disputed
- <MF-id> → <why it should not be changed; cite acceptance / PLAN.md / lead decision>
