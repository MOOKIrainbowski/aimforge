# Third-party assets

Policy (AGENTS.md §0): new assets MUST be CC0 or a licence that needs no permission. Every vendored file is
listed here with its source and licence. Research and pick list: `docs/research/assets.md` (R2).

## Code
| path | source | licence |
|------|--------|---------|
| `vendor/three/**` | three.js — https://threejs.org | MIT |

## Models (`vendor/models/`)
| file | used by | author / source | licence | status |
|------|---------|-----------------|---------|--------|
| `rifle.glb`, `carbine.glb`, `smg.glb`, `sniper.glb`, `shotgun.glb`, `pistol.glb` | rifle, carbine, smg, sniper, shotgun, pistol; placeholders for rifle2, lmg, smg2, pistol2 | Quaternius via poly.pizza | CC0 | replaced/upgraded in T3 |
| `revolver.glb`, `breacher.glb`, `casing.glb` | revolver, breacher, brass casings | Zsky / Poly by Google via poly.pizza | CC-BY | **must be replaced by CC0 in T3** (CC0-only rule); credited in the landing footer until then |

## Audio
None vendored yet. Gunshots and UI sounds are synthesized in `core/audio/`. Recorded samples arrive in T5.
