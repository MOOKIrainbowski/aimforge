# P1 — Bot FPS Mode Concept (`docs/game/concept.md`)

Question (one line): Define the genre/target/core-fun keywords, 5 distinct loglines, 3 core-loop drafts (30 s / 5 min / session), 12-weapon mapping (`core/weapons.js`), and recommended concept pick for AimonSite's Bot FPS mode under the locked `PLAN.md` batch 6 §2 constraints.

---

## 1. Locked Constraints & Repo Baseline

Every concept option below operates strictly inside the constraints approved in `docs/PLAN.md` (batch 6 §2, H1 2026-12-11):

- **Engine & reuse**: `three.js` + `Rapier` (physics) + `recast-navigation-js` (navmesh), shipped in the browser (static site) and Electron `desktop/` shell. Reuses AimonSite's existing 12 weapons (`core/weapons.js`), runtime IK hands (`core/hands.js`), reload/inspect choreographies (`core/reloadAnim.js`), gunshot/foley audio (`core/audio/gunshot.js`), v4 skins (`core/skinFx.js`), sensitivity (`cm/360°`), and crosshair settings.
- **Single map (Motif A — Normandy bocage village, 1944)**: Fictional village name; inspired by Carentan/Saint-Lô terrain without real people, units, insignia, or gore. Key terrain features: sunken hedgerows/bushes (concealment + mid-range lane breaks), stone farmhouses with `F`-interactable doors and shutters/windows, airborne supply containers/crates, and a church tower vantage point.
- **Movement & interaction**:
  - `WASD`: standard movement with audible footsteps.
  - `Shift+WASD`: quiet walk (slower speed, no footsteps).
  - `Ctrl`: crouch (much slower movement, much higher firing accuracy).
  - `F`: interact (doors, windows/shutters, supply crates, pickups) with a small world-space `"F"` prompt over objects in range.
- **Health, feedback & items**:
  - Player `HP = 100`; at `HP <= 35`, movement slows slightly and a light red screen tint appears.
  - Soldier-themed HP bar in the bottom-left HUD.
  - Lootable items: ammo, several guns (from the 12-weapon roster), heal packs, food, and armour with varying durability and protection tiers.
- **Enemies**: Bots in three tiers — **Easy / Normal / Hard** (scaling reaction, aim, sound awareness, and cover/flank behaviour).

---

## 2. Keywords

- **Genre**: **Single-player Tactical Scavenger FPS** (browser-native, realistic-feel bot combat bridging precision aim training with cover, sound discipline, and resource scavenging).
- **Target Players**:
  1. **AimonSite aim-trainers**: Players who already practice Gridshot, Tracking, Switching, and Reaction drills (`core/i18n.js`) and want a realistic combat test where crosshair placement, recoil control, and ADS discipline matter under pressure.
  2. **Low-friction tactical FPS fans**: Solo players wanting tense, 4–5 minute realistic gunfights directly in a browser tab with zero install, zero matchmaking wait, and tunable Easy/Normal/Hard bot pressure.
  3. **Mechanics learners**: Players practicing sound-vs-speed movement (`WASD` vs `Shift+WASD`), crouch-peeking (`Ctrl`), room clearing (`F` doors/windows), and weapon-range adaptation.
- **Core Fun**:
  1. **Tactical Tempo & Accuracy Payoff**: Choosing when to sprint (`WASD`, loud footsteps), stalk silently (`Shift+WASD`), or anchor a sightline (`Ctrl` crouch + ADS) to turn `core/weapons.js` bloom and recoil curves into clean kills.
  2. **Bocage Sightline & Sound Mindgames**: Reading sunken hedgerows, peeking stone farmhouse shutters (`F`), listening for bot movement/gunfire, and springing ambushes or breaking line-of-sight when HP drops below 35.
  3. **Scavenge-to-Outgun Escalation**: Starting light and upgrading through farmhouses and airborne supply crates—trading up from starter sidearms or SMGs to rifles, shotguns, armour plates, and medical/food sustain across a compact battlefield.

---

## 3. Five Distinct Loglines

1. **Logline 1 — *Bocage Sweep* (Tactical Sector Skirmish)**
   > Drop into a contested Normandy hedgerow hamlet with only a starter sidearm, scavenge rifles, armour, and medical supplies from stone farmhouses and airborne crates, and eliminate every patrolling Easy, Normal, or Hard bot across tight rooms and mid-range hedgerow lanes before your 100 HP runs out.
   - *Distinct hook*: Full-map hunt-and-clear; every engagement forces smart movement, `F`-breaching, and weapon-tier progression.

2. **Logline 2 — *Drop Zone Exit* (Mini Extraction Raid)**
   > Slip past the outer hedgerows of an occupied bocage village with minimal gear, crack airborne supply crates and farmhouses for better weapons, food, and armour while gunfire draws hunting patrols, and fight your way alive to the church-yard extraction gate.
   - *Distinct hook*: Risk-reward extraction; players decide whether to push central high-tier loot or extract early with whatever gear they secured.

3. **Logline 3 — *Crossroads Siege* (Compound Defense & Airdrop Waves)**
   > Anchor a central Normandy stone farmhouse against escalating waves of Easy-to-Hard bots pushing through the surrounding hedgerows, dashing out between assaults to crack airborne supply crates with `F` for heavier guns (`Anvil` LMG, `Warden` DMR, `Breacher`), fresh armour, and heals.
   - *Distinct hook*: Defensive attrition; turns `F`-opened windows/doors into firing slits and rewards ammo conservation and long-reload timing.

4. **Logline 4 — *Silent Hedgerow* (Stealth-First Recon & Ambush)**
   > Infiltrate a quiet bocage village where sprinting footsteps and loud bursts pull converging bot squads, using `Shift`-walking through bushes, `F`-opened back doors, and `Ctrl`-crouched precision shots (`Revolver`, `Warden`, `Sniper`) to isolate sentries one by one.
   - *Distinct hook*: Acoustic stealth; treats sound radius as the primary threat vector and makes quiet movement + first-shot accuracy king.

5. **Logline 5 — *Armory Ladder* (Scavenger Escalation Gauntlet)**
   > Enter a contested Normandy sector with a basic pistol and climb a live gear ladder—unlocking or scavenging progressively heavier classes off cleared zones and supply crates—proving you can adapt to every recoil, bloom, and reload quirk across all 12 weapons under fire.
   - *Distinct hook*: Arsenal showcase; structures the match around forcing mastery of light, mid, and heavy weapons in one escalating run.

---

## 4. Three Core-Loop Drafts (30 s / 5 min / Session)

### Loop Draft A — Scavenger Skirmish (Sector Clear)
*Pairs with Logline 1 (primary) and Logline 4 (stealth playstyle).*

| Horizon | Loop Steps | Mechanics Engaged |
|---|---|---|
| **30-second micro-loop** | **Move & Listen** (`WASD` between hedgerows, or `Shift+WASD` near buildings) → **Breach / Loot** (`F` on farmhouse doors, shutters, or supply crates) → **Acquire & Anchor** (`Ctrl` crouch or peek cover, ADS to collapse weapon bloom) → **Engage & Relocate** (eliminate bot or displace before nearby bots triangulate gunfire). | Footstep audio vs quiet walk, `Ctrl` accuracy bonus, `core/weapons.js` bloom/ADS/recoil, `F` interaction, cover peeking. |
| **5-minute meso-loop** | **0:00–1:00 Drop & Gear**: Spawn on village outskirts with a starter handgun (`Pistol`/`Viper`) and light meds; loot nearest barn/hedgerow crate for a primary (`SMG`/`Carbine`/`Shotgun`) + Tier-1 armour. **1:00–3:30 Village Sweep**: Clear 2–3 bocage sectors (orchard bushes, stone farmhouses, crossroads); contest an airborne supply crate for `Rifle`/`Warden`/`Anvil`/`Sniper` and heavier armour; manage `HP <= 35` slowdown by eating food / using heal packs behind cover. **3:30–5:00 Climax**: Clear remaining entrenched bots holding the church square/tower for match victory. | Multi-range weapon swapping, armour durability attrition, heal/food pacing, Easy/Normal/Hard bot flanking & sightlines. |
| **Session macro-loop** | Play 3–6 five-minute sweeps in a 20-minute session: warm up on **Easy** to learn farmhouse layouts and crate spawns, step up to **Normal** and **Hard** (tighter bot reaction, active sound investigation, cover usage), compare per-run accuracy / headshots / TTK / HP remaining in local stats, and carry preferred gun feel back into AimonSite's aim drills. | Difficulty progression, 12-gun mastery, AimonSite stats/coach continuity. |

---

### Loop Draft B — Mini Extraction Raid (Loot-Fight-Extract)
*Pairs with Logline 2.*

| Horizon | Loop Steps | Mechanics Engaged |
|---|---|---|
| **30-second micro-loop** | **Recon** (crouch in bushes, scan farmhouse windows) → **Quiet Entry** (`Shift+WASD` + `F` door) → **Loot Trade-off** (pick up ammo, food, armour durability upgrade, or swap guns) → **Break Contact or Ambush** (decide whether firing is worth alerting patrols down the lane). | Sound discipline (`Shift`), inventory value judgement, fast TTK vs evasion. |
| **5-minute meso-loop** | **0:00–1:30 Perimeter Infil**: Enter with starter pistol + minimal ammo; avoid early crossfire while grabbing first house armour/SMG. **1:30–3:30 Airborne Crate Gamble**: Push toward central smoke/drop crates for high-tier weapons (`Warden`, `Rifle`, `Anvil`) and heavy armour, fighting off alerted patrol bots. **3:30–5:00 Extraction Hold**: Reach the church-yard gate, trigger extraction (alerting nearby bots), and survive the final push without dropping to 0 HP. | Risk/reward routing, stealth vs loud gunfights, `HP <= 35` escape tension. |
| **Session macro-loop** | Replay to beat personal extraction time and survival grade on Normal/Hard; experiment with greedy central-crate runs vs stealthy perimeter clears; collect higher-tier weapon finishes/loadout confidence. | Route optimization, mastery via efficiency & survival streaks. |

---

### Loop Draft C — Crossroads Siege (Compound Defense & Waves)
*Pairs with Logline 3 (and Logline 5 escalation).*

| Horizon | Loop Steps | Mechanics Engaged |
|---|---|---|
| **30-second micro-loop** | **Peek & Hold** (`F`-open shutter or hedgerow wall, `Ctrl` crouch) → **Suppress & Drop** (burn down advancing bots before they breach the doorway) → **Cover Reload / Patch** (duck during long reloads like `Anvil`'s 5.2 s or `Shotgun`'s 3.0 s; pop food/heal pack) → **Rotate Window** (counter flanking angle). | Angle holding, reload-time risk management, sustained recoil control, indoor CQC vs lane defense. |
| **5-minute meso-loop** | **Wave 1 (0:00–1:00)**: Hold farmhouse with starter pistol/SMG against Easy scouts. **Breather 1 (1:00–1:30)**: Sprint outside to `F`-open an airborne crate for mid-tier rifles/shotguns + armour. **Wave 2–3 (1:30–3:45)**: Normal/Hard bots use bushes and breach doors with `F`; rotate between floor windows and yard walls. **Final Wave (3:45–5:00)**: Heavy mixed squad push—burn `Anvil` belt or `Breacher` ambush to survive until clear. | Paced action/breather cadence, crate sprint risk, multi-weapon defense roles. |
| **Session macro-loop** | Chase higher difficulty clears (Easy → Normal → Hard) and try defensive weapon pairings (e.g., `Sniper` + `Hornet` vs `Anvil` + `Breacher`), tracking accuracy and headshot share under sustained wave pressure. | Loadout experimentation, endurance high-score loop. |

---

## 5. How the Existing 12 Weapons (`core/weapons.js`) Fit the Concept

All numbers below come directly from `core/weapons.js` and `core/i18n.js`:

| ID (`i18n` Name) | Class / Fire Mode | Key Stats (`core/weapons.js`) | Normandy Bocage Role | Loot / Spawn Tier |
|---|---|---|---|---|
| `pistol` (Pistol) | `pistol` / `semi` | 420 rpm, mag 12, reload 1600 ms, hip 0.45° / ADS 0.1° | Reliable starter sidearm; crisp early-house clearing and stealth finishing shots. | **Starter / Common** |
| `pistol2` (Viper) | `pistol` / `burst` (3×60 ms) | 240 rpm, mag 18, reload 1700 ms, hip 0.42° / ADS 0.06° | High-burst close-to-mid backup; punishes peeking bots in one trigger pull. | **Starter Alt / House** |
| `revolver` (Revolver) | `pistol` / `semi` | 190 rpm, mag 6, reload 2600 ms, hip 0.28° / ADS 0.0° | Pocket marksman sidearm; pinpoint crouch/ADS headshots when primary ammo is low. | **House / Specialist** |
| `smg` (SMG) | `smg` / `auto` | 950 rpm, mag 32, reload 1750 ms, hip 0.34° / ADS 0.28°, maxBloom 3.3° | Forgiving mobile bush/room sweeper; excels while strafing between hedgerows. | **House Common** |
| `smg2` (Hornet) | `smg` / `auto` | 1100 rpm, mag 25, reload 1500 ms, hip 0.36° / ADS 0.26°, maxBloom 3.8° | Fastest TTK & fastest reload in the game; dominates CQC farmhouse hallways before bloom spikes. | **House Uncommon** |
| `shotgun` (Shotgun) | `shotgun` / `pump` | 90 rpm, 9 pellets (spread 2.6°), mag 6, cycle 720 ms, reload 3000 ms | Controlled doorway & bush-ambush anchor; rewards cover-peek rhythm between pump cycles. | **House Common** |
| `breacher` (Breacher) | `shotgun` / `pump` (`breakOpen`) | 150 rpm, 12 pellets (spread 4.4°), mag 2, cycle 420 ms, reload 2100 ms | Violent `F`-door breach tool; deletes a bot inside a stone room in two rapid blasts, then demands hard cover to reload. | **House / Crate** |
| `carbine` (Carbine) | `rifle` / `auto` | 780 rpm, mag 25, reload 1950 ms, adsFov 32°, hip 0.44° / ADS 0.09° | Agile all-rounder for village streets and short hedgerow lanes; bridges SMG speed and rifle reach. | **House / Crate** |
| `rifle` (Rifle) | `rifle` / `auto` | 640 rpm, mag 30, reload 2100 ms, adsFov 30°, hip 0.5° / ADS 0.06° | Core workhorse across Normandy mid-range engagements; learnable 30-round pattern rewards controlled bursts. | **Crate / Priority House** |
| `rifle2` (Warden) | `rifle` / `semi` | 300 rpm, mag 15, reload 2300 ms, adsFov 26°, hip 0.65° / ADS 0.0° | Precision DMR for church-square and hedgerow-lane duels; `Ctrl` crouch + measured taps shred bots through windows. | **Airborne Crate** |
| `lmg` (Anvil) | `lmg` / `auto` (`spinUpMs` 900) | 750 rpm, mag 100, reload 5200 ms, adsFov 34°, maxBloom 1.6° | Heavy lane-locking powerhouse; gentle recoil and 100-round belt suppress groups, balanced by slow spin-up and 5.2 s reload vulnerability. | **Airborne Crate** |
| `sniper` (Sniper) | `sniper` / `bolt` | 60 rpm, mag 5, cycle 1200 ms, reload 2900 ms, adsFov 12°, hip 6.0° / ADS 0.0° | Church-tower & long-lane overwatch; nearly useless unscoped (6° hip), lethal single-shot payoff when crouched and scoped. | **Airborne Crate** |

---

## 6. Recommended Pick & Reasons

**Recommendation: Adopt Logline 1 (*Bocage Sweep*) + Core-Loop Draft A (Scavenger Skirmish).**

Why this combination is the strongest fit for AimonSite (`docs/PLAN.md` batch 6 §2) and sets up **P2 (GDD)** and **P4 (Prototype)** cleanly:

1. **Exercises every human constraint organically**:
   - *Draft C (Crossroads Siege)* traps the player inside one building, underusing `Shift+WASD` stealth flanking and reducing hedgerows/bushes to background scenery.
   - *Draft B (Extraction)* can incentivize running past bots without fighting, which works against an aim-trainer audience launching the mode for crisp gunfights.
   - *Draft A (Scavenger Skirmish)* requires traversing the **whole Normandy bocage village**—stalking hedgerows with `Shift+WASD`, breaching farmhouses with `F`, crouching (`Ctrl`) for zero-bloom picks, looting crates for armour/heals/food, and fighting Easy/Normal/Hard bots on every terrain layer.
2. **Maximizes all 12 weapons without forced rules**:
   - Starting light (`Pistol`/`Viper`) and scavenging upward creates natural arcs where `SMG`/`Hornet`/`Breacher` win early farmhouse rooms, `Carbine`/`Rifle` carry mid-game street fights, and `Warden`/`Anvil`/`Sniper` from airborne crates decide long hedgerow and church-tower sightlines.
3. **Matches AimonSite's aim-trainer DNA**:
   - Clearing a fixed hostile squad gives an unambiguous win state and clean post-match telemetry (accuracy, headshot ratio, average TTK, damage taken, shots fired per gun) that plugs directly into AimonSite's existing summary/coach ethos.
4. **Lowest-risk P4 prototype ramp**:
   - The P4 greybox (`app/bots/`: movement keys, `F` interact, HP, 1 bot) is already the smallest vertical slice of **Draft A**. Scaling from 1 bot → 3 bots → a full 8–12 bot bocage sweep requires no extra escape-gate or wave-director UI for MVP, while leaving Draft B (Extraction) and Draft C (Siege) viable as future sub-modes on the same map.
