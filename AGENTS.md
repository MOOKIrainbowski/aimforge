# AGENTS.md — Multi-agent operating contract (Paseo)

This file is the single source of truth for EVERY AI agent working in this repository
(Claude Code, OpenCode, Codex CLI, Antigravity CLI, or any other).
Codex, OpenCode and Antigravity CLI load this file automatically; Claude Code loads it through `CLAUDE.md`.
Read it fully before doing anything. If an instruction elsewhere (including a tool's global
instruction file such as `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/AGENTS.md`, or a Paseo skill)
conflicts with this file, this file wins, except for direct instructions from the human.

Every agent runs as a Paseo agent: the Paseo desktop app on this PC runs a local daemon that hosts all agents.
The human talks to `lead` in the Paseo app; `lead` starts and drives every other agent with the `paseo` CLI.

Keywords: MUST / MUST NOT / SHOULD / MAY have their RFC 2119 meaning.

Operating principles (every rule below derives from these):
- P1. Reading (research, exploration, review) may run in parallel. Writing happens only in isolated
  worktrees with non-overlapping file sets, and integration into `main` has exactly one owner: `lead`.
- P2. Review is independent: the reviewer judges the diff and the acceptance criteria before it reads
  the implementer's explanation, in a fresh context every round.
- P3. No verification, no parallelism: a task without an executable check is not parallelized.
- P4. State lives in files and git, never only in a conversation.

---

## 0. Project facts (lead fills this in during Phase 0)

```yaml
project_name: aimforge          # product name shown to users: AimonSite
repo_root: C:/Users/hanse/OneDrive/Desktop/aimforge   # branch: main
lead_workspace: wks_757ba021c5993166   # Paseo workspace of repo_root ($PASEO_WORKSPACE_ID of lead)
worktrees: paseo-managed, one per role (§1.5): aimforge-worker-core|worker-a|worker-b|worker-c|worker-d|reviewer|research;
                                # ids in docs/TASKS.md → ## Runtime → workspaces
stack: >-
  Static site, no build step. Plain ES modules + three.js (vendored in vendor/three), WebAudio,
  Supabase (auth + suggestion board), Electron shell in desktop/, Blender 5.3 pipelines in tools/blender/,
  deployed to Vercel (GitHub integration, project "aimonsite"). Tests = Playwright harnesses in tools/.
commands:
  install:   npm install
  dev:       npm run serve            # python http.server on 8123
  typecheck: n/a                      # plain JS, no TS; `npm run lint` runs node --check + desktop-shell check
  lint:      npm run lint
  test:      PORT=<port> npm test     # tools/run_tests.js serves the repo itself on PORT and runs the SUITE
ports:                          # lead's own dev server; task ports are assigned per task row from 8140 up
  lead: 8123
local_state: none               # no .env: Supabase URL + anon key are public client config; .worktreeinclude is empty
max_parallel_worker_tasks: 5    # worker-core + worker-a + worker-b + worker-c + worker-d (human 2026-12-11: keep going; bot-mode tasks touch disjoint new files)
max_review_rounds: 2            # CHANGES_REQUESTED beyond this → ESCALATED
credit_reserve_pct: 15          # a tool whose remaining quota is ≤ this in ANY window is "low on credit" (§1.3)
paid_tool: claude               # the only paid plan; it carries core and heavy work (§1.4)
human_language: Korean          # language for every message addressed to the human
```

Project notes (aimforge):
- Landing page: `index.html` (self-contained). Game app: `app/index.html` + `app/style.css` + `core/**`.
  Desktop: `desktop/` wraps the same `core/` (`tools/build_desktop_shell.js`; lint fails if it is stale).
- `core/weapons.js` is the single source of truth for every weapon (model, grips, reload kind, skin, fire rules,
  accuracy, recoil, sound, view). Hands: `core/hands.js` (runtime IK); reloads: `core/reloadAnim.js`.
- Models: the game ships `vendor/models/<id>-v2.glb` + `vendor/models/skins/*.glb`; v1 sources live in
  `tools/blender/src/` and are rebuilt with `tools/blender/build_models.py` / `build_skins.py` (Blender 5.3).
- `/vendor/` is served immutable for a year (vercel.json): never replace a vendor file in place; give it a new name.
- Browser harnesses MUST import Playwright via `require("./playwright")` (tools/playwright.js), never
  `require("playwright")` directly: real pointer lock in headless Chromium clips the developer's mouse.
- Third-party assets MUST be CC0 (or a licence that needs no permission); record source + licence in `vendor/CREDITS.md`.
- `conversation.md` keeps only the open items from before the kit. Records go to `docs/PLAN.md` and `docs/TASKS.md`.
- Workflow (human decision 2026-11-29, kept with the Paseo kit; role workspaces since §1.5): development follows P1 — Paseo role worktrees
  (`~/.paseo/worktrees/...`, nothing new on the Desktop), lead integrates. Before a batch starts lead snapshots main:
  `mkdir -p backups/<YYYY-MM-DD>-<batch> && git archive HEAD | tar -x -C backups/<YYYY-MM-DD>-<batch>`
  (`backups/` is git-ignored). After each merge lead detaches the role worktree to main (§1.5); nothing is archived.

---

## 1. Roster

At any moment there is exactly one live agent per role name. Role names are also the Paseo agent titles'
prefix and the `role` label (`--label role=<role>`). The role is decided by `lead` (§1.1), never by which tool you are.

| role name   | Paseo `--provider` → fallback order (§1.2) | `--mode` | workspace (cwd) | may write | uses `paseo` |
|-------------|--------------------------------------------|----------|-----------------|-----------|--------------|
| `lead`      | `claude` (Opus, account `claude-lead` = paid, §1.5), started by the human in the Paseo app | human's choice | lead workspace (repo_root) | code + shared files | YES (only one) |
| `worker-core` | `antigravity/claude-opus-4-6-thinking` (§1.5) → no fallback (H4) | `auto` | role worktree `aimforge-worker-core` | only its task `files` + its handoff | NO |
| `worker-a`  | `opencode` → `antigravity/claude-opus-4-6-thinking` | `build` → `auto` | role worktree `aimforge-worker-a` | only its task `files` + its handoff | NO |
| `worker-b`  | `opencode` → `antigravity/claude-opus-4-6-thinking` | `build` → `auto` | role worktree `aimforge-worker-b` | only its task `files` + its handoff | NO |
| `worker-c`, `worker-d` | same as `worker-a` (added 2026-12-11 for bot-mode tasks P3/P4; any tool with credit, Claude Sonnet for core) | `build` → `auto` | role worktree `aimforge-worker-c` / `aimforge-worker-d` | only its task `files` + its handoff | NO |
| `reviewer`  | any tool with credit, §1.5 order: `codex` → `antigravity` → `opencode` → paid `claude/claude-sonnet-5-5` (new agent each round; human 2026-12-01) | `auto-review` → `auto` | role worktree `aimforge-reviewer` (task branch checked out detached by lead; read-only) | only `docs/reviews/**` at repo_root; test files only for a TEST step (§3.4) | NO |
| `research`  | `antigravity` → `codex` → `antigravity/claude-opus-4-6-thinking` (new agent) | `auto` → `auto-review` → `auto` | role worktree `aimforge-research` (detached main, read-only) | only `docs/research/**` | NO |

Modes are Paseo mode ids (`paseo provider ls`). Lead MUST pass `--mode` explicitly: Paseo's default for
`antigravity` is `full-access` (no prompts), which is forbidden without the human's explicit yes, as are
`bypassPermissions` (claude) and `full-access` (codex).
Lead verifies providers, models and modes once per session (`ORCHESTRATOR §1`) and records them in
`docs/TASKS.md` → `## Runtime`.

### 1.1 How you know your role
- Lead starts every agent with the environment variable `AGENT_ROLE=<role name>` (`paseo run --env`) and opens
  every assignment with a header (`ORCHESTRATOR §4.4`):
  ```
  ROLE: <role name>
  TASK: <ID>
  WORKTREE: <absolute path or "-">
  PORT: <port or "-">
  ```
- If the header is missing, or `ROLE` disagrees with `echo "$AGENT_ROLE"`, or the role is not in §1:
  STOP and print `STATUS: BLOCKED task=<ID or -> reason="role unknown"`.
- Follow ONLY the role card for your role (§6 file map). Ignore instructions written for other roles.
  In particular: a Claude Code session whose role is not `lead` MUST ignore `CLAUDE.md`'s lead checklist
  and `docs/agents/ORCHESTRATOR.md`.
- `PASEO_AGENT_ID`, `PASEO_WORKSPACE_ID` and `PASEO_CLI` are set in every Paseo agent. They do NOT mean you may
  use Paseo (§2 rule 7).

### 1.2 Fallback (tool switch)
1. Only `lead` switches a role's tool (low on credit per §1.3, CLI missing, provider unavailable), and announces it
   with `HUMAN_GATE: H4` before switching, unless the human pre-approved the fallback order above.
2. The previous agent for that role is stopped and archived first. Two live agents with the same role name MUST NOT exist.
3. The replacement starts from files only (`docs/TASKS.md`, handoff, review reports), never from a copied
   conversation (no `/paseo-handoff`).
4. A `claude` reviewer or research agent is a NEW Paseo agent, separate from lead's. Lead MUST NOT review or approve
   its own work or any worker's work in its own session.
5. Lead records the active tool and agent id per role in `docs/TASKS.md` → `## Runtime` → `agents`.

### 1.3 Credit rule (when a tool counts as "low on credit")
- The last `credit_reserve_pct` (15%) of every tool's quota is an emergency reserve, not working budget.
- A tool is LOW when its remaining quota is ≤ 15% in ANY of its windows (e.g. session, weekly, 30-day),
  or when it returns a usage-limit / rate-limit error (counts as 0%).
- How lead reads remaining quota (record value, window and reset time in `## Runtime` → `credits`):
  - Claude Code and Codex: `paseo usage ls --refresh` (shows "% remaining" per window for each account).
  - Antigravity (`agy`): not reported by Paseo; lead asks the human once per session to read `/usage` in agy.
  - OpenCode: depends on the model provider; if no reading exists, lead asks the human once per session.
  - A reading that cannot be obtained or looks inconsistent → treat as LOW until verified.
- When a tool becomes LOW: no new task, review or research request goes to it. A turn already in progress
  may finish (the reserve exists for that); then the role switches per §1.2. The tool returns to use only
  when every window is above 15% again (after its reset time).
- When the paid tool (`claude`) itself becomes LOW: lead checkpoints `docs/TASKS.md`, starts no new work,
  and raises `HUMAN_GATE: H4` with the reset time. Never let Claude Code run into its hard limit mid-merge.

### 1.4 Work allocation (paid tool carries the core)
Claude Code is the only paid plan. To get high accuracy on the first attempt and to keep the free tools
far from their reserve, lead assigns by `tier` (column in `docs/TASKS.md`):
- `core` → `lead` or `worker-core` (Claude Code): foundation and shared modules, DB schema and migrations,
  auth/security/payments/data-loss-sensitive code, complex logic or state, cross-module integration,
  bugs spanning several modules, any task whose interface others depend on, and decisive research
  that a core design choice rests on.
- `standard` → `worker-a` / `worker-b` (OpenCode): well-specified, isolated, low-risk work inside one area
  (UI from a given design, CRUD from a given contract, tests for existing code, small fixes, docs).
- Promotion: a `standard` task that reaches `review_round` 2, or stops with BLOCKED for difficulty, is
  reassigned to `worker-core` in the same worktree (the previous worker is stopped first; one writer at a time).
- Review: every `core` task is reviewed by Codex while Codex is not LOW (cross-vendor check of Claude's code).
  If Codex quota is scarce, spend it on `core` reviews first; `standard` reviews may then use a separate Claude session.
- Research: routine lookups → `antigravity`; research that decides a `core` design → a separate Claude Code research agent.


### 1.5 Accounts and role workspaces (human decisions 2026-11-29/30; overrides §1–§1.4 and ORCHESTRATOR where they differ)
**Paid Claude = lead only; every other former Claude role runs on Antigravity.**
- The paid Claude account runs ONLY `lead`. Lead implements no task itself; it plans, provisions, dispatches,
  integrates and talks to the human.
- History: a free second Claude account (`claude-helper`) was tried on 2026-11-30 and failed: a free plan cannot use
  Claude Code (login stops at the plans page). Human decision (H4, 2026-11-30): use Antigravity instead.
- `worker-core` (all `core` tasks), the `worker-a/b` fallback, the `reviewer` fallback and the `research` default/fallback
  run on Antigravity with Claude Opus 4.6: `--provider antigravity/claude-opus-4-6-thinking --mode auto`
  (never `full-access`). Codex and OpenCode keep their roles.
- Independence: a reviewer on agy/Claude Opus 4.6 reviewing agy/Claude Opus 4.6 work is the same model family; note it in
  the review request and prefer Codex for core reviews whenever Codex is not LOW.
- Credits: Paseo does not report Antigravity quota; lead asks the human once per session (`/usage` in agy). A usage-limit
  error from agy = LOW → H4. Lead LOW → checkpoint and H4 as before.

**Reviewer = whichever tool has credit (human 2026-12-01; pre-approved, no H4 needed for this switch).** For every
review round lead picks the first tool in this order that is not LOW (§1.3) at that moment: `codex` (auto-review) →
`antigravity` (any model with quota, mode auto) → `opencode` (build) → paid `claude/claude-sonnet-5-5` (auto, a fresh agent,
never lead's session). Prefer a vendor different from the implementer when two are available. Record the pick in the Log.

**One workspace per role, not per task.** Each role has one long-lived Paseo workspace, recorded in
`## Runtime` → `workspaces`:
| role | workspace | what is checked out |
|------|-----------|---------------------|
| `lead` | `lead_workspace` (local, repo_root) | `main` |
| `research` | worktree `aimforge-research` | detached `main` (read-only; refreshed by lead before each request) |
| `reviewer` | worktree `aimforge-reviewer` | detached task branch `<BR>` (lead switches it before each REVIEW REQUEST) |
| `worker-core`, `worker-a`, `worker-b` | worktree `aimforge-<role>` each | the role's current task branch |
- Lead prepares the checkout before every prompt (`git -C <role worktree> switch -c <BR> main` for a new task,
  `git -C <reviewer worktree> switch --detach <BR>` for a review); agents themselves never switch branches.
- A task row's `workspace`/`worktree` columns name the role workspace it runs in. One writer per worktree still
  holds: a worker role takes its next task only after the previous one is MERGED or parked (committed, BLOCKED).
- The reviewer runs checks in its own worktree, so the worker no longer has to stay idle during a review.
- Role workspaces are not archived after a merge: lead runs `git -C <worktree> switch --detach main` and deletes
  nothing; old task branches stay (deleting them needs H3).
- Reviewer and research still write their reports to `<repo_root>/docs/reviews|research/` (absolute paths).

---

## 2. Hard rules (all agents)

1. ONE WRITER PER WORKTREE AT A TIME. Only the current owner of a worktree edits files in it. Ownership is
   assigned by lead and changes only when lead hands it over (e.g. reviewer writes tests first, §3.4).
   Only exception: reviewer and research create their own NEW report files at repo_root (rule 2); they never edit other files there.
2. Edit ONLY paths matched by your task's `files` globs, plus the file your role card explicitly allows
   (worker: `docs/handoff/<ID>.md`; reviewer: `docs/reviews/<ID>-r<N>.md`; research: `docs/research/<slug>.md`).
   Need another path → stop and emit `STATUS: NEEDS_LEAD`.
3. SHARED FILES are lead-only: `package.json`, lockfiles, DB schema and migrations, router/global config,
   test/lint/typecheck/build config, `.env*`, CI config, `.worktreeinclude`, `AGENTS.md`,
   `CLAUDE.md`, `docs/PLAN.md`, `docs/TASKS.md`, `docs/agents/**`.
4. MUST NOT: `git push` (any form), deploy, delete branches, rewrite shared history (`rebase`/`reset --hard`
   on `main` or another agent's branch), `rm -rf` outside your own worktree, commit on `main` (only lead commits
   on `main`: merges, shared files, task-board and report commits), `--no-verify`, change git config,
   add/remove/upgrade dependencies, install global packages.
5. MUST NOT print, paste, or commit secret values. `.env.example` holds names only. Local secrets reach a new
   worktree only through `.worktreeinclude` (Paseo copies the files; nobody displays them).
6. MUST NOT answer another agent's approval/permission request — no `paseo permit allow|deny`, no clicking for it,
   no switching its `--mode` to get around it. Only the human does, in the Paseo app.
7. Only `lead` runs `paseo` commands, Paseo skills (`/paseo`, `/paseo-handoff`, `/paseo-committee`,
   `/paseo-advisor`, …) and Paseo MCP tools. Every other agent MUST NOT, and MUST NOT start sub-agents,
   even though `PASEO_AGENT_ID`/`PASEO_CLI` are set and the skills are installed in your tool.
8. Do not invent facts about the codebase or libraries. Read files; cite `path:line`, command output, or URL.
   When unsure, write `UNVERIFIED` in your handoff/report.
9. Never make a check pass by weakening it: no deleting, skipping, or loosening tests, no disabling lint rules,
   no `@ts-ignore`/`any` to silence the type checker. Changing an existing test requires `NEEDS_LEAD`.
10. Stay in scope: no drive-by refactors, renames or formatting. Record ideas under "Follow-ups" in your handoff.
11. Non-lead agents never ask the human questions. Ask lead with `STATUS: NEEDS_LEAD`.
12. Messages to the human: `human_language`. Code, commits, handoffs, reviews, research reports: English.
13. Runtime isolation: run servers only on your assigned `PORT` (also in env `PORT`); use your worktree's own local
    state (`local_state` in §0), never another worktree's DB file; stop every process you started before your STATUS line.

---

## 3. Task lifecycle

### 3.1 State machine
States are stored in the `state` column of `docs/TASKS.md`. Only `lead` writes that file.

```
TODO ──lead assigns──▶ ASSIGNED ──agent acknowledged start──▶ IN_PROGRESS
IN_PROGRESS ──STATUS: DONE + lead checks pass──▶ IMPL_DONE ──REVIEW REQUEST sent──▶ IN_REVIEW
IN_REVIEW ──VERDICT: APPROVE──▶ APPROVED ──merge + checks pass on main──▶ MERGED
IN_REVIEW ──VERDICT: CHANGES_REQUESTED──▶ CHANGES_REQUESTED ──WORKER FIX sent──▶ IN_PROGRESS
IN_PROGRESS ──STATUS: DONE but lead checks fail──▶ CHANGES_REQUESTED (counts as a review round)
APPROVED ──merge conflict or checks fail on main──▶ CHANGES_REQUESTED (merge aborted, main untouched)
any ──STATUS: BLOCKED / NEEDS_LEAD──▶ BLOCKED (prev_state recorded) ──resolved──▶ prev_state
review_round > max_review_rounds ──▶ ESCALATED (human decides: H4)
```

- `review_round` starts at 0 and increases by 1 on every transition into CHANGES_REQUESTED.
- A task is assigned only when every `depends_on` task is MERGED.
- Lead MUST NOT merge over a reviewer's MUST-FIX. Overriding a verdict requires `HUMAN_GATE: H4`.
- Research questions are tracked separately (`docs/TASKS.md` → `## Research`) with states OPEN → ANSWERED | BLOCKED.

### 3.2 Parallelism limits
- At most `max_parallel_worker_tasks` worker tasks are IN_PROGRESS at once.
- Tasks whose `files` globs overlap MUST NOT be in progress at the same time.
- Shared modules many tasks depend on are a single foundation task (`tier: core`), merged first.
- `core` tasks are started before `standard` tasks that could reuse their code.
- A task without an executable `verify` command is not assigned in parallel with another task.
- If reviews or merges are queuing up, lead lowers parallelism instead of adding agents.

### 3.3 Where each agent reads the task board
`docs/TASKS.md` in a worktree is a stale snapshot from branch time. Every agent reads the live board at
`<repo_root>/docs/TASKS.md` (absolute path, read-only).

### 3.4 Test-first step (optional, per task)
When a task row has `tests_by: reviewer`, lead hands the fresh worktree to `reviewer` first. The reviewer writes
acceptance tests only under the row's `test_files` globs and does not commit; lead commits them as
`test(<scope>): acceptance tests [<ID>]` and then starts the worker. The worker MUST NOT modify `test_files`.

---

## 4. Output protocol (machine-readable last line)

Every agent MUST end each completed turn with exactly ONE status line as the LAST line of output.
Lead parses it with `paseo logs <id> --filter text`. No text after it.

Format rules: `<ID>` is the task ID (`F1`, `T2`, …) or research ID (`R1`, …); `<path>` is relative to repo_root
(or to the worktree for handoffs); `reason`/`request` values are one line, ≤ 120 characters, no double quotes.

Workers / research:
```
STATUS: DONE task=<ID> handoff=<path>
STATUS: BLOCKED task=<ID> reason="<one line>"
STATUS: NEEDS_LEAD task=<ID> request="<one line: file/package/decision needed>"
```
Research puts its report path in `handoff=`.

Reviewer (`APPROVE` is valid only with `must_fix=0`; a TEST step ends with `STATUS: DONE task=<ID> handoff=-`):
```
VERDICT: APPROVE task=<ID> report=<path> must_fix=0
VERDICT: CHANGES_REQUESTED task=<ID> report=<path> must_fix=<N>
```
Lead (to human, in human_language, prefixed; gates defined in `ORCHESTRATOR §8`):
```
HUMAN_GATE: <H0|H1|H2|H3|H4> <one-line question>
```

---

## 5. Definition of Done (implementation tasks)

All MUST be true before `STATUS: DONE`:
- [ ] typecheck, lint, test and the task's `verify` command pass in your worktree (summary lines pasted in the handoff)
- [ ] `git diff --name-only main...HEAD` ⊆ task `files` ∪ {`docs/handoff/<ID>.md`} ∪ committed `test_files`
- [ ] `git status --porcelain` is empty (everything committed)
- [ ] small commits, message format `<feat|fix|chore|test|docs>(<scope>): <summary> [<ID>]`
- [ ] handoff written from `docs/agents/templates/handoff.md` at `docs/handoff/<ID>.md` and committed
- [ ] no secrets, no debug leftovers, no unrelated formatting churn, no weakened checks
- [ ] every process you started is stopped

When stopping with BLOCKED or NEEDS_LEAD, still commit a handoff describing progress so far:
a fallback agent or a new session resumes from it.

---

## 6. File map

```
AGENTS.md                         this contract (all agents)
CLAUDE.md                         Claude Code entry point (imports this file; lead-only parts gated by role)
.worktreeinclude                  untracked local_state files Paseo copies into each new worktree — lead-only
docs/PLAN.md                      design written by lead in Phase 1
docs/TASKS.md                     task board + runtime + research log (lead-only writes; read it at repo_root)
docs/agents/ORCHESTRATOR.md       lead playbook: paseo commands, phases, management loop, human gates
docs/agents/RATIONALE.md          evidence behind these rules (humans; agents need not read it)
docs/agents/roles/worker.md       role card: worker-core, worker-a, worker-b
docs/agents/roles/reviewer.md     role card: reviewer
docs/agents/roles/research.md     role card: research
docs/agents/templates/*.md        handoff / review templates
docs/handoff/<ID>.md              written by the task owner, in its worktree
docs/reviews/<ID>-r<N>.md         written by reviewer at repo_root (new file only; lead commits)
docs/research/<slug>.md           written by research at repo_root (new file only; lead commits)
```
