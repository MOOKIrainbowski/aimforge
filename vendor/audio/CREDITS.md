# Audio credits — T5

All files below are **CC0** (public domain dedication; attribution is optional but
recorded here for provenance). Nothing here requires a licence key, login or
runtime network access. Sources were downloaded once and only the selected,
transcoded clips are vendored.

Total new audio: **2,258,813 bytes (2.15 MiB)**, well under the 4 MB budget.

## Gunshots (`guns/*.ogg`)

Recordings are split into individual shot events, peak-normalised to -0.7 dBFS,
high-passed at 70 Hz, low-passed at 14 kHz, pitch/EQ-varied per weapon and
encoded as mono Ogg Vorbis (~3–17 KB per clip). Three variations per weapon are
played round-robin with per-play pitch jitter.

| Files | Source recording | Source page | Licence | Processing |
|-------|------------------|-------------|---------|------------|
| `guns/pistol_1.ogg`, `guns/pistol_2.ogg`, `guns/pistol_3.ogg` | `22 Pistol.wav` | https://opengameart.org/content/gunshots (kurt) | CC0 | 3 shots, pitch x1.00 |
| `guns/revolver_1.ogg`, `guns/revolver_2.ogg`, `guns/revolver_3.ogg` | `22 Magnum.wav` | https://opengameart.org/content/gunshots (kurt) | CC0 | 3 shots, pitch x0.97, +2 dB bass |
| `guns/breacher_1.ogg`, `guns/breacher_2.ogg`, `guns/breacher_3.ogg` | `Black Powder.wav` | https://opengameart.org/content/gunshots (kurt) | CC0 | 3 shots, pitch x0.90, +4 dB bass |
| `guns/smg2_1.ogg`, `guns/smg2_2.ogg`, `guns/smg2_3.ogg` | `Unkown.wav` | https://opengameart.org/content/gunshots (kurt) | CC0 | 3 shots, pitch x1.06, +4 dB treble |
| `guns/pistol2_1.ogg`, `guns/pistol2_2.ogg`, `guns/pistol2_3.ogg` | `cz.wav` | https://opengameart.org/content/gunshot-sounds (Tabasco) | CC0 | 3 shots, pitch x1.09, +3 dB treble |
| `guns/rifle_1.ogg`, `guns/rifle_2.ogg`, `guns/rifle_3.ogg` | `sks.wav` | https://opengameart.org/content/gunshot-sounds (Tabasco) | CC0 | 3 shots, pitch x1.00 |
| `guns/carbine_1.ogg`, `guns/carbine_2.ogg`, `guns/carbine_3.ogg` | `sks.wav` | https://opengameart.org/content/gunshot-sounds (Tabasco) | CC0 | 3 shots, pitch x1.08, +2 dB treble |
| `guns/rifle2_1.ogg`, `guns/rifle2_2.ogg`, `guns/rifle2_3.ogg` | `mosin.wav` | https://opengameart.org/content/gunshot-sounds (Tabasco) | CC0 | 3 shots, pitch x1.02 |
| `guns/sniper_1.ogg`, `guns/sniper_2.ogg`, `guns/sniper_3.ogg` | `mosin.wav` | https://opengameart.org/content/gunshot-sounds (Tabasco) | CC0 | 3 shots, pitch x0.94, +3 dB bass |
| `guns/shotgun_1.ogg`, `guns/shotgun_2.ogg`, `guns/shotgun_3.ogg` | `shotty.wav` | https://opengameart.org/content/gunshot-sounds (Tabasco) | CC0 | one recording, three pitch/EQ variants |
| `guns/smg_1.ogg`, `guns/smg_2.ogg`, `guns/smg_3.ogg` | `ak47.ogg` | https://opengameart.org/content/the-free-firearm-sound-library (Ben Jaszczak et al.) | CC0 (page states "CC0 NO RIGHTS RESERVED") | 3 shots, pitch x1.07, +3 dB treble |
| `guns/lmg_1.ogg`, `guns/lmg_2.ogg`, `guns/lmg_3.ogg` | `ak47.ogg` | https://opengameart.org/content/the-free-firearm-sound-library (Ben Jaszczak et al.) | CC0 (as above) | 3 shots, pitch x0.88, +4 dB bass; spin-up is a runtime rate, not an audio trick |

The Free Firearm Sound Library's 194 MB archive was **not** vendored; only its
Ogg preview was used, as permitted by the page's CC0 dedication. The SMG and
LMG are pitch/EQ treatments of the same recording — PLAN §6 (R-audio) anticipated
that belt-fed recordings are thin in CC0 libraries.

## Foley (`foley/*.ogg`)

| Files | Source | Source page | Licence | Processing |
|-------|--------|-------------|---------|------------|
| `foley/mag_out.ogg` | `clipload1.wav` | https://opengameart.org/content/gun-reload-sound-effects (Brian MacIntosh) | CC0 | trimmed, high-pass 90 Hz, Ogg |
| `foley/mag_in.ogg` | `clipload2.wav` | https://opengameart.org/content/gun-reload-sound-effects (Brian MacIntosh) | CC0 | as above |
| `foley/shell.ogg` | `singlebullet1.wav` | https://opengameart.org/content/gun-reload-sound-effects (Brian MacIntosh) | CC0 | as above |
| `foley/cycle.ogg` | `click_001.ogg` | https://opengameart.org/content/interface-sounds (Kenney, mirrored on OpenGameArt) | CC0 | copied unchanged |
| `foley/belt.ogg` | `click_004.ogg` | https://opengameart.org/content/interface-sounds (Kenney) | CC0 | copied unchanged |
| `foley/dry.ogg` | `close_001.ogg` | https://opengameart.org/content/interface-sounds (Kenney) | CC0 | copied unchanged |

## UI / confirms (`ui/*.ogg`)

All seven come from Kenney's *Interface Sounds*, CC0, mirrored at
https://opengameart.org/content/interface-sounds (Kenney's own licence statement:
https://kenney.nl/support). They are copied unchanged:

`ui/click.ogg` ← `click_002.ogg` · `ui/confirm.ogg` ← `confirmation_001.ogg` ·
`ui/back.ogg` ← `back_001.ogg` · `ui/complete.ogg` ← `confirmation_003.ogg` ·
`ui/expire.ogg` ← `error_001.ogg` · `ui/hit.ogg` ← `glass_001.ogg` ·
`ui/headshot.ogg` ← `glass_003.ogg`.

## Menu music (`music/menu.ogg`)

`S31-The Gears of Progress.ogg` by section31,
https://opengameart.org/content/the-gears-of-progress — CC0 ("No copyright
necessary, but if you are feeling generous, credit Section 31 -Tech").
The 6.5 MB stereo source was resampled to 44.1 kHz mono at ~77 kb/s,
high-passed at 35 Hz and low-passed at 16 kHz; no fade was baked in so the
loop does not leave a silent gap. 1,742,372 bytes.
