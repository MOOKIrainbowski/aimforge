# P3 concept art index (`docs/game/art/`)

Original designs only (no real insignia, units, places). Blockouts are Blender 5.3 primitives; sheets are HTML in `src/` exported to PNG.

| Image | What |
|---|---|
| `soldier_sheet.png` | Soldier model sheet: front / side / back / 3-4 with kit callouts and material colours |
| `map_blockout.png` | Saint-Clair-des-Haies top view with 6 zone labels + 3 eye-level views |
| `mood_board.png` | Palette, materials (CC0 source classes), light and atmosphere |
| `ui_mockups.png` | HUD: normal HP bar, critical (≤ 35) bar, F prompts, quick-slots, kill feed, pause, summary |
| `_raw/soldier_{front,side,back,3q}.png` | Blender renders, 800×1200 |
| `_raw/map_top.png` | Top-down render, 1600×1600 |
| `_raw/map_eye_{drop,crossroads,tower}.png` | Eye-level renders, 1600×900 (drop = player spawn, crossroads = plaza to church, tower = from above the bell tower) |

## Rebuild
Blender path: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`; use absolute output paths.
```
blender --background --python tools/blender/concept/soldier_sheet.py -- <abs>/docs/game/art/_raw
blender --background --python tools/blender/concept/village_blockout.py -- <abs>/docs/game/art/_raw
node tools/blender/concept/export_sheets.js     # HTML sheets (src/*.html) -> PNG; needs playwright in node_modules
```
