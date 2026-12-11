# P2 — Bot FPS Game Design Document (GDD): *Bocage Sweep* (`docs/game/GDD.md`)

Question (one line): Specify the complete playable, technical, and production design for AimonSite's Bot FPS mode (*Bocage Sweep* / Loop A) under `docs/PLAN.md` batch 6 §2 constraints, ready for P3 concept art, P4 greybox prototype, and M1–M5 milestone development.

Status: **DRAFT** (Pre-production step 2; builds on [`docs/game/concept.md`](concept.md) and [`docs/PLAN.md`](../PLAN.md) batch 6 §2, approved at H1 2026-12-11).

---

## 1. Design Pillars

1. **Aim-Trainer Ballistic Honesty**: Every weapon keeps its exact `core/weapons.js` identity—bloom, recovery, recoil pattern, ADS FOV, reload timing, and real-scale proportions (T30). First-shot ADS accuracy rewards crosshair discipline; movement and sustained spray carry measurable error.
2. **Sound & Stance Discipline**: Speed (`WASD`), stealth (`Shift+WASD`), and precision (`Ctrl` crouch) form a constant tactical triangle. Noise travels farther than sightlines in dense Normandy hedgerows, turning footsteps and `F`-interactions into real decisions.
3. **Scavenge-to-Outgun Escalation**: Players drop light (starter sidearm, no armour) and upgrade across farmhouses and airborne supply crates—trading up through 12 weapons, 3 armour tiers, heals, food, and caliber-matched ammo over a 4–5 minute sweep.
4. **Browser-First Tactical Realism**: Realistic 1944 Normandy bocage proportions, PBR surfaces, and credible Easy/Normal/Hard bot tactics running at 60 fps in a static browser tab (`web` preset) and enhanced Electron shell (`desktop` preset) with zero backend or install friction.

---

## 2. Core Loop (*Bocage Sweep* — Loop A)

### 2.1 Micro-Loop (15–30 seconds)
1. **Move & Listen**: Traverse sunken lanes (`WASD`, 5.0 m/s, audible) or stalk hedgerows and rear farmhouse doors (`Shift+WASD`, 2.6 m/s, 0 m footstep radius).
2. **Breach / Scavenge (`F`)**: Approach a door, wooden shutter, supply crate, or loose pickup within 2.2 m; read the world-space **`F`** prompt; press `F` to open, breach, or loot.
3. **Anchor & Engage**: Crouch (`Ctrl`) behind stone walls or hedgerow banks (`0.55×` hip spread, `0.65×` ADS/bloom penalty) and aim down sights (`RMB`) to engage spotted bots.
4. **Patch & Relocate**: Duck behind cover to reload (`1.5–5.2 s` per weapon), pop food/heal packs if HP dropped (especially at `HP <= 35`), and rotate before nearby bots triangulate gunfire.

### 2.2 Meso-Loop (3.5–5.0 minute match)
| Phase | Time Window | Player State & Objective | Map Pressure |
|---|---|---|---|
| **1. Drop & Gear** | `0:00 – 1:00` | Spawn on village perimeter with starter `pistol` (or `pistol2` Viper) + 1 Bandage + 24 spare rounds. Loot nearest barn/crate for a primary (`smg`, `smg2`, `shotgun`, `carbine`) and Tier-1 armour. | 2–3 outer patrol bots (nearest ≥ 32 m from spawn). |
| **2. Bocage Sweep** | `1:00 – 3:30` | Clear 3 farmhouse compounds and hedgerow lanes; contest 2 airborne supply crates (smoke plumes visible) for `rifle`, `rifle2` (Warden), `lmg` (Anvil), `sniper`, and Tier-2/3 armour. Manage `HP <= 35` slowdown via heals/food. | Alerted mid-map bots investigate gunfire, open `F`-doors, and flank through bushes. |
| **3. Church Square Climax** | `3:30 – 5:00` | Eliminate final entrenched bots holding the central Church Square & Bell Tower overwatch. Match ends immediately when `botsRemaining === 0` (Victory) or `HP === 0` (Defeat). | Remaining bots hold high-value sightlines or push last-known gunfire position. |

*Bot counts per difficulty*: **Easy = 6 bots**, **Normal = 9 bots**, **Hard = 12 bots**. Soft match timer target: 5:00 (no hard fail timeout—player wins on full clear; match duration is recorded for speed/efficiency scoring).

### 2.3 Macro-Loop (20-minute session)
- Run 3–6 sweeps across **Easy → Normal → Hard**; compare per-run **clear time, accuracy %, headshot %, damage taken, heals used, and weapon breakdown** stored locally in `core/stats.js` (`localStorage`).
- Carry tuned `cm/360°` sensitivity (`core/sensitivity.js`) and custom crosshair (`core/crosshairConfig.js`) seamlessly between Gridshot/Tracking/Switching/Reaction drills and *Bocage Sweep*.

---

## 3. Controls & Input Specification

All controls use `core/controls.js` (`PointerLockCameraControls`, raw `pointerrawupdate` / `mousemove` flushed per frame) plus a new keyboard/action router (`core/bots/input.js`).

| Input | Action | Exact Behaviour & Rules |
|---|---|---|
| **`W` `A` `S` `D`** | Standard movement | Moves horizontally along camera yaw; emits audible footsteps (`14 m` alert radius on stone/wood, `10 m` on dirt/grass). |
| **`Shift` + `WASD`** | Quiet walk | Slower speed (`2.6 m/s`); **zero footstep audio** (`0 m` bot hearing radius, no player step foley). Overrides standard walk while held. |
| **`Ctrl`** (Hold; toggle option in Settings) | Crouch | Lowers eye height (`1.60 m → 1.05 m`), halves movement speed (`2.1 m/s`), **sharply tightens firing accuracy** (`0.55×` hip error, `0.60×` bloom per shot, `1.35×` faster bloom recovery). If both `Shift` and `Ctrl` are held, `Ctrl` speed/stance wins and footsteps stay silent. |
| **`F`** | Interact | Tap `F` while looking at an object within `2.2 m` (and ≤ `25°` from crosshair, or within `1.2 m` body proximity) to open/close doors, open/close shutters, open supply crates, or pick up weapons/ammo/armour/heals/food. Driven by a small world-space **`F`** prompt over the target object. *(Note: inspect was moved off `F` to `V` in T20, so `F` has zero conflict.)* |
| **`LMB`** | Fire | Fires active weapon via `WeaponRuntime` (`core/weaponRuntime.js`). Cancels inspect/heal/eat channel immediately. |
| **`RMB`** (Hold) | Aim Down Sights (ADS) | Smoothly blends (`0.13 s` viewmodel / `0.15 s` camera FOV) to `weapon.adsFov`, scales sensitivity by `adsFov / worldFov` (`core/main.js:732`), and tightens accuracy toward `adsDeg`. |
| **`R`** | Reload | Triggers `WeaponRuntime.startReload(now)` using `core/reloadAnim.js` choreography; consumes reserve ammo of matching caliber. |
| **`V`** | Weapon Inspect | Plays per-class inspect (`core/viewmodel.js`, T20); cancels in `<= 0.15 s` on fire, ADS, reload, switch, or interact. |
| **`1` / `2` / `MouseWheel`** | Swap Primary / Sidearm | Slot 1 = Primary rifle/SMG/shotgun/LMG/sniper; Slot 2 = Sidearm (`pistol`, `pistol2`, `revolver`). Equip transition `0.35 s` (`EQUIP_SEC`). |
| **`3` / `4`** | Quick-use Heal / Food | `3` triggers best available Heal Pack (or Bandage); `4` triggers Food item. Interrupted by firing or weapon swap. |
| **`G`** | Drop / Swap Info | Optional: swap held slot directly with ground weapon via `F` (no extra drop key required; `F` on a world weapon swaps into the matching Primary/Sidearm slot and drops the old gun with its remaining mag). |
| **`Esc`** | Pause / Release Pointer | Unlocks pointer, pauses simulation clocks via `shiftClock()` (`core/weaponRuntime.js:148`), shows Pause overlay. |

*Note on `B`*: In range drills `B` opens the free Weapon Picker. In *Bocage Sweep*, weapons are scavenged in-world—`B` is disabled mid-match (shows brief toast `"Find weapons in farmhouses and crates"`) and remains available on the Home loadout screen to choose the starting skin/preview.

---

## 4. Movement Speeds & Stance Modifiers

Player physics capsule (Rapier): radius `0.35 m`, standing height `1.75 m` (eye `1.60 m`, matching `EYE_HEIGHT_CONST = 1.6` in `core/scene.js:7`), crouched height `1.15 m` (eye `1.05 m`). Max step-up height `0.35 m`; max walkable slope `45°`. No jumping in P4/M1 (vault/step-up handles low curbs/sills; jump `3.8 m/s` vertical impulse optional in M3 if needed for low hedgerow gaps—default disabled so bots/players share clean 2D-layered navmesh stairs/ramps).

| State | Base Speed | With `HP <= 35` (`0.85×`) | Eye Height | Step Interval | Footstep Noise Radius | Hip Accuracy Mult | Bloom Gain Mult |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Standing (`WASD`)** | `5.0 m/s` | `4.25 m/s` | `1.60 m` | `380 ms` | `12 m` (grass/dirt) / `15 m` (stone/wood) | `1.25×` (moving) / `1.00×` (still) | `1.15×` (moving) / `1.00×` (still) |
| **Quiet Walk (`Shift+WASD`)** | `2.6 m/s` | `2.21 m/s` | `1.56 m` | — (silent) | `0 m` (silent) | `1.00×` | `1.00×` |
| **Crouch (`Ctrl`, moving)** | `2.1 m/s` | `1.79 m` | `1.05 m` | `560 ms` (or `0 m` if `Shift` held) | `4 m` (`0 m` with `Shift`) | `0.65×` | `0.75×` |
| **Crouch (`Ctrl`, still)** | `0.0 m/s` | `0.0 m/s` | `1.05 m` | — | `0 m` | `0.55×` | `0.60×` |
| **ADS Modifier (`RMB` held)** | `× 0.72` | stacks (`0.85 × 0.72 = 0.61×`) | per stance | scaled `+25%` interval | `-3 m` (min `0 m`) | uses `adsDeg` blend | per stance |
| **Heavy Gun Penalty (`lmg`, `sniper`)** | `× 0.90` | stacks | per stance | — | — | per stance | per stance |

*Acceleration & Stop*: Ground acceleration `38 m/s²`, ground deceleration/stop friction `42 m/s²` (snappy stop within `~0.12 s` for crisp counter-strafing).

---

## 5. Health, Hit Zones, Damage & Low-HP Rules

### 5.1 Player & Bot Health Rules
- **Base Max HP**: `100` (`HP` stored as float, displayed rounded up `Math.ceil(hp)` on HUD; `0` = dead).
- **Low-HP Threshold (`HP <= 35`)**:
  - **Movement penalty**: Multiplier `0.85×` applied to all ground speeds (e.g., `5.0 → 4.25 m/s`, `2.6 → 2.21 m/s`, `2.1 → 1.79 m/s`).
  - **Visual cue**: Persistent light red screen tint overlay (`radial-gradient` vignette from `rgba(185, 28, 28, 0.08)` center to `rgba(185, 28, 28, 0.28)` screen edge, subtle `1.1 Hz` pulse `±0.04` alpha) + bottom-left HP bar shifts to critical crimson state (`#ef4444`) with `"LOW HP"` indicator.
  - **Audio cue**: Low-pass filter sweep (`18 kHz → 4.5 kHz` for `0.6 s` on crossing `<= 35`, settling to subtle `12 kHz` warmth) + soft `68 BPM` muted heartbeat thump below `HP <= 25`.
  - **Recovery clear**: Crossing back above `HP > 35` via heals or food immediately removes the movement penalty and fades the red tint out over `0.35 s`.

### 5.2 Hit Zones & Multipliers
Matches `TargetPart` in `core/target.js:49-53` (`head`, `torso`, `legs`):

| Hit Zone | Proportions (`core/target.js:59-64`, `h = 1.68 m`) | Damage Multiplier | Armour Interaction |
|---|---|---:|---|
| **Head** | Sphere `r = 0.126 m` at `y = 1.57 m` | `2.0×` (all guns except shotguns `1.5×` per pellet) | Bypassed by unhelmeted bots & Tier-1 Vest; Tier-2/3 helmet reduces head multiplier (`2.0× → 1.6×` / `1.4×` if helmeted, or `0%` reduction for Tier-1/2 vest—see §6.1). |
| **Torso (incl. Arms)** | Box `0.47 × 0.50 × 0.25 m` centered at `y = 1.21 m` | `1.0×` | Absorbed by equipped Armour per Tier protection %. |
| **Legs** | Boxes `0.14 × 0.89 × 0.24 m` | `0.75×` | Never absorbed by armour (full flesh damage). |

*Range Damage Falloff*:
- **Pistols / SMGs / Shotguns**: `100%` up to `18 m`, linear drop to `65%` at `40 m` (shotguns drop to `45%` at `30 m`).
- **Carbines / Assault Rifles**: `100%` up to `35 m`, linear drop to `75%` at `75 m`.
- **DMR (`rifle2`) / LMG (`lmg`) / Sniper (`sniper`)**: `100%` up to `60 m`, linear drop to `85%` at `120 m`.

---

## 6. Items: Armour, Heal Packs, Food & Ammo Tables

All loot items are physical 3D pickups (`F` to collect within `2.2 m`; auto-pickup disabled except walking directly over loose matching ammo `< 0.8 m` if desired—default **`F` to pick up everything** so the `"F"` prompt requirement is consistent and deliberate).

### 6.1 Armour Table
Armour mitigates **Torso** damage (and **Head** damage for Tier 3 Assault Helmet+Rig). When a hit lands, `absorbed = rawDmg * protectionPct`; `durability -= absorbed`; `hpDmg = rawDmg - absorbed`. If `durability` hits `0`, armour breaks with an audible ceramic/kevlar crack and remaining overflow hits HP. Picking up higher-tier or higher-durability armour replaces the current vest.

| Item ID | Name | Tier | Max Durability | Torso Protection | Head Protection | Move Penalty | Spawn Sources |
|---|---|---:|---:|---:|---:|---:|---|
| `armour_t1` | **Light Flak Vest** | 1 | `50` | `30%` | `0%` | `0%` | Farmhouses (tables, closets), Barn |
| `armour_t2` | **Tactical Plate Carrier** | 2 | `85` | `45%` | `0%` | `-2%` (`0.98×`) | Priority Farmhouse, Airborne Crate |
| `armour_t3` | **Heavy Rig + Steel Helm** | 3 | `120` | `60%` | `25%` | `-5%` (`0.95×`) | Airborne Crate (Church / Orchard), Hard Bot drops (50% chance at ≤ 40 dur) |

### 6.2 Heal Packs Table
Player carries up to **3 Bandages** and **2 Medkits** (or unified quick-heal slot `3` prioritizing Medkit when `HP <= 50`, Bandage otherwise). Movement during healing is capped at `2.1 m/s` (crouch/walk speed); firing (`LMB`), swapping weapons, or taking > `15` single-hit damage cancels an active heal without consuming it.

| Item ID | Name | HP Restored | Use Time | Max Stack | Special Rule | Spawn Sources |
|---|---|---:|---:|---:|---|---|
| `heal_bandage` | **Field Bandage** | `+25 HP` | `2.0 s` | `3` | Instant `+25` on completion (clamped to `100`). Ideal for escaping `HP <= 35` quickly. | Starter (`×1`), Farmhouses, Bot drops |
| `heal_medkit` | **Combat Medkit** | `+65 HP` | `4.0 s` | `2` | Restores `+65 HP` on completion; clears low-HP tint if `> 35`. | Farmhouses (2nd floor), Airborne Crates |
| `heal_syringe` | **Adrenaline Shot** | `+15 HP` + HoT | `1.2 s` | `1` | `+15 HP` instant + `+25 HP` over `5.0 s` (`5 HP/s`); grants `1.05×` speed for `5 s` even if `HP <= 35` during sprint. | Airborne Crates only (rare) |

### 6.3 Food Table
Food provides lighter, faster sustain or passive regeneration without occupying the high-priority Medkit slot (quick-slot `4`, max stack `3` total food items). Using food takes `1.4–2.2 s` (capped at `2.6 m/s` walk speed).

| Item ID | Name | Instant HP | HoT Regen | Duration | Max Stack | Spawn Sources |
|---|---|---:|---:|---:|---:|---|
| `food_ration` | **Biscuit Ration** | `+10 HP` | `+15 HP` (`1.5 HP/s`) | `10 s` | `3` | Farmhouse kitchens, Barn shelves |
| `food_canned` | **Canned Stew** | `+20 HP` | `+20 HP` (`2.0 HP/s`) | `10 s` | `2` | Farmhouse tables, Supply Crates |
| `food_canteen` | **Field Canteen** | `+5 HP` | `+15 HP` (`3.0 HP/s`) + clears `HP <= 35` sway penalty | `5 s` | `2` | Starter crate / Farmhouses |

### 6.4 Ammo Table
5 clean caliber families map cleanly across all 12 weapons in `core/weapons.js`, avoiding 12 separate ammo pickups while keeping scavenging meaningful.

| Caliber ID | Label | Weapons Fed | Pickup Box Amount | Max Reserve Cap | Spawn Weight |
|---|---|---|---:|---:|---|
| `ammo_9mm` | **9mm / .38** | `pistol`, `pistol2`, `revolver`, `smg`, `smg2` | `+30` | `150` | High (Starter, Houses, Common Bot drop) |
| `ammo_12g` | **12-Gauge Buckshot** | `shotgun`, `breacher` | `+12` | `48` | Medium (Barn, Houses, Shotgun Bot drop) |
| `ammo_556` | **5.56 / 7.62 Carbine** | `carbine`, `rifle` | `+30` | `150` | Medium (Houses, Crates, Rifle Bot drop) |
| `ammo_762h` | **7.62 Heavy** | `rifle2` (Warden), `lmg` (Anvil) | `+40` | `200` | Low-Medium (Airborne Crates, Priority House) |
| `ammo_300` | **.300 Magnum** | `sniper` | `+10` | `30` | Low (Airborne Crates, Church Tower) |

---

## 7. 12-Weapon Roster & Loot Tiers

Base mechanical stats (`fireMode`, `rpm`, `pellets`, `spreadDeg`, `magazine`, `reloadMs`, `cycleMs`, `adsFov`, `accuracy`) are imported **unchanged** from `core/weapons.js:152-732`. The columns **Dmg/Shot**, **Head/Torso STK (100 HP)**, **Ammo**, and **Loot Tier** are added via a new FPS combat overlay map `core/bots/weaponStats.js` so aim-trainer drills remain untouched.

| ID (`i18n` Name) | Class / Mode | RPM / Mag / Reload (`core/weapons.js`) | Hip / ADS / MaxBloom (`core/weapons.js`) | Dmg (Torso) | Head Dmg | STK (Head / Torso @ 100 HP) | Ammo | Loot Tier & Spawn |
|---|---|---|---:|---:|---:|---|---|---|
| `pistol` (Pistol) | `pistol` / `semi` | 420 rpm · 12 · 1600 ms | 0.45° / 0.10° / 2.0° | `24` | `48` | 3 / 5 | `9mm` | **Tier 0 — Starter** (equipped on drop) |
| `pistol2` (Viper) | `pistol` / `burst` (3×60 ms) | 240 rpm · 18 · 1700 ms | 0.42° / 0.06° / 1.8° | `18 × 3` | `36 × 3` | 1 burst / 2 bursts | `9mm` | **Tier 0/1 — Starter Alt / House** |
| `revolver` (Revolver) | `pistol` / `semi` | 190 rpm · 6 · 2600 ms | 0.28° / 0.00° / 1.3° | `48` | `96` | 1–2 / 3 | `9mm` | **Tier 1 — House / Specialist Sidearm** |
| `smg` (SMG) | `smg` / `auto` | 950 rpm · 32 · 1750 ms | 0.34° / 0.28° / 3.3° | `17` | `34` | 3 / 6 | `9mm` | **Tier 1 — House Common / Patrol Drop** |
| `smg2` (Hornet) | `smg` / `auto` | 1100 rpm · 25 · 1500 ms | 0.36° / 0.26° / 3.8° | `15` | `30` | 4 / 7 | `9mm` | **Tier 1/2 — House Uncommon** |
| `shotgun` (Shotgun) | `shotgun` / `pump` (720 ms) | 90 rpm · 6 · 3000 ms (9 pellets, 2.6°) | 0.90° / 0.45° / 1.8° | `13 × 9` (`117`) | `19.5 × 9` | 1 / 1–2 (< 10 m) | `12g` | **Tier 1 — Barn / Farmhouse Common** |
| `breacher` (Breacher) | `shotgun` / `pump` (420 ms) | 150 rpm · 2 · 2100 ms (12 pellets, 4.4°) | 1.40° / 0.90° / 2.2° | `12 × 12` (`144`) | `18 × 12` | 1 / 1 (< 7 m) | `12g` | **Tier 2 — Priority House / Crate** |
| `carbine` (Carbine) | `rifle` / `auto` | 780 rpm · 25 · 1950 ms | 0.44° / 0.09° / 2.4° | `24` | `48` | 3 / 5 | `556` | **Tier 2 — Farmhouse / Crate** |
| `rifle` (Rifle) | `rifle` / `auto` | 640 rpm · 30 · 2100 ms | 0.50° / 0.06° / 2.1° | `28` | `56` | 2 / 4 | `556` | **Tier 2 — Priority House / Crate** |
| `rifle2` (Warden) | `rifle` / `semi` | 300 rpm · 15 · 2300 ms | 0.65° / 0.00° / 2.4° | `46` | `92` | 2 / 3 | `762h` | **Tier 3 — Airborne Crate / Church** |
| `lmg` (Anvil) | `lmg` / `auto` (900 ms spin) | 750 rpm · 100 · 5200 ms | 0.55° / 0.12° / 1.6° | `26` | `52` | 2 / 4 | `762h` | **Tier 3 — Airborne Crate Only** |
| `sniper` (Sniper) | `sniper` / `bolt` (1200 ms) | 60 rpm · 5 · 2900 ms | 6.00° / 0.00° / 3.0° | `85` | `170` | 1 / 2 | `300` | **Tier 3 — Airborne Crate / Tower** |

---

## 8. Bot AI Per Tier (Easy / Normal / Hard)

Bots are humanoid meshes (`1.68 m` tall, same `HEAD`/`TORSO`/`LEGS` collider proportions as `core/target.js:59-64`, dressed in olive/field-grey Normandy kit—no real insignias) driven by a Rapier capsule controller (`r = 0.35 m`, `h = 1.75 m`) and `recast-navigation-js` Crowd/NavMeshAgent pathfinding.

### 8.1 Perception, Reaction & Aim Parameters

| Parameter | Easy ("Conscript") | Normal ("Rifleman") | Hard ("Veteran") |
|---|---:|---:|---:|
| **Sight FOV (horizontal)** | `90°` | `115°` | `135°` |
| **Max Sight Range (clear LOS)** | `38 m` | `55 m` | `75 m` |
| **Sight Acquisition Time (spot → lock)** | `650 ms` | `380 ms` | `210 ms` |
| **Bush Concealment Multiplier** | `0.40×` sight range (`15 m`) | `0.55×` (`30 m`) | `0.70×` (`52 m`) unless player fires |
| **Hearing: `WASD` Footsteps** | `8 m` | `13 m` | `16 m` |
| **Hearing: `Shift+WASD` Quiet Walk** | `0 m` (deaf) | `0 m` (deaf) | `0 m` (deaf) |
| **Hearing: `F` Door / Crate** | `6 m` | `11 m` | `15 m` |
| **Hearing: Player Gunfire** | `28 m` | `48 m` | `70 m` |
| **Reaction Time (first shot after lock)** | `750 – 1050 ms` | `380 – 560 ms` | `190 – 310 ms` |
| **Base Aim Error (`1σ` angular cone)** | `4.8°` | `2.6°` | `1.3°` |
| **Moving-Target Lead / Tracking** | None (aims at `t - 150 ms` pos) | Partial (`50%` velocity lead) | Full (`85%` velocity lead) |
| **Headshot Aim Bias** | `5%` | `14%` | `26%` |
| **Burst Length / Cadence** | `2–3` rounds, `900 ms` pause | `3–5` rounds, `550 ms` pause | `4–7` rounds (or semi taps), `320 ms` pause |
| **Bot Weapon Pool** | `pistol`, `smg`, `shotgun` | `smg`, `carbine`, `shotgun`, `rifle` | `rifle`, `smg2`, `carbine`, `rifle2`, `breacher` (1 sniper in Tower) |
| **Bot HP / Armour** | `85 HP` / `0` | `100 HP` / `Tier 1 (30 dur)` | `100 HP` / `Tier 2 (50 dur)` |

### 8.2 Tactical FSM & NavMesh Behaviours
Each bot runs a 6-state Finite State Machine updated at `10 Hz` (movement/steering interpolated every frame):
1. **`PATROL`**: Walks waypoint loops along hedgerows and village lanes (`2.4 m/s`); pauses `2–4 s` at corners to scan.
2. **`INVESTIGATE`**: Triggered by hearing `WASD` footsteps, `F`-door/crate sounds, or distant gunfire. Moves to last heard coordinate (`3.4 m/s`); **Easy** walks straight in; **Normal/Hard** pause at hedgerow corners (`1.2 s`) before peeking.
3. **`ENGAGE`**: Line-of-sight confirmed. Fires bursts using aim error table above.
   - **Easy**: Stands still or slow-strafes (`1.2 m/s`) in place; does not crouch.
   - **Normal**: Strafes (`2.4 m/s`), seeks nearest cover node within `8 m` after taking `>= 30` damage, crouches (`Ctrl` silhouette `1.15 m`) behind low stone walls between bursts.
   - **Hard**: Immediately breaks LOS to cover if shot from outside its FOV; executes **2-bot pinch** (one bot suppresses last-known position while a second `ENGAGE` bot paths via an alternate navmesh lane `>= 10 m` wide to flank); peeks from `F`-opened doors/windows.
4. **`RELOAD_COVER`**: When bot magazine hits `0`, seeks nearest cover point (`recast-navigation-js` `findNearestPoint` behind Rapier ray-blocked wall) for `reloadMs`.
5. **`HEAL_RETREAT`** (*Normal/Hard only*): Once per life when `bot.hp <= 35`, falls back `10–15 m` behind cover and channels a `2.5 s` bandage (`+30 HP`). Easy bots never heal.
6. **`DEAD`**: Drops equipped weapon (`30–60%` mag + `1` reserve ammo pack) and remaining armour/heal loot (`40%` Easy, `60%` Normal, `80%` Hard).

### 8.3 NavMesh & Interactable Doors/Windows (`recast-navigation-js`)
- Static village terrain, walls, hedgerow trunks, and building footprints are baked into a single Recast navmesh (`cellSize = 0.25 m`, `agentRadius = 0.40 m`, `agentHeight = 1.80 m`, `maxClimb = 0.35 m`, `maxSlope = 45°`).
- **Doorways** have `OffMeshConnection` / dynamic obstacle flags: when a door is closed, **Easy** bots treat it as blocked unless on `INVESTIGATE/ENGAGE` within `1.5 m`; **Normal/Hard** bots trigger the same `F`-open door state (`0.45 s` swing) to breach buildings when hunting the player.
- **Bushes** are NOT solid navmesh obstacles—bots can walk through hedgerow gaps and thin brush, while thick stone/earth hedgerow cores are solid colliders.

---

## 9. Map Layout — *Saint-Clair-des-Haies* (Normandy Bocage Village, 1944 Motif A)

Fictional rural Normandy hamlet (`140 m × 140 m` playable basin, enclosed by steep sunken embankment + dense perimeter hedgerows so no invisible walls feel artificial). Zero real historical units, people, insignia, or gore.

```
         N (Church & Tower — High Ground +2.5 m)
    ┌───────────────────────────────────────────────┐
    │  [Drop Zone B]    [Church]      [Cemetery]    │  z = -70 m
    │   Crate #2         Tower          Wall        │
    │         \            |             /          │
    │  [Farmhouse 3]══[Crossroads]══[Farmhouse 2]   │  z = -15 m
    │   (2-story)      (Fountains)    (Shutters)    │
    │       |              |              |         │
    │  [Sunken Lane]  [Orchard Bushes] [Stone Barn] │  z = +25 m
    │       |           [Crate #1]         |        │
    │  [Player Drop]──[Hedgerow Gate]──[Farmhouse 1]│  z = +60 m
    └───────────────────────────────────────────────┘
     x = -70 m              0              x = +70 m
```

### 9.1 Zones, Sightlines & Cover
1. **South Outskirts & Player Drop (`z = +48..+65 m`)**: Sunken dirt road flanked by `2.2 m` earthen bocage banks and hawthorn bushes. Safe `32 m` buffer from nearest patrol; leads into Farmhouse 1 or Orchard.
2. **Orchard & Airborne Crate #1 (`x = -10..+20 m, z = +15..+40 m`)**: Scattered apple trees, stone low walls (`1.05 m` high — full cover when crouched with `Ctrl`, chest-up exposed standing), dense concealable bushes (`r = 1.8–2.5 m`), and a landed **Airborne Supply Container** emitting thin grey-blue marker smoke.
3. **Three Stone Farmhouses (`Farmhouse 1 SE`, `Farmhouse 2 NE`, `Farmhouse 3 NW`)**:
   - `1–2` storeys (`3.2 m` ceiling per floor); `1.0 m` wide doorways with `F`-interactable hinged oak doors; `1.1 m` sills with `F`-interactable wooden shutters (closed = blocks LOS; `F` opens shutters outward into firing slits).
   - Interior cover: oak tables, stone hearths, stairwells.
4. **Sunken Hedgerow Lanes (West & East Flanks)**: `3.5–5.0 m` wide winding corridors lined with `2.4 m` hedgerow banks topped by foliage bushes. Breaks `60 m+` sniper lines and rewards `Shift+WASD` flanking.
5. **Crossroads Plaza (`x = -18..+18 m, z = -22..+5 m`)**: Cobblestone intersection (`15 m` footstep radius!), low stone well/trough cover (`1.0 m` high), overturned wooden cart, connects all 3 farmhouses and Church approach.
6. **Church Square, Drop Zone B & Bell Tower (`z = -65..-30 m`)**: Stone churchyard wall (`1.1 m` high), Airborne Crate #2, and a climbable **Church Bell Tower** (`+7.5 m` spiral/stair landing with 3 open archways overlooking Crossroads and Orchard).

### 9.2 Interactables & Loot Distribution
| Interactable Type | Count on Map | `F` Behaviour | Gameplay Purpose |
|---|---:|---|---|
| **Hinged Doors** | `10` | Toggle open/closed (`90°` swing over `0.40 s`, `8 m` creak sound). | Breach farmhouses or close behind you to hear bot breaches. |
| **Window Shutters** | `14` | Toggle latched/open (`110°` swing over `0.35 s`). | Turn dark stone rooms into firing ports overlooking lanes/crossroads. |
| **Airborne Supply Crates** | `2` | Hold `F` `0.8 s` (or tap in P4) to pop lid (`12 m` metal latch sound); reveals Tier-2/3 weapon + Tier-2/3 armour + Medkit + heavy ammo. | High-value mid-match contest points visible via smoke columns. |
| **Footlockers / Supply Boxes** | `6` | Tap `F` (`0.3 s` latch) inside farmhouses/barn for Tier-1/2 gun, armour, or meds. | Predictable indoor scavenge anchors. |
| **Loose Table/Floor Pickups** | `~18` | Tap `F` to collect ammo, bandages, rations, or loose sidearms/SMGs. | Keeps tempo smooth between fights. |

### 9.3 Bush Concealment Rule
- Foliage bushes (`Shader`/alpha-tested leaf clusters) allow bullets and players to pass through freely (no physics wall, light `0.85×` slow inside dense core optional or `1.0×` clean walk) while **attenuating bot sight detection** per §8.1 (`0.40× / 0.55× / 0.70×` range). Firing a gun inside a bush breaks concealment for `2.5 s` (`muzzle flash + noise` reveals exact position).

---

## 10. UI / UX Specification

Extends [`docs/design/DESIGN.md`](../design/DESIGN.md) ("Calibrated range" dark/light tokens, Chakra Petch 600 display, tabular monospace numbers, glass surfaces `<= 3` in view, `>= 4.5:1` text contrast, KO/EN `core/i18n.js`).

### 10.1 In-Match HUD Elements
1. **Soldier-Themed HP Bar (Bottom-Left, `left: 24px; bottom: 24px`)**:
   - **Silhouette & Framing**: Compact tactical dog-tag / field-kit plate (`260 × 68 px`, `--glass-bg-strong` + `1px` `--border-ui`) featuring a crisp soldier bust/helmet SVG icon on the left, **HP numeric readout** (`32 px` Chakra Petch tabular `100`), a segmented **10-block HP bar** (`--positive` green `100–61`, `--warning` amber `60–36`, `#ef4444` pulsing crimson `<= 35`), and an **Armour durability sub-bar** directly above/below with shield tier badge (`T1/T2/T3` + `durability`).
   - **Low-HP State (`HP <= 35`)**: Bar pulses gently (`1.1 Hz`), border tints `#ef4444`, `"WOUNDED · -15% SPD"` micro-badge appears, and full-screen light red edge vignette activates (§5.1).
2. **World-Space `"F"` Interact Prompt**:
   - Projected from the interactable's world anchor (`door handle`, `shutter latch`, `crate lid`, `pickup center`) via `worldPos.project(camera)` when distance `<= 2.2 m` and in front of camera.
   - Compact pill (`28 × 28 px` `<kbd>F</kbd>` keycap + short 1–2 word label e.g. `Open Door`, `Loot Crate`, `Take Rifle (30)`, `Take Bandage`), clamped cleanly inside viewport margins. Never obscures the center crosshair (`offset >= 36 px` if dead-center, or anchored to object offset).
3. **Weapon, Ammo & Quick-Slots (Bottom-Right, extends `#hud-weapon`)**:
   - Weapon name (`core/i18n.js`), magazine / reserve (`30 / 120`), fire-mode pip (`AUTO / SEMI / BURST / BOLT / PUMP`), reload/cycle progress bar (`#hud-action`), plus two compact quick-slot chips: `[3] Heal ×N` and `[4] Food ×N` (with live cast bar when channeling).
4. **Top-Center Tactical Strip (replaces `#hud` drill strip in Bot mode)**:
   - `Bots Alive: 6/9` · `Elapsed: 02:14` · `Difficulty: Normal` (plus optional minimal compass ticks `N / E / S / W` for callout orientation).
5. **Crosshair & Hitmarkers**:
   - Reuses `core/crosshairConfig.js` + dynamic bloom expansion (optional toggle) + `core/ui/feedback.js` `hitmarker` (`--target` `#ff7a45` on body hit, bright double-tick on headshot, brief skull/confirm pip on bot kill).
6. **Post-Match Summary (`core/ui/summary.js`)**:
   - Victory / Defeat banner, Clear Time, Bots Eliminated, Accuracy %, Headshot %, Damage Dealt / Taken, Favourite Weapon, and `core/coach.js`-style comparative tips across runs.

---

## 11. Audio Design

Builds directly on `core/audio/engine.js` (WebAudio `AudioContext`, master limiter `-14 dB` threshold / `8:1` ratio, shared `1.15 s` convolver reverb), `core/audio/gunshot.js`, and `core/audio/samples.js`.

| Category | Implementation & Spec | Reuse / New Asset |
|---|---|---|
| **Player Gunshots** | Exact `playGunshot(weapon)` (`core/audio/gunshot.js:94`) + `vendor/audio/guns/*.ogg` (3 CC0 variations each, T28 onset fix). | **100% Reused** |
| **Bot Gunshots (3D Spatial)** | `PannerNode` (`panningModel: "HRTF"` or `"equalpower"`, `refDistance: 6 m`, `maxDistance: 85 m`, `rolloffFactor: 1.4`) + distance low-pass filter (`16 kHz @ 5 m → 1.8 kHz @ 65 m`) + wall occlusion (`-8 dB` & `1.4 kHz` low-pass when Rapier ray to player hits geometry). Max `4` simultaneous bot shot voices to avoid compressor pump. | **New spatial bus** in `core/audio/spatial.js` feeding `core/audio/engine.js` |
| **Footsteps** | Surface-tagged (`grass/dirt`, `stone`, `wood`) filtered noise + low body transient (`80–240 Hz`) triggered on step cadence (`380 ms` standing, `560 ms` crouched). **`Shift+WASD` triggers zero footstep audio**. Bot footsteps attenuated by `PannerNode` (`maxDistance: 22 m`). | **New synth + optional CC0 foley** (`<= 150 KB`) |
| **Interactables (`F`)** | Door wood creak (`220–480 Hz` resonant sweep + latch click), shutter clack, crate metal unlatch (`belt.ogg`/`cycle.ogg` layered), heal bandage rustle, food wrapper/canteen sip, armour equip/break crack. | Reuses `vendor/audio/foley/*` + synth foley |
| **Damage & Low-HP** | Flesh impact thud (`110 Hz`), armour spark/ricochet (`2.8 kHz` metallic tick), low-HP `<= 35` brief ear-ring/muffle + `68 BPM` subtle heartbeat below `<= 25 HP`. | **New synth cues** on `engine.js` |

---

## 12. Tech Architecture & `core/*` Reuse

### 12.1 Stack & Dependencies (Static, No-Build ES Modules)
Per `docs/PLAN.md` §2.1 (approved H1):
- **Renderer**: `three.js` `r165` (already vendored at `vendor/three/build/three.module.js` and `vendor/three/jsm/`).
- **Physics**: `@dimforge/rapier3d-compat` (Apache-2.0) — deterministic WASM rigid-body & character capsule controller (`KinematicCharacterController`), wall/cover raycasts, projectile/hitscan ray validation, door/shutter/crate colliders, bot capsules.
- **Navigation**: `recast-navigation` / `@recast-navigation/core` + `@recast-navigation/three` (MIT) — WASM navmesh generation/loading (`Crowd` + `NavMeshQuery`) for Easy/Normal/Hard bot pathing, cover queries, and obstacle avoidance.
- **Static Hosting & Caching**: No bundler or TypeScript (`npm run lint` checks ES module syntax via Node and desktop shell parity via `tools/build_desktop_shell.js`). Vendored Rapier + Recast JS/WASM files placed in new immutable paths under `vendor/rapier/` and `vendor/recast/` (logged in `vendor/CREDITS.md` per `vercel.json` immutable `/vendor/` rule—never overwrite existing vendor files in place).

### 12.2 Proposed Module & File Layout
```
app/
  index.html               # Existing range trainer (adds "Bocage Sweep" mode card or link)
  bots/
    index.html             # Bot FPS entry (or unified mode inside app/ via lazy module import)
    bots.css               # Soldier HP bar, F-prompt, low-HP vignette, compass styles
core/
  bots/
    game.js                # Main 60 Hz fixed-step sim + rAF render coordinator
    world.js               # Normandy village scene loader, lighting, baked lightmaps, LODs
    physics.js             # Rapier world, player KinematicCharacterController, raycasts
    nav.js                 # recast-navigation-js navmesh init, crowd agents, cover query
    player.js              # WASD/Shift/Ctrl speeds, HP=100, <=35 slow/tint, armour, quick-slots
    interact.js            # Proximity/gaze raycast for F prompt, doors, shutters, crates, pickups
    loot.js                # Item tables (§6), weapon pickups, drop-on-death
    botManager.js          # Spawner, Easy/Normal/Hard config, FSM (§8), perception & shooting
    hud.js                 # Bottom-left soldier HP bar, F-prompt projector, compass, kill feed
    weaponStats.js         # Damage, falloff, caliber & loot-tier overlay for WEAPONS
  audio/
    spatial.js             # PannerNode 3D audio + occlusion + footsteps + heal/door foley
tools/
  debug_bots_p4.js         # P4 prototype Playwright harness (tools/playwright.js)
  debug_bots_ai.js         # M3 bot tier perception/FSM/navmesh harness
  debug_bots_combat.js     # M2/M4 damage, armour, heal, food, F-interact harness
```

*Desktop Shell*: If launched via `app/index.html` mode card (recommended for seamless settings/history/stats sharing), `tools/build_desktop_shell.js` automatically mirrors it into `desktop/renderer/index.html` with `quality.name = "desktop"` (`envMap: true`, `shadows: true`, `postProcessing: true`). Dynamic `import("../bots/game.js")` keeps the standard aim-trainer boot time unaffected (Rapier/Recast WASM only downloaded when entering *Bocage Sweep*).

### 12.3 Explicit `core/*` Reuse Map
| Existing Module | Reused For | Changes Needed |
|---|---|---|
| `core/weapons.js` | All 12 weapon definitions, fire modes, RPM, bloom, recoil patterns, grips, `viewLength` | **None** (damage/loot read from `core/bots/weaponStats.js`) |
| `core/weaponRuntime.js` | `WeaponRuntime` (`magazineLimit: true`), `buildShotRays()`, `shiftClock()` on pause | **None** (or optional reserve-ammo wrapper in `player.js`) |
| `core/viewmodel.js`, `core/hands.js`, `core/reloadAnim.js`, `core/skinFx.js` | Two-pass fixed-FOV `VIEWMODEL_FOV = 36` gun + IK arms + reloads + V-inspect + v4 skins | Add `cancelInspect()` call on `F` interact (if needed) |
| `core/controls.js` | `PointerLockCameraControls` (`pointerrawupdate` / `mousemove`, `flush()`) | **None** (player position moves `camera.position`, controls own yaw/pitch) |
| `core/weapon.js` | `RecoilTracker` camera kick per shot (`applyPunch`) | Optional reuse with recovery settle for FPS mode |
| `core/tracer.js`, `core/particles.js`, `core/casings.js` | Muzzle-to-impact tracers, hit sparks/bursts, brass ejection | **None** (pass world `camera` + `viewmodel.getMuzzleWorld()`) |
| `core/audio/engine.js`, `gunshot.js`, `samples.js`, `ui/feedback.js` | Master limiter, reverb, gunshots, reload foley, hitmarkers, kill/headshot confirms | Extend with `core/audio/spatial.js` for 3D bot audio & footsteps |
| `core/settings.js`, `sensitivity.js`, `crosshairConfig.js`, `rangeConfig.js`, `i18n.js`, `stats.js` | `cm/360°`, crosshair SVG, FOV, sound toggle, KO/EN translations, local stats | Add `bots` stats bucket + new `bots.*` KO/EN keys |
| `core/quality.js` | `web` (`pixelRatioCap 1.5`, shadows off/low) vs `desktop` (`pixelRatioCap 3`, shadows + bloom + envMap) | Add `botShadows` / `foliageDensity` fields per preset |

---

## 13. Art Direction & Realism Budget

### 13.1 Visual Direction
- **Atmosphere**: Overcast Normandy June morning—cool slate sky (`#9aa8b8`), soft directional sun (`#fff1d6` at `42°` elevation), cool ambient hemisphere bounce (`#7c90a8` / `#383d2e`), subtle distance fog (`#98a4ad`, `45–135 m`) for depth separation and horizon framing.
- **Materials & Proportions**: All buildings, doorways (`1.0 × 2.1 m`), stone walls (`1.05 m`), crates, and humanoid bots (`1.68 m`) follow true `1 unit = 1 m` world scale, matching T30's `3.0 units/m` viewmodel scale. Materials use weathered limestone (`roughness 0.85`), damp moss/soil (`0.92`), dark oak timber (`0.78`), olive-drab painted steel crates (`0.55`, `metalness 0.6`), and matte military cloth on bots so targets read clearly against foliage without glowing neon.
- **UI Palette**: Retains `DESIGN.md` "Calibrated range" glass plates so AimonSite's HUD feels like a cohesive tactical instrument over a realistic 1944 battlefield.

### 13.2 Performance & Asset Budget
| Metric | `web` Preset Target | `desktop` Preset Target | Technique |
|---|---:|---:|---|
| **Frame Rate (1080p)** | `>= 60 fps` (95th % frame `< 16.6 ms`) | `>= 120 fps` | Fixed `60 Hz` physics (`max 2` substeps/frame) |
| **Draw Calls / Frame** | `<= 140` | `<= 220` | Static batching per zone, `InstancedMesh` for bushes/trees/grass/pickups |
| **Visible Triangles** | `<= 180,000` | `<= 450,000` | 2-tier LODs (`LOD0 < 30 m`, `LOD1 >= 30 m`) on buildings & foliage |
| **Lighting & Shadows** | **Baked lightmaps** on village static geometry; dynamic shadow map OFF or player/bot blob shadow | Baked lightmaps + `PCFSoftShadowMap` `2048²` directional cascade | Avoids expensive real-time GI in WebGL (`PLAN.md` §2.1) |
| **Texture VRAM** | `<= 64 MB` | `<= 128 MB` | KTX2/WebP `512²–1024²` tiled PBR trims + shared lightmap atlas |
| **Download Payload (on-demand)** | `<= 12 MB` total (WASM + map + bot + textures) | `<= 20 MB` | Lazy-loaded only when entering *Bocage Sweep*; all assets **CC0** logged in `vendor/CREDITS.md` |

---

## 14. Prototype P4 Scope (`app/bots/` Greybox)

Per `docs/PLAN.md` §3 (`P4`), the playable prototype validates movement feel, `F` interaction, HP/low-HP feedback, and fighting 1 bot **before** investing in full village art or 12-bot AI.

### 14.1 P4 Deliverables (In Scope)
1. **Greybox Arena (`40 m × 40 m`)**: Flat ground with `2` earthen/box hedgerow lanes, `3` bush clusters (alpha/translucent green volumes showing concealment), `1` stone farmhouse shell (`1` hinged `F` door, `1` hinged `F` shutter, `2` low stone cover walls), and `1` airborne supply crate (`F` to open).
2. **Exact Movement & Controls**:
   - `WASD` (`5.0 m/s` + audible step ticks), `Shift+WASD` (`2.6 m/s`, silent), `Ctrl` (`2.1 m/s`, `1.05 m` eye height, `0.55×` hip spread), `LMB`/`RMB`/`R`/`V`, `Esc` pause.
   - Rapier `KinematicCharacterController` prevents walking through walls/closed doors.
3. **`F` Interaction + Prompt**: World-space `"F"` pill projected over the door, shutter, crate, and `2` pickups (1 Rifle, 1 Bandage) when within `2.2 m`.
4. **HP = 100 & Low-HP Rules**:
   - Soldier-themed HP bar bottom-left (`100` HP + Bandage button/key `3`).
   - Crossing `HP <= 35` triggers `0.85×` movement speed + light red screen tint; using Bandage (`+25 HP`) clears it.
5. **1 Bot (Normal Tier Baseline)**:
   - `100 HP` humanoid (`head`/`torso`/`legs`), `recast-navigation-js` navmesh navigation around the greybox walls, sight cone + hearing (`WASD` alerts it, `Shift+WASD` does not), fires telegraphed bursts with tracers toward player.
6. **Weapon Reuse**: Player spawns with `pistol` and can pick up `rifle` from the crate using `core/viewmodel.js` + `core/hands.js` + `core/weapons.js`.

### 14.2 Explicitly Deferred Out of P4
- Full `140 m × 140 m` 6-zone Normandy map, baked lightmaps, PBR foliage/architecture, 3D HRTF audio occlusion, Armour Tier 2/3, Food items, Easy/Hard bot squad flanking, post-match stats persistence.

---

## 15. Milestone Plan (M1–M5) with Acceptance Tests

All automated acceptance tests MUST import Playwright via `require("./playwright")` (`tools/playwright.js`, `AGENTS.md` §0) and run cleanly inside `PORT=<port> npm test`.

| Milestone | Scope & Dependencies | Executable Acceptance Tests (`tools/run_tests.js`) |
|---|---|---|
| **M1 — Greybox, Movement & Physics (includes P4)** | Vendor Rapier + `recast-navigation-js` (`vendor/CREDITS.md`); `app/bots/` greybox; `WASD`, `Shift+WASD`, `Ctrl`, `F` doors/shutter/crate; `HP=100`, `<=35` slow + tint, bottom-left soldier HP bar; 1 live bot. *(Depends on T28–T30)* | **`debug_bots_p4.js`**: (1) zero console/page errors; (2) measured displacement over `500 ms` verifies `WASD ≈ 5.0 m/s`, `Shift+WASD ≈ 2.6 m/s`, `Ctrl ≈ 2.1 m/s` (`±10%`); (3) `"F"` prompt appears `<= 2.2 m` from door/crate and pressing `F` changes door angle / opens crate; (4) `HP=30` reduces speed to `~0.85×` and sets red tint opacity `> 0`; (5) shooting the bot reduces its HP and triggers kill at `0`; (6) screenshot of bottom-left HP bar + `"F"` prompt. |
| **M2 — Combat, 12-Weapon Loot, Armour, Heal & Food** | Implement `core/bots/weaponStats.js`, `loot.js`, `player.js` inventory (Primary/Sidearm/Armour T1–T3/Heals/Food/5 Ammo calibers), hit-zone multipliers (`head`/`torso`/`legs`), falloff, bottom-right quick-slots & armour HUD. *(Depends on M1)* | **`debug_bots_combat.js`**: (1) every one of the 12 weapons fires, reloads, and damages a bot using `weaponStats.js` (`head = 2.0×`, `legs = 0.75×`); (2) Armour T1/T2/T3 absorbs `30%/45%/60%` torso damage and decrements durability to `0`; (3) Bandage (`+25 HP` in `2.0 s`), Medkit (`+65 HP`), Food HoT tick, and LMB cancel-on-fire work deterministically; (4) ammo pickup increments matching caliber reserve only. |
| **M3 — 3-Tier Bot AI & Full Normandy Village** | Build `140 m × 140 m` *Saint-Clair-des-Haies* greybox/blockout (6 zones, 3 farmhouses, 10 doors, 14 shutters, 2 airborne crates, church tower, bushes); bake Recast navmesh + off-mesh door links; implement Easy/Normal/Hard AI (§8). *(Depends on M2, P3)* | **`debug_bots_ai.js`**: (1) navmesh query returns valid path between Player Drop, all 3 Farmhouses, and Church Tower; (2) `WASD` within `12 m` transitions Normal bot `PATROL → INVESTIGATE`, while `Shift+WASD` at `5 m` leaves bot in `PATROL`; (3) bush concealment cuts Normal bot sight range (`30 m` vs `55 m`); (4) Hard bots retreat to cover at `<= 35 HP` and open closed `F`-doors along path; (5) full 6/9/12 bot clear reaches Victory summary. |
| **M4 — Art Pass, Spatial Audio & Realism Budget** | Apply P3 art & CC0 Normandy PBR textures/baked lightmaps, 2-tier LODs, `InstancedMesh` foliage, `core/audio/spatial.js` (HRTF + wall occlusion + surface footsteps + foley), `core/quality.js` web/desktop presets. *(Depends on M3, P3)* | **`debug_bots_perf.js`**: (1) `web` preset draw calls `<= 140`, visible tris `<= 180k`, median frame time `<= 16.6 ms` over a 10 s sweep at 1280×720; (2) `spatial.js` triggers `0` footstep audio events during `Shift+WASD` and attenuates/low-passes bot gunfire behind stone walls; (3) `vendor/CREDITS.md` lists 100% CC0/MIT/Apache licences. |
| **M5 — UX Polish, Stats/Coach, i18n & Desktop Parity** | Integrate *Bocage Sweep* card into `app/index.html` Home, wire `core/stats.js` & `core/coach.js` post-match metrics, complete KO/EN `core/i18n.js` strings, regenerate `desktop/renderer/index.html`, accessibility & contrast pass (`>= 4.5:1`). *(Depends on M4)* | **`npm run lint` + full `npm test` suite** (`debug_i18n`, `debug_desktop_shell`, `debug_home`, plus all `debug_bots_*` harnesses): 100% pass, zero console/page errors, contrast `>= 4.5:1` verified in dark & light themes. |

---

## 16. Open Decisions / Risks for Lead (H1-b / H1-c)

1. **Menu Entry (`app/index.html` vs `app/bots/index.html`)**: P4 can start standalone at `app/bots/index.html` (zero risk to existing `SUITE`), then integrate as the 5th mode card on `app/index.html` in M5 so `desktop/` inherits it automatically via `tools/build_desktop_shell.js`.
2. **Realism Budget vs Download Size**: High-res Normandy lightmaps and foliage textures can exceed `12 MB` quickly; enforce `512²–1024²` WebP/KTX2 trim sheets and lazy-load *Bocage Sweep* assets only on mode launch.
3. **WASM Init Time**: Pre-load Rapier & Recast WASM asynchronously during the Home-to-Match loading screen (`#loading-screen`) so pointer-lock start has zero freeze.
