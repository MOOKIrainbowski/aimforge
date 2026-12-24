# R5 — Which engine should turn Bocage Sweep into a native PC game, given an agent team, this PC and our assets?

Question (one line): UE5 vs Unity 6 vs Godot 4 for a text-only AI-agent team; can this PC (Core Ultra X7 358H / Arc B390 iGPU / 31 GB) build and run a UE5 Nanite/Lumen game; repo + git-lfs layout outside OneDrive; asset licences (Fab / Megascans / MetaHuman / CC0) and reuse of our Blender + 12 GLB weapons; what ports from this repo.

Research date 2026-12-25. Agent: research (Claude Code fallback). Primary sources were read through a fetch agent: Epic docs (5.9), Godot 4.8 docs, Unity 6000.7 docs, fab.com/eula, quixel.com. Epic's own news, licence and EULA pages returned HTTP 403, so the **5.9 EULA terms come only from third-party sites**. Those terms are marked UNVERIFIED below.

## Answer

**Recommended: Unreal Engine 5.9, with C++ gameplay code, editor Python and data kept in text as the source of truth, with three conditions.** UE 5.9 (10 Dec 2026) is now the most agent-drivable of the three for this game. It ships a first-party **Unreal MCP** server inside the editor (Claude Code / Codex config generator, `execute_python` tool). It runs headless Python (`-run=pythonscript`), cooks and packages through `RunUAT BuildCookRun`, and runs automation tests from the command line. Megascans (free again since 5 Nov 2026), Nanite foliage, PCG and Lumen match the "realistic bocage" pillar better than anything Godot or Unity give us at no cost.

The three conditions follow from this PC and from P2 (diff review):
1. **One UE editor per machine at a time.** UE recommends 32 GB RAM and 8 GB VRAM, and the iGPU shares our 31 GB. UE workers are therefore serialised: at most 1 editor-driving worker. The other workers do C++, data, Blender or tests headless.
2. **Binary `.uasset`/`.umap` are build products where possible.** Python scripts generate levels and imports from text specs (`Data/*.json`, `Scripts/*.py`), the same idea as our Blender pipeline, so reviewers diff text.
3. **On this PC, accept about 30–45 fps with Lumen on, or 60 fps with Lumen off** (UNVERIFIED estimate, see §2).

**Fallback: Godot 4.8.** Pick it if the human values cheap parallel worktrees and fully text, diff-reviewable scenes over Nanite/Lumen fidelity. It is MIT, needs a tiny install, has `--headless --export-release`, and uses Jolt as default physics. Unity 6 has no advantage here over either.

## Impact on this repo

- **New repo**, not a change to `aimforge`. The web game stays as it is. Effort **L**: gameplay is rewritten in C++. Rapier → UE Character Movement / Chaos; recast-navigation-js → UE's built-in Recast NavMesh; WebAudio synth → MetaSounds; Playwright harnesses → UE Automation / Functional tests.
- **Ports directly (S–M effort)**, see §5: `core/weapons.js` numbers → `Data/weapons.json` → DataTable; GDD tables (§4 movement, §5 HP and hit zones, §6 items and ammo, §7 loot, §8 bot parameters) → DataTables; `vendor/models/*-v3.glb` + `parts.json` → Interchange glTF import; `tools/blender/**` stays the model pipeline; P3 art (`docs/game/art/**`) is reference only.
- AGENTS.md for the new repo needs these additions: a `UE_EDITOR` lock (one live editor), a per-worktree `PORT` reused as the MCP port (`-ModelContextProtocolPort`), a shared local DDC path, LFS locking rules, and a private-repo rule for Fab content (see §4).

## Options compared

| option | pros | cons | risk |
|---|---|---|---|
| **UE 5.9** (C++ + Python + Unreal MCP) | Official MCP for Claude Code/Codex; Unreal Assistant runs Claude Code/Codex/Cursor/OpenCode in-editor; headless Python commandlet, cook, package and tests by CLI; Nanite, Lumen, PCG, Megascans; built-in Recast nav | Heavy: VS 2026 + about 100 GB engine + DDC; binary assets need LFS + locks and resist review; editor needs a GPU, so one editor at a time here; 5% royalty above $1 M per product | MCP is **Experimental**; below recommended VRAM on this PC; 5.9 EULA read only via third parties |
| **Godot 4.8** (GDScript/C#) | Text `.tscn`/`.tres` + scripts give real diff review; `--headless --import` / `--export-release`; tiny install, many worktrees at once; Jolt default; MIT, no royalty | No Nanite/Lumen class tech, so lower realism ceiling; smaller asset and AAA tooling ecosystem; test runners are third-party (GUT/GdUnit4, UNVERIFIED) | Realism pillar scaled down; C# needs .NET 10 |
| **Unity 6.7 LTS** (C#, HDRP) | Mature `-batchmode -executeMethod -runTests` CI; YAML text scenes with Force Text (UNVERIFIED in pages read) | Personal tier only below $200 k, Pro $2,310/yr; batchmode needs licence activation (Personal-licence headless behaviour UNVERIFIED); no official agent MCP found; Megascans also usable in UE/Godot, so no asset edge | Pricing-policy history (runtime fee cancelled); no fit advantage |

## 1. Driving each engine from code (commands)

**UE 5.9** (Engine at e.g. `C:\Program Files\Epic Games\UE_5.9`, `$P` = `C:\dev\bocage\Bocage.uproject`):
```bat
:: compile the editor target (UNVERIFIED exact form; Epic page not readable)
Engine\Build\BatchFiles\Build.bat BocageEditor Win64 Development -Project="%P%" -WaitMutex
:: headless editor Python (Python Editor Script Plugin enabled; the commandlet loads no level, so load_level() first)
Engine\Binaries\Win64\UnrealEditor-Cmd.exe "%P%" -run=pythonscript -script="C:\dev\bocage\Scripts\build_level.py"
:: full-editor Python, editor quits after the script
Engine\Binaries\Win64\UnrealEditor-Cmd.exe "%P%" -ExecutePythonScript="C:\dev\bocage\Scripts\import_weapons.py"
:: automation tests (documented form) + JSON/HTML report
Engine\Binaries\Win64\UnrealEditor-Cmd.exe "%P%" -ExecCmds="Automation RunTest Bocage.;Quit" -ReportExportPath="C:\dev\bocage\Saved\Tests" -unattended -nullrhi -nosplash
::   (-unattended -nullrhi -nosplash are common practice but UNVERIFIED on the pages read)
:: cook + package (documented base form; -platform=Win64 -clientconfig=Shipping -cook -stage -pak -archive UNVERIFIED)
Engine\Build\BatchFiles\RunUAT.bat BuildCookRun -project="%P%" -platform=Win64 -clientconfig=Shipping -build -cook -stage -pak -archive -archivedirectory="C:\dev\bocage\Build"
```
Unreal MCP: plugin "Unreal MCP" (`ModelContextProtocol`) + "All Toolsets"; it auto-starts with the editor at `http://127.0.0.1:8000/mcp` (Streamable HTTP / SSE, loopback, **no auth**). Use `-ModelContextProtocolPort=<port>` per worktree, `-ModelContextProtocolStartServer` for commandlets, and `ModelContextProtocol.GenerateClientConfig ClaudeCode|Codex` to write the config. Claude Code `.mcp.json` in the project root: `{"mcpServers":{"unreal-mcp":{"type":"http","url":"http://127.0.0.1:8000/mcp"}}}`. Tool calls run one at a time on the game thread. Whether MCP works with `-nullrhi` is not documented.
**Godot 4.8:** `godot --headless --path <proj> --import`, then `godot --headless --path <proj> --export-release "Windows Desktop" build/Bocage.exe` (quote preset names that contain spaces; relative paths resolve against `project.godot`). Scripts run with `godot --headless -s res://tests/run.gd`.
**Unity 6:** `Unity.exe -batchmode -quit -projectPath <p> -executeMethod BuildScripts.BuildWindows64 -buildTarget StandaloneWindows64 -logFile build.log`. Tests use `-runTests -testPlatform EditMode -testResults r.xml`, without `-quit` (that combination is documented as quitting before tests finish).

## 2. This PC

Measured on 2026-12-25: Core Ultra X7 358H (16 cores), Arc B390 (driver 32.0.101.8860), 31.4 GB RAM, 617 GB free on C:. Installed: git-lfs, dotnet, node, Python. Missing: Visual Studio, UE, CMake, and Blender on PATH (Blender 5.3 lives at its absolute path, see `docs/game/art/README.md`). The "2 GB" VRAM figure comes from WMI `AdapterRAM`, a 32-bit field. The iGPU uses shared system memory; the real budget is in Task Manager → GPU → "Shared GPU memory" (UNVERIFIED value).

- **Can it develop UE5?** Yes. It is below Epic's *recommended* spec (Win 11, 32 GB RAM, 8 GB VRAM, DX12). The 16 cores sit at Epic's "12 to 16 cores" local-compile baseline. Lumen lists "Intel Arc A-Series or newer". Nanite needs DX12 SM6.6 atomics. Arc B390 (Xe3) is an iGPU, and Epic does not name iGPUs, so this is **UNVERIFIED: run a test project first**.
- **Realistic fps (UNVERIFIED estimates, not measurements):** published B390 numbers are Fortnite (UE5) 110–120 fps at 1080p High and 24–27 fps at 4K Epic; Cyberpunk 2077 38 fps native 1080p and about 81 fps with XeSS Balanced + frame generation; Notebookcheck average 59 fps at 1080p High. Planning targets for Bocage Sweep at 1080p output:
  - "Epic look": Nanite + Lumen SW GI + VSM, TSR at 50–67 % screen percentage → about **30–45 fps**.
  - "Performance": Lumen off (SkyLight + DFAO / baked), Nanite on, VSM low or shadow maps, TSR 67 % → **60 fps target**.
  - Ship Low/Medium/High/Epic scalability groups that mirror GDD `web`/`desktop` presets. Gate them with an automated perf test (frame-time budget, as in GDD §13.2).
- **Installs the human must do (GUI, account or EULA, so agents cannot):**
  1. Epic Games Launcher + Epic account → install **UE 5.9** (Windows target; editor debug symbols optional) and accept the 5.9 EULA.
  2. **Visual Studio 2026 Community** (18.0+; on 18.10+ also add MSVC v14.50 LTSC), plus .NET 10, Windows SDK 10.0.26100, LLVM optional. Workloads: ".NET desktop development", "Desktop development with C++", ".NET Multi-platform App UI development", "Game development with C++" (with C++ profiling tools, AddressSanitizer, Windows SDK, "Unreal Engine installer").
  3. The latest Intel Arc driver.
  4. A Fab account, to claim Megascans.
  5. Plug the laptop in (the "Best performance" power plan) for shader compiles.
  Disk: engine + VS + DDC + project fit easily in 617 GB. Exact sizes are UNVERIFIED (Epic page gives none).

## 3. Repo layout and git-lfs (outside OneDrive)

`repo_root` today is `C:/Users/hanse/OneDrive/Desktop/aimforge`, and OneDrive syncs Desktop. The UE project must live elsewhere, e.g. **`C:\dev\bocage`**. Paseo worktrees already sit in `~/.paseo/worktrees`, which is outside OneDrive. UE generated folders (DDC, Intermediate, Saved) are huge and machine-specific, and a forum thread reports UE keeps writing to a stale OneDrive default DDC path. Proposed layout:
```
C:\dev\bocage\                 (private GitHub repo, git-lfs)
  Bocage.uproject  Config\*.ini            text
  Source\Bocage\**  Source\BocageTests\**  C++ (game + automation tests)
  Data\weapons.json  items.json  bots.json  text source of truth -> DataTables (imported by script)
  Scripts\*.py                             editor Python: import_assets, build_level, validate
  Content\**                               .uasset/.umap (LFS, lockable); World Partition + One File Per Actor
  Art\Source\** (glb/fbx/blend/png)        LFS; tools\blender\ reused from aimforge
  docs\ (AGENTS.md, PLAN, TASKS, GDD copy)
.gitignore: Binaries/ Intermediate/ Saved/ DerivedDataCache/ .vs/ *.sln Build/
.gitattributes: *.uasset *.umap filter=lfs diff=lfs merge=lfs -text lockable
                *.fbx *.glb *.blend *.png *.tga *.exr *.wav filter=lfs diff=lfs merge=lfs -text
```
Set LFS up and commit `.gitattributes` **before** the first asset commit. Run `git lfs install` and `git lfs pull` on every clone or worktree; an empty Content Browser is the known symptom of skipping it. Use `git lfs lock` for maps. One File Per Actor reduces map lock contention. Several points are UNVERIFIED: LFS object sharing across git worktrees (it should use the common `.git/lfs`), the GitHub LFS free quota, and a shared DDC via the `UE-LocalDataCachePath` environment variable to avoid recompiling shaders per worktree.

## 4. Assets and licences

- **Megascans:** "We're making the full Quixel Megascans library free on Fab" (5 Nov 2026), and AI training is now allowed. The post does not name the licence; the Fab EULA presumably applies (inferred). Fab EULA summary: commercial use and distribution "with the Fab assets incorporated" into a project are allowed; use is "not limited to Unreal Engine"; no credit is required; Personal and Professional tiers carry "the same scope of rights". **Forbidden: "Resell or redistribute the asset … on a standalone basis"**. Sharing is allowed "via a private repository". So **the engine repo must be private**, or Fab assets must stay out of any public repo. Note that this is *not* CC0: lead or the human must amend the AGENTS.md CC0-only rule to "CC0 or Fab Standard License, logged in CREDITS".
- **Fab CC-BY items:** governed by CC-BY 4.0, which requires attribution, so they are rejected under the current rule, as in R2.
- **MetaHuman:** Epic's page (per search snippet) says MetaHuman is part of the UE licence, is free below $1 M revenue, can be used "with any engine", and falls under the UE EULA for 5.6+. CG Channel says MetaHumans are "non-engine products" with no 5% royalty in other engines. The licence page itself needed a login, so this is **UNVERIFIED**. Performance: 12 MetaHuman bots with groom hair on an iGPU is risky; use low LODs or no grooms (UNVERIFIED cost). Do not use real insignia (P3 rule).
- **UE royalty / EULA (UNVERIFIED, third-party only):** 5% above a product's first $1 M revenue (3.5% with Launch Everywhere). Seat-licence company threshold rose to $10 M in the 5.9 EULA. AI agents working for a seated user need no own seat.
- **CC0 sources:** Poly Haven, all assets CC0 including commercial use, confirmed on its licence and FAQ pages. Quaternius, Kenney and OpenGameArt CC0 items are already vetted in `docs/research/assets.md`. ambientCG licence was not verified in R5 (UNVERIFIED).
- **Our 12 weapons:** `vendor/models/*-v3.glb` (+ `*-v5` SMGs, `skins/*-v4.glb`) are CC0 Quaternius bases (`vendor/CREDITS.md`). Import them through UE's glTF/Interchange importer (UNVERIFIED for 5.9 specifics) or re-export FBX from `tools/blender/build_models.py`. Their PBR look is generated at **runtime** by `core/weaponPbr.js`, so it does not port: bake textures in Blender (new script) or rebuild it as UE materials. They are low-poly, so first-person realism needs a Blender detail or retopo pass, or Fab gun meshes.

## 5. What ports directly

| source | target | effort |
|---|---|---|
| `core/weapons.js:152-732` per-weapon numbers (`fireMode`, `rpm`, `pellets`, `spreadDeg`, `magazine`, `reloadMs`, `cycleMs`, `adsFov`, `accuracy{hip,ads,bloom,maxBloom,recover}`, `recoilPattern[]`, `kick`, `burst`, `spinUpMs`, `grips`, `reload.kind`) | Node script → `Data/weapons.json` → `UWeaponData` DataTable; golden test: values equal to the JS export | S |
| `core/weapons.js` `sound` synth recipes (click/crack/body/punch/tail/mech Hz, ms, gain) | MetaSounds graph per layer, same parameters (re-authored, not copied) | M |
| GDD §4 movement and stance, §5 HP / hit zones / falloff, §6 armour / heal / food / ammo, §7 loot tiers, §8 bot perception and FSM, §2.2 match phases, §15 acceptance tests | DataTables + C++ components; GDD acceptance tests → Automation / Functional tests | S (data), M–L (logic) |
| `core/target.js:59-64` hit-zone proportions, `core/scene.js:7` eye height 1.6 m | Capsule and physics asset sizes | S |
| P4 prototype `core/bots/*.js` (868 lines: arena, hinged doors, bot FSM, nav) | Reference design only; rewrite on Character Movement + Recast NavMesh + nav link / modifier doors | M |
| `vendor/models/parts.json` pivots, `modelYaw` axis table (`core/weapons.js:9-11`) | Import transform and socket offsets | S |
| `tools/blender/**` (Blender 5.3 build_models / build_skins / concept) | Kept as the DCC pipeline; add FBX/baked-texture export | S–M |
| `docs/game/art/**` P3 sheets and blockout | Reference for PCG / Python level build | S |

## Evidence

- UE 5.9 released 10 Dec 2026; Unreal MCP launches with the editor; Python API expanded; EULA changes → https://gamefromscratch.com/unreal-engine-5-9-released-eula-changes/ , https://www.3dart.it/en/unreal-engine-5-9-ai-agents-canvas-web-new-eula/ (third-party; Epic news page 403).
- Unreal MCP plugin, port 8000, flags, client config, Experimental → https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor (5.9 docs); `execute_python` toolset → https://dev.epicgames.com/documentation/unreal-engine/using-python-with-ai-agents-in-unreal-engine
- `-run=pythonscript -script=`, `-ExecutePythonScript=` → https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python
- `-ExecCmds="Automation RunTest …;Quit"`, `-ReportExportPath` → https://dev.epicgames.com/documentation/en-us/unreal-engine/run-automation-tests-in-unreal-engine
- `RunUAT.bat BuildCookRun -project= -clientconfig=`, `-run=cook` → https://dev.epicgames.com/documentation/en-us/unreal-engine/build-operations-cooking-packaging-deploying-and-running-projects-in-unreal-engine
- Recommended spec 32 GB / 8 GB VRAM; Lumen GPUs incl. "Intel Arc A-Series or newer"; Nanite SM6.6 atomics; VS 2026 → https://dev.epicgames.com/documentation/en-us/unreal-engine/hardware-and-software-specifications-for-unreal-engine (5.9)
- VS 2022 17.14+/2026 18.0+, MSVC, SDK, .NET 10, workloads → https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-visual-studio-development-environment-for-cplusplus-projects-in-unreal-engine (5.9)
- Lumen SW RT on any SM6 GPU → https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine
- B390 game numbers → https://www.notebookcheck.net/Intel-Arc-B390-12-Xe3-Panther-Lake-iGPU-Benchmarks-and-Specs.1169503.0.html , https://overclock3d.net/reviews/gpu_displays/hands-on-with-panther-lake-intel-b390-gaming-tested/
- Megascans free 5 Nov 2026 + AI rights → https://quixel.com/news/update-megascans-are-going-free-again ; Fab terms → https://www.fab.com/eula
- MetaHuman any engine / UE EULA 5.6+ → https://www.unrealengine.com/eula/mhc , https://www.cgchannel.com/2025/06/you-can-now-sell-metahumans-or-use-them-in-unity-or-godot/ (licence page https://www.metahuman.com/license needs login)
- Poly Haven CC0 → https://polyhaven.com/license
- Godot 4.8 stable branch, headless export → https://godotengine.org/releases/4.8/ , https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html ; Jolt default for new projects since 4.6 → https://docs.godotengine.org/en/4.6/tutorials/physics/using_jolt_physics.html
- Unity 6000.7 LTS, batchmode build args → https://docs.unity.com/en-us/engine/current/manual/building-and-publishing/build-command-line ; `-runTests` without `-quit` → https://docs.unity3d.com/Manual/EditorCommandLineArguments.html ; pricing $200 k / $2,310 → https://unity.com/products/pricing-updates
- LFS before first asset commit, `git lfs pull` symptom → https://uhiyama-lab.com/en/notes/ue/git-lfs-project-management/ , https://forums.unrealengine.com/t/windows-ue5-6-mac-via-git-github-content-browser-empty/2691772
- Repo facts: `core/weapons.js:152,736-764`, `core/bots/*.js` (868 lines), `core/bots/physics.js:3` (Rapier 0.21), `vendor/CREDITS.md`, `docs/game/GDD.md` §4–§8, §12–§15, `docs/game/art/README.md`, `docs/research/assets.md`.

## Unknowns

- Whether Arc B390 (iGPU) passes Nanite/Lumen checks and the real fps. **Verify first**: a UE 5.9 Third Person template plus one Megascans hedgerow, `stat unit` at 1080p, Lumen on and off.
- The exact 5.9 EULA text, royalty and seat terms (Epic pages 403), and the MetaHuman licence text (login wall).
- Whether Unreal MCP works in `-nullrhi` / headless mode; exact `Build.bat` and `BuildCookRun` Shipping flags; shared DDC environment variable; LFS across worktrees; GitHub LFS quota.
- UE install size and first shader-compile time on this PC.
- A Wikipedia snippet claims "Unreal Engine 6" was announced (May 2026, early access around late 2027). This is UNVERIFIED, and the UE5→6 migration cost is unknown.
- Unity Personal licence in batchmode; Godot test runner choice; ambientCG licence.
