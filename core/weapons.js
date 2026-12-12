// The single source of truth for every weapon in the range: which model it
// wears, how it shoots, how accurate it is, how it kicks, how it sounds, and
// where it sits in view. Everything else (viewmodel, firing pipeline, HUD,
// select screen, recoil trainer, casing ejection) reads from here, so adding
// a weapon is one entry plus a .glb rather than edits scattered across
// modules.
//
// Model orientation notes — the source .glb files come from different
// exports and do not all agree on which axis the barrel runs along:
//   - Quaternius exports (FBX2glTF): Y-up, barrel along +X  -> yaw +90deg
//   - Quaternius exports with the muzzle down -X            -> yaw -90deg (smg2)
//   - the LMG, kitbashed in Blender from a model built along +Z -> yaw 180deg
// `modelYaw` is that correction, measured per file rather than assumed (see
// tools/blender/build_models.py, which measures each barrel end and is
// calibrated against the original eight).
// It is a fact about the asset, not a stylistic choice.

const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// The four data blocks each weapon carries, and what the numbers mean
// ---------------------------------------------------------------------------
//
// FIRE MODES
//   auto  - hold to keep firing at `rpm`
//   semi  - one shot per click, still rate-limited by `rpm`
//   bolt  - one shot per click plus a mandatory `cycleMs` action afterwards
//   pump  - same as bolt; separate id only so the UI can label it correctly
//   burst - one click fires `burst.count` rounds `burst.intervalMs` apart;
//           `rpm` then gates the next burst (see WeaponRuntime.nextIntervalMs)
//
// `spinUpMs` > 0 (the LMG): sustained fire opens at a fraction of `rpm` and
// reaches full rate after this many ms; releasing the trigger spins it down.
//
// CLASS / SKIN / ANIM - `class` groups weapons for the select screen and is
// what "one new gun per class" counted (pistol, smg, rifle, lmg, shotgun,
// sniper). `skin` is the one alternative finish each weapon has: a material
// override (tint, procedural `pattern`, PBR metalness/roughness) applied by
// core/weaponAssets.js (T3), plus the animation profile the skin uses instead
// of the weapon's own `anim`. Profile ids are implemented in core/viewmodel.js
// (T4): standard, flourish, speed, tactical, heavy. T4 also adds grip anchors.
//
// `spreadDeg` is the half-angle of the pellet cone and only ever applies to
// multi-pellet weapons — it decides how wide a shell's pattern is, and is
// separate from `accuracy` below, which decides where the pattern is centred.
//
// ACCURACY (`accuracy`) — the Valorant-style firing-error model. Total error
// for a shot is a base term plus accumulated bloom:
//
//   base   linear blend from `hipDeg` to `adsDeg` by how far into ADS the
//          player is. This is the knob that makes a weapon demand aiming
//          down sights: the sniper's 6 degrees of hip error is roughly a
//          metre of miss at range, which is the "you cannot shoot this from
//          the hip" the mode is for.
//   bloom  `bloomDeg` added per shot fired in sequence, capped at
//          `maxBloomDeg`, bleeding off at `recoverPerSec` degrees a second
//          once the trigger is released. Bloom starts at zero, so the first
//          shot after any pause carries only the base term — tap-firing
//          stays a test of aim, and only sustained fire is punished.
//
// TUNING NOTE, learned the hard way: recovery runs continuously, including
// during the gap between two shots of sustained fire. So bloom only actually
// accumulates when
//
//     bloomDeg  >  recoverPerSec * (60 / rpm)
//
// Miss that and a weapon's bloom silently does nothing at all — it recovers
// between shots as fast as firing adds it, and the numbers look reasonable
// while having no effect whatsoever. That is why `bloomDeg` is much larger
// than the per-shot growth it produces: most of it is spent cancelling the
// recovery that happens in the same interval.
//
// The same arithmetic means `maxBloomDeg` is never what a shot carries.
// The cap is what the runtime stores; by the time the next round leaves,
// one interval of recovery has already come off it, so the worst error a
// player can actually feel is
//
//     maxBloomDeg  -  recoverPerSec * (60 / rpm)
//
// which for the rifle is 1.67 degrees, not 2.1. Tune against that number.
// `node tools/tune_weapons.js` prints it per weapon, along with how many
// rounds it takes to get there, and asserts the whole set of intentions
// below still holds.
//
// Bolt and pump weapons are the deliberate exception: their action forces a
// gap far longer than the recovery time, so bloom always clears between
// shots and the base term is the whole story for them.
//
// Deliberately, base error is never zero for hip fire but *is* zero (or
// near) in ADS on the precision weapons. A trainer measuring aim must not
// inject randomness into a well-aimed shot; the error here is a cost of
// firing badly, not noise on firing well.
//
// The ordering of these numbers is the weapons' identities, and is asserted
// rather than left to drift. From the hip the revolver is the most exact
// thing in the range and the SMG the most forgiving automatic — it is the
// weapon you shoot while moving, and aiming it barely helps (0.34 hip
// against 0.28 aimed), because what an SMG really pays for volume is bloom:
// the highest cap in the range, reached in a couple of seconds of holding
// the trigger. Scoped, the order inverts — the long weapons are exact and
// the SMG is the loosest thing you can aim.
//
// SOUND (`sound`) — the layers of one gunshot, synthesized in
// core/audio/gunshot.js. Sizes are per weapon so a breacher booms, an SMG
// chatters and a revolver bangs, all from the same code:
//   click  ms of very bright noise: the blast's leading edge, "closeness"
//   crack  the report, a band of noise sweeping down as the wave dulls
//   body   the expanding gas, as filtered noise (not a tone — a tone here
//          is what makes a synthesized gunshot sound like a synthesizer)
//   punch  the low sine you feel underneath, 26-170 Hz
//   tail   the shot leaving the room, sent hard into the shared reverb
//   mech   the action working a beat later; null on bolt/pump weapons,
//          whose action is its own sound (see playCycleSound)
//   drive  how hard this weapon's own saturator is pushed
//   reverb how much of it the room gets back
//
// VIEW (`viewLength`, `viewOffsetY`, `viewWidth`) — `viewLength` scales the normalised
// model so weapons read correctly in size *relative to each other*.
// `viewOffsetY` raises the hip-fire hold; handguns need it because they are
// short enough to hang below the frame at the shared hold height. It applies
// to the hip pose only — the aimed pose is derived from the scope lens and
// must not be nudged out from under it.
// `viewLength` follows real-world length (T15, human 2026-11-29: the Warden
// and the sniper read as toys next to the rest): 3.0 units per metre since
// T16 (was 2.4; human: bigger, more realistic) — AK 0.88 m → 2.64, M4 0.84 →
// 2.53, bolt sniper 1.20 → 3.6, DMR/LMG 1.10 → 3.3, pump 1.00 → 3.0, SMGs
// 0.55–0.60 → 1.65–1.8, sawed-off 0.63 → 1.88.
// Handguns get the usual first-person 1.8x so they stay readable (pistol
// 0.20 m → 1.1, revolver 0.28 m → 1.51). The arms use the same scale
// (core/hands.js ARM_SCALE), so a hand is still a hand next to every gun.
// `viewWidth` (F4) is back to 1 for every weapon: stretching x squashed
// round muzzles and scopes into ovals (human 2026-11-29); bigger guns now
// carry the weight instead.
//
// RELOAD (`reload.kind`, v2→v3) — which choreography core/reloadAnim.js plays
// over `reloadMs`: mag (drop + insert + charge), boltMag (sniper), tube
// (shells one by one, then pump), breakOpen (barrels hinge, two shells),
// revolver (cylinder out, speed-loader), box (LMG cover + belt box).
// `skin.model` is the skin's own .glb (vendor/models/skins/<model>-v4.glb, T25 v4).
// `model` points at the T17 `-v3` files: v2 meshes with capped part seams,
// uniform scales, and rebuilt skins (mag, slide, bolt, pump, barrels, cylinder, box, cover split out).
//
// GRIPS (`grips`, T9) — where core/hands.js puts each hand, in the normalised
// model frame (length 1, muzzle −Z, y up), read off side occupancy maps.
// `y`/`z` aim a ray at the mesh from the side the palm presses on; the palm
// lands where the ray hits. right.kind "trigger": palm on the grip's right
// side, `rake` = the hand's long axis below the bore (deg; negative = up:
// with the forearm coming from below, a real grip points the hand forward
// and up and the pistol grip's angle takes the rest). left.kind "under": palm up
// under the handguard/pump, fingers yawed `yaw` deg to the right; "side": palm
// on the left of a pistol grip or magazine, raked like the grip.
export const WEAPONS = {
  rifle: {
    id: "rifle",
    class: "rifle",
    anim: "standard",
    skin: { id: "rifle_ember", model: "skins/rifle_ember-v4", material: { albedoTint: "#8a3b1e", pattern: "worn", metalness: 0.55, roughness: 0.45 }, anim: "tactical" },
    burst: null,
    spinUpMs: 0,
    model: "rifle-v3",
    modelYaw: 90 * DEG,
    viewLength: 2.64,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "mag" },
    grips: { right: { kind: "trigger", y: -0.02, z: 0.21, rake: 10, yaw: -10 }, left: { kind: "under", y: 0.083, z: -0.15, yaw: 55, pitch: 45 } },
    fireMode: "auto",
    rpm: 640,
    pellets: 1,
    spreadDeg: 0,
    magazine: 30,
    reloadMs: 2100,
    cycleMs: 0,
    adsFov: 30,
    accuracy: { hipDeg: 0.5, adsDeg: 0.06, bloomDeg: 0.65, maxBloomDeg: 2.1, recoverPerSec: 4.6 },
    // Per-shot (dx, dy) view punches in radians, applied straight to the
    // look controller's yaw/pitch, so a punch feels like a real camera kick
    // rather than a scripted animation.
    //
    // An automatic's pattern runs the full magazine — see the note above on
    // why a short one is worse than it looks. The shape is deliberate and is
    // the same three-act shape real patterns have: a hard vertical climb for
    // the first few rounds, a walk to one side as the muzzle starts to
    // wander, then a swing back across with the vertical mostly spent. That
    // is what makes a pattern learnable rather than merely punishing: it
    // asks for two axes of compensation, in an order you can rehearse.
    recoilPattern: [
      { dx: 0.001, dy: 0.0136 }, { dx: 0.0021, dy: 0.0131 }, { dx: 0.0007, dy: 0.0127 },
      { dx: -0.001, dy: 0.0122 }, { dx: 0.0035, dy: 0.0108 }, { dx: 0.0035, dy: 0.0102 },
      { dx: 0.0035, dy: 0.0096 }, { dx: 0.0035, dy: 0.0089 }, { dx: 0.0035, dy: 0.0083 },
      { dx: 0.0035, dy: 0.0077 }, { dx: -0.0073, dy: 0.007 }, { dx: -0.0073, dy: 0.0067 },
      { dx: -0.0073, dy: 0.0064 }, { dx: -0.0073, dy: 0.0061 }, { dx: -0.0073, dy: 0.0058 },
      { dx: -0.0073, dy: 0.0055 }, { dx: -0.0073, dy: 0.0051 }, { dx: -0.0073, dy: 0.0048 },
      { dx: -0.0073, dy: 0.0045 }, { dx: 0.0066, dy: 0.0042 }, { dx: 0.0066, dy: 0.004 },
      { dx: 0.0066, dy: 0.0038 }, { dx: 0.0066, dy: 0.0037 }, { dx: 0.0066, dy: 0.0035 },
      { dx: 0.0066, dy: 0.0033 }, { dx: 0.0066, dy: 0.0031 }, { dx: -0.0035, dy: 0.0028 },
      { dx: 0.0028, dy: 0.0028 }, { dx: -0.0035, dy: 0.0028 }, { dx: 0.0028, dy: 0.0028 },
    ],
    kick: { back: 0.055, rise: 0.016, pitch: 0.16, roll: 0.05, settleMs: 165 },
    sound: {
      gain: 0.95,
      drive: 0.48,
      reverb: 0.6,
      click: { hz: 6000, ms: 8, gain: 0.55 },
      crack: { hz: 2300, hzEnd: 620, ms: 46, gain: 0.95, q: 0.85 },
      body: { hz: 760, hzEnd: 190, ms: 120, gain: 0.92 },
      punch: { hz: 124, hzEnd: 46, ms: 155, gain: 0.82 },
      tail: { hz: 1200, hzEnd: 210, ms: 480, gain: 0.34 },
      mech: { hz: 3400, ms: 20, gain: 0.15, delayMs: 32 },
    },
  },

  carbine: {
    id: "carbine",
    class: "rifle",
    anim: "standard",
    skin: { id: "carbine_glacier", model: "skins/carbine_glacier-v4", material: { albedoTint: "#9fc3d9", pattern: "camo", metalness: 0.3, roughness: 0.6 }, anim: "speed" },
    burst: null,
    spinUpMs: 0,
    model: "carbine-v3",
    modelYaw: 90 * DEG,
    viewLength: 2.53,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "mag" },
    grips: { right: { kind: "trigger", y: -0.05, z: 0.22, rake: 10, yaw: -10 }, left: { kind: "under", y: 0.082, z: -0.09, yaw: 55, pitch: 45 } },
    fireMode: "auto",
    rpm: 780,
    pellets: 1,
    spreadDeg: 0,
    magazine: 25,
    reloadMs: 1950,
    cycleMs: 0,
    adsFov: 32,
    accuracy: { hipDeg: 0.44, adsDeg: 0.09, bloomDeg: 0.63, maxBloomDeg: 2.4, recoverPerSec: 5.3 },
    recoilPattern: [
      { dx: -0.0009, dy: 0.0108 }, { dx: 0.0017, dy: 0.0104 }, { dx: 0.0024, dy: 0.0099 },
      { dx: 0.001, dy: 0.0094 }, { dx: -0.0066, dy: 0.0087 }, { dx: -0.0066, dy: 0.0083 },
      { dx: -0.0066, dy: 0.0079 }, { dx: -0.0066, dy: 0.0075 }, { dx: -0.0066, dy: 0.0071 },
      { dx: -0.0066, dy: 0.0066 }, { dx: 0.007, dy: 0.0059 }, { dx: 0.007, dy: 0.0057 },
      { dx: 0.007, dy: 0.0054 }, { dx: 0.007, dy: 0.0052 }, { dx: 0.007, dy: 0.0049 },
      { dx: 0.007, dy: 0.0047 }, { dx: 0.007, dy: 0.0044 }, { dx: 0.007, dy: 0.0042 },
      { dx: -0.0052, dy: 0.0035 }, { dx: -0.0052, dy: 0.0035 }, { dx: -0.0052, dy: 0.0035 },
      { dx: -0.0052, dy: 0.0035 }, { dx: -0.0052, dy: 0.0035 }, { dx: -0.0052, dy: 0.0035 },
      { dx: -0.0052, dy: 0.0035 },
    ],
    kick: { back: 0.05, rise: 0.014, pitch: 0.145, roll: 0.06, settleMs: 150 },
    sound: {
      gain: 0.9,
      drive: 0.44,
      reverb: 0.52,
      click: { hz: 6500, ms: 7, gain: 0.55 },
      crack: { hz: 2700, hzEnd: 740, ms: 38, gain: 0.92, q: 0.95 },
      body: { hz: 880, hzEnd: 225, ms: 100, gain: 0.85 },
      punch: { hz: 140, hzEnd: 54, ms: 130, gain: 0.74 },
      tail: { hz: 1350, hzEnd: 240, ms: 400, gain: 0.3 },
      mech: { hz: 3500, ms: 18, gain: 0.15, delayMs: 28 },
    },
  },

  smg: {
    id: "smg",
    class: "smg",
    anim: "standard",
    skin: { id: "smg_neon", model: "skins/smg_neon-v5", material: { albedoTint: "#36e0c2", pattern: "stripe", metalness: 0.4, roughness: 0.35 }, anim: "flourish" },
    burst: null,
    spinUpMs: 0,
    model: "smg-v5",
    modelYaw: 90 * DEG,
    viewLength: 1.8,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "mag" },
    grips: { right: { kind: "trigger", y: -0.06, z: 0.07, rake: 10, yaw: -10 }, left: { kind: "under", y: 0.094, z: -0.2, yaw: 55, pitch: 45 } },
    fireMode: "auto",
    rpm: 950,
    pellets: 1,
    spreadDeg: 0,
    magazine: 32,
    reloadMs: 1750,
    cycleMs: 0,
    adsFov: 40,
    accuracy: { hipDeg: 0.34, adsDeg: 0.28, bloomDeg: 0.76, maxBloomDeg: 3.3, recoverPerSec: 8.2 },
    recoilPattern: [
      { dx: 0.0014, dy: 0.0084 }, { dx: 0.0024, dy: 0.008 }, { dx: -0.0017, dy: 0.0077 },
      { dx: -0.0028, dy: 0.0073 }, { dx: 0.0021, dy: 0.007 }, { dx: 0.0052, dy: 0.0063 },
      { dx: 0.0052, dy: 0.0061 }, { dx: 0.0052, dy: 0.0058 }, { dx: 0.0052, dy: 0.0056 },
      { dx: 0.0052, dy: 0.0054 }, { dx: 0.0052, dy: 0.0052 }, { dx: 0.0052, dy: 0.005 },
      { dx: 0.0052, dy: 0.0048 }, { dx: 0.0052, dy: 0.0045 }, { dx: -0.007, dy: 0.0042 },
      { dx: -0.007, dy: 0.0041 }, { dx: -0.007, dy: 0.004 }, { dx: -0.007, dy: 0.0038 },
      { dx: -0.007, dy: 0.0037 }, { dx: -0.007, dy: 0.0036 }, { dx: -0.007, dy: 0.0035 },
      { dx: -0.007, dy: 0.0034 }, { dx: -0.007, dy: 0.0033 }, { dx: -0.007, dy: 0.0031 },
      { dx: 0.0052, dy: 0.0028 }, { dx: 0.0052, dy: 0.0028 }, { dx: 0.0052, dy: 0.0028 },
      { dx: 0.0052, dy: 0.0028 }, { dx: 0.0052, dy: 0.0028 }, { dx: 0.0052, dy: 0.0028 },
      { dx: 0.0052, dy: 0.0028 }, { dx: 0.0052, dy: 0.0028 },
    ],
    kick: { back: 0.036, rise: 0.01, pitch: 0.11, roll: 0.07, settleMs: 115 },
    // Short and dry on purpose: at 950rpm a long tail on every shot stacks
    // into an undifferentiated roar instead of a rate of fire you can hear.
    sound: {
      gain: 0.72,
      drive: 0.34,
      reverb: 0.3,
      click: { hz: 6800, ms: 5, gain: 0.44 },
      crack: { hz: 3000, hzEnd: 900, ms: 28, gain: 0.78, q: 1.0 },
      body: { hz: 1050, hzEnd: 300, ms: 62, gain: 0.66 },
      punch: { hz: 170, hzEnd: 70, ms: 80, gain: 0.58 },
      tail: { hz: 1600, hzEnd: 320, ms: 180, gain: 0.2 },
      mech: { hz: 3600, ms: 18, gain: 0.16, delayMs: 26 },
    },
  },

  sniper: {
    id: "sniper",
    class: "sniper",
    anim: "standard",
    skin: { id: "sniper_dune", model: "skins/sniper_dune-v4", material: { albedoTint: "#b89a63", pattern: "camo", metalness: 0.2, roughness: 0.75 }, anim: "tactical" },
    burst: null,
    spinUpMs: 0,
    model: "sniper-v3",
    modelYaw: 90 * DEG,
    viewLength: 3.6,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "boltMag" },
    grips: { right: { kind: "trigger", y: -0.05, z: 0.26, rake: 10, yaw: -10 }, left: { kind: "under", y: 0.01, z: 0.04, yaw: 55, pitch: 45 } },
    fireMode: "bolt",
    rpm: 60,
    pellets: 1,
    spreadDeg: 0,
    magazine: 5,
    reloadMs: 2900,
    // The requested "reload after every shot" — a bolt cycle the player has
    // to wait out between shots, on top of the magazine reload.
    cycleMs: 1200,
    adsFov: 12,
    // Six degrees of hip error is about a metre of miss at range: this
    // weapon is deliberately unusable unless scoped, and dead-on the moment
    // it is. Bloom recovers well inside the bolt cycle, so a scoped sniper
    // is never fighting its own error.
    accuracy: { hipDeg: 6.0, adsDeg: 0.0, bloomDeg: 0.5, maxBloomDeg: 3.0, recoverPerSec: 1.5 },
    recoilPattern: [{ dx: 0.0, dy: 0.052 }],
    kick: { back: 0.13, rise: 0.03, pitch: 0.34, roll: 0.03, settleMs: 340 },
    // Whipcrack over rolling thunder — the longest tail in the range.
    sound: {
      gain: 1.25,
      drive: 0.66,
      reverb: 1.0,
      click: { hz: 7200, ms: 10, gain: 0.8 },
      crack: { hz: 2050, hzEnd: 380, ms: 105, gain: 1.15, q: 0.65 },
      body: { hz: 560, hzEnd: 125, ms: 260, gain: 1.15 },
      punch: { hz: 86, hzEnd: 30, ms: 330, gain: 1.15 },
      tail: { hz: 1000, hzEnd: 105, ms: 1150, gain: 0.62 },
      mech: null,
    },
  },

  shotgun: {
    id: "shotgun",
    class: "shotgun",
    anim: "standard",
    skin: { id: "shotgun_oak", model: "skins/shotgun_oak-v4", material: { albedoTint: "#6b4a2b", pattern: "wood", metalness: 0.1, roughness: 0.7 }, anim: "heavy" },
    burst: null,
    spinUpMs: 0,
    model: "shotgun-v3",
    modelYaw: 90 * DEG,
    viewLength: 3.0,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "tube" },
    grips: { right: { kind: "trigger", y: -0.005, z: 0.29, rake: 10, yaw: -10 }, left: { kind: "under", y: 0.0, z: -0.12, yaw: 55, pitch: 45 } },
    fireMode: "pump",
    rpm: 90,
    pellets: 9,
    spreadDeg: 2.6,
    magazine: 6,
    reloadMs: 3000,
    cycleMs: 720,
    adsFov: 46,
    accuracy: { hipDeg: 0.9, adsDeg: 0.45, bloomDeg: 1.0, maxBloomDeg: 1.8, recoverPerSec: 1.0 },
    recoilPattern: [{ dx: 0.0, dy: 0.04 }],
    kick: { back: 0.11, rise: 0.026, pitch: 0.3, roll: 0.04, settleMs: 300 },
    sound: {
      gain: 1.2,
      drive: 0.6,
      reverb: 0.9,
      click: { hz: 4200, ms: 13, gain: 0.6 },
      crack: { hz: 1300, hzEnd: 320, ms: 80, gain: 1.0, q: 0.6 },
      body: { hz: 480, hzEnd: 120, ms: 215, gain: 1.15 },
      punch: { hz: 80, hzEnd: 30, ms: 300, gain: 1.1 },
      tail: { hz: 780, hzEnd: 130, ms: 820, gain: 0.52 },
      mech: null,
    },
  },

  breacher: {
    id: "breacher",
    class: "shotgun",
    anim: "standard",
    skin: { id: "breacher_rust", model: "skins/breacher_rust-v4", material: { albedoTint: "#7a4a32", pattern: "worn", metalness: 0.6, roughness: 0.8 }, anim: "heavy" },
    burst: null,
    spinUpMs: 0,
    model: "breacher-v3",
    modelYaw: 90 * DEG,
    viewLength: 1.88,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "breakOpen" },
    grips: { right: { kind: "trigger", y: -0.08, z: 0.44, rake: 10, yaw: -10, gap: 0.012 }, left: { kind: "under", y: 0.034, z: -0.05, yaw: 55, pitch: 45 } },
    fireMode: "pump",
    rpm: 150,
    pellets: 12,
    spreadDeg: 4.4,
    magazine: 2,
    reloadMs: 2100,
    cycleMs: 420,
    adsFov: 52,
    accuracy: { hipDeg: 1.4, adsDeg: 0.9, bloomDeg: 0.9, maxBloomDeg: 2.2, recoverPerSec: 1.4 },
    recoilPattern: [{ dx: 0.0, dy: 0.05 }],
    kick: { back: 0.125, rise: 0.03, pitch: 0.33, roll: 0.02, settleMs: 320 },
    sound: {
      gain: 1.3,
      drive: 0.7,
      reverb: 1.0,
      click: { hz: 3600, ms: 15, gain: 0.62 },
      crack: { hz: 1050, hzEnd: 260, ms: 95, gain: 1.05, q: 0.55 },
      body: { hz: 400, hzEnd: 100, ms: 250, gain: 1.25 },
      punch: { hz: 68, hzEnd: 26, ms: 340, gain: 1.2 },
      tail: { hz: 700, hzEnd: 110, ms: 950, gain: 0.58 },
      mech: null,
    },
  },

  pistol: {
    id: "pistol",
    class: "pistol",
    anim: "standard",
    skin: { id: "pistol_ivory", model: "skins/pistol_ivory-v4", material: { albedoTint: "#e8e2d4", pattern: "solid", metalness: 0.3, roughness: 0.4 }, anim: "flourish" },
    burst: null,
    spinUpMs: 0,
    model: "pistol-v3",
    modelYaw: 90 * DEG,
    viewLength: 0.6,
    // Handguns are short enough to sit below the frame at the shared hold
    // height — they read as dropped rather than carried without this.
    viewOffsetY: 0.11,
    viewWidth: 1,
    reload: { kind: "mag" },
    grips: { scale: 1, right: { kind: "trigger", gap: 0.103, roll: 25.872, yaw: -12.755, rake: -13.235, dz: 0.071, dy: -0.045, gap: 0.103, roll: 25.872, yaw: -12.755, rake: -13.235, dz: 0.071, dy: -0.045, gap: 0.103, roll: 25.872, yaw: -12.755, rake: -12.235, dz: 0.075, dy: -0.045, gap: 0.103, roll: 25.872, yaw: -12.755, rake: -12.235, dz: 0.075, dy: -0.045, gap: 0.103, roll: 25.872, yaw: -14.755, rake: -12.235, dz: 0.067, dy: -0.045, gap: 0.103, roll: 27.872, yaw: -14.755, rake: -12.235, dz: 0.067, dy: -0.045, gap: 0.103, roll: 27.872, yaw: -14.755, rake: -12.235, dz: 0.067, dy: -0.045, gap: 0.103, roll: 27.872, yaw: -14.755, rake: -12.235, dz: 0.067, dy: -0.045, gap: 0.103, roll: 27.872, yaw: -14.755, rake: -8.235, dz: 0.067, dy: -0.045, gap: 0.103, roll: 27.872, yaw: -14.755, rake: -8.235, dz: 0.067, dy: -0.045, gap: 0.103, roll: 27.872, yaw: -14.755, rake: -8.235, dz: 0.037, dy: -0.015, gap: 0.103, roll: 19.872, yaw: -14.755, rake: -0.235, dz: 0.037, dy: -0.015, gap: 0.083, roll: 19.872, yaw: -14.755, rake: -0.235, dz: 0.037, dy: -0.045, gap: 0.093, roll: 19.872, yaw: -14.755, rake: -16.235, dz: 0.052, dy: -0.045, gap: 0.093, roll: 19.872, yaw: -14.755, rake: -16.235, dz: 0.067, dy: -0.045, gap: 0.083, roll: 19.872, yaw: -14.755, rake: -16.235, dz: 0.067, dy: -0.045, gap: 0.083, roll: 19.872, yaw: -14.755, rake: -16.235, dz: 0.067, dy: -0.045, gap: 0.083, roll: 19.872, yaw: -14.755, rake: -16.235, dz: 0.067, dy: -0.045, gap: 0.083, roll: 19.872, yaw: -14.755, rake: -16.235, dz: 0.067, dy: -0.075, gap: 0.093, roll: 19.872, yaw: -14.755, rake: -16.235, dz: 0.052, dy: -0.043, y: -0.06, z: 0.37, dy: -0.045, dz: 0.037, rake: -8.235, yaw: -22.755, gap: 0.063, roll: 11.872, thumb: { curl: [0.427, -0.001, 0.059], out: -0.775 } }, left: { kind: "side", gap: 0.095, roll: -25.899, yaw: 7.165, rake: 19.434, z: 0.428, y: -0.105, gap: 0.095, roll: -25.899, yaw: 7.165, rake: 19.434, z: 0.428, y: -0.105, gap: 0.095, roll: -25.899, yaw: 6.165, rake: 19.434, z: 0.428, y: -0.105, gap: 0.095, roll: -25.899, yaw: 6.165, rake: 19.434, z: 0.428, y: -0.105, gap: 0.095, roll: -25.899, yaw: 6.165, rake: 19.434, z: 0.428, y: -0.105, gap: 0.095, roll: -25.899, yaw: 6.165, rake: 21.434, z: 0.428, y: -0.105, gap: 0.095, roll: -25.899, yaw: 6.165, rake: 21.434, z: 0.428, y: -0.105, gap: 0.095, roll: -25.899, yaw: 6.165, rake: 21.434, z: 0.443, y: -0.105, gap: 0.095, roll: -29.899, yaw: 6.165, rake: 21.434, z: 0.443, y: -0.105, gap: 0.095, roll: -29.899, yaw: 6.165, rake: 21.434, z: 0.443, y: -0.105, gap: 0.095, roll: -29.899, yaw: -1.835, rake: 21.434, z: 0.443, y: -0.105, gap: 0.095, roll: -21.899, yaw: -1.835, rake: 21.434, z: 0.443, y: -0.105, gap: 0.075, roll: -13.899, yaw: 6.165, rake: 13.434, z: 0.443, y: -0.135, gap: 0.085, roll: -17.899, yaw: -9.835, rake: -10.566, z: 0.443, y: -0.105, gap: 0.085, roll: -13.899, yaw: -9.835, rake: -10.566, z: 0.443, y: -0.105, gap: 0.075, roll: -13.899, yaw: -9.835, rake: -10.566, z: 0.443, y: -0.105, gap: 0.075, roll: -13.899, yaw: -9.835, rake: -10.566, z: 0.443, y: -0.105, gap: 0.075, roll: -13.899, yaw: -1.835, rake: -2.566, z: 0.443, y: -0.105, gap: 0.075, roll: -13.899, yaw: -1.835, rake: 5.434, z: 0.443, y: -0.105, gap: 0.085, roll: -21.899, yaw: -1.835, rake: -10.566, z: 0.443, y: -0.103, y: -0.135, z: 0.413, rake: 13.434, yaw: 6.165, roll: -13.899, gap: 0.055, thumb: { curl: [1.308, -0.132, 0.909], out: -0.973 } } }, // T23: hand scale + placement fitted to the grip (contact, no penetration); thumb lies along the frame; right y/z stay the hold anchor (viewmodel.js), dy/dz move the hand only
    fireMode: "semi",
    rpm: 420,
    pellets: 1,
    spreadDeg: 0,
    magazine: 12,
    reloadMs: 1600,
    cycleMs: 0,
    adsFov: 42,
    accuracy: { hipDeg: 0.45, adsDeg: 0.1, bloomDeg: 1.0, maxBloomDeg: 2.0, recoverPerSec: 5.0 },
    recoilPattern: [
      { dx: 0.0, dy: 0.014 },
      { dx: 0.002, dy: 0.013 },
      { dx: -0.003, dy: 0.012 },
    ],
    kick: { back: 0.04, rise: 0.014, pitch: 0.2, roll: 0.03, settleMs: 145 },
    sound: {
      gain: 0.85,
      drive: 0.4,
      reverb: 0.45,
      click: { hz: 6200, ms: 7, gain: 0.5 },
      crack: { hz: 2600, hzEnd: 780, ms: 40, gain: 0.85, q: 0.9 },
      body: { hz: 900, hzEnd: 240, ms: 95, gain: 0.8 },
      punch: { hz: 150, hzEnd: 58, ms: 120, gain: 0.7 },
      tail: { hz: 1400, hzEnd: 260, ms: 320, gain: 0.26 },
      mech: { hz: 3200, ms: 26, gain: 0.2, delayMs: 42 },
    },
  },

  revolver: {
    id: "revolver",
    class: "pistol",
    anim: "standard",
    skin: { id: "revolver_gilded", model: "skins/revolver_gilded-v4", material: { albedoTint: "#c9a24a", pattern: "engraved", metalness: 0.9, roughness: 0.25 }, anim: "flourish" },
    burst: null,
    spinUpMs: 0,
    // New file name, not the old one: /vendor/ is served immutable for a year (vercel.json),
    // so a model replaced under its old name would never reach returning players.
    model: "revolver-v3",
    modelYaw: 90 * DEG,
    viewLength: 0.84,
    // Raised in T4 so the hand on its rear grip shows at hip (it sat below the frame).
    viewOffsetY: 0.24,
    viewWidth: 1,
    reload: { kind: "revolver" },
    grips: { scale: 1, right: { kind: "trigger", y: -0.09, z: 0.4, dy: 0.017, dz: 0.02, rake: 13.392, yaw: -14.457, roll: 12.5, gap: 0.033, thumb: { curl: [1.533, -0.481, -0.206], out: -0.748 } }, left: { kind: "side", y: -0.178, z: 0.427, rake: -10, yaw: -0.406, roll: -28.265, gap: 0.04, thumb: { curl: [-1.198, 0.911, 0.087], out: -0.833 } } }, // T23: hand scale + placement fitted to the grip (contact, no penetration); thumb lies along the frame; right y/z stay the hold anchor (viewmodel.js), dy/dz move the hand only
    fireMode: "semi",
    rpm: 190,
    pellets: 1,
    spreadDeg: 0,
    magazine: 6,
    reloadMs: 2600,
    cycleMs: 0,
    adsFov: 38,
    // The most accurate weapon in the range, hip or scoped — that is what it
    // trades its six rounds and its rate of fire for.
    accuracy: { hipDeg: 0.28, adsDeg: 0.0, bloomDeg: 1.3, maxBloomDeg: 1.3, recoverPerSec: 3.2 },
    recoilPattern: [{ dx: 0.001, dy: 0.03 }],
    kick: { back: 0.085, rise: 0.024, pitch: 0.29, roll: 0.02, settleMs: 250 },
    // The heavy bang: the lowest punch of any sidearm, the most saturation,
    // and nearly all of it fed back through the room.
    sound: {
      gain: 1.15,
      drive: 0.62,
      reverb: 0.92,
      click: { hz: 5200, ms: 11, gain: 0.62 },
      crack: { hz: 1750, hzEnd: 430, ms: 68, gain: 1.05, q: 0.7 },
      body: { hz: 620, hzEnd: 150, ms: 185, gain: 1.1 },
      punch: { hz: 92, hzEnd: 34, ms: 260, gain: 1.05 },
      tail: { hz: 900, hzEnd: 150, ms: 760, gain: 0.5 },
      mech: { hz: 2400, ms: 30, gain: 0.14, delayMs: 130 },
    },
  },

  // --- Added in F2; their models arrived in T3 (see vendor/CREDITS.md).

  // Viper: a burst handgun. One click fires three rounds 60ms apart; rpm
  // gates bursts, not rounds. Low ADS error so a burst lands as a group.
  pistol2: {
    id: "pistol2",
    class: "pistol",
    anim: "standard",
    skin: { id: "pistol2_venom", model: "skins/pistol2_venom-v4", material: { albedoTint: "#5fbf3a", pattern: "hex", metalness: 0.4, roughness: 0.4 }, anim: "speed" },
    model: "pistol2-v3",
    modelYaw: 90 * DEG,
    viewLength: 0.59,
    viewOffsetY: 0.11,
    viewWidth: 1,
    reload: { kind: "mag" },
    grips: { scale: 1, right: { kind: "trigger", y: -0.08, z: 0.31, dy: -0.029, dz: -0.038, rake: -20.008, yaw: -17.262, roll: 13.387, gap: 0.053, thumb: { curl: [-0.385, 0.079, 0.025], out: -1.818 } }, left: { kind: "side", y: -0.254, z: 0.284, rake: -2.452, gap: 0.044, yaw: 14.805, roll: -12.995, thumb: { curl: [-0.009, 1.64, -0.138], out: -1.697 } } }, // T23: hand scale + placement fitted to the grip (contact, no penetration); thumb lies along the frame; right y/z stay the hold anchor (viewmodel.js), dy/dz move the hand only
    fireMode: "burst",
    burst: { count: 3, intervalMs: 60 },
    spinUpMs: 0,
    rpm: 240,
    pellets: 1,
    spreadDeg: 0,
    magazine: 18,
    reloadMs: 1700,
    cycleMs: 0,
    adsFov: 44,
    accuracy: { hipDeg: 0.42, adsDeg: 0.06, bloomDeg: 0.6, maxBloomDeg: 1.8, recoverPerSec: 4.5 },
    recoilPattern: [{ dx: 0.0008, dy: 0.012 }, { dx: -0.001, dy: 0.011 }, { dx: 0.0012, dy: 0.01 }],
    kick: { back: 0.035, rise: 0.012, pitch: 0.17, roll: 0.03, settleMs: 120 },
    sound: {
      gain: 0.8,
      drive: 0.38,
      reverb: 0.4,
      click: { hz: 6400, ms: 6, gain: 0.48 },
      crack: { hz: 2800, hzEnd: 820, ms: 34, gain: 0.82, q: 0.95 },
      body: { hz: 960, hzEnd: 260, ms: 80, gain: 0.74 },
      punch: { hz: 160, hzEnd: 62, ms: 100, gain: 0.64 },
      tail: { hz: 1500, hzEnd: 280, ms: 260, gain: 0.22 },
      mech: { hz: 3300, ms: 20, gain: 0.18, delayMs: 30 },
    },
  },

  // Hornet: the fastest gun in the range. Reloads quickest and blooms
  // hardest; a touch worse than the SMG from the hip, a touch better aimed.
  smg2: {
    id: "smg2",
    class: "smg",
    anim: "standard",
    skin: { id: "smg2_wasp", model: "skins/smg2_wasp-v5", material: { albedoTint: "#f2c230", pattern: "stripe", metalness: 0.4, roughness: 0.4 }, anim: "speed" },
    model: "smg2-v5",
    modelYaw: -90 * DEG,
    viewLength: 1.65,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "mag" },
    grips: { right: { kind: "trigger", y: -0.07, z: 0.42, rake: 10, yaw: -10 }, left: { kind: "side", y: 0.03, z: -0.05, rake: -15, gap: 0.015 } },
    fireMode: "auto",
    burst: null,
    spinUpMs: 0,
    rpm: 1100,
    pellets: 1,
    spreadDeg: 0,
    magazine: 25,
    reloadMs: 1500,
    cycleMs: 0,
    adsFov: 42,
    accuracy: { hipDeg: 0.36, adsDeg: 0.26, bloomDeg: 0.82, maxBloomDeg: 3.8, recoverPerSec: 9.0 },
    recoilPattern: [
      { dx: 0.0028, dy: 0.0088 }, { dx: 0.0045, dy: 0.0085 }, { dx: 0.0049, dy: 0.0082 },
      { dx: 0.0037, dy: 0.0078 }, { dx: 0.0018, dy: 0.0075 }, { dx: 0.0006, dy: 0.0072 },
      { dx: 0.0011, dy: 0.0069 }, { dx: 0.0028, dy: 0.0066 }, { dx: 0.0045, dy: 0.0062 },
      { dx: 0.0049, dy: 0.0059 }, { dx: 0.0037, dy: 0.0056 }, { dx: 0.0018, dy: 0.0053 },
      { dx: -0.0046, dy: 0.0049 }, { dx: -0.0041, dy: 0.0046 }, { dx: -0.0023, dy: 0.0043 },
      { dx: -0.0006, dy: 0.0043 }, { dx: -0.0003, dy: 0.0043 }, { dx: -0.0015, dy: 0.0043 },
      { dx: -0.0034, dy: 0.0043 }, { dx: -0.0046, dy: 0.0043 }, { dx: -0.0041, dy: 0.0043 },
      { dx: -0.0023, dy: 0.0043 }, { dx: -0.0006, dy: 0.0043 }, { dx: -0.0003, dy: 0.0043 },
      { dx: -0.0016, dy: 0.0043 },
    ],
    kick: { back: 0.032, rise: 0.009, pitch: 0.1, roll: 0.08, settleMs: 100 },
    sound: {
      gain: 0.68,
      drive: 0.32,
      reverb: 0.26,
      click: { hz: 7000, ms: 4, gain: 0.42 },
      crack: { hz: 3200, hzEnd: 980, ms: 24, gain: 0.74, q: 1.05 },
      body: { hz: 1150, hzEnd: 330, ms: 52, gain: 0.62 },
      punch: { hz: 180, hzEnd: 76, ms: 70, gain: 0.54 },
      tail: { hz: 1700, hzEnd: 340, ms: 150, gain: 0.18 },
      mech: { hz: 3700, ms: 16, gain: 0.15, delayMs: 22 },
    },
  },

  // Warden: a semi-auto marksman rifle. Exact when aimed, but every shot
  // adds heavy bloom, so a fast follow-up costs accuracy.
  rifle2: {
    id: "rifle2",
    class: "rifle",
    anim: "standard",
    skin: { id: "rifle2_slate", model: "skins/rifle2_slate-v4", material: { albedoTint: "#4f5b66", pattern: "solid", metalness: 0.7, roughness: 0.3 }, anim: "tactical" },
    model: "rifle2-v3",
    modelYaw: 90 * DEG,
    viewLength: 3.3,
    viewOffsetY: 0,
    viewWidth: 1,
    reload: { kind: "mag" },
    grips: { right: { kind: "trigger", y: -0.055, z: 0.27, rake: 10, gap: 0.01, yaw: -10 }, left: { kind: "under", y: 0.008, z: -0.04, yaw: 55, pitch: 45 } },
    fireMode: "semi",
    burst: null,
    spinUpMs: 0,
    rpm: 300,
    pellets: 1,
    spreadDeg: 0,
    magazine: 15,
    reloadMs: 2300,
    cycleMs: 0,
    adsFov: 26,
    accuracy: { hipDeg: 0.65, adsDeg: 0.0, bloomDeg: 1.2, maxBloomDeg: 2.4, recoverPerSec: 3.0 },
    recoilPattern: [{ dx: 0.001, dy: 0.026 }, { dx: -0.0015, dy: 0.025 }, { dx: 0.0012, dy: 0.024 }],
    kick: { back: 0.075, rise: 0.022, pitch: 0.24, roll: 0.03, settleMs: 230 },
    sound: {
      gain: 1.05,
      drive: 0.56,
      reverb: 0.78,
      click: { hz: 6600, ms: 9, gain: 0.66 },
      crack: { hz: 2200, hzEnd: 520, ms: 70, gain: 1.05, q: 0.75 },
      body: { hz: 680, hzEnd: 160, ms: 170, gain: 1.0 },
      punch: { hz: 104, hzEnd: 38, ms: 220, gain: 0.95 },
      tail: { hz: 1100, hzEnd: 160, ms: 760, gain: 0.46 },
      mech: { hz: 3100, ms: 24, gain: 0.16, delayMs: 38 },
    },
  },

  // Anvil: the belt-fed LMG, its own class. A 100-round belt and a long
  // reload; it opens slow, spins up to full rate over the first second, and
  // its pattern is the gentlest per shot in the range.
  lmg: {
    id: "lmg",
    class: "lmg",
    anim: "standard",
    skin: { id: "lmg_iron", model: "skins/lmg_iron-v4", material: { albedoTint: "#3d4148", pattern: "worn", metalness: 0.8, roughness: 0.5 }, anim: "heavy" },
    model: "lmg-v3",
    modelYaw: 180 * DEG,
    viewLength: 3.3,
    // T16: carried lower than the rest (a heavy gun); keeps its tall feed
    // cover inside the near-distortion-free middle of the viewmodel lens.
    viewOffsetY: -0.04,
    viewWidth: 1,
    reload: { kind: "box" },
    grips: { right: { kind: "trigger", y: -0.012, z: 0.14, rake: -5, yaw: -10, gap: 0.012 }, left: { kind: "under", y: 0.06, z: -0.18, yaw: 55, pitch: 45 } },
    fireMode: "auto",
    burst: null,
    spinUpMs: 900,
    rpm: 750,
    pellets: 1,
    spreadDeg: 0,
    magazine: 100,
    reloadMs: 5200,
    cycleMs: 0,
    adsFov: 34,
    accuracy: { hipDeg: 0.55, adsDeg: 0.12, bloomDeg: 0.4, maxBloomDeg: 1.6, recoverPerSec: 4.0 },
    recoilPattern: [
      { dx: 0, dy: 0.0091 }, { dx: 0.0006, dy: 0.0086 }, { dx: 0.0012, dy: 0.0081 },
      { dx: 0.0018, dy: 0.0077 }, { dx: 0.0024, dy: 0.0072 }, { dx: 0.0029, dy: 0.0068 },
      { dx: 0.0034, dy: 0.0065 }, { dx: 0.0038, dy: 0.0061 }, { dx: 0.0042, dy: 0.0058 },
      { dx: 0.0045, dy: 0.0055 }, { dx: 0.0047, dy: 0.0053 }, { dx: 0.0049, dy: 0.005 },
      { dx: 0.005, dy: 0.0048 }, { dx: 0.005, dy: 0.0046 }, { dx: 0.0049, dy: 0.0044 },
      { dx: 0.0048, dy: 0.0042 }, { dx: 0.0045, dy: 0.004 }, { dx: 0.0043, dy: 0.0038 },
      { dx: 0.0039, dy: 0.0037 }, { dx: 0.0035, dy: 0.0035 }, { dx: 0.003, dy: 0.0034 },
      { dx: 0.0025, dy: 0.0033 }, { dx: 0.0019, dy: 0.0032 }, { dx: 0.0013, dy: 0.0031 },
      { dx: 0.0007, dy: 0.003 }, { dx: 0.0001, dy: 0.0029 }, { dx: -0.0005, dy: 0.0028 },
      { dx: -0.0012, dy: 0.0027 }, { dx: -0.0018, dy: 0.0026 }, { dx: -0.0023, dy: 0.0025 },
      { dx: -0.0029, dy: 0.0025 }, { dx: -0.0033, dy: 0.0024 }, { dx: -0.0038, dy: 0.0024 },
      { dx: -0.0042, dy: 0.0023 }, { dx: -0.0045, dy: 0.0023 }, { dx: -0.0047, dy: 0.0022 },
      { dx: -0.0049, dy: 0.0022 }, { dx: -0.005, dy: 0.0021 }, { dx: -0.005, dy: 0.0021 },
      { dx: -0.0049, dy: 0.0021 }, { dx: -0.0048, dy: 0.002 }, { dx: -0.0046, dy: 0.002 },
      { dx: -0.0043, dy: 0.002 }, { dx: -0.0039, dy: 0.0019 }, { dx: -0.0035, dy: 0.0019 },
      { dx: -0.0031, dy: 0.0019 }, { dx: -0.0025, dy: 0.0019 }, { dx: -0.002, dy: 0.0019 },
      { dx: -0.0014, dy: 0.0018 }, { dx: -0.0008, dy: 0.0018 }, { dx: -0.0002, dy: 0.0018 },
      { dx: 0.0005, dy: 0.0018 }, { dx: 0.0011, dy: 0.0018 }, { dx: 0.0017, dy: 0.0018 },
      { dx: 0.0023, dy: 0.0018 }, { dx: 0.0028, dy: 0.0017 }, { dx: 0.0033, dy: 0.0017 },
      { dx: 0.0037, dy: 0.0017 }, { dx: 0.0041, dy: 0.0017 }, { dx: 0.0044, dy: 0.0017 },
      { dx: 0.0047, dy: 0.0017 }, { dx: 0.0049, dy: 0.0017 }, { dx: 0.005, dy: 0.0017 },
      { dx: 0.005, dy: 0.0017 }, { dx: 0.0049, dy: 0.0017 }, { dx: 0.0048, dy: 0.0017 },
      { dx: 0.0046, dy: 0.0017 }, { dx: 0.0043, dy: 0.0017 }, { dx: 0.004, dy: 0.0017 },
      { dx: 0.0036, dy: 0.0017 }, { dx: 0.0031, dy: 0.0017 }, { dx: 0.0026, dy: 0.0016 },
      { dx: 0.0021, dy: 0.0016 }, { dx: 0.0015, dy: 0.0016 }, { dx: 0.0009, dy: 0.0016 },
      { dx: 0.0002, dy: 0.0016 }, { dx: -0.0004, dy: 0.0016 }, { dx: -0.001, dy: 0.0016 },
      { dx: -0.0016, dy: 0.0016 }, { dx: -0.0022, dy: 0.0016 }, { dx: -0.0027, dy: 0.0016 },
      { dx: -0.0032, dy: 0.0016 }, { dx: -0.0037, dy: 0.0016 }, { dx: -0.0041, dy: 0.0016 },
      { dx: -0.0044, dy: 0.0016 }, { dx: -0.0047, dy: 0.0016 }, { dx: -0.0048, dy: 0.0016 },
      { dx: -0.005, dy: 0.0016 }, { dx: -0.005, dy: 0.0016 }, { dx: -0.005, dy: 0.0016 },
      { dx: -0.0048, dy: 0.0016 }, { dx: -0.0046, dy: 0.0016 }, { dx: -0.0044, dy: 0.0016 },
      { dx: -0.004, dy: 0.0016 }, { dx: -0.0036, dy: 0.0016 }, { dx: -0.0032, dy: 0.0016 },
      { dx: -0.0027, dy: 0.0016 }, { dx: -0.0021, dy: 0.0016 }, { dx: -0.0016, dy: 0.0016 },
      { dx: -0.001, dy: 0.0016 },
    ],
    kick: { back: 0.06, rise: 0.012, pitch: 0.12, roll: 0.04, settleMs: 170 },
    sound: {
      gain: 1.0,
      drive: 0.52,
      reverb: 0.66,
      click: { hz: 5800, ms: 9, gain: 0.56 },
      crack: { hz: 2100, hzEnd: 560, ms: 52, gain: 0.98, q: 0.8 },
      body: { hz: 700, hzEnd: 170, ms: 140, gain: 0.98 },
      punch: { hz: 112, hzEnd: 40, ms: 180, gain: 0.9 },
      tail: { hz: 1150, hzEnd: 190, ms: 560, gain: 0.38 },
      mech: { hz: 3000, ms: 22, gain: 0.17, delayMs: 30 },
    },
  },
};

// Display order for the weapon-select popup — roughly light to heavy, so
// the grid reads as a progression rather than object-key order.
export const WEAPON_ORDER = [
  "pistol", "pistol2", "revolver", "smg", "smg2", "rifle", "carbine", "rifle2", "lmg", "shotgun", "breacher", "sniper",
];

export const DEFAULT_WEAPON_ID = "rifle";

export function getWeapon(id) {
  return WEAPONS[id] ?? WEAPONS[DEFAULT_WEAPON_ID];
}

export function isWeaponId(id) {
  return Object.prototype.hasOwnProperty.call(WEAPONS, id);
}

// Milliseconds between shots implied by the weapon's cyclic rate.
export function shotIntervalMs(weapon) {
  return 60000 / weapon.rpm;
}

// True for weapons that fire while the trigger is held rather than once per
// click — the only fire mode the per-frame firing loop needs to poll.
export function isAutomatic(weapon) {
  return weapon.fireMode === "auto";
}

// Weapons that run a manual action (bolt/pump) between shots.
export function hasManualAction(weapon) {
  return weapon.cycleMs > 0;
}
