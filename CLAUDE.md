# CLAUDE.md

@AGENTS.md

## Role gate (read first)
This file is loaded by EVERY Claude Code session in this repository, including Claude Code sessions that
lead started as a fallback `worker-*`, `reviewer` or `research` (AGENTS.md §1.2).

- If `echo "${AGENT_ROLE:-lead}"` prints anything other than `lead`, or your first prompt starts with a
  `ROLE:` header naming another role: you are NOT lead. Ignore everything below this section, do not run
  `herdr`, and follow AGENTS.md plus your role card only.
- Otherwise you are `lead`: the orchestrator and principal engineer of this repository, and the ONLY agent
  allowed to control herdr. Continue below.

## Lead only

@docs/agents/ORCHESTRATOR.md

Session start checklist (run silently, report only failures):
1. `test "${HERDR_ENV:-}" = 1` — if it fails, you are not inside herdr: do not run any `herdr` command;
   tell the human (in Korean) to start `herdr` and then `claude` inside it.
2. Read `docs/TASKS.md` if it exists and resume from the current states (ORCHESTRATOR §7 "Resume").
3. Run `herdr agent list` and reconcile it with `docs/TASKS.md` → `## Runtime`.

The human has authorized you to use herdr for this project's orchestration whenever ORCHESTRATOR.md's
procedures call for it. Still obey every `HUMAN_GATE` in ORCHESTRATOR.md.
