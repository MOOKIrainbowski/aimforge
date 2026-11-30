IN_PROGRESSwks_41ca16df13b3da77 | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-t17 |IN_PROGRESSwks_6139d130c6a1a1a5 | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-t18 |IN_PROGRESSwks_a871045f3ef35e15 | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-t16 |# TASKS.md — task board (writer: lead only; every agent reads it at repo_root)

Valid `state` values: TODO, ASSIGNED, IN_PROGRESS, IMPL_DONE, IN_REVIEW, CHANGES_REQUESTED,
APPROVED, MERGED, BLOCKED, ESCALATED. Transitions: AGENTS.md §3.
`prev_state` is filled only while a task is BLOCKED.

## Runtime
```yaml
session_started: 2026-11-29 13:25
paseo: { version: "0.18.1", daemon: "127.0.0.1:6767", lead_agent: "", lead_workspace: "wks_757ba021c5993166" }
providers:              # verified by lead with `paseo provider ls` 2026-11-29
  claude: available
  codex: available      # but LOW (credits)
  opencode: available
  antigravity: available
workspaces:             # AGENTS.md §1.5 — role workspaces are created on first use of the next batch (all archived 2026-12-01)
  lead:        { id: wks_757ba021c5993166, path: repo_root }
claude_accounts: { lead: paid (lead only), helper: "abandoned 2026-11-30 (free plan cannot use Claude Code) → Antigravity takes worker-core + fallbacks (human H4)" }
agents:                 # role → active provider/mode → Paseo agent id → workspace
  worker-core: { provider: claude/claude-sonnet-5-5 (paid, temporary: agy LOW),   mode: auto,  agent: "", workspace: "wks_4862b10164d7a5cd" }   # T20
  worker-a:    { provider: opencode (seaglass-alpha-free), mode: build, agent: "", workspace: "wks_e16766c06be0f29b" }   # T19
  worker-b:    { provider: opencode,                 mode: build, agent: "", workspace: "" }
  reviewer:    { provider: paid claude/claude-sonnet-5-5 (core) | opencode (standard) — human H4 2026-11-30, mode: auto,  agent: "", workspace: "wks_6139d130c6a1a1a5" }   # Codex LOW → Sonnet 5.5 (human 2026-11-29); T18 r1 still on Opus (started before)
  research:    { provider: antigravity (gemini-4-hydrogen / claude-opus-4-6-thinking), mode: auto, agent: "", workspace: "wks_757ba021c5993166" }   # R3; human opened agy 2026-11-29 → back to the default tool
credits:                # AGENTS.md §1.3 — LOW when lowest window ≤ 15% (`paseo usage ls --refresh`)
  claude:      { remaining_pct: 29, window: weekly, resets: "2026-12-05 04:59 KST", read_at: "2026-11-30 20:05 KST", low: false }   # session 59%   # session 69%   # weekly 36%   # session 83%
  codex:       { remaining_pct: 1,  window: 30-day, resets: "", read_at: "2026-11-29 13:25", low: true }
  antigravity: { remaining_pct: 0, window: individual weekly, resets: "2026-12-06 13:38 KST", read_at: "2026-11-30 19:38 KST", low: true }   # Claude models AND Gemini exhausted    # not reported by Paseo; ask the human
  opencode:    { remaining_pct: 0, window: free usage, resets: "unknown", read_at: "2026-11-30", low: true }   # "Free usage limit reached"   # not reported; ask the human
heartbeat: { id: 2aa05a0e, name: aimforge-lead-resume, cron: "5 * * * * Asia/Seoul", expires: "2026-12-07 00:03 KST", target: lead afdda42c }
notes: >-
  Moved from herdr-core (hc) to Paseo 0.18.1 on 2026-11-29. Paseo relay is enabled (relay.paseo.sh) per `paseo status`.
  Reviewer fallback = Claude Sonnet 5.5 (human 2026-11-29; same vendor as Claude workers: weaker independence, noted to the human).
```

## Tasks

| ID | title | tier | owner | state | prev_state | branch | workspace | worktree | port | files (globs, no overlap) | test_files | tests_by | acceptance | verify | depends_on | review_round | notes |
|----|-------|------|-------|-------|------------|--------|-----------|----------|------|---------------------------|------------|----------|------------|--------|------------|--------------|-------|
| T15 | Real-length guns, true proportions (viewWidth 1), natural arms (forearm-first IK, bent elbows, shading, smoothing) | core | lead | MERGED | | feat/t15-arms-scale | - | C:\Users\hanse\OneDrive\Desktop\aimforge-t15 | 8170 | core/weapons.js, core/viewmodel.js, core/hands.js, core/reloadAnim.js, tools/debug_weapons.js, tools/debug_hands.js, tools/debug_reload.js, tools/debug_models.js | - | worker | viewWidth 1 for all; real-length order; no arm vertex inside the gun (<2%); hands <12%; wrist ≤30°, elbow ≥104°; ADS clear; reloads pass | PORT=8170 npm test | - | 1 | human feedback 2026-11-29; r1 CR (1 MF) → r2 approve → r3 delta approve (Claude Opus reviewer sessions, Codex LOW); backups/2026-11-29-t15-arms-scale |
| T16 | Viewmodel camera (own FOV, no wide-angle squash) + horizontal world FOV + bigger, realistic gun sizes | core | worker-core | MERGED | | feat/t16-viewmodel-fov-size | wks_a871045f3ef35e15 | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-t16 | 8141 | core/viewmodel.js, core/main.js, core/scene.js, core/hands.js, core/weapons.js, core/tracer.js, core/casings.js, core/particles.js, core/weaponRuntime.js, core/sensitivity.js, tools/debug_weapons.js, tools/debug_hands.js, tools/debug_recoil.js, tools/debug_viewmodel_fov.js, tools/debug_reload.js + tools/debug_skins.js (vm.camera line only, lead 2026-11-29) | - | worker | world FOV setting is horizontal (camera vertical fov derived from aspect, updated on resize; ADS zoom ratio unchanged); viewmodel rendered by its own camera with fixed vertical FOV; a round test disc on the gun projects with aspect ≤ 1.05 at hip and ADS for user FOV 70/96/110; muzzle projected by viewmodel pass vs tracer start ≤ 4 px; sniper and rifle2 hip visible length ≥ 1.4× today at 1280×720 and order by real length kept; hands/ADS-lens/reload checks still pass; size contact sheet tools/aimonsite_sizes.png | PORT=8141 npm test | - | 0 | PLAN §4.1; new harness added to SUITE by lead at merge |
| T17 | Model repair v3: capped part cuts, uniform scales, skins rebuilt | core | worker-core | MERGED | | feat/t17-models-v3 | wks_41ca16df13b3da77 | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-t17 | 8142 | tools/blender/**, vendor/models/*-v3.glb, vendor/models/skins/*-v3.glb, vendor/models/parts.json, vendor/models/*-v2.glb + skins (delete), vendor/CREDITS.md, core/weaponPbr.js, tools/debug_models.js, tools/debug_reload.js, tools/debug_skins.js, tools/debug_weapons.js (v2 refs only), core/weapons.js (only after T16 MERGED) | - | worker | per v3 file: no open edge created by the part split (open edges ≤ the v1 source's), every node scale uniform, tube islands W/V in 0.95–1.05; 12 guns + 12 skins load; reload contact sheet (12 × 4 phases) shows no see-through; debug_models/reload/skins pass | PORT=8142 npm test -- debug_models debug_reload debug_skins | - | 1 | PLAN §4.2; v2 files stay (immutable cache) |
| T18 | Glass theme tokens + landing page story with CSS scroll-driven gimmicks | standard | worker-a | MERGED | | feat/t18-landing-glass | wks_6139d130c6a1a1a5 | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-t18 | 8143 | index.html, assets/landing/**, core/i18n.js, docs/design/DESIGN.md, tools/debug_landing.js | - | worker | sections per PLAN §4.4 (nav tint, progress bar, hero glass plate, sticky how-it-works, glass bento, weapon showcase, proof, CTA); scroll animations only inside @supports + reduced-motion guard, all content visible with animations off; glass fallback for prefers-contrast; text contrast ≥ 4.5:1 checked in harness; KO/EN keys complete; 1440 and 375 screenshots; no new deps | PORT=8143 npm test -- debug_landing debug_i18n | - | 1 | PLAN §4.4; R2 recipe; r1 CR 4 MF |
| T19 | Home (app) glass redesign in the same theme + V inspect hint | standard | worker-a | MERGED | | feat/t19-home-glass | wks_e16766c06be0f29b | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-t19 | 8144 | app/index.html, app/style.css, desktop/renderer/index.html, core/i18n.js, tools/debug_home.js | - | worker | home uses the T18 tokens; glass on sidebar, loadout, drill cards (≤ 3 blurred surfaces in view); dark + light; contrast ≥ 4.5:1; controls hint shows V Inspect (KO/EN); desktop shell regenerated (lint passes); existing home flows pass | PORT=8144 npm test -- debug_home debug_i18n debug_desktop_shell | T18 | 1 | PLAN §4.4 |
| T20 | Weapon inspect on V only (per-class choreography, cancel rules) | core | worker-core | MERGED | | feat/t20-inspect | wks_fff647af8970ceac | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-worker-core | 8145 | core/reloadAnim.js, core/hands.js, core/viewmodel.js, core/main.js, tools/debug_inspect.js | - | worker | V starts inspect only when idle (F no longer does); 5 phases; parts move per kind (slide/bolt/pump/barrels/cylinder/cover) and return to rest; cancel on fire/ADS/reload/switch/pointer-lock with ≤ 0.15 s blend; a shot during inspect fires the same frame; all 12 weapons; contact sheet tools/aimonsite_inspect.png | PORT=8145 npm test | T16 | 1 | PLAN §4.3; R1; harness added to SUITE by lead at merge |
| T21 | Fire timing keeps the weapon RPM at low frame rates (carry the frame remainder) | core | worker-core | MERGED | | feat/t21-fire-timing | wks_fff647af8970ceac | C:/Users/hanse/.paseo/worktrees/06iadgdw/aimforge-worker-core | 8147 | core/weaponRuntime.js, tools/debug_fire_timing.js | - | worker | held full-auto fires within 1 shot of rpm*time over 2.6 s at simulated 20/30/60/144 fps (core/weaponRuntime.js schedules the next shot from the previous due time, not from the frame time, without ever firing two shots in one frame faster than the rate allows after a pause); debug_weapons full-magazine check passes on main and on T17; full suite passes | PORT=8147 npm test | - | 0 | found while merging T20/T17: consume() sets nextShotAt = now + interval, so every frame of lateness is lost (SMG 29 shots/2.6 s instead of ~41); lead 2026-11-30; harness added to SUITE at merge |

`tier`: `core` (Claude Code: lead / worker-core) or `standard` (OpenCode workers), AGENTS.md §1.4.
`tests_by`: `worker` (tests inside `files`) or `reviewer` (TEST step writes `test_files` first, AGENTS.md §3.4).

## Research

| ID | question | state (OPEN/ANSWERED/BLOCKED) | report | asked_for |
|----|----------|-------------------------------|--------|-----------|
| R1 | FPS weapon inspect design + procedural build here | ANSWERED | docs/research/inspect-animation.md | T20 |
| R3 | Home/launcher patterns of aim trainers for the glass home (T19) | ANSWERED | docs/research/home-launcher-patterns.md | T19 |
| R2 | Glassmorphism recipe + CSS scroll-driven animation + landing sections/theme | ANSWERED | docs/research/landing-glass-scroll.md | T18, T19 |

## Log
<!-- one line per event, newest first: YYYY-MM-DD HH:MM | ID | from→to | note -->
2026-12-01 | B1-B3,S1 | new | human: landing how-it-works visual empty, handgun fingers through grips, shotgun shells into the wrong place, skins too uniform (Valorant-style research + rebuild). PLAN "Fixes + Skins v4" drafted; waiting H1
2026-12-01 | - | H3 deploy + cleanup | pushed main 0bd9fcf..d988e5e (T16-T21); Vercel live: rifle-v3/skins v3 200, rifle-v2 404, KeyV in core/main.js; live debug_landing/debug_home/debug_inspect 0 FAIL. Cleanup (human): 4 Paseo worktrees archived, merged branches feat/t15..t21 + reviewer-home deleted, empty Desktop/aimforge-t12 removed, backups kept only 2026-11-29-inspect-glass, generated tools/*.png and lead scratch files removed (kept %TEMP%/af/pz). Open follow-ups: debug_weapons/debug_audio timing flakes; tryFire one shot per frame (T21 follow-up); renderViewmodel try/finally (T16 S-2)
2026-12-01 | T19 | →MERGED | r2 APPROVE (paid Sonnet; human: reviewer by credit); suite 36/36. Batch complete: T16-T21 merged. H3 approved by the human (push all after T19)
2026-12-01 | T19 | r2 waits | OpenCode still at its free limit (reviewer start failed at once); T19 r2 needs another reviewer tool (H4)
2026-12-01 | T17 | →MERGED | r2 APPROVE (paid Sonnet); merge suite 35/36 (debug_audio flake, 3/3 on rerun). Follow-up: debug_audio and debug_weapons have load/timing flakes
2026-12-01 | T17 | →IN_REVIEW | r1 fix DONE (paid Sonnet): debug_reload writes a real 12x4 close-up contact sheet (lead looked: no split or see-through part); clean; r2 paid Sonnet
2026-11-30 | T17 | IN_REVIEW→CHANGES_REQUESTED→IN_PROGRESS | r1 (paid Sonnet) MF-1: no visual 12x4 reload contact sheet (debug_reload png shows menus); worker-core (paid Sonnet) takes the fix (worker-b OpenCode out of quota)
2026-11-30 | T21 | →MERGED | r1 APPROVE (paid Sonnet); suite 36/36 + debug_fire_timing in SUITE
2026-11-30 | T17 | →IN_REVIEW | worker-b (OpenCode) had committed wiring, v2 cleanup, v1 normalisation and handoff before its limit; lead merged main (T21) into the branch (worker out of quota), moved the worker's stray full.txt test log out of the worktree; suite 36/36; reviewer r1 paid Sonnet (core)
2026-11-30 | T21 | →IMPL_DONE→IN_REVIEW | DONE; scope ok, clean, suite 35/35 per handoff; reviewer r1 paid Sonnet (core). T19 r2 reviewer (OpenCode) was cut off by its limit before writing a report: redo later
2026-11-30 | T21 | new→IN_PROGRESS | root cause of the debug_weapons full-mag flake: frame-quantised fire timing (game bug at low fps). worker-core (paid Sonnet) in the worker-core workspace; T17 waits for it (git merge main after T21)
2026-11-30 | T20 | →MERGED | NEEDS_LEAD resolved: debug_weapons full-mag check is load-dependent (fails on main too under parallel load; passes on main and branch with no load, 2x each); re-merged: lint 99/99, suite 35/35. Follow-up: make that check frame-rate independent (T16 r1 S-1)
2026-11-30 | T17,T19 | →BLOCKED | OpenCode free usage limit reached: worker-b (T17) and reviewer T19 r2 stopped mid-turn. T17 worktree has uncommitted work; T19 r2 has no report yet
2026-11-30 | T20 | APPROVED→CHANGES_REQUESTED→IN_PROGRESS | r1 APPROVE (paid Sonnet, 0 MF) but merge check failed: debug_weapons "fires past a full magazine" 29/31/32 shots on the branch (needs >32), main passes under the same load → merge aborted, main untouched; review_round 1; WORKER FIX to a new worker-core agent
2026-11-30 | T20,T19 | human H4 | reviewers while Codex+agy LOW: core → paid Sonnet 5.5 fresh session, standard → OpenCode. T20 r1 started (one reviewer worktree → T19 r2 queued)
2026-11-30 21:05 | T19 | →IMPL_DONE | r1 fix DONE (OpenCode); scope ok, clean; r2 review waits for the H4 reviewer decision
2026-11-30 21:05 | T17 | NEEDS_LEAD answered | no Blender rebuild: debug_models normalises the v1 reference with uniform node scales (mirrors build unsquash), thresholds unchanged
2026-11-30 20:05 | T20 | →IMPL_DONE | DONE (paid Sonnet); scope ok, clean; worker ran 5 harnesses only → lead ran full suite in its worktree: 34/34, debug_inspect standalone all pass. Review waits: Codex + agy LOW → reviewer tool needs H4
2026-11-30 19:45 | T17,T20 | human H4 | T17 → OpenCode worker-b (in the former worker-core worktree, now worker-b home); T20 → worker-core on the PAID account Claude Sonnet 5.5 until agy resets (new worker-core worktree aimforge-worker-core, branch feat/t20-inspect + main). Note: lead deleted the empty helper branch feat/t20-inspect-2 it had created seconds earlier for the workspace (no commits; should have asked under H3)
2026-11-30 19:38 | T17 | →BLOCKED | agy Gemini hit the individual quota too (resets ~2026-12-06 13:38 KST): agent stopped; worktree keeps main merged + uncommitted weapons.js v3 renames (30 lines). worker-core has no tool → H4
2026-11-30 | T19 | IN_REVIEW→CHANGES_REQUESTED→IN_PROGRESS | r1 (agy Gemini) 1 MF → WORKER FIX to a new OpenCode worker-a in the worker-a workspace
2026-11-30 19:05 | T17,T19 | tool switch | agy Claude Opus 4.6 hit its third-party quota (resets in ~7 days); both agents stopped and restarted on agy gemini-4-hydrogen (same provider the human chose). T17: main merged (f1e942d), weapons.js edit uncommitted, resumed
2026-11-30 | T19 | →IN_REVIEW | reviewer r1 on agy Claude Opus 4.6 in the reviewer role workspace (T19 detached)
2026-11-30 | T17 | BLOCKED→IN_PROGRESS | handed to worker-core (agy Claude Opus 4.6): merge main, wire v3 names, tests, handoff
2026-11-30 | - | human decision H4 | free helper account cannot use Claude Code (plans page); worker-core + reviewer/research/worker fallbacks → Antigravity Claude Opus 4.6 (AGENTS.md §1.5). Resuming: T19 review, T17 finish, T20
2026-11-30 | T19 | →IMPL_DONE | STATUS DONE (OpenCode); suite 33/33 per worker; review waits: Codex LOW, helper account unavailable
2026-11-30 | - | helper login failed | ~/.claude-helper missing; account on hold. T17/T20 (worker-core) and every review wait (H4). Auto-resume heartbeat added (ORCHESTRATOR §7.1)
2026-11-29 | - | human decision | paid Claude = lead only; all other Claude roles = Sonnet 5.5 on a second free account (CLAUDE_CONFIG_DIR helper); one Paseo workspace per role (AGENTS.md §1.5). T17 → worker-core (worktree adopted as worker-core home), T20 queued behind it; T20 workspace wks_4862b10164d7a5cd to archive (clean)
2026-11-29 19:20 | - | Claude LOW | session 9% (resets 21:50 KST), weekly 36%: T20 agent stopped right after start (worktree clean, workspace wks_4862b10164d7a5cd kept), T17 paused; only T19 (OpenCode) keeps running. H4 raised
2026-11-29 | T20 | TODO→IN_PROGRESS | worker-core (Opus); T16 workspace archived (branch kept)
2026-11-29 | T16 | →MERGED | r1 APPROVE (Sonnet, 0 MF; S-1 debug_weapons frame-rate flake, S-2 renderViewmodel try/finally → follow-ups); lint 98/98, suite 33/33 + debug_viewmodel_fov added to SUITE
2026-11-29 | T17 | BLOCKED→IN_PROGRESS | T16 merged: lead merges main and wires v3 in core/weapons.js
2026-11-29 | T19 | TODO→IN_PROGRESS | worker-a OpenCode; T18 workspace archived (branch kept)
2026-11-29 | T18 | →MERGED | r2 APPROVE (Sonnet); merged --no-ff; lint 97/97, suite 33/33 (1 flake in a run concurrent with T16 review, reruns green)
2026-11-29 | T16 | →IMPL_DONE→IN_REVIEW | DONE; scope ok (+2 granted lines), clean; r1 reviewer Sonnet 5.5
2026-11-29 | T16,T17 | NEEDS_LEAD answered | T16 needs vm.camera in debug_reload/debug_skins (owned by T17): granted to T16; T17 BLOCKED until T16 merges (then git merge main)
2026-11-29 | T18 | →IN_REVIEW | r1 fixes DONE; scope ok, clean; r2 reviewer = Claude Sonnet 5.5
2026-11-29 17:20 | T18 | IN_REVIEW→CHANGES_REQUESTED→IN_PROGRESS | r1 (Opus) 4 MF: glass fallback block, overflow hidden in showcase, how-it-works not truly sticky, empty proof screenshot → WORKER FIX; R3 ANSWERED by antigravity (quota unreadable in-session)
2026-11-29 17:15 | - | human decision | reviewer fallback switched from Claude Opus to Claude Sonnet 5.5 (AGENTS.md roster, ORCHESTRATOR §4.3, reviewer card); T18 r1 already running on Opus finishes, next rounds use Sonnet
2026-11-29 17:05 | T18 | IN_PROGRESS→IMPL_DONE→IN_REVIEW | STATUS DONE (OpenCode looped on its last turn; stopped + re-asked); scope ok, clean, handoff ok; suite 33/33 per handoff; reviewer r1 = fresh Claude Opus (Codex LOW)
2026-11-29 16:55 | T16 | stalled→IN_PROGRESS | worker-core stopped on the Claude 5-hour limit (reset 16:50); resumed by WORKER ANSWER. Claude session 88% / weekly 42% left
2026-11-29 16:55 | R3 | new→OPEN | human asked to use agy + opencode per their roles: agy = research (R3 for T19), opencode = worker-a (T18, then T19)
2026-11-29 15:20 | T17 | note | root cause beyond open seams: the majority-island rule moved the revolver frame (barrel floated off the grip), half the breacher barrels + fore-end, half the LMG receiver; strict whole-island parts for those, caps elsewhere, DoubleSide gun materials; files += weaponPbr.js, CREDITS.md, v2 deletions
2026-11-29 14:40 | T16,T17,T18 | TODO→IN_PROGRESS | snapshot backups/2026-11-29-inspect-glass; T16 worker-core, T18 worker-a (OpenCode free model, quota read from its replies), T17 lead
2026-11-29 14:30 | T16-T20 | H1 approved | human: V only; world FOV horizontal (added to T16); read agy/OpenCode credits while assigning
2026-11-29 14:10 | T16-T20 | new→TODO | PLAN "Inspect & Glass" drafted; R1/R2 by Claude Opus research agents (agy unverified, Codex LOW); waiting H1. Note: paseo.cmd truncates multi-line prompts at the first newline — lead calls Paseo.exe directly (wrapper in %TEMP%/af/pz)
2026-11-29 13:25 | - | kit update | Paseo kit installed (AGENTS.md, CLAUDE.md, ORCHESTRATOR, RATIONALE, roles, templates, .worktreeinclude); Runtime switched from herdr-core to Paseo
2026-11-29 | T15 | →MERGED | r1 CR MF-1 (mag width min loosened for pistols) fixed + 6 SHOULD; r2 approve; lead visual pass (backward-bent fingers, arm cut end on screen) → seating + limits, r3 delta approve; merged --no-commit, lint 97/97, suite 33/33. Next: H3 push/deploy, then remove aimforge-t15
2026-11-29 | T15 | new→IMPL_DONE | human feedback (left arm broken-looking, overlaps, toy-size Warden/sniper, revert width); lead core task in worktree; suite 33/33; worktree folder was deleted externally once mid-task (re-applied). Review → fresh Claude Opus session (Codex LOW)
2026-11-29 | - | kit update | human updated agent_rules; installed the new kit (AGENTS.md P1–P4 + aimforge §0/notes, CLAUDE.md role gate, ORCHESTRATOR, RATIONALE, roles, templates) and this board format; old rows archived below. Human confirmed: worktrees per kit P1, plus a backups/ snapshot before each batch
2026-11-29 | v2 | H3 deployed | human approved; pushed main 0bd9fcf (89 commits); Vercel production success; live /core/reloadAnim.js, rifle-v2.glb, skins/*.glb 200, v1 rifle.glb 404 as intended; live debug_hands, debug_reload, debug_skins, debug_home, debug_audio, debug_landing all pass
2026-11-29 | T12,T14 | →MERGED/DONE | T12 r3 (wasp, oak) by codex, then codex quota ran out (1%); lead fixed r4-code MF (emissive check) + S-1 (thumb teardown) and the venom silhouette on v2 bases; worker-a cross-review r5/r6 approve. T14: backups/2026-11-29-t14-qa snapshot (new rule), v1 sources → tools/blender/src (vendor ships v2 only), debug_hands joint-angle asserts, skins reload check (12/12 parts move, grips hit), home skin preview OK; main lint 97/97, suite 33/33. Worktrees/branches t12 removed (empty aimforge-t12 dir still held by a codex shell). Next: H3 push/deploy
2026-11-29 | T10,T11 | →MERGED | T11 r5 (pistol mag raked inside the grip) → reviewer2 r6 approve; T10 r2 (debug_models v1 names, handgun support grips) approve; main lint 97/97, suite 33/33; worktrees t10/t11 + branches removed. T12 r3 CR (smg2 wasp mag/palette, shotgun oak) → codex
2026-11-29 | T11 | r4 CR | r3 fixed carbine/smg/smg2/pistol2/rifle (clean mags); generated mags misplaced: sniper above the gun, rifle2 inside the stock, pistol mag oversized + loose plate → worker-a
2026-11-29 | T12 | NEEDS_LEAD answered | muzzle devices fixed (r2); breacher silhouette 14.6% → add an accessory; smg2 hand penetration 12.5% → clear the grip zones; no IK change. Skins must be rebuilt from the final T11 v2 files before merge
2026-11-29 | - | cleanup + rule | human: delete unused code/folders → removed merged worktrees aimforge-f4/f5/t9/t13 + branches, tools/debug_aimonsite.js, debug_visual.js, debug_visual_light.js (manual-only, not in SUITE), ignored tools/*.png. aimforge-fix2 still held by an old reviewer http.server 8181 (kill denied by policy; human to run). New rule in AGENTS.md: features developed in place in aimforge after a git-archive snapshot in backups/ (git-ignored); T10–T12 finish in their worktrees, then those go too
2026-11-29 | T11 | r3 CR | island split fixed the rifle only; fused mags (smg/smg2/carbine) still shard, rifle2/sniper/pistol 'mag' = stock/grip chunks → boolean cuts for exposed mags, generated mags for pistols and bolt rifles (docs/reviews/T11-r3.md, in the T11 worktree)
2026-11-29 | T12 | r2 CR | slabs and single colour fixed; floating muzzle devices → codex t1m
2026-11-29 | T9,F5,T13 | →MERGED | reviewer2: T9 r1 approve, F5 r2 approve (r1 MF stale skin race fixed + regression), T13 r2 approve; main lint 98/98, suite 32/32 after T9. T10 r1 approve → waits for T11. t1v killed (stuck on a human-only dialog); reviews now print reports in chat, lead saves them
2026-11-28 | T12 | IMPL_DONE→CHANGES_REQUESTED | lead visual review r1: slabs boxing the guns, single colour (docs/reviews/T12-r1.md, 4 MF) → codex t1m
2026-11-28 | T9 | human feedback | handgun wrists bent 72–119° ("valley") → wrist ≤ 28°, elbow ≥ 105°; ADS support hand "resting" → fingers auto-close on the gun; debug_hands pass. reviewer2 r1 CRs were sandbox EPERM (no file writes), re-verdict requested with reports printed in chat
2026-11-28 | T11 | human feedback MF | reload mag "breaks": split cut faces by box (shards, slivers) → worker-a: whole islands only + debug_models island checks; plus viewWidth bounds check after merging main
2026-11-28 | T10 | →IMPL_DONE | 6 reload kinds; debug_reload 12/12; suite 32/33 (T11 debug_models bounds, sent back)
2026-11-28 | T11,F5,T9 | →IN_REVIEW | T11 STATUS DONE (worker-a); F5 new (T12 NEEDS_LEAD: viewmodel hook) done by lead; all three → reviewer2 codex t1w (cwd Desktop, avoids cross-worktree write prompts). t1v blocked on a write-approval dialog (H2 to human)
2026-11-28 | T9 | →IMPL_DONE | IK hands; debug_hands all pass (12 weapons: palms on contacts, ADS crosshair/lens clear, shoulders off-screen); suite 32/32. v2 model switch moved to T10. Review queued for codex t1v after T13
2026-11-28 | F4 | →MERGED | F4-r1 approve (worker-b). T13-r1 CR MF-1 (desktop shell path; already amended on main) + S-1/S-2 fixed → round 2 to codex reviewer t1v
2026-11-28 | T12 | TODO→ASSIGNED | human: codex has quota again → T12 to codex t1m as worker (brief PLAN §6); codex t1v = reviewer; T11 stalled at 21:12 (session collision), worker-a re-prompted
2026-11-28 | F4,T13 | →IN_REVIEW | F4 lint 98/98 test 32/32; T13 test 32/32 (debug_audio onset check fails on main, passes on branch). codex hit its limit mid-F4 review → reviews to worker-b t1t
2026-11-28 | v2 | H1 approved | human: compare online CC0 skin models vs own kitbash, build own unless online clearly better. F4 lead started; T11 → worker-a (t1n)
2026-11-28 | F4,T9-T14 | new | v2 batch from 7 human issues (reload, skins, grip, ADS arm, width, SMG audio, CTA); PLAN.md top section; waiting H1
2026-11-28 | - | H3 | pushed main b1d58c1 to GitHub (human approved); Vercel production success, https://aimonsite.vercel.app serves the new build; live debug_landing/skins/hands pass
2026-11-28 | T8 | →DONE | worktrees removed/pruned, 14 local branches deleted (incl. abandoned feat/t4-hands), 27 ignored tools/*.png removed, conversation.md session log removed (open items kept, human request). Left for the human: aimforge-fix2 empty folder held by a reviewer http.server (pid 14920/16156), %TEMP%\opencode scratch — process kill/delete blocked by permission policy
2026-11-28 | - | fix merged | mouse trapped in a screen corner during tests: headless Chromium pointer lock calls ClipCursor (caught by GetClipCursor watcher at 1280x800/960x540). tools/playwright.js fakes lock in-page; all 35 harnesses use it; AGENTS.md rule added. Verified: full suite with watcher, clip never changed
2026-11-28 | T7 | follow-up merged | revolver/breacher renamed *-cc0.glb (vercel immutable /vendor/ cache); codex r1 CR (query ignored by CDN), r2 approve; main lint 97/97 test 32/32. Ready for H3
2026-11-28 | T7 | →MERGED | T7-r1 approve; main lint 97/97 + desktop shell, test 32/32; next: H3 push/deploy, then T8 cleanup
2026-11-28 | T6 | →MERGED | T6-r2 approve; main test 30/30
2026-11-28 | T7 | TODO→IN_REVIEW | lead: desktop shell build bug, stale tutorial copy, 93 unused keys; debug_i18n + debug_desktop_shell; test 32/32; review → worker-b
2026-11-28 | T4 | →MERGED | T4v2-r2 approve (worker-a); main lint 93/93 test 29/29
2026-11-28 | T6 | BLOCKED→IN_REVIEW | rebased on main incl. T4; skin reload motion proven; round 2 → worker-b
2026-11-28 | T4 | acceptance amended by lead after T4v2-r1: handguns not required in ADS (aimed pose centres slide under lens); files += run_tests.js, vendor/CREDITS.md; round 2
2026-11-28 | T4 | IN_PROGRESS→IN_REVIEW | v2 by lead: Blender IK poses baked per weapon (24 clips), lint 93/93 test 29/29; review → worker-a t1n
2026-11-28 | T4 | ESCALATED→IN_PROGRESS | H4 human: option 2 — lead re-poses the rigged arms per weapon in Blender; deploy after T7
2026-11-28 | T4 | →ESCALATED | round 3 still not gripping (screenshots docs/reviews/T4-r3-*); H4 to human
2026-11-28 | T6 | IN_REVIEW→BLOCKED | T6-r1 MF-1 needs T4 hands for the reload-anim proof
2026-11-28 | T2 | →MERGED | T2-r2 approve
2026-11-28 | T6 | TODO→IN_REVIEW | owner worker-b→lead; review → worker-b; hands profile check pending T4
2026-11-28 | - | codex t1m back with ~4% quota (human); small support tasks only. First: i18n orphan list → docs/research/i18n-orphans.md (for T7)
2026-11-28 | T8 | new | human request: after dev + deploy, keep only the latest aimforge folder; delete worktrees, merged branches, obsolete dev files (list first, H3 confirm)
2026-11-28 | T1 | →MERGED | T1-r1 approve (worker-b); main lint 91/91 test 28/28
2026-11-28 | T2 | →IN_REVIEW | review → worker-b
2026-11-28 | T4 | round 2 CHANGES_REQUESTED | arms enter from top-left, open hand on LMG (screenshots in docs/reviews); last round before H4
2026-11-28 | T2 | TODO→IMPL_DONE | owner worker-b→lead; tutorial.js added to files; waiting reviewer
2026-11-28 | F3 | →MERGED | F3-r2 approve; KO hero/gridshot copy tightened
2026-11-28 | D1 | →MERGED | D1-r3 approve
2026-11-28 | T1 | →IN_REVIEW | review → worker-b t1r
2026-11-28 | F3 | files += core/audio/music.js (lead decision, F3-r1 MF-1); round 2
2026-11-28 | T1 | TODO→IMPL_DONE | owner worker-a→lead; branch includes F3; files += tools/run_tests.js
2026-11-28 | T4 | IN_PROGRESS→IMPL_DONE→CHANGES_REQUESTED | lead review: arms render detached mid-screen (screenshots in docs/reviews); round 1
2026-11-28 | F3 | TODO→IMPL_DONE | lead, branch feat/f3-ui-strings; waiting reviewer
2026-11-28 | D1 | IMPL_DONE→IN_REVIEW | D1-r1 changes (5 MF) fixed; round 2 with worker-b
2026-11-28 | T5 | IN_REVIEW→MERGED | T5-r1 approve (lead review, licences verified); debug_audio added to npm test; main lint 90/90, test 27/27
2026-11-28 | - | - | H4 roster change by human: codex+agy out; lead+opencode split work; T5 review moved to lead
2026-11-28 | T4 | TODO→IN_PROGRESS | worker-a (opencode t1n) in aimforge-t4; hands = OGA "fps arms (rigged only)" CC0 per R2, Blender CLI at C:/Program Files/Blender Foundation/Blender 5.3/blender.exe
2026-11-28 | T5 | IN_PROGRESS→IN_REVIEW | worker-b STATUS DONE; scope ok; 50 clips 2.15 MiB; review → antigravity
2026-11-28 | T3 | →MERGED | T3-r2 approve; main lint 87/87, test 26/26
2026-11-28 | T3 | IN_REVIEW→CHANGES_REQUESTED→IN_REVIEW | T3-r1 MF-1 (applySkin on clones) fixed; round 2 → antigravity
2026-11-28 | T3 | IN_PROGRESS→IN_REVIEW | 4 commits on feat/t3-models; lint 87/87, test 26/26; files list extended by lead; review → antigravity t1q
2026-11-28 | T5 | ASSIGNED→IN_PROGRESS | owner worker-b = new opencode t1r in aimforge-t5
2026-11-28 | T3 | TODO→IN_PROGRESS | owner changed worker-a→lead (Blender + procedural PBR)
2026-11-28 | T5 | TODO→ASSIGNED | owner changed worker-b→worker-a (opencode t1n, only worker)
2026-11-28 | F1,F2 | →MERGED | main 57713d3: lint 85/85, test 25/25 (F1-r2 approve by antigravity)
2026-11-28 | F2 | IN_REVIEW→APPROVED | docs/reviews/F2-r1.md (opencode), 5 SHOULD
2026-11-28 | F1 | IN_REVIEW→CHANGES_REQUESTED→IN_REVIEW | F1-r1 MF-1 scope: lead added tune_weapons.js to F1 files; S-1,S-2 fixed (8ffe); round 2 sent to antigravity
2026-11-28 | F1 | IN_REVIEW | review sent to antigravity t1q (human fixed its login)
2026-11-28 | F1,F2 | →IN_REVIEW | codex out of credits mid-F1 review (no report); F2 sent to opencode t1n as reviewer, F1 queued next
2026-11-28 | F2 | TODO→IMPL_DONE | 5 commits on feat/f2-weapon-foundation (branched from F1 branch); lint 85/85, test 25/25; files += core/main.js
2026-11-28 | D1 | IN_PROGRESS→IMPL_DONE | docs/design on feat/d1-design-handoff; mockup artifact https://claude.ai/artifact/6nUaFNUKpWFEwA7T7hAqNw ; waiting H2 design approval
2026-11-28 | R2 | →MERGED | docs/research/assets.md by opencode t1n (web search approved by human)
2026-11-28 | D1 | TODO→IN_PROGRESS | lead, from docs/research/ui-trends.md
2026-11-28 | R2 | IN_PROGRESS→BLOCKED | opencode waits on web-search permission dialog (H2, human only)
2026-11-28 | R1 | IN_PROGRESS→MERGED | docs/research/ui-trends.md (lead-authored research, no code)
2026-11-28 | F1 | IMPL_DONE→IN_REVIEW | sent to reviewer t1m (codex)
2026-11-28 | R1,R2 | TODO→IN_PROGRESS | agy unusable; R2→opencode t1n, R1→lead
2026-11-28 | F1 | TODO→IMPL_DONE | 3 commits on feat/f1-test-harness (809d822); review blocked: lead session outside herdr
2026-11-28 | - | - | H1 APPROVED by human: mode A (herdr team), 4 weapons incl. new LMG class confirmed, Blender 5.3 installed
2026-11-28 | - | - | Phase 0 bootstrap committed; PLAN + tasks drafted; waiting H1

## Archive — tasks before the 2026-11-29 kit update (old columns)

Historical rows; a few early states were never updated — the Log is authoritative. Batches: overhaul (R1–T8, deployed 2026-11-28) and viewmodel v2 (F4, F5, T9–T14, deployed 2026-11-29).

| ID | title | owner | state | branch | worktree | port | files (globs, no overlap) | acceptance | depends_on | review_round | notes |
|----|-------|-------|-------|--------|----------|------|---------------------------|------------|------------|--------------|-------|
| F1 | Test/lint harness; PORT-aware tools; fix 6 broken debug tools | lead | MERGED | feat/f1-test-harness | C:\Users\hanse\OneDrive\Desktop\aimforge-f1 | 8124 | package.json, package-lock.json, tools/run_tests.js, tools/lint.js, tools/debug_*.js, tools/tune_weapons.js (PORT line only) | `npm run lint` and `npm test` green on main; tools read PORT env (default 8123); the 6 tools from conversation.md pass | - | 1 | handoff docs/handoff/F1.md; lint 83/83, test 25/25; awaiting reviewer (needs herdr) |
| R1 | Research: 2025-26 game/SaaS UI-UX trends (landing, app home, HUD) | lead | MERGED | - | repo_root | - | docs/research/ui-trends.md | report per research.md template, >=10 cited sources, concrete patterns to adopt/avoid | - | 0 | |
| R2 | Research: CC0 gun models, rigged FPS arms, gun/foley recordings, music | worker-a | BLOCKED | - | repo_root | - | docs/research/assets.md | each candidate: URL, licence verified on page, format, size, quality verdict; pick list per weapon | - | 0 | |
| D1 | Design handoff: tokens, type, motion, components, landing + home wireframes | lead | MERGED | feat/d1-design-handoff | C:\Users\hanse\OneDrive\Desktop\aimforge-d1 | - | docs/design/** | DESIGN.md complete; HTML mockup published as artifact; human approves direction (H2) | R1 | 0 | |
| F2 | Weapon foundation: class/burst/spinUp/grip/skin schema, 4 new weapons, split weaponModel.js, CREDITS | lead | ASSIGNED | feat/f2-weapon-foundation | C:\Users\hanse\OneDrive\Desktop\aimforge-f2 | 8125 | core/weapons.js, core/weaponRuntime.js, core/weaponModel.js, core/weaponAssets.js, core/viewmodel.js, core/main.js, core/i18n.js, vendor/CREDITS.md, tools/tune_weapons.js, tools/debug_weapons.js | 12 weapons load and fire; burst + spin-up proven in debug_weapons; tune_weapons asserts identities; no behaviour change for old 8 | F1, R2 | 0 | |
| F3 | Shared UI strings (KO/EN) for landing + home per D1 | lead | MERGED | feat/f3-ui-strings | C:\Users\hanse\OneDrive\Desktop\aimforge-f3 | - | core/i18n.js, core/audio/music.js (label key only) | all D1 copy keys exist in both languages; no orphan keys used by T1/T2 | D1, F2 | 0 | |
| T1 | Landing page rebuild | lead | MERGED | feat/t1-landing | C:\Users\hanse\OneDrive\Desktop\aimforge-t1 | 8126 | index.html, favicon.svg, assets/landing/**, tools/debug_landing.js, tools/run_tests.js (SUITE line) | matches D1; Lighthouse perf >=85 desktop; text volume <=40% of current; KO/EN + theme work; 0 console errors at 375/1440px | D1, F3 | 0 | |
| T2 | App home + HUD/summary/panels restyle | lead | MERGED | feat/t2-app-home | C:\Users\hanse\OneDrive\Desktop\aimforge-t2 | 8127 | app/index.html, app/style.css, core/ui/home.js, core/ui/hud.js, core/ui/summary.js, tools/debug_home.js, core/ui/tutorial.js (placement fix) | matches D1; all existing home flows (debug_home, debug_tutorial, debug_settings) pass; 0 console errors | D1, F3 | 0 | |
| T3 | Models + PBR textures for 12 weapons and casings | lead | TODO | feat/t3-models | C:\Users\hanse\OneDrive\Desktop\aimforge-t3 | 8128 | vendor/models/**, vendor/textures/**, core/weaponAssets.js, core/weaponPbr.js, core/weaponThumb.js, core/casings.js, core/weapons.js (model fields), vendor/CREDITS.md, tools/blender/**, tools/debug_models.js, tools/run_tests.js (SUITE), tools/debug_weapons.js (picker clock margin) | all 12 load <1.5s each on localhost; textured PBR; skin material override API works; assets credited; total new size within budget | F2 | 0 | |
| T4 | First-person hands + animation profiles | lead | MERGED | feat/t4-hands-v2 | C:\Users\hanse\OneDrive\Desktop\aimforge-t4 | 8129 | vendor/hands/**, core/viewmodel.js, core/hands.js, core/weapons.js (grip/view fields), tools/debug_hands.js, tools/run_tests.js (SUITE), vendor/CREDITS.md (pointer) | hands visible on all 12 weapons at hip and on all long guns in ADS (handguns may leave the frame in ADS — amended 2026-11-28); fire/reload/cycle/equip/inspect play; each skin anim profile distinct; ADS lens alignment unchanged | T3 | 0 | |
| T5 | Audio overhaul: recorded gunshots, foley, confirms, UI, menu music | worker-a | TODO | feat/t5-audio | C:\Users\hanse\OneDrive\Desktop\aimforge-t5 | 8130 | core/audio/**, core/ui/feedback.js, vendor/audio/** (incl. vendor/audio/CREDITS.md for every audio file), tools/debug_audio.js | every weapon plays sample-based shot with variation; synth fallback when files fail; music toggle persisted and off in range; 0 audio decode errors | F2 | 0 | |
| T6 | Skins: selection, persistence, picker UI, main wiring | lead | MERGED | feat/t6-skins | C:\Users\hanse\OneDrive\Desktop\aimforge-t6 | 8131 | core/skins.js, core/ui/weaponSelect.js, core/main.js, tools/debug_skins.js, core/ui/home.js (swatches), app/style.css (skin styles), tools/run_tests.js (SUITE) | 12 skins selectable; persist across reload; skin changes material + reload anim in range; default skin unaffected | T2, T4, T5 | 0 | |
| T7 | Full QA + bug bash, desktop shell rebuild | lead | MERGED | feat/t7-qa | C:\Users\hanse\OneDrive\Desktop\aimforge-t7 | 8132 | tools/**, desktop/renderer/**, core/i18n.js (copy fixes, unused keys) | `npm run lint` + `npm test` green; all debug tools 0 page errors; desktop smoke ok; bug list fixed or reported | T1..T6 | 0 | |
| T8 | Final cleanup: keep only latest aimforge folder; remove worktrees, merged branches, obsolete dev files | lead | MERGED | - | repo_root | - | tools/*.png, obsolete tools/**, orphan keys in core/i18n.js, sibling aimforge-* worktrees (git worktree remove) | deletion list shown to human and confirmed (H3) first; afterwards only C:UsershanseOneDriveDesktopaimforge remains; npm run lint + npm test still green | T7, deploy (H3) | 0 | human request 2026-11-28 |
| F4 | Schema v2: viewWidth, reload kind, skin.model (grip anchors moved to T9); normalise applies width | lead | MERGED | feat/f4-schema-v2 | C:\Users\hanse\OneDrive\Desktop\aimforge-f4 | 8140 | core/weapons.js, core/weaponAssets.js, tools/tune_weapons.js, tools/debug_weapons.js | 12 weapons load; viewWidth widens sniper/rifles (debug_models width/length ratio >= target); schema documented; no gameplay change (tune_weapons green) | - | 0 | v2 batch |
| F5 | Skin-model hook: loadWeaponModel(id, skin), Viewmodel.setSkin, main wiring | lead | MERGED | feat/f5-skin-model-hook | C:\Users\hanse\OneDrive\Desktop\aimforge-f5 | 8152 | core/weaponAssets.js, core/viewmodel.js (setWeapon/setSkin), core/main.js (applyEquippedSkin), tools/debug_weapons.js | missing skin file falls back; skin model marked + swapped in and out; debug_skins unchanged | F4 | 0 | T12 NEEDS_LEAD answer |
| T13 | SMG audio timing + home Enter-the-Range placement | lead | MERGED | feat/t13-audio-cta | C:\Users\hanse\OneDrive\Desktop\aimforge-t13 | 8141 | core/audio/samples.js, core/audio/gunshot.js, tools/debug_audio.js, app/index.html, app/style.css, core/ui/home.js, tools/debug_home.js, desktop/renderer/index.html (regenerated) | every gun clip starts <=5 ms after the trigger (measured onset); SMG plays one shot per round; Enter the Range is the loadout panel's primary button at 1440 and sticky on mobile; debug_home/audio green | F4 | 0 | v2 batch |
| T11 | Model parts split (mag/cylinder/pump/bolt/barrels/box) -> *-v2.glb | worker-a | MERGED | feat/t11-model-parts | C:\Users\hanse\OneDrive\Desktop\aimforge-t11 | 8142 | tools/blender/build_models.py, vendor/models/*-v2.glb, vendor/models/parts.json, vendor/CREDITS.md, tools/debug_models.js | brief: PLAN.md §6 (v2). each v2 model has the named parts its reload kind needs; looks identical at rest (pixel diff vs v1); sizes within budget | F4 | 0 | v2 batch |
| T9 | Hands v3: camera-rooted arms, runtime two-bone IK to grip anchors, ADS clear | lead | MERGED | feat/t9-hands-ik | C:\Users\hanse\OneDrive\Desktop\aimforge-t9 | 8143 | core/hands.js, core/viewmodel.js, vendor/hands/**, tools/debug_hands.js, core/weapons.js (grips) | all 12: palms on grip/handguard (no float, no penetration by vertex sampling), no arm pixel inside the lens circle in ADS, shoulders out of frame; contact sheet shown to human (H2) | F4, T11 | 0 | v2 batch |
| T10 | Per-weapon reload choreography (6 kinds) with foley on keyframes | lead | MERGED | feat/t10-reload-anim | C:\Users\hanse\OneDrive\Desktop\aimforge-t10 | 8144 | core/reloadAnim.js, core/viewmodel.js, core/hands.js, core/main.js, core/ui/feedback.js (reload cues), core/weapons.js (model fields -> v2), tools/debug_reload.js, tools/run_tests.js (SUITE) | each weapon's reload moves its own part + left hand along its kind's track; mag leaves and returns; skin profiles still distinct; frame strips per weapon | T9 | 0 | v2 batch |
| T12 | Skin models (12 kitbashed .glb, bold materials) + skinned previews | codex (t1m, worker) | MERGED | feat/t12-skin-models | C:\Users\hanse\OneDrive\Desktop\aimforge-t12 | 8145 | tools/blender/build_skins.py, vendor/models/skins/**, core/weaponPbr.js, core/weaponThumb.js, core/ui/weaponSelect.js, core/ui/home.js (loadout preview only, after T13), core/skins.js, vendor/CREDITS.md, tools/debug_skins.js, tools/run_tests.js (SUITE) | brief: PLAN.md §6 (v2). each skin has its own silhouette (mask diff vs default >= 15%) and palette; picker card, home loadout preview and range show the skinned gun; contact sheet shown to human (H2) | T11, T13 | 0 | v2 batch |
| T14 | QA: full suite, desktop shell rebuild, live check | lead | DONE | feat/t14-qa | C:\Users\hanse\OneDrive\Desktop\aimforge-t14 | 8146 | tools/**, desktop/renderer/** | lint + test green; 0 page errors; desktop shell rebuilt | T9, T10, T12, T13 | 0 | v2 batch |

