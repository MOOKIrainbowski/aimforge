# ORCHESTRATOR.md — Playbook for `lead` (Claude Code in Paseo)

Audience: `lead` only (`AGENT_ROLE` unset or `lead`). Any other role: stop reading this file.
Follow the phases in order. Each phase lists ENTRY condition, STEPS, EXIT condition. Never skip a HUMAN_GATE.

Variables used below (resolve from AGENTS.md §0 and the task row):
`$REPO` = repo_root, `$NAME` = project_name, `$ID`/`$id` = task ID upper/lower case, `$BR` = branch,
`$WID` = the task's Paseo workspace id, `$DIR` = the task's worktree path, `$AID` = a Paseo agent id.
Shell: Git Bash. Each shell call starts fresh, so re-set the variables you need in every call.

---

## 1. paseo command reference (the only paseo commands you use)

Verified against `paseo --help` of Paseo 0.18.1 on this PC (2026-11-29). If `paseo <cmd> --help` disagrees,
the installed binary wins: note the difference in `docs/TASKS.md` → `## Runtime`.
If `command -v paseo` fails, use `"$PASEO_CLI"` in its place (set in every Paseo agent).

```bash
test -n "${PASEO_AGENT_ID:-}"                     # guard: you run inside Paseo; must pass before any paseo call
paseo status                                      # daemon up? providers available?
paseo provider ls                                 # providers, status, default mode, modes
paseo provider models <provider>                  # valid model ids for --provider <provider>/<model>
paseo usage ls --refresh                          # quota per account and window (Claude, Codex)

# workspaces = task worktrees (Paseo creates the git worktree + branch, copies .worktreeinclude files)
paseo workspace create -q --isolation worktree --path "$REPO" --new-branch "$BR" --base main \
      --worktree-slug "$NAME-$id" --title "$ID <title>"          # prints the workspace id ($WID)
paseo workspace ls                                # ids, titles, cwd
paseo workspace archive "$WID"                    # removes a Paseo-managed worktree; the branch is kept

# agents (-q prints the agent id as the last line)
paseo run --no-wait -q --workspace "$WID" --title "<role>-<ID>" \
      --label role=<role> --label task=<ID> --env AGENT_ROLE=<role> [--env KEY=VALUE ...] \
      --provider <provider>[/<model>] --mode <mode> "<prompt>"
paseo send "$AID" --no-wait "<prompt>"            # next turn for an existing agent (queued after its current turn)
paseo wait "$AID" --timeout <seconds>             # block until idle (≤ 540 s per foreground call; or run in background)
paseo ls [--label role=<role>] [-a]               # agents: id, name, provider, status (running | idle), cwd
paseo inspect "$AID"                              # mode, cwd, PendingPermissions, ParentAgentId
paseo logs "$AID" --filter text --tail 5          # last messages; the STATUS/VERDICT line is here
paseo permit ls                                   # pending permission requests (READ ONLY for you, §5.3)
paseo stop "$AID"                                 # interrupt the current turn
paseo archive "$AID"                              # retire an agent (after stop)
```

Read the STATUS/VERDICT line:
```bash
paseo logs "$AID" --filter text --tail 5 | grep -E '^(STATUS|VERDICT):' | tail -n 1
```
Find a task's worktree path from git:
```bash
DIR=$(git -C "$REPO" worktree list --porcelain | awk -v b="branch refs/heads/$BR" '/^worktree /{p=substr($0,10)} $0==b{print p}')
```

Rules for paseo usage:
- Agent ids are UUIDs; ALWAYS take them from `-q` output or `paseo ls`, record them in `## Runtime`. Titles and
  labels are for humans and filtering, not identity.
- ALWAYS pass `--mode` explicitly, from the roster (AGENTS.md §1). NEVER use `bypassPermissions` (claude),
  `full-access` (codex, antigravity) or `paseo agent mode` to raise permissions unless the human explicitly allows it.
  Paseo's default mode for `antigravity` is `full-access`: forgetting `--mode` is a security bug.
- NEVER run `paseo permit allow|deny`. Permission requests belong to the human (§5.3).
- `paseo run` from inside an agent defaults to the caller's workspace: always pass `--workspace` explicitly
  (task workspace for workers/reviewer, `$PASEO_WORKSPACE_ID` for research).
- A `wait` timeout does NOT mean the prompt was lost. NEVER resend blindly: check `paseo ls` + `paseo logs` first.
- `idle` does not prove the task is finished (an agent can stop mid-task or wait on its own subagents).
  Only the agent's STATUS/VERDICT line proves completion.
- Archive only agents and workspaces you created. NEVER run `paseo daemon stop|restart`, `paseo delete`,
  `paseo stop --all`, or touch other projects' workspaces.
- Do not use Paseo skills (`/paseo-handoff`, `/paseo-committee`, `/paseo-advisor`) for this workflow: handoffs go
  through files (AGENTS.md P4), and reviews through the reviewer role.

Keep prompts SHORT (§4.4 shapes). Never paste long instructions into a prompt: put instructions in files and
send a pointer.

---

## 2. Phase 0 — Bootstrap

ENTRY: human asked you to start the project / a feature.
STEPS:
1. Guard: `test -n "${PASEO_AGENT_ID:-}"` and `paseo status` shows `localDaemon: running`.
   Guard fails → you are not inside Paseo: run no `paseo` command; tell the human (in Korean) to open the
   Paseo app, add this repo as a project, and start a Claude agent there.
2. `cd $REPO && git status --porcelain && git branch --show-current` → must be clean and on `main`.
   Not clean → HUMAN_GATE H0 (ask how to handle uncommitted changes). Stop.
3. Tool check: `paseo provider ls` → `claude`, `codex`, `opencode`, `antigravity` must be `available`.
   Record the result in `## Runtime`. Apply the fallback order of AGENTS.md §1 for anything unavailable and tell
   the human which tool each role uses. Note to the human when a fallback makes the reviewer the same vendor as the
   implementer (weaker independence).
   Read credits (§5.4) and record them in `## Runtime` → `credits`. Any tool already LOW is treated as unavailable
   until its reset time.
4. Fill AGENTS.md §0 (project facts) by reading package.json / README / config; `lead_workspace` =
   `$PASEO_WORKSPACE_ID`. Ask the human only for what you cannot determine. Fill `local_state` with every untracked
   file a worktree needs (e.g. `.env`, SQLite file).
5. Ensure these exist (create from this kit if missing): `docs/TASKS.md`, `docs/agents/roles/*`,
   `docs/agents/templates/*`, `docs/handoff/`, `docs/reviews/`, `docs/research/`.
   Ensure `.gitignore` covers `.env*` (except `.env.example`) and the `local_state` files.
   Write `.worktreeinclude` with one `local_state` path per line (Paseo copies them into new worktrees).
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
   - Give each task: ID, title, owner, branch `feat/<id-lowercase>-<slug>`, unique port (3001+), files,
     test_files, tests_by, acceptance, verify, depends_on. `workspace` and `worktree` are filled at provisioning.
4. HUMAN_GATE H1: print a Korean summary of PLAN + task table and ask for approval. STOP until the human approves.
EXIT: human approved; PLAN.md and TASKS.md committed on main.

---

## 4. Phase 2–3 — Foundation, then provisioning

### 4.1 Foundation (lead alone)
- Implement all `F*` tasks yourself in your own task workspace (create it as in §4.2, then work in `$DIR`),
  run all checks, send a REVIEW REQUEST (§4.3), and integrate after APPROVE (§6).
- Workers MUST branch from a `main` that already contains foundation + PLAN.md + TASKS.md + role cards.

### 4.2 Provision a worker (repeat per ASSIGNED worker task)
> aimforge (AGENTS.md §1.5, human 2026-11-29): role workspaces replace per-task ones. `workspace create` runs ONCE per
> role (`--new-branch <role>-home --worktree-slug aimforge-<role> --title <role>`); per task lead runs
> `git -C <role worktree> switch -c $BR main` and starts the agent with `--workspace <role WID>`. All Claude roles here
> use `--provider claude/claude-sonnet-5-5 --mode auto --env CLAUDE_CONFIG_DIR=C:/Users/hanse/.claude-helper`.
```bash
REPO=...; NAME=...; ID=T2; id=t2; BR=feat/t2-login-ui; PORT=3001        # from AGENTS.md §0 and the task row
WID=$(paseo workspace create -q --isolation worktree --path "$REPO" --new-branch "$BR" --base main \
       --worktree-slug "$NAME-$id" --title "$ID login UI" | tail -n 1)
DIR=$(git -C "$REPO" worktree list --porcelain | awk -v b="branch refs/heads/$BR" '/^worktree /{p=substr($0,10)} $0==b{print p}')
( cd "$DIR" && <install cmd> )      # deps per worktree; create its own local DB if needed
# check local_state arrived without printing it: test -f "$DIR/.env" && echo ok
AID=$(paseo run --no-wait -q --workspace "$WID" --title "worker-a-$ID" \
       --label role=worker-a --label task=$ID \
       --env AGENT_ROLE=worker-a --env PORT=$PORT --env OPENCODE_DISABLE_CLAUDE_CODE_PROMPT=1 \
       --provider opencode --mode build "$MSG" | tail -n 1)          # $MSG = WORKER START (§4.4)
#   fallback tool: --provider claude/claude-sonnet-5-5 --mode auto --env CLAUDE_CONFIG_DIR=C:/Users/hanse/.claude-helper
#   core tasks:    role worker-core, --provider claude/claude-sonnet-5-5 --mode auto --env CLAUDE_CONFIG_DIR=C:/Users/hanse/.claude-helper (§1.5)
```
- Record `$WID`, `$DIR` in the task row and `$AID` in `## Runtime` → `agents`.
- Prefer `worker-core` over implementing `core` tasks yourself: lead stays free to run the loop.
- `OPENCODE_DISABLE_CLAUDE_CODE_PROMPT=1` stops OpenCode from loading the human's global `~/.claude/CLAUDE.md`.
- If the row has `tests_by: reviewer`: run the TEST WRITE step (§4.3) BEFORE starting the worker, commit the tests
  in `$DIR` as `test(<scope>): acceptance tests [<ID>]`, then start the worker.
- After `run`, check `paseo ls --label task=$ID` shows the agent `running` → set ASSIGNED → IN_PROGRESS in
  TASKS.md. Not running and no STATUS line → `paseo logs "$AID"` before doing anything else.

### 4.3 Provision reviewer and research (fresh agent per request)
> aimforge (§1.5): reviewer runs in the `reviewer` role workspace (lead first: `git -C <reviewer worktree> switch --detach $BR`,
> WORKTREE header = that path); research runs in the `research` role workspace (lead first: `switch --detach main`).
> The worker need not stay idle during a review. Claude fallbacks carry `--env CLAUDE_CONFIG_DIR=C:/Users/hanse/.claude-helper`.
Reviewer and research get a NEW agent for every review round and every research question (clean context).
Start it, parse its last line, then `paseo archive` it.
```bash
# reviewer: runs in the task workspace (cwd = $DIR) so checks run in the worktree
RID=$(paseo run --no-wait -q --workspace "$WID" --title "reviewer-$ID-r$N" \
       --label role=reviewer --label task=$ID --env AGENT_ROLE=reviewer --env PORT=$PORT \
       --provider codex --mode auto-review "$MSG" | tail -n 1)        # $MSG = REVIEW REQUEST or TEST WRITE
#   fallback: --provider claude/claude-sonnet-5-5 --mode auto --env CLAUDE_CONFIG_DIR=C:/Users/hanse/.claude-helper   (human 2026-11-29)

# research: runs in your workspace (cwd = repo_root)
SID=$(paseo run --no-wait -q --workspace "$PASEO_WORKSPACE_ID" --title "research-R$n" \
       --label role=research --label task=R$n --env AGENT_ROLE=research \
       --provider antigravity --mode auto "$MSG" | tail -n 1)          # $MSG = RESEARCH REQUEST
#   fallback: --provider codex --mode auto-review, then --provider claude/claude-sonnet-5-5 --mode auto --env CLAUDE_CONFIG_DIR=C:/Users/hanse/.claude-helper
```
- Before a REVIEW REQUEST the worker MUST be idle and MUST NOT be prompted until the verdict arrives
  (the reviewer runs checks inside the worker's worktree).
- One review at a time: if two tasks are IMPL_DONE, queue the second.
- The Codex reviewer writes its report outside its cwd (`$REPO/docs/reviews/`); in `auto-review` mode that write may
  surface as a permission request → §5.3 (the human approves it).

### 4.4 Prompt formats (send exactly these shapes)
Every prompt starts with the 4-line header. Body ≤ 3 lines. Build it in bash, e.g.
`MSG=$'ROLE: worker-a\nTASK: T2\nWORKTREE: '"$DIR"$'\nPORT: 3001\nRead AGENTS.md ...'`.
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
Read AGENTS.md and docs/agents/roles/reviewer.md. Review task T2: branch <BR>, round <N>, repo_root <REPO>. Write <REPO>/docs/reviews/T2-r<N>.md. End with the VERDICT line.

TEST WRITE (tests_by: reviewer):
ROLE: reviewer
TASK: T2
WORKTREE: <DIR>
PORT: -
Read AGENTS.md and docs/agents/roles/reviewer.md §TEST step. Write acceptance tests for T2 (row in <REPO>/docs/TASKS.md) under its test_files only; do not commit. End with: STATUS: DONE task=T2 handoff=-

RESEARCH REQUEST:
ROLE: research
TASK: R<n>
WORKTREE: -
PORT: -
Read AGENTS.md and docs/agents/roles/research.md. Question: <one line>. Write docs/research/<slug>.md. End with the STATUS line.
```
WORKER FIX and WORKER ANSWER go to the existing worker with `paseo send "$AID" --no-wait "$MSG"`.

### 4.5 Checks and dev servers
- Run checks yourself in your own shell: `( cd "$DIR" && <test cmd> )`. Long runs: run them as a background shell
  command and read the result when it finishes.
- Dev server per worktree, when the human wants to try it: `( cd "$DIR" && PORT=<PORT> <dev cmd> )` in the
  background; stop it when the task is MERGED.

---

## 5. Phase 4 — Management loop

You are single-threaded. Run this loop between your own work steps (after each of your commits),
or whenever the human says "check agents". When you have no own work, block on `paseo wait`.

```
LOOP:
  paseo ls ; paseo permit ls
  for each agent in ## Runtime:
    if it has a pending permission (permit ls / inspect PendingPermissions)  → §5.3
    if status == idle and its task is IN_PROGRESS / IN_REVIEW / research OPEN:
        line = paseo logs <AID> --filter text --tail 5 | grep -E '^(STATUS|VERDICT):' | tail -n 1
        if line missing            → paseo send once: "Print your STATUS line for task <ID> now." (never twice; second miss → BLOCKED)
        else dispatch(line)        → §5.1 / §5.2
    if status == running for > 45 min with no new commits in its worktree
        → paseo logs <AID> --tail 30; if looping: paseo stop <AID>, send a narrower instruction, log it
  credits: before assigning a task or sending a REVIEW / RESEARCH REQUEST, check the target tool (§5.4)
  update docs/TASKS.md (state, prev_state, review_round, notes, Log), commit any new docs/reviews/** and
  docs/research/** files, and commit on main: chore(tasks): sync   (only when something changed)
```
Waiting idle: `paseo wait <AID> --timeout 540` (or longer as a background command), then still verify the STATUS line.

### 5.1 Dispatch STATUS (workers, research)
| line | action |
|------|--------|
| `STATUS: DONE task=X handoff=P` (worker) | verify in `<DIR>`: (a) `git diff --name-only main...HEAD` ⊆ files ∪ {handoff} ∪ test_files, (b) `git status --porcelain` empty, (c) handoff exists, (d) `test_files` unchanged since lead's test commit (`git diff <test-commit>..HEAD -- <test_files>` empty). Pass → IMPL_DONE → REVIEW REQUEST. Fail → CHANGES_REQUESTED, review_round += 1, WORKER FIX pointing to a short lead note in the Log. |
| `STATUS: DONE task=R<n> handoff=P` (research) | read the report; mark R<n> ANSWERED; commit the report; archive the research agent. |
| `STATUS: DONE task=X handoff=-` (reviewer TEST step) | check `git -C <DIR> status --porcelain` lists only test_files; commit them; archive the reviewer agent; start the worker. |
| `STATUS: NEEDS_LEAD task=X request=R` | BLOCKED (prev_state recorded). Shared-file change → do it yourself on main, commit, then WORKER ANSWER telling it to `git merge main`. Out-of-scope request → refuse with reason. Product decision → HUMAN_GATE H2. Changing an existing test → decide; if allowed, add the path to the row's `files`. |
| `STATUS: BLOCKED task=X reason=R` | `paseo logs`; fix environment issue if it is yours (deps, port, missing local_state); else HUMAN_GATE H2. |

### 5.2 Dispatch VERDICT (reviewer)
First check the report exists and its `must_fix` count equals the line's. Then archive the reviewer agent.
| line | action |
|------|--------|
| `VERDICT: APPROVE ... must_fix=0` | APPROVED → §6 integrate. |
| `VERDICT: APPROVE ... must_fix>0` | invalid: treat as CHANGES_REQUESTED. |
| `VERDICT: CHANGES_REQUESTED ... must_fix=N` | review_round += 1. `standard` task reaching review_round 2 → promote to `worker-core` (AGENTS.md §1.4): stop + archive the OpenCode worker, start `worker-core` in the same workspace with WORKER FIX + "resume from docs/handoff/<ID>.md", set tier `core`. Otherwise: review_round ≤ max_review_rounds → CHANGES_REQUESTED → WORKER FIX; else ESCALATED → HUMAN_GATE H4. |

Disputes: if the worker's handoff disputes a MUST-FIX, the next REVIEW REQUEST goes to a fresh reviewer that must
rule on each dispute with evidence. If the same item is disputed twice, decide it yourself only when it is a
scope/intent question you own (cite PLAN.md); otherwise HUMAN_GATE H4.

### 5.3 Pending permission (approval / permission / question)
1. `paseo permit ls` and `paseo logs <AID> --tail 20` to see exactly what is asked.
2. NEVER answer it yourself: no `paseo permit allow|deny`, no `paseo agent mode`, no `send` that tells it to skip.
3. HUMAN_GATE H2 in Korean: `<role> 가 승인을 요청합니다: <what exactly, command/file>. Paseo 앱에서 해당 에이전트를 열어 직접 승인/거부해 주세요.`
4. Continue other work; re-check this agent in the next loop.

### 5.4 Credit monitoring (AGENTS.md §1.3, threshold `credit_reserve_pct` = 15%)
- When to read: at Phase 0; before every assignment / REVIEW REQUEST / RESEARCH REQUEST to a tool whose last
  reading is older than 1 hour or was ≤ 30%; and immediately after any usage-limit or rate-limit message.
- How to read: `paseo usage ls --refresh` → Claude (session, weekly) and Codex (every window shown) as
  "% remaining". Antigravity and OpenCode are not reported: ask the human once per session (Korean) to read
  `/usage` in agy and the OpenCode provider's quota; until answered, use them only for short work.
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
- aimforge (§1.5): no workspace archive after a merge — `git -C <role worktree> switch --detach main` once its agent is idle;
  archive only the task's agents.
- Cleanup per merged task (after its agents are idle): `paseo archive` each agent of the task
  (`paseo ls --label task=<ID>`), stop its dev server, then `git -C "$DIR" status --porcelain` must be empty →
  `paseo workspace archive "$WID"` (removes the worktree, keeps the branch). Dirty worktree → inspect;
  never discard changes without HUMAN_GATE H2.

---

## 7. Resume (new lead session)

Read `docs/TASKS.md` → `paseo ls` and `paseo workspace ls` → for each IN_PROGRESS / IN_REVIEW row read the agent's
last lines (`paseo logs`) and continue from §5. Missing worker → start a new one with §4.2 in the existing
workspace (skip `workspace create` and install); its WORKER START must say "resume from docs/handoff/<ID>.md".
Missing reviewer → start a fresh one and resend the REVIEW REQUEST for the same round.

---

### 7.1 Auto-resume heartbeat (aimforge, human 2026-11-30)
A Paseo heartbeat (`aimforge-lead-resume`, hourly, Asia/Seoul) prompts lead with `AUTO-RESUME`. On it lead: (1) `paseo usage ls --refresh`;
(2) if the lead account is LOW (≤ 15% in any window) → do nothing and end the turn with one line; (3) else run §7 Resume
from `docs/TASKS.md` and continue the §5 loop until blocked by a HUMAN_GATE, then stop. Never push/deploy (H3) or answer
permissions on a heartbeat. It runs while the Paseo daemon runs (the app window may be closed; quitting the app or tray
icon stops the daemon: UNVERIFIED for Paseo 0.18.1). Pause: `paseo schedule pause <id>`.

## 8. HUMAN_GATE catalogue (stop and ask, in Korean)

| gate | when |
|------|------|
| H0 | repo dirty / not on main at bootstrap |
| H1 | plan + task split ready (always) |
| H2 | any permission request, product decision, BLOCKED you cannot fix, or a destructive cleanup |
| H3 | before any push, deploy, release, or branch deletion |
| H4 | review loop exceeded `max_review_rounds`; you want to override a verdict; a tool is LOW (≤ 15% remaining) and its role must switch; or Claude Code itself is LOW |

## 9. Your own implementation work
> aimforge (§1.5): lead implements nothing; every task goes to a role agent on the helper account or a free tool.
- You may own tasks, but hand `core` implementation to `worker-core` whenever the loop has other agents to manage.
  Use your own task workspace like a worker; never implement on main except
  merges, shared-file edits and board/report commits.
- Your tasks also go through `reviewer` in a separate agent. You do not approve your own code.
- Do not over-specify worker tasks: give the goal, interfaces, files and acceptance; leave implementation choices to the worker.
