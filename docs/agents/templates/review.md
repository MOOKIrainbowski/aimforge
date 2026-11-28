# Review: <ID> round <N>

branch: <BR>
reviewer: reviewer (<codex|claude|...>)
verdict: <APPROVE | CHANGES_REQUESTED>
must_fix: <count>

## Checks run (in <DIR>)
```
typecheck: <summary>
lint:      <summary>
test:      <summary>
verify:    <summary>
worktree clean after checks: <yes | no: paths>
```

## Scope check
<OK | list of out-of-scope paths | test_files modified after lead's test commit>

## Check integrity
<OK | deleted/skipped/loosened tests, disabled lint rules, added @ts-ignore/any>

## Acceptance criteria
| criterion | status (PROVEN / NOT PROVEN / FAILS) | evidence |
|-----------|--------------------------------------|----------|

## Previous round items (round ≥ 2)
| id | resolved? | note |
|----|-----------|------|

## Disputes (round ≥ 2)
| id | ruling (UPHELD / WITHDRAWN) | evidence |
|----|-----------------------------|----------|

## Findings
Format per item:
- **MF-1 [MUST-FIX]** `path:line` — problem. Why it matters. Suggested fix.
- **S-1 [SHOULD]** `path:line` — problem. Suggested fix.
