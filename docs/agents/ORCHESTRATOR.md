# ORCHESTRATOR.md — Playbook for `lead` (Claude Code)

Audience: `lead` only (`AGENT_ROLE` unset or `lead`). Any other role: stop reading this file.
Follow the phases in order. Each phase lists ENTRY condition, STEPS, EXIT condition. Never skip a HUMAN_GATE.

Variables used below (resolve from AGENTS.md §0):
`$REPO` = repo_root, `$WT` = worktree_parent, `$NAME` = project_name.

---

## 1. herdr command reference (the only herdr commands you use)

Verified against the herdr CLI reference (herdr.dev/tui/docs/cli-reference). If `herdr --help` on this machine
disagrees, the installed binary wins: note the difference in `docs/TASKS.md` → `## Runtime`.
Never run bare `herdr` for discovery (it attaches the TUI); use `herdr --help` / `herdr agent --help`.

```bash
test "${HERDR_ENV:-}" = 1                         # guard; must pass before any herdr call
herdr agent list                                  # live agents + states
herdr agent get <name>                            # one agent's state (idle|working|blocked|done|unknown)
herdr pane split --current --direction right|down --cwd "<abs path>" \
      --env AGENT_ROLE=<role> [--env KEY=VALUE ...] --no-focus     # JSON; new id at .result.pane.pane_id
herdr agent start <name> --kind <kind> --pane <pane-id> [--timeout MS] [-- <native agent args>]
herdr agent prompt <name> "<text>"                # submit only (no wait)
herdr agent wait <name> --until working --timeout 15000   # confirm the turn started
herdr agent wait <name> --timeout <ms>            # wait until settled (idle|done|blocked, the default)
herdr agent read <name> --source recent-unwrapped --lines 120
herdr agent send-keys <name> esc                  # interrupt current generation
herdr agent explain <name>                        # debug a wrong state
herdr pane run <pane-id> "<shell cmd>"            # non-agent panes (dev server, checks); acknowledges admission only
herdr pane wait-output <pane-id> --match "<literal text>" --timeout <ms>
herdr pane wait-output <pane-id> --regex "<rust regex>" --timeout <ms>
herdr pane read <pane-id> --source recent-unwrapped --lines 120
herdr pane close <pane-id>                        # only panes you created
```

Rules for herdr usage:
- Pane ids look like `w1:p2`. ALWAYS parse them from the JSON response (`.result.pane.pane_id`, e.g. with `jq -r`).
  NEVER derive them from sidebar order. Agent names must match `[a-z][a-z0-9_-]{0,31}`.
- Use `--no-focus` for every split. Never steal the human's focus. Never use the UI-focused pane as a target.
- The target pane for `agent start` must be a fresh shell prompt (a pane you just split).
- `agent prompt` is rejected for a `blocked` agent; do not try to get around it (go to §5.3).
- A timeout or `agent_prompt_stalled` does NOT prove the prompt was not delivered. NEVER resend blindly:
  first `herdr agent get` + `herdr agent read` and check.
- `idle`/`done` do not prove the task is finished (Antigravity can look idle while subagents still run).
  Only the agent's STATUS/VERDICT line proves completion.
- Close only panes you created. NEVER run `herdr server stop` or kill the herdr process.
- Use `--trust-repository` only if the human explicitly said the repo is verified.
- `--kind` identifiers (CLI reference): `opencode`, `codex`, `agy` (Antigravity CLI), `claude` (Claude Code).
  Confirm with `herdr agent start --help` once per session and record them in `## Runtime`.
- Do not pass native flags that bypass an agent's approvals or sandbox (`--yolo`,
  `--dangerously-bypass-approvals-and-sandbox`, `--dangerously-skip-permissions`) unless the human explicitly allows it.

Keep prompts SHORT (§4.4 shapes). Never paste long instructions through `agent prompt`:
put instructions in files and send a pointer.

---

## 2. Phase 0 — Bootstrap

ENTRY: human asked you to start the project / a feature.
STEPS:
1. Guard: `test "${HERDR_ENV:-}" = 1`.
2. `cd $REPO && git status --porcelain && git branch --show-current` → must be clean and on `main`.
   Not clean → HUMAN_GATE H0 (ask how to handle uncommitted changes). Stop.
3. Tool check: `command -v opencode codex agy claude git jq`. Record which exist in `## Runtime`.
   Apply the fallback order of AGENTS.md §1 for anything missing and tell the human which tool each role uses.
   Note to the human when a fallback makes the reviewer the same vendor as the implementer (weaker independence).
   Read each available tool's remaining quota (AGENTS.md §1.3) and record it in `## Runtime` → `credits`.
   Any tool already LOW is treated as missing until its reset time.
4. Fill AGENTS.md §0 (project facts) by reading package.json / README / config. Ask the human only for what
   you cannot determine. Fill `local_state` with every untracked file a worktree needs (e.g. `.env`, SQLite file).
5. Ensure these exist (create from this kit if missing): `docs/TASKS.md`, `docs/agents/roles/*`,
   `docs/agents/templates/*`, `docs/handoff/`, `docs/reviews/`, `docs/research/`.
   Ensure `.gitignore` covers `.env*` (except `.env.example`) and the `local_state` files.
6. Commit on main: `chore(agents): bootstrap multi-agent docs`.
EXIT: repo clean on main, AGENTS.md §0 filled, tool per role known.

---

## 3. Phase 1 — Plan (HUMAN_GATE H1)

ENTRY: Phase 0 done. Requirement text from the human.
STEPS:
1. Read relevant code. For library/docs questions, ask `research` (§4.3); wait for its STATUS line.
2. Write `docs/PLAN.md`: goal, non-goals, data model, routes/screens, shared types/interfaces, risks.
   Interfaces between tasks (types, function signatures, API contracts) are decided HERE, not by workers.
3. Split into tasks in `docs/TASKS.md`. Splitting rules:
   - Split by FILE BOUNDARY, not by feature wording. Two tasks MUST NOT share any path in `files`/`test_files`.
   - Anything touching shared files (AGENTS.md §2 rule 3) or a module many tasks depend on → an `F*`
     foundation task owned by `lead`, merged before dependent tasks start.
   - Each worker task should fit ~1–3 hours of human-equivalent work.
   - Give every task a `tier` (AGENTS.md §1.4): `core` → owner `lead` or `worker-core`; `standard` → `worker-a`/`worker-b`.
     When unsure, choose `core`: a wrong `standard` costs a review loop on a free tool and then a promotion anyway.
   - Every task has testable `acceptance` criteria AND an executable `verify` command. No `verify` → not parallelized.
   - For risky or core logic set `tests_by: reviewer` and `test_files` (AGENTS.md §3.4).
   - Respect `max_parallel_worker_tasks`. Others stay TODO.
   - Give each task: ID, title, owner, branch `feat/<id-lowercase>-<slug>`, worktree `$WT/$NAME-<id-lowercase>`,
     unique port (3001+), files, test_files, tests_by, acceptance, verify, depends_on.
4. HUMAN_GATE H1: print a Korean summary of PLAN + task table and ask for approval. STOP until the human approves.
EXIT: human approved; PLAN.md and TASKS.md committed on main.

---

## 4. Phase 2–3 — Foundation, then provisioning

### 4.1 Foundation (lead alone)
- Implement all `F*` tasks yourself in your own worktree (branch from the task row), run all checks,
  send a REVIEW REQUEST (§4.3), and integrate after APPROVE (§6).
- Workers MUST branch from a `main` that already contains foundation + PLAN.md + TASKS.md + role cards.

### 4.2 Provision a worker (repeat per ASSIGNED worker task)
```bash
ID=t2; BR=feat/t2-login-ui; DIR=$WT/$NAME-t2; PORT=3001   # from the task row
git -C $REPO worktree add "$DIR" -b "$BR" main
# copy local_state without printing it, e.g.:
[ -f "$REPO/.env" ] && cp "$REPO/.env" "$DIR/.env"
( cd "$DIR" && <install cmd> )                              # deps per worktree; create its own local DB if needed
PANE=$(herdr pane split --current --direction right --cwd "$DIR" --no-focus \
        --env AGENT_ROLE=worker-a --env OPENCODE_DISABLE_CLAUDE_CODE_PROMPT=1 | jq -r '.result.pane.pane_id')
herdr agent start worker-a --kind opencode --pane "$PANE"
#   fallback tool: herdr agent start worker-a --kind claude --pane "$PANE" -- --model sonnet
# core tasks: same steps with AGENT_ROLE=worker-core and
#   herdr agent start worker-core --kind claude --pane "$PANE" -- --model opus
```
- Prefer `worker-core` over implementing `core` tasks yourself: lead stays free to run the loop.
- `OPENCODE_DISABLE_CLAUDE_CODE_PROMPT=1` stops OpenCode from loading the human's global `~/.claude/CLAUDE.md`.
- If the row has `tests_by: reviewer`: run the TEST WRITE step (§4.3) BEFORE starting the worker, commit the tests
  in `$DIR` as `test(<scope>): acceptance tests [<ID>]`, then start the worker.
- Send WORKER START (§4.4), then `herdr agent wait worker-a --until working --timeout 15000`.
  Started → set ASSIGNED → IN_PROGRESS in TASKS.md. Not started → `agent read` before doing anything else.

### 4.3 Provision reviewer and research (fresh session per request)
Reviewer and research get a NEW session for every review round and every research question (clean context).
Create the pane, start the agent, send the request, and close the pane after its last line is parsed.
```bash
RPANE=$(herdr pane split --current --direction down --cwd "$REPO" --no-focus \
         --env AGENT_ROLE=reviewer | jq -r '.result.pane.pane_id')
herdr agent start reviewer --kind codex --pane "$RPANE" -- \
      --sandbox workspace-write --ask-for-approval on-request --add-dir "$WT"
#   (verify flags with `codex --help`; --add-dir lets checks write caches in the task worktree;
#    .git stays read-only under the sandbox, which is what we want)
#   fallback: herdr agent start reviewer --kind claude --pane "$RPANE" -- --model opus

SPANE=$(herdr pane split --current --direction down --cwd "$REPO" --no-focus \
         --env AGENT_ROLE=research | jq -r '.result.pane.pane_id')
herdr agent start research --kind agy --pane "$SPANE"
```
- Before a REVIEW REQUEST the worker MUST be idle and MUST NOT be prompted until the verdict arrives
  (the reviewer runs checks inside the worker's worktree).
- One review at a time: if two tasks are IMPL_DONE, queue the second.

### 4.4 Prompt formats (send exactly these shapes)
Every prompt starts with the 4-line header. Body ≤ 3 lines.
```
WORKER START:
ROLE: worker-a
TASK: T2
WORKTREE: <DIR>
PORT: <PORT>
Read AGENTS.md and docs/agents/roles/worker.md, then do task T2 from <REPO>/docs/TASKS.md. End with the STATUS line.

WORKER FIX:
ROLE: worker-a
TASK: T2
WORKTREE: <DIR>
PORT: <PORT>
Review round <N> requests changes: read <REPO>/docs/reviews/T2-r<N>.md and handle every MUST-FIX item (fix or dispute with evidence). End with the STATUS line.

WORKER ANSWER (reply to NEEDS_LEAD):
ROLE: worker-a
TASK: T2
WORKTREE: <DIR>
PORT: <PORT>
Re T2: <decision in one or two sentences, or "lead added <file/package> on main; run: git merge main">. Continue. End with the STATUS line.

REVIEW REQUEST:
ROLE: reviewer
TASK: T2
WORKTREE: <DIR>
PORT: <PORT>
Read AGENTS.md and docs/agents/roles/reviewer.md. Review task T2: branch <BR>, round <N>. Write docs/reviews/T2-r<N>.md. End with the VERDICT line.

TEST WRITE (tests_by: reviewer):
ROLE: reviewer
TASK: T2
WORKTREE: <DIR>
PORT: -
Read AGENTS.md and docs/agents/roles/reviewer.md §TEST step. Write acceptance tests for T2 under its test_files only; do not commit. End with: STATUS: DONE task=T2 handoff=-

RESEARCH REQUEST:
ROLE: research
TASK: R<n>
WORKTREE: -
PORT: -
Read AGENTS.md and docs/agents/roles/research.md. Question: <one line>. Write docs/research/<slug>.md. End with the STATUS line.
```

### 4.5 Non-agent panes
- Dev server per worktree: split a pane with `--cwd "$DIR"`, then `herdr pane run <id> "PORT=<PORT> <dev cmd>"`.
- Checks you run yourself: `herdr pane run <id> "<test cmd>"` then
  `herdr pane wait-output <id> --regex "<pass marker>|<fail marker>" --timeout <ms>`, then `pane read` to see which.
- Close every non-agent pane you opened when its task is MERGED.

---

## 5. Phase 4 — Management loop

You are single-threaded. Run this loop between your own work steps (after each of your commits),
or whenever the human says "check agents". When you have no own work, block on `herdr agent wait`.

```
LOOP:
  herdr agent list
  for each agent in ## Runtime:
    state = herdr agent get <name>
    if state == blocked            → §5.3
    if state in (done, idle, unknown) and its task is IN_PROGRESS / IN_REVIEW / research OPEN:
        out  = herdr agent read <name> --source recent-unwrapped --lines 120
        line = LAST line of out matching ^(STATUS|VERDICT):
        if line missing            → prompt once: "Print your STATUS line for task <ID> now." (never twice; second miss → BLOCKED)
        else dispatch(line)        → §5.1 / §5.2
    if state == working for > 45 min with no new commits in its worktree
        → read screen; if looping: send-keys esc, re-prompt with a narrower instruction, log it
  credits: before assigning a task or sending a REVIEW / RESEARCH REQUEST, check the target tool (§5.4)
  update docs/TASKS.md (state, prev_state, review_round, notes, Log), commit any new docs/reviews/** and
  docs/research/** files, and commit on main: chore(tasks): sync   (only when something changed)
```
Waiting idle: `herdr agent wait worker-a --timeout 1800000` (then still verify the STATUS line).

### 5.1 Dispatch STATUS (workers, research)
| line | action |
|------|--------|
| `STATUS: DONE task=X handoff=P` (worker) | verify in `<DIR>`: (a) `git diff --name-only main...HEAD` ⊆ files ∪ {handoff} ∪ test_files, (b) `git status --porcelain` empty, (c) handoff exists, (d) `test_files` unchanged since lead's test commit (`git diff <test-commit>..HEAD -- <test_files>` empty). Pass → IMPL_DONE → REVIEW REQUEST. Fail → CHANGES_REQUESTED, review_round += 1, WORKER FIX pointing to a short lead note in the Log. |
| `STATUS: DONE task=R<n> handoff=P` (research) | read the report; mark R<n> ANSWERED; commit the report; close the research pane. |
| `STATUS: DONE task=X handoff=-` (reviewer TEST step) | check `git -C <DIR> status --porcelain` lists only test_files; commit them; close reviewer pane; start the worker. |
| `STATUS: NEEDS_LEAD task=X request=R` | BLOCKED (prev_state recorded). Shared-file change → do it yourself on main, commit, then WORKER ANSWER telling it to `git merge main`. Out-of-scope request → refuse with reason. Product decision → HUMAN_GATE H2. Changing an existing test → decide; if allowed, add the path to the row's `files`. |
| `STATUS: BLOCKED task=X reason=R` | read screen; fix environment issue if it is yours (deps, port, missing local_state); else HUMAN_GATE H2. |

### 5.2 Dispatch VERDICT (reviewer)
First check the report exists and its `must_fix` count equals the line's. Then close the reviewer pane.
| line | action |
|------|--------|
| `VERDICT: APPROVE ... must_fix=0` | APPROVED → §6 integrate. |
| `VERDICT: APPROVE ... must_fix>0` | invalid: treat as CHANGES_REQUESTED. |
| `VERDICT: CHANGES_REQUESTED ... must_fix=N` | review_round += 1. `standard` task reaching review_round 2 → promote to `worker-core` (AGENTS.md §1.4): stop the OpenCode worker, start `worker-core` in the same worktree with WORKER FIX + "resume from docs/handoff/<ID>.md", set tier `core`. Otherwise: review_round ≤ max_review_rounds → CHANGES_REQUESTED → WORKER FIX; else ESCALATED → HUMAN_GATE H4. |

Disputes: if the worker's handoff disputes a MUST-FIX, the next REVIEW REQUEST goes to a fresh reviewer that must
rule on each dispute with evidence. If the same item is disputed twice, decide it yourself only when it is a
scope/intent question you own (cite PLAN.md); otherwise HUMAN_GATE H4.

### 5.3 Blocked agent (approval / permission / question dialog)
1. `herdr agent read <name> --source recent-unwrapped --lines 60`.
2. NEVER answer it yourself, never send `y`/enter to it.
3. HUMAN_GATE H2 in Korean: `<agent> 가 승인을 요청합니다: <what exactly, command/file>. 해당 pane에서 직접 승인/거부해 주세요.`
4. Continue other work; re-check this agent in the next loop.

### 5.4 Credit monitoring (AGENTS.md §1.3, threshold `credit_reserve_pct` = 15%)
- When to read: at Phase 0; before every assignment / REVIEW REQUEST / RESEARCH REQUEST to a tool whose last
  reading is older than 1 hour or was ≤ 30%; and immediately after any usage-limit or rate-limit message.
- How to read: send the tool's usage command to an IDLE agent pane and read the screen:
  `herdr agent prompt <name> "/status"` (Codex), `"/usage"` (agy, Claude Code); then
  `herdr agent read <name> --source recent-unwrapped --lines 40`. Close the panel with `herdr agent send-keys <name> esc`.
  Never interrupt a working agent to read its quota. Check your own Claude Code quota with `/usage` yourself
  only when the human is not typing; otherwise ask the human.
- Record in `## Runtime` → `credits`: tool, lowest remaining % across windows, which window, reset time, reading time.
- Decision:
  | remaining (lowest window) | action |
  |---------------------------|--------|
  | > 30% | normal |
  | 16–30% | no new `standard` work longer than ~1 hour on this tool; prefer finishing in-flight tasks |
  | ≤ 15% or limit error | LOW: no new requests; let the current turn finish; switch the role per AGENTS.md §1.2 (H4) |
  | `claude` ≤ 15% | checkpoint TASKS.md, start nothing new, HUMAN_GATE H4 with the reset time |
- Return a tool to service only after its reset time AND a new reading above 15%.

---

## 6. Phase 5 — Integrate (HUMAN_GATE H3)

ENTRY: task APPROVED; all its `depends_on` are MERGED; no other merge in progress (merge one task at a time).
```bash
cd $REPO && git checkout main && git status --porcelain     # only untracked docs/reviews|research files allowed
git merge --no-ff --no-commit <BR>
<typecheck> && <lint> && <test>
git commit -m "merge(<ID>): <title>"        # only if the checks passed
```
- Conflict or failing checks → `git merge --abort` (main stays untouched); set CHANGES_REQUESTED,
  review_round += 1, summarize the failure in the Log, WORKER FIX with `git merge main` as the first step.
  Do NOT merge-then-revert: after `git revert -m 1` of a merge, re-merging the same branch silently drops
  the reverted changes.
- Checks pass → MERGED. Tell in-progress workers whose `files` depend on the merged code to `git merge main`
  (WORKER ANSWER); others keep going.
- After a batch of merges: HUMAN_GATE H3 — ask the human to push/deploy. You MUST NOT push or deploy.
- Cleanup per merged task (after the worker is idle): close the panes you created for it,
  `git -C $REPO worktree remove "$DIR"`. If git refuses because the worktree is dirty, inspect
  `git -C "$DIR" status --porcelain`; never `--force` without HUMAN_GATE H2. Keep the branch.

---

## 7. Resume (new lead session)

Read `docs/TASKS.md` → `herdr agent list` → for each IN_PROGRESS / IN_REVIEW row read the agent's last lines
and continue from §5. Missing worker → re-provision with §4.2 using the existing worktree (skip `worktree add`
and install); its WORKER START must say "resume from docs/handoff/<ID>.md". Missing reviewer → start a fresh
one and resend the REVIEW REQUEST for the same round.

---

## 8. HUMAN_GATE catalogue (stop and ask, in Korean)

| gate | when |
|------|------|
| H0 | repo dirty / not on main at bootstrap |
| H1 | plan + task split ready (always) |
| H2 | any approval dialog, product decision, BLOCKED you cannot fix, or a destructive cleanup (`--force`) |
| H3 | before any push, deploy, release, or branch deletion |
| H4 | review loop exceeded `max_review_rounds`; you want to override a verdict; a tool is LOW (≤ 15% remaining) and its role must switch; or Claude Code itself is LOW |

## 9. Your own implementation work
- You may own tasks, but hand `core` implementation to `worker-core` whenever the loop has other agents to manage.
  Use your own worktree `$WT/$NAME-<id>` like a worker; never implement on main except
  merges, shared-file edits and board/report commits.
- Your tasks also go through `reviewer` in a separate session. You do not approve your own code.
- Do not over-specify worker tasks: give the goal, interfaces, files and acceptance; leave implementation choices to the worker.
