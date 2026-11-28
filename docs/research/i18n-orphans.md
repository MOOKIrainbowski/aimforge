# Which i18n keys are unreferenced, and which claims are stale?

## Answer

On `main`, 94 unique keys in `core/i18n.js` have no reference in `index.html`, `app/index.html`, or `core/**/*.js`; this count is per key, not doubled for English and Korean. The live tutorial welcome still says there are eight weapons, while the catalogue and current landing page show twelve. Recommend pruning the 94 unused key pairs in T8 and correcting the live tutorial copy; this report makes no code changes.

## Impact on this repo

Only `core/i18n.js` needs cleanup. Effort: S. The orphan keys group mostly into replaced landing-page sections, plus a few app-era labels. Dynamic `tutorial.*`, `weapon.*`, `weapon.class.*`, `skin.*`, `mode.*`, coach tips, loading labels, suggestion error labels, and conditional theme/action labels were counted as referenced.

## Orphan keys (94)

- Old landing copy: `cta.launch`, `cta.launchNav`, `cta.sub`, `cta.title`, `drills.eyebrow`, `drills.sub`, `drills.title`, `hero.captionMode`, `hero.captionStat`, `hero.eyebrow`, `hero.meta1`, `hero.meta2`, `hero.meta3`, `hero.secondaryBtn`, `hero.sub`, `hero.title.html`, `how.eyebrow`, `how.title`, `measure.coach.desc`, `measure.coach.title`, `measure.crosshair.desc`, `measure.crosshair.title`, `measure.desktop.desc`, `measure.desktop.title`, `measure.eyebrow`, `measure.history.desc`, `measure.history.title`, `measure.range.desc`, `measure.range.title`, `measure.sens.desc`, `measure.sens.title`, `measure.sub`, `measure.title`, `step1.desc`, `step1.title`, `step2.desc`, `step2.title`, `step3.desc`, `step3.title`, `strip.drills`, `strip.installs`, `strip.weapons`, `strip.zones`, `targets.eyebrow`, `targets.feel.desc`, `targets.feel.tag`, `targets.feel.title`, `targets.sub`, `targets.title`, `targets.zone.head`, `targets.zone.headDesc`, `targets.zone.legs`, `targets.zone.legsDesc`, `targets.zone.torso`, `weapons.accuracy.desc`, `weapons.accuracy.tag`, `weapons.accuracy.title`, `weapons.bloom.desc`, `weapons.bloom.tag`, `weapons.bloom.title`, `weapons.eyebrow`, `weapons.mode.auto`, `weapons.mode.bolt`, `weapons.mode.pump`, `weapons.mode.pump2`, `weapons.mode.semi`, `weapons.recoil.desc`, `weapons.recoil.tag`, `weapons.recoil.title`, `weapons.sub`, `weapons.title`, `yours.account.desc`, `yours.account.tag`, `yours.account.title`, `yours.local.desc`, `yours.local.tag`, `yours.local.title`.
- Other unused keys: `account.localBoard`, `account.needed`, `home.start`, `hud.ammo`, `landing.footer.credits`, `landing.footer.desktop`, `nav.drills`, `nav.measure`, `nav.targets`, `nav.weapons`, `suggestions.unavailable`, `summary.menu`, `summary.mode.gridshot`, `summary.mode.reaction`, `summary.mode.switching`, `summary.mode.tracking`, `summary.retry`.

## Stale claims

- **Live:** `tutorial.welcome.body` says ��eight weapons�� in English and Korean (`core/i18n.js:36,465`). Tutorial rendering builds `tutorial.${step.key}.body`, and the welcome step is active (`core/ui/tutorial.js:21,117-118`); update both languages to twelve. Current landing strings say twelve (`core/i18n.js:271,277`; `index.html:162,183`).
- **Orphaned:** `hero.sub` and `weapons.title` also say eight in both languages (`core/i18n.js:55,90,483,515`). `targets.feel.title/desc` says all sound is generated / there are no audio files in both languages (`core/i18n.js:118-119,542-543`). They are not referenced in the requested files, so these claims are stale catalogue text but not current UI copy. Vendored recordings are documented in `vendor/audio/CREDITS.md:10-46`.
- **Credits check:** the referenced `footer.credit` says Quaternius and OpenGameArt/Kenney are CC0 (`core/i18n.js:160,580`; `index.html:204`). That matches the current model and audio credits (`vendor/CREDITS.md:8-20`; `vendor/audio/CREDITS.md:1-3,19-46`). No CC-BY claim appears in the i18n strings; the only current credits note says older CC-BY assets were removed (`vendor/CREDITS.md:25`).

## Options compared

| Option | Pros | Cons | Risk |
|---|---|---|---|
| Keep unused keys | No change | Keeps obsolete bilingual copy | Low runtime risk; future editors may mistake it for live copy |
| Remove the 94 unused key pairs and fix the live tutorial count | Smaller dictionary and accurate tutorial | Requires deleting both language entries for each orphan | Low, provided references remain within the requested scan scope |

## Evidence

- Reference scan: `index.html`, `app/index.html`, all `core/**/*.js`, and both dictionaries in `core/i18n.js`; dynamic key prefixes and indirect key producers were included.
- Weapon count: `core/weapons.js` catalogue and `index.html:169,183` show twelve weapons.
- Audio and licence records: `vendor/audio/CREDITS.md`, `vendor/CREDITS.md`.

## Unknowns

- No repository tests were run; this was a read-only reference and copy audit. References outside the requested files (for example generated desktop copies or future integrations) were not part of the orphan definition.
