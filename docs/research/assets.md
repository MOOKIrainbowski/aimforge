# Which CC0 gun models, rigged FPS arms, gun/foley recordings and menu music should we use?

Question: pick licence-clean, static-site-friendly assets for all 12 weapons plus hands, foley and menu music.

## Answer

Use **Quaternius CC0 packs** for geometry (Ultimate Guns Pack as the base, Animated Guns Pack for moving parts, Sci-Fi Modular Gun Pack for sci-fi accents), refined and PBR-textured in Blender 5.3 and exported to the existing `-Z` barrel / `modelYaw` GLB contract. Use **OpenGameArt "fps arms (rigged only)" (CC0)** as the hands rig base and animate named actions in Blender. Use **The Free Firearm Sound Library (CC0)** for the transient gunshot layer, **Brian MacIntosh's "Gun Reload Sound Effects" (CC0)** plus **Kenney's CC0 audio packs** for foley/UI, and **section31's "The Gears of Progress" (CC0)** as the menu bed. Reject the attractive CC-BY/CC-BY-SA alternatives listed below — the repo's CC0-only rule (AGENTS.md §0) makes them liabilities. Overall migration effort: **M** (Blender/GLB + sample transcoding), **L** if all 12 weapons get bespoke animations.

## Impact on this repo

- Shape F2/T3/T4/T5 contracts in `docs/PLAN.md` §5: `core/weapons.js` (`grip`, `sound.samples`), `core/weaponAssets.js`, `core/viewmodel.js`, `vendor/models/**`, `vendor/hands/**`, `vendor/audio/**`, **`vendor/CREDITS.md` (F2, missing today)**, `tools/blender/**`.
- Current `vendor/models/*.glb` are flat-colour poly.pizza imports; revolver/breacher/casing are **Poly by Google CC-BY** (`index.html:1441`, `core/i18n.js:160,523`) and violate the CC0-only policy — replace them, then update footer strings in T1/F3.
- Source archives are large (194 MB firearm library; Quaternius pack sizes UNVERIFIED), but only selected, transcoded files should be vendored: target ≤8 MB total new assets (PLAN §6), `.ogg`/`.mp3`, lazy-loaded, synth fallback retained.
- Effort: models **M** (download → Blender select/retopo/bake → GLB normalise), hands **M** (rig cleanup + per-weapon actions), audio **M** (trim/transcode + round-robin wiring), music **S** (one transcode + toggle).
- Note: `docs/TASKS.md` currently shows R2 as `owner=worker-a, state=BLOCKED` although the human assigned R2 to research; I did not edit the lead-owned board — lead should reconcile it.

## Options compared

### Gun models (12 weapons)

| Candidate | URL | Licence (on page) | Format | Size | Quality verdict |
|---|---|---|---|---|---|
| Quaternius Ultimate Guns Pack (40 models) | https://quaternius.com/packs/ultimategun.html | CC0 ✓ | FBX, OBJ, Blend | UNVERIFIED (archive not downloaded) | Best breadth: pistol/revolver/SMG/rifle/shotgun/sniper silhouettes; untextured low-poly → needs PBR pass |
| Quaternius Animated Guns Pack (6 animated: P90, revolver, pistol, shotgun, sniper) | https://quaternius.com/packs/animatedguns.html | CC0 ✓ | FBX, OBJ, Blend | UNVERIFIED | Best for bolt/pump/charge motion; only 6 guns |
| Quaternius Sci-Fi Modular Gun Pack (78 parts) | https://quaternius.com/packs/scifimodularguns.html | CC0 ✓ | FBX, OBJ, glTF, Blend | UNVERIFIED | Good for breacher/LMG/"Warden"/"Hornet" custom builds; sci-fi styling, not realistic |
| poly.pizza (current source) | https://poly.pizza/ | Mixed per model; repo already ships CC-BY items | GLB | existing files in `vendor/models/` | Convenient GLB, but licence audit per model needed; CC-BY items must go |

### Rigged FPS arms

| Candidate | URL | Licence (on page) | Format | Size | Quality verdict |
|---|---|---|---|---|---|
| fps arms (rigged only) — para | https://opengameart.org/content/fps-arms-rigged-only | CC0 ✓ | 7z → 2× `.blend`/`.fbx` | 1.4 Mb archive (~4k verts, 8k tris, 1024² texture) | **Pick**: usable IK + finger-curl rig, quick-posing handle bone; only a crude sample animation → animate in Blender |
| Low Poly FPS Rifle and Hands — Robin Lamb | https://opengameart.org/content/low-poly-fps-rifle-and-hands | CC0 ✓ | `.blend`, FBX, glTF, OBJ | 162.3 Kb zip | Small, already GLTF-compatible, shoot anim; single rifle, low detail → prototype/fallback |
| Low Poly Arms (Rigged) — DevMops | https://opengameart.org/content/low-poly-arms-rigged | CC0 ✓ | `arms_low_poly_rigged.zip` → FBX mesh, `.blend` Rigify rig, PNG texture | 307.6 Kb | Good backup: Rigify rig + flat texture, very small; low-poly/stylised and generic (not FPS-specific) → needs weapon attachment work |

### Guns, foley, UI

| Candidate | URL | Licence (on page) | Format | Size | Quality verdict |
|---|---|---|---|---|---|
| The Free Firearm Sound Library | https://opengameart.org/content/the-free-firearm-sound-library | CC0 ✓ (page quotes "CC0 NO RIGHTS RESERVED") | Prepared SFX Library.7z (library metadata; `.ogg` previews) | 194 Mb archive | **Pick** for shot transients: covers pistol, revolver, shotgun, carbine, bolt/pump, semi/auto; select ~30 files, transcode to small `.ogg` |
| Gunshot Sounds — Tabasco | https://opengameart.org/content/gunshot-sounds | CC0 ✓ | `sounds.zip` (`.ogg`/`.mp3`) | 5.5 Mb | CZ-52 pistol, Mosin rifle, SKS, shotgun; recent comment reports heavy ambient noise → cleaning needed, backup only |
| Gun Reload Sound Effects — Brian MacIntosh | https://opengameart.org/content/gun-reload-sound-effects | CC0 ✓ | WAV | 18.5 + 22.6 + 26.7 Kb | **Pick** for mag out/in + single-round foley; tiny and clean enough |
| Kenney Interface Sounds | https://kenney.nl/assets/interface-sounds | CC0 ✓ | 100 audio files (`.ogg`/`.wav`) | UNVERIFIED per pack | **Pick** for UI/confirm sounds |
| Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | CC0 ✓ | 130 audio files | UNVERIFIED per pack | **Pick** for hit/headshot confirms and mechanical knocks |
| Q009's weapon sounds | https://opengameart.org/content/q009s-weapon-sounds | CC-BY-SA 3.0 ✗ | OGG zip | 1.7 Mb | Great coverage incl. minigun/reload/eject — **rejected** by licence |
| Handling Guns | https://opengameart.org/content/handling-guns | CC-BY-SA 3.0 ✗ | audio montage | UNVERIFIED | Real bolt/pump handling — **rejected** by licence |
| A collection of gun sounds | https://opengameart.org/content/collection-gun-sounds | CC-BY 3.0 ✗ | WAV (59/9.4/118 Kb) | 186 Kb total | **Rejected** by licence |

### Menu music

| Candidate | URL | Licence (on page) | Format | Size | Quality verdict |
|---|---|---|---|---|---|
| The Gears of Progress — section31 | https://opengameart.org/content/the-gears-of-progress | CC0 ✓ | OGG | 6.5 Mb source | **Pick**: futuristic/Sci-Fi/techno bed with mechanical pulse; fits dark aim-trainer menu; transcode to ~1–2 Mb |
| Dark Alleys, Dark Times — section31 | https://opengameart.org/content/dark-alleys-dark-times | CC0 ✓ | OGG | 6.7 Mb source | Alternate, darker/beatier; same CC0 series |
| Head in the Sand (seamless loop) — congusbongus | https://opengameart.org/content/head-in-the-sand-seamless-loop | CC0 ✓ | OGG (+ 1.2 Kb Famitracker zip) | 107.8 Kb | Seamless and tiny, but NES-retro/upbeat — fallback only |
| Futuristic ambient — Alexandr Zhelanov | https://opengameart.org/content/futuristic-ambient | CC-BY 4.0 ✗ | OGG (5 files) | 4.1–9.7 Mb each | Best-sounding sci-fi bed — **rejected** by licence |
| Sci-Fi Ambient – Crashed Ship — Ted Kerr | https://opengameart.org/content/sci-fi-ambient-crashed-ship | CC-BY 3.0 ✗ | OGG | 4 Mb | **Rejected** by licence |

## Pick list per weapon

Exact source filenames are `UNVERIFIED` until the archives are downloaded; map by class/silhouette inside the Quaternius packs. Each gets 2–3 transcoded shot samples (round-robin + pitch jitter) and the same hand rig with a distinct anim profile.

| id | class | Model source | Shot sample class | Foley |
|---|---|---|---|---|
| `pistol` | pistol | Ultimate Guns / Animated Guns – pistol | pistol | clipload1/2, singlebullet |
| `revolver` | pistol | Ultimate/Animated Guns – revolver (replaces CC-BY mesh) | revolver | singlebullet, cylinder click (Kenney impact) |
| `pistol2` "Viper" | pistol (burst) | Ultimate Guns – compact pistol, distinct skin | pistol (pitch-down variant) | clipload2 + burst tail |
| `smg` | smg | Ultimate Guns / Animated Guns – P90-style SMG | SMG/auto carbine if present (else synthesised, see Unknowns) | mag click, bolt |
| `smg2` "Hornet" | smg | Sci-Fi Modular – compact SMG build | same SMG layer, brighter EQ | fast mag swap |
| `rifle` | rifle | Ultimate Guns – assault rifle | assault rifle | mag out/in, bolt |
| `carbine` | rifle | Ultimate Guns – carbine | carbine/semi-auto | mag click, charge |
| `rifle2` "Warden" | rifle (DMR) | Sci-Fi Modular – marksman build | bolt-action/ precision rifle | bolt cycle, scope click |
| `shotgun` | shotgun | Ultimate/Animated Guns – pump shotgun | shotgun (pump) | pump cycle, shell insert |
| `breacher` | shotgun | Sci-Fi Modular – short breacher (replaces CC-BY mesh) | shotgun (heavier processing) | pump/charge |
| `sniper` | sniper | Ultimate/Animated Guns – bolt-action sniper | bolt rifle | bolt lift, scope click |
| `lmg` "Anvil" | lmg (new) | Sci-Fi Modular – belt-fed/large rifle build | auto rifle + heavier tail + spin-up synth (PLAN §6 R-audio) | belt feed (Kenney mechanical clicks) |

Shared: hands = OGA "fps arms (rigged only)"; UI/confirms = Kenney Interface + Impact Sounds; menu = section31 "The Gears of Progress".

## Evidence

- Quaternius Ultimate Guns: 40 models, FBX/OBJ/Blend, licence CC0 → https://quaternius.com/packs/ultimategun.html
- Quaternius Animated Guns: 6 animated guns (P90, revolver, pistol, shotgun, sniper), CC0 → https://quaternius.com/packs/animatedguns.html
- Quaternius Sci-Fi Modular Gun Pack: 78 models, FBX/OBJ/glTF/Blend, CC0 → https://quaternius.com/packs/scifimodularguns.html
- Kenney: "all game assets on the asset pages are public domain licensed (CC0)", attribution not required → https://kenney.nl/support
- OGA "fps arms (rigged only)": CC0, 1.4 Mb 7z, ~4000 verts/8000 tris, 1024² texture, IK/handle/finger constraints → https://opengameart.org/content/fps-arms-rigged-only
- OGA "Low Poly FPS Rifle and Hands": CC0, 162.3 Kb zip, glTF/FBX/OBJ/Blend, shoot anim → https://opengameart.org/content/low-poly-fps-rifle-and-hands
- OGA "Low Poly Arms (Rigged)" by DevMops: CC0, 307.6 Kb zip, FBX + `.blend` (Rigify) + PNG texture → https://opengameart.org/content/low-poly-arms-rigged
- Free Firearm Sound Library: CC0 stated by creator, 194 Mb "Prepared SFX Library.7z", tags include pistol/revolver/shotgun/carbine/pump/bolt/semi/auto → https://opengameart.org/content/the-free-firearm-sound-library
- Brian MacIntosh reload SFX: CC0, three WAVs 18.5/22.6/26.7 Kb → https://opengameart.org/content/gun-reload-sound-effects
- section31 tracks: CC0, OGG 6.5 Mb / 6.7 Mb, "free to use" → https://opengameart.org/content/the-gears-of-progress , https://opengameart.org/content/dark-alleys-dark-times
- Rejected CC-BY(BY-SA) candidates: https://opengameart.org/content/futuristic-ambient , https://opengameart.org/content/sci-fi-ambient-crashed-ship , https://opengameart.org/content/q009s-weapon-sounds , https://opengameart.org/content/handling-guns , https://opengameart.org/content/collection-gun-sounds
- Repo facts: CC0-only rule + CREDITS requirement → `AGENTS.md:36`, `docs/PLAN.md:28`; current CC-BY models → `core/i18n.js:160,523`, `index.html:1441`; GLB normalisation notes → `core/weapons.js:10-11`, `core/weaponModel.js:5-6`.

## Unknowns

- No archives were downloaded (research role is read-only); Quaternius pack byte sizes and exact mesh filenames are **UNVERIFIED**.
- Which Free Firearm Sound Library files specifically cover SMG/belt-fed LMG is **UNVERIFIED** (page tags cover the other classes); expect a synth fallback for LMG per PLAN §6.
- OGA pages that returned only comments or an empty licence field through the text proxy — "Dark Ambient Loop 13", "Ambient Relaxing Loop", "Tragic ambient main menu", "Menu Music", "Gun reload sounds", "Chaingun, pistol, rifle, shotgun shots" — have **UNVERIFIED** licences; do not use until checked in a browser. ("Low Poly Arms (Rigged)" was re-checked and is confirmed CC0.)
- Freesound individual sound licences were not verified; excluded rather than risk a non-CC0 sample.
- Transcoded size targets (~1–2 Mb music, small shot clips) are planning estimates, not measured.
- poly.pizza per-model licences are mixed; the current CC-BY revolver/breacher/casing must be replaced before claiming CC0-only.
