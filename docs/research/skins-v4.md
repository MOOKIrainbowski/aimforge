# R4: What makes premium FPS weapon skins feel distinct (Valorant as reference), and an original 12-skin concept sheet

Date 2026-12-02 · research · feeds F7 (schema) / T25 (models) / T26 (picker). No Riot names, art or audio are used; only the *mechanisms* are studied.

## Answer
A skin feels premium when it changes things the player perceives **every shot / every second**, not only the paint: (1) a readable
silhouette change at hip view, (2) 2–3 contrasting materials (one of them emissive or metallic), (3) a per-skin muzzle flash + tracer
colour/shape, (4) a distinct fire and reload *sound colour*, (5) a signature flourish on equip/reload/inspect, (6) tiers that stack these
layers so the top tier has all of them. Recommendation: ship 4 own tiers (T1 Plain → T4 Apex), data-driven through one `skin` object
(`vfx`, `sound`, `flourish`, `tier`), all effects procedural (no image/audio assets), models rebuilt as `-v4` in `build_skins.py`.

## Impact on this repo
| area | change | size |
|---|---|---|
| `core/weapons.js` skin objects | add `tier`, `vfx:{flash,tracer,equip}`, `sound:{fire,reload}`, `flourish` (PLAN §4) | S |
| `core/tracer.js` | colour already a param (`spawnTracer(..., color)`); add `style` (width, lifetime, core tint, optional 2nd colour, spark trail) | S |
| `core/particles.js` | muzzle-flash sprite shape/colour/size; equip burst | M |
| `core/audio/gunshot.js` | skin = *delta* on the existing layer table (`click/crack/body/punch/tail/mech`: shift `hz`, scale `gain`, add one extra layer e.g. `shimmer`); reload tick sound | M |
| `core/hands.js` / `reloadAnim.js` / `viewmodel.js` | `anim` profiles exist (tactical/speed/flourish/heavy); add one-shot `flourish` keyframe set on equip + inspect (T21 inspect already exists) | M |
| `tools/blender/build_skins.py` | `SKINS` tuple grows to carry silhouette kit id + emissive part list; new parts per skin (fins, shrouds, rings already helpers) | L (T25) |
| picker (T26) | tier badge + effect preview (flash/tracer/sound audition) | S |

## What makes a premium skin feel distinct (mechanisms)
| layer | what players notice | cheap three.js/Blender version |
|---|---|---|
| Silhouette | Different shape at a glance: shroud, fins, extended barrel/stock, optic cover, magazine shape | skin-only kit parts (existing `extruded_fin`, `muzzle_ring`, `bar`); change ≥ 2 of the outline-defining parts (muzzle, stock/grip, top line) |
| Materials | 2–3 material zones: dark body, bright accent, emissive "core"; gloss vs matte contrast; engraving/pattern only on one zone | Principled BSDF slots, emission strength 1–3 on 1 slot (bloom-free: keep emission colours saturated), `weaponPbr.js` pattern on one zone only |
| Muzzle flash | Colour, shape (star/ring/slash/vertical), size, duration | 1 sprite per skin: colour, scale, aspect, 2–3 frame lifetime ≈ 40–70 ms; keep centre white-hot for readability |
| Tracer | Colour, width, trail, spark | `spawnTracer` core+glow cylinders: per-skin colour pair, width ×0.7–1.6, lifetime 90–200 ms |
| Sound | Same gun, different *timbre*: pitch bend, added layer (glass, chime, bass drop, metallic ring), different reload clicks | synth layers already in `gunshot.js`; skin = per-layer `hz`/`gain` multipliers + 1 optional layer; keep peak level equal (loudness match) so no skin is a hearing advantage |
| Equip / draw | 0.6–1 s signature: light sweep along the barrel, ring pulse, sparks, parts unfold | emissive pulse on the accent material (animate `emissiveIntensity`), one particle burst at muzzle, tiny roll/overshoot of the existing draw anim |
| Reload / inspect | Unique pose or flourish: spin, flip, flick, part slide; premium skins have it, plain ones do not | `flourish` keyframes layered on `reloadAnim` tracks / T21 inspect; ≤ 3 extra keys; must not change reload duration (gameplay-neutral) |
| Finisher / kill effect | Visual-only flourish on a kill (impact burst, ring, brief glow) | reuse `particles.js` hit burst with skin colour; **no gameplay change** (PLAN non-goal); optional, last tier only |
| Tiers | Each tier adds a layer: Plain = paint; mid = model parts + flash/tracer; high = + sound + flourish; top = + equip/finisher + variants | see tier table below |
| Variants | Recolours of the same skin (cheap value) | `albedoTint`/accent swap, no new model; out of scope for v4, noted as follow-up |

## Original tier ladder (ours, not Riot's)
| tier | name | has | count |
|---|---|---|---|
| T1 | Plain | recolour only (the default finish) | n/a |
| T2 | Accent | new silhouette parts, 2 materials, own flash + tracer colour | 4 |
| T3 | Signature | T2 + fire/reload sound delta + equip pulse | 5 |
| T4 | Apex | T3 + signature flourish (equip+reload+inspect) + kill burst | 3 |

## 12-skin concept sheet (one per weapon; all names/themes original)
Flash = shape·colour; tracer = style·colours; sound = fire/reload timbre delta; flourish = signature move (gameplay-neutral).

| # | weapon (id) | skin name (id) | tier | silhouette | materials | flash / tracer | sound | flourish / equip |
|---|---|---|---|---|---|---|---|---|
| 1 | Rifle (`rifle`) | **Cinder Crown** (`rifle_ember`) | T4 | finned hot-handguard, crown-slotted muzzle brake, skeleton stock | blackened steel + heat-gradient copper; emissive orange vents | 6-point star, orange→white / thin, orange core, ember-spark trail | low "crackle" tail layer, bass +, reload clicks metallic-dry | rotates mag out like a baton and catches it; equip: vents glow bottom→top |
| 2 | Carbine (`carbine`) | **Frostline** (`carbine_glacier`) | T3 | angular ice-shard shroud, clear-style magazine window | frosted pale-blue gloss + matte navy; faint emissive cyan seam | vertical diamond, cyan-white / thin cyan with brief white tip | airy high "glass" layer, shorter tail; reload = soft chime | equip: frost wipes along barrel (emissive sweep) |
| 3 | SMG (`smg`) | **Pulsewave** (`smg_neon`) | T3 | ribbed top rail, forward-slanted foregrip, wide ring muzzle | dark teal body, lime emissive stripes (animated) | ring burst, lime / dashed lime beam (2 segments) | synth "blip" layer on each shot, tight tail | equip: stripes pulse in sequence 3× |
| 4 | Sniper (`sniper`) | **Mirage Dune** (`sniper_dune`) | T2 | long fluted barrel, wrapped stock, folded sand-cloth scope hood | sand matte + dark bronze; no emission | small amber slit, long / long thin gold-white, 200 ms | deeper `punch`, longer `tail` (desert reverb feel) | none (T2) |
| 5 | Shotgun (`shotgun`) | **Heirloom Oak** (`shotgun_oak`) | T2 | carved wooden pump + stock, brass band, short muzzle collar | oak grain, brass, black steel | warm wide fan, yellow / amber fat tracer (pellet tint) | warm `body`, wooden "knock" on pump | none |
| 6 | Breacher (`breacher`) | **Scrapyard King** (`breacher_rust`) | T2 | welded plates, chain-wrapped foregrip, door-ram muzzle | rust worn + bare steel scratches, orange paint chips | ragged orange burst / short thick orange | metallic rattle layer, heavier `punch` | none |
| 7 | Pistol (`pistol`) | **Ivory Signal** (`pistol_ivory`) | T3 | white slide with gold trim, extended compensator, ringed hammer | ivory gloss, gold metallic accent, thin emissive gold sight dots | soft round gold / thin pale-gold | bell-like `click` on shot, clear reload "tick" | equip: sight dots flash gold twice |
| 8 | Revolver (`revolver`) | **Gilded Verdict** (`revolver_gilded`) | T4 | engraved cylinder, long ornamental barrel, scroll grip plates | gold metal 0.9 + black enamel; engraved gold | gold crescent flash / gold flare with soft curve | resonant "gong" `tail`, coin-clink on cylinder close | spins revolver one turn on reload end; kill = gold coin-ring burst |
| 9 | Viper (`pistol2`) | **Nightshade** (`pistol2_venom`) | T3 | scaled hex slide cuts, fang-shaped muzzle, hooked grip | black-green gradient, toxic lime emissive hex lines | green slit, drooping spark / lime thin with drip trail | hissy high layer, wet reload click | equip: hex lines "ripple" lime |
| 10 | Hornet (`smg2`) | **Sting Array** (`smg2_wasp`) | T2 | stinger muzzle spike, wing-like side shrouds | black + yellow hazard stripes | yellow needle flash / short yellow dart | higher-pitched `crack`, buzzy `mech` | none |
| 11 | Warden (`rifle2`) | **Ironclad Aegis** (`rifle2_slate`) | T4 | heavy armour-plate shroud, shield-shaped muzzle cover, bar sight | slate gunmetal + polished white edge lines; steel-blue emissive core | square-ish flash, steel-blue / double-line white-blue | deep `body`, clean metallic reload slam | plate-slides open on inspect revealing glowing core; equip: edge lines sweep |
| 12 | Anvil (`lmg`) | **Forge Titan** (`lmg_iron`) | T3 | exposed barrel jacket with coolant fins, belt cover with window, bipod-style fins | dark iron + hot orange emissive barrel band | wide orange blast / thick short orange | massive `punch`, metallic belt-clank loop on reload | equip: barrel band heats from dull to orange |

Tier counts: T2 ×4 (#4,5,6,10), T3 ×5 (#2,3,7,9,12), T4 ×3 (#1,8,11). The three T4 skins sit on a rifle, a pistol and an arms-class rifle so
every weapon class family gets one standout.

## Options compared
| option | pros | cons | risk |
|---|---|---|---|
| A. Procedural VFX/sound + Blender parts (recommended) | no new assets/licences, tiny payload, fits current `tracer.js`/`gunshot.js`/`particles.js` | sound variety is limited by the synth layers | low |
| B. Texture/sprite flash + sampled audio | richer look | needs CC0 assets, `/vendor/` immutable naming, more weight | medium (licence, size) |
| C. Skeletal/part-animated models in glTF | most Valorant-like transformations | `reloadAnim` already drives parts by pivots; extra clips multiply the animation test matrix (G3 no see-through faces at any phase) | high |

Pick A; allow C only for the three T4 flourishes via existing part pivots.

## Evidence
- Riot only publishes price tiers: Select 875 VP, Deluxe 1275, Premium 1775 → <https://support.riotgames.com/en-us/valorant/store/price-tiers-for-skins-in-valorant>; feature-by-tier claims come from fan guides and **disagree**: <https://earlygame.com/valorant/skin-tiers-explained>, <https://beebom.com/valorant-skins-bundles-tiers-prices> (Select = few/no custom effects; higher tiers add animations, VFX, sounds, variants). Treat tier→feature mapping as design pattern, not fact.
- Current skin schema is `{id, model, material, anim}`: `core/weapons.js:157` (rifle) … `:658` (lmg); selection store `core/skins.js:1-45`.
- Tracer takes a colour already, fixed cylinder look, lifetime 130 ms: `core/tracer.js:13-60`; called with crosshair colour `core/main.js:578`.
- Fire sound is a per-weapon layer table (`click/crack/body/punch/tail/mech`, `gain/drive/reverb`): `core/weapons.js:644-654`; player `core/audio/gunshot.js:70`.
- Skin build pipeline and 12 specs `(base, primary, secondary, accent, pattern, emissive)`: `tools/blender/build_skins.py:12-25`; helpers `bar/extruded_fin/muzzle_ring` `:49-80`.
- Goal G4 / non-goals (no gameplay-changing finishers, no paid tiers): `docs/PLAN.md:20-26`. Earlier verdict "build our own, not CC0 swaps": `docs/research/skin-models.md`.

## Unknowns
- Exact Valorant per-tier feature list and finisher behaviour for gun skins: UNVERIFIED (third-party sources conflict; Riot gives prices only).
- Whether bloom-free emissive reads well in the viewmodel lens: needs an eye check (contact sheets to the human, PLAN R-art).
- Loudness balance of sound deltas: needs a measured peak/RMS check per skin before merge (UNVERIFIED).
- Whether the existing hands/IK tolerates added flourish keys on all grips (revolver/box reloads): needs a Playwright harness run (T25/F7).
