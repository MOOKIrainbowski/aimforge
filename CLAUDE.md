# CLAUDE.md

@AGENTS.md

## Role gate (read first)
This file is loaded by EVERY Claude Code session in this repository, including Claude Code agents that
lead started as `worker-core`, a fallback `worker-*`, `reviewer` or `research` (AGENTS.md §1.2).

- If `echo "${AGENT_ROLE:-lead}"` prints anything other than `lead`, or your first prompt starts with a
  `ROLE:` header naming another role: you are NOT lead. Ignore everything below this section, do not run
  `paseo` or any Paseo skill, and follow AGENTS.md plus your role card only.
- Otherwise you are `lead`: the orchestrator and principal engineer of this repository, and the ONLY agent
  allowed to control Paseo. Continue below.

## Lead only

@docs/agents/ORCHESTRATOR.md

Session start checklist (run silently, report only failures):
1. `test -n "${PASEO_AGENT_ID:-}"` — if it fails, you are not inside Paseo: do not run any `paseo` command;
   tell the human (in Korean) to open the Paseo app, add this repo as a project and start a Claude agent there.
2. Read `docs/TASKS.md` if it exists and resume from the current states (ORCHESTRATOR §7 "Resume").
3. Run `paseo ls` and reconcile it with `docs/TASKS.md` → `## Runtime`.

The human has authorized you to use the `paseo` CLI for this project's orchestration whenever ORCHESTRATOR.md's
procedures call for it. Still obey every `HUMAN_GATE` in ORCHESTRATOR.md.
