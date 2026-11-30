import { migrateKey } from "./storage.js";

// Dependency-free i18n. Shared by the landing page and the app — both are
// same-origin, so the persisted language carries across the "Launch
// AimonSite" boundary automatically.
const STORAGE_KEY = "aimonsite:lang";
const DEFAULT_LANGUAGE = "en";

const STRINGS = {
  en: {
    // Common
    "common.back": "Back",
    "common.on": "On",
    "common.off": "Off",
    "common.reset": "Reset to Default",

    // Nav / shared CTAs
    "nav.history": "View History",
    "nav.crosshair": "Customize Crosshair",
    "nav.sensitivity": "Sensitivity",
    "nav.backToLanding": "Back to landing page",
    "nav.settingsAria": "Open settings",

    // Guided tour
    "nav.tutorial": "How it works",
    "tutorial.ariaLabel": "Guided tour",
    "tutorial.next": "Next",
    "tutorial.back": "Back",
    "tutorial.skip": "Skip",
    "tutorial.done": "Start training",
    "tutorial.welcome.title": "Welcome to AimonSite",
    "tutorial.welcome.body": "An aim trainer that runs in this tab. Four drills, twelve weapons that each shoot, kick and sound different, and a score that says what you actually did rather than one number that flatters everything. Nothing to install, and your stats never leave this machine. Two minutes and you have seen all of it.",
    "tutorial.drills.title": "Pick a drill",
    "tutorial.drills.body": "Each trains a different skill and is scored on its own terms. Gridshot is flicking to one target at a time. Tracking is holding your crosshair on a moving one, scored by time on target. Target Switching is clearing waves, which trains how fast you re-acquire. Reaction Time is hitting a target before it vanishes.",
    "tutorial.tune.title": "Set up the session",
    "tutorial.tune.body": "Difficulty sets target size, and speed and wave size for the modes that use them. Duration is how long you run. Recoil Control scores how well you cancel each shot's kick. Human Targets swaps the spheres for figures with head, torso and leg zones, so headshots start counting. Magazine Limit gives every weapon its real magazine, reload and dry fire.",
    "tutorial.range.title": "Step into the range",
    "tutorial.range.body": "This drops you in; one more click takes the mouse, and Esc gives it back and pauses. Inside: hold the right mouse button to aim, R reloads, and B opens the weapon picker \u2014 that is where guns are changed, mid-session if you like, because how one handles is the only thing worth choosing it on.",
    "tutorial.personalise.title": "Make it yours",
    "tutorial.personalise.body": "Customize Crosshair is shape, colour, size, gap and outline, applied live. Sensitivity is set in cm/360\u00b0 and converted to the games you play, so the aim you build here is the aim you take with you rather than a second one.",
    "tutorial.progress.title": "Watch it move",
    "tutorial.progress.body": "Every session is saved and charted \u2014 score, accuracy, and a heatmap of where your shots land \u2014 with coach feedback that compares you against your own trend rather than against strangers. It is kept in this browser and uploaded nowhere.",
    "tutorial.account.title": "Sign in to be heard",
    "tutorial.account.body": "Signing in with Google opens the suggestion box: post an idea or report something broken, and the reply finds you wherever you next sign in. That is all an account changes \u2014 your drill stats stay on this machine either way. This tour is here whenever you want it again.",

    // Landing hero

    // Landing measurement strip

    // Landing: drills
    "mode.gridshot.name": "Gridshot",
    "mode.gridshot.desc": "Flick to one target at a time",
    "mode.gridshot.landingDesc": "One target at a time. Tracks time-to-kill and whether your flicks overshoot or fall short.",
    "mode.tracking.name": "Tracking",
    "mode.tracking.desc": "Keep crosshair on a moving target",
    "mode.tracking.landingDesc": "Hold your crosshair on a strafing target. Scored continuously, by time on target.",
    "mode.switching.name": "Target Switching",
    "mode.switching.short": "Switching",
    "mode.switching.desc": "Clear waves of multiple targets",
    "mode.switching.landingDesc": "Clear waves of simultaneous targets, training how fast you re-acquire between them.",
    "mode.reaction.name": "Reaction Time",
    "mode.reaction.short": "Reaction",
    "mode.reaction.desc": "Hit targets before they vanish",
    "mode.reaction.landingDesc": "Targets flash and vanish. Measures raw reaction speed, and counts the shots you fired too early.",

    // Landing: weapons

    // Landing: targets
    "targets.zone.torsoDesc": "arms included \u2014 centre mass, where a drill spawns it",

    // Landing: measurement

    // Landing: how it works

    // Landing: privacy and accounts

    // CTA band + footer
    "footer.tagline": "Runs entirely in your browser. No tracking, no ads.",
    "footer.credit": "Weapon models by Quaternius (CC0); sounds from OpenGameArt and Kenney (CC0)",

    // App: home screen
    "app.title": "AimonSite — Range",
    "home.eyebrow": "Training Range",
    "home.heroTitle": "Choose your drill.",
    "home.subtitle": "Pick a drill, tune it, and step into the range.",
    "option.difficulty": "Difficulty",
    "option.duration": "Duration",
    "option.recoil": "Recoil Control",
    "option.recoilNote": "Gridshot & Switching only",
    "difficulty.easy": "Easy",
    "difficulty.normal": "Normal",
    "difficulty.hard": "Hard",
    "duration.30": "30s",
    "duration.60": "60s",
    "duration.90": "90s",
    "cta.enterRange": "Enter the Range",
    "home.best": "Best {value}",
    "start.title": "Click to Start",
    "start.hint": "Esc releases the mouse mid-session",
    "loading.start": "Starting…",
    "loading.renderer": "Preparing renderer…",
    "loading.range": "Building the range…",
    "loading.effects": "Loading effects…",
    "loading.weapons": "Loading weapons…",

    // Pause / summary
    "pause.title": "Paused",
    "pause.hint": "Click anywhere to resume",
    "pause.resume": "Resume",
    "pause.quit": "Quit to Menu",
    "summary.title": "Session Complete",
    "summary.accuracy": "{value}% accuracy",
    "summary.score": "{value} score",
    "summary.gridshot.ttk": "Avg time-to-kill: {value} ms",
    "summary.gridshot.bestStreak": "Best streak: {value}",
    "summary.tracking.onTarget": "Time on target: {value}s",
    "summary.tracking.bestStreak": "Best streak: {value}s",
    "summary.switching.avgSwitch": "Avg switch time: {value} ms",
    "summary.switching.waves": "Waves completed: {value}",
    "summary.reaction.avg": "Avg reaction: {value} ms",
    "summary.reaction.fastestSlowest": "Fastest / slowest: {fastest} / {slowest} ms",
    "summary.reaction.falseStarts": "False starts: {value}",
    "summary.recoil": "Recoil compensation: {value}%",
    "summary.headshots": "Headshots: {value} of {hits}",
    "summary.coachHeading": "Coach Feedback",

    // HUD
    "hud.score": "Score: {value}",
    "hud.streak": "Streak: {value}",

    // History
    "history.title": "Progress",
    "table.date": "Date",
    "table.mode": "Mode",
    "table.score": "Score",
    "table.accuracy": "Accuracy",
    "table.empty": "No sessions recorded yet.",
    "metric.score": "Score",
    "metric.accuracy": "Accuracy",
    "heatmap.heading": "Hit Positions",
    "heatmap.notTracked": "Not tracked for this mode.",
    "heatmap.empty": "No shots recorded yet.",
    "chart.empty": "No sessions yet — play a round to start your trend.",

    // Crosshair editor
    "crosshair.title": "Crosshair",
    "crosshair.shape": "Shape",
    "shape.cross": "Cross",
    "shape.t": "T",
    "shape.circle": "Circle",
    "shape.dot": "Dot",
    "crosshair.color": "Color",
    "crosshair.size": "Size",
    "crosshair.thickness": "Thickness",
    "crosshair.gap": "Gap",
    "crosshair.opacity": "Opacity",
    "crosshair.outline": "Outline",
    "crosshair.centerDot": "Center Dot",
    "aria.crosshairColor": "Crosshair color",

    // Sensitivity
    "sensitivity.title": "Sensitivity",
    "sensitivity.dpi": "Mouse DPI",
    "sensitivity.cm360": "cm/360°",
    "sensitivity.note": "This sets your actual mouse sensitivity in AimonSite. Use the table below to match it in other games.",
    "table.game": "Game",
    "table.sensitivity": "Sensitivity",
    "sensitivity.disclaimer": "Approximate — based on commonly published conversion constants; small differences may remain in-game.",
    "aria.mouseDpi": "Mouse DPI",

    // Settings
    "settings.title": "Settings",
    "settings.theme": "Theme",
    "theme.dark": "Dark",
    "theme.light": "Light",
    "settings.sound": "Sound",
    // F3: D1 copy (docs/design/DESIGN.md §8)
    "landing.nav.drills": "Drills",
    "landing.nav.weapons": "Weapons",
    "landing.cta.start": "Start training",
    "landing.cta.watch": "Watch a drill",
    "landing.hero.eyebrow": "Aim trainer · runs in your browser",
    "landing.hero.title": "Measure your aim. Then fix it.",
    "landing.hero.sub": "Four drills, twelve weapons, real recoil. No install.",
    "landing.readout.drills": "drills",
    "landing.readout.weapons": "weapons",
    "landing.readout.installs": "installs",
    "landing.tile.drills.title": "Four drills",
    "landing.tile.drills.caption": "Flicks, tracking, target switching and pure reaction time.",
    "landing.tile.weapons.title": "Twelve weapons",
    "landing.tile.weapons.caption": "Pistol to belt-fed LMG, each with its own recoil.",
    "landing.tile.skins.title": "One skin each",
    "landing.tile.skins.caption": "Every skin changes the finish and the reload.",
    "landing.tile.stats.title": "Every shot is kept",
    "landing.tile.stats.caption": "History, hit heatmaps and a coach that reads them.",
    "landing.band.title": "Two minutes a day. Watch the numbers move.",
    "landing.how.title": "How it works",
    "landing.how.sub": "From click to score in seconds",
    "landing.how.pick.title": "Pick a drill",
    "landing.how.pick.caption": "Four drills, one click to start.",
    "landing.how.shoot.title": "Shoot",
    "landing.how.shoot.caption": "Twelve weapons, real recoil, no install.",
    "landing.how.read.title": "Read your numbers",
    "landing.how.read.caption": "Score, accuracy, per-shot times, coach.",
    "landing.bento.title": "Why AimonSite",
    "landing.bento.sub": "No install · KO/EN · desktop app",
    "landing.showcase.title": "Twelve weapons",
    "landing.showcase.sub": "Real models, real recoil. Scroll to sweep the armory.",
    "landing.proof.title": "Measured per shot, not guessed",
    "landing.proof.sub": "A real summary from a Gridshot session.",
    "landing.proof.caption": "0 installs · runs in your browser · stats stay on your device",
    "landing.proof.alt": "AimonSite Gridshot summary: score, accuracy, average time-to-kill, best streak and coach feedback",
    "home.loadout.title": "Loadout",
    "home.loadout.change": "Change weapon",
    "home.loadout.skin": "Skin",
    "home.loadout.skinDefault": "Default",
    "home.drill.gridshot.caption": "Flick between three live targets.",
    "home.drill.tracking.caption": "Stay on a moving target.",
    "home.drill.switching.caption": "Clear targets in the fastest order.",
    "home.drill.reaction.caption": "Fire the moment it turns.",
    "summary.again": "Again",
    "summary.home": "Home",
    "settings.music": "Menu music",
    "settings.magazineLimit": "Magazine Limit",
    "settings.humanTargets": "Human Targets",
    "settings.wallColor": "Wall Color",
    "settings.floorColor": "Floor Color",
    "settings.brightness": "Brightness",
    "settings.fov": "Field of View",
    "aria.wallColor": "Wall color",
    "aria.floorColor": "Floor color",

    // Coach tips (core/coach.js) — {params} interpolated at render time
    "tip.trendUp": "Accuracy is up {delta} points versus your recent average — whatever you just did, keep doing it.",
    "tip.trendDown": "Accuracy dropped {delta} points versus your recent average — maybe warm up a bit longer, or check your sensitivity hasn't drifted.",
    "tip.gridshotLow": "{accuracy}% accuracy is on the low side for Gridshot — try slowing down slightly and confirming each shot before firing.",
    "tip.gridshotHigh": "{accuracy}% accuracy is excellent — try a smaller target radius or shorter duration to raise the difficulty.",
    "tip.gridshotOvershoot": "Your first flick tends to overshoot past the target — try a slightly lower sensitivity or a shorter flick swing.",
    "tip.gridshotUndershoot": "Your first flick tends to fall short of the target — try a slightly higher sensitivity or committing more to the initial swing.",
    "tip.gridshotTtkVariance": "Your time-to-kill varies a lot between targets — focus on a consistent rhythm rather than rushing some shots.",
    "tip.trackingLow": "Only {accuracy}% time-on-target — try reducing target speed or widening the target until tracking feels smooth.",
    "tip.trackingChoppy": "Your on-target time is made of many short bursts rather than one smooth hold — work on small continuous corrections instead of re-acquiring the target.",
    "tip.trackingSmooth": "Great sustained tracking — most of your on-target time comes from one long, uninterrupted hold.",
    "tip.switchingLow": "{accuracy}% accuracy — prioritize picking the right next target over speed between shots.",
    "tip.switchingInconsistent": "Switch times between targets are inconsistent — some transitions are much slower than others. Try scanning the next target before you finish the current one.",
    "tip.switchingConsistent": "Very consistent switch times across targets — your target-to-target rhythm is solid.",
    "tip.reactionFalseStartOne": "{count} false start — you're clicking before the target appears. Try waiting for the flash instead of anticipating it.",
    "tip.reactionFalseStartOther": "{count} false starts — you're clicking before the target appears. Try waiting for the flash instead of anticipating it.",
    "tip.reactionTimeouts": "You're missing the exposure window on a chunk of targets — that's about spotting the flash quickly, not just clicking faster.",
    "tip.reactionInconsistent": "Reaction times are quite spread out rep to rep — try staying relaxed and ready rather than tensing up while waiting.",
    "tip.reactionFast": "Averaging {ms}ms is very fast — strong reaction speed.",
    "tip.solidSession": "Solid session — nothing stands out as an issue. Keep at it.",
    "tip.historyImproved": "Accuracy has improved {delta} points on average since your earliest sessions in this mode.",
    "tip.historyDropped": "Accuracy has dropped {delta} points on average versus your earliest sessions — worth a check on sensitivity or warmup routine.",
    "tip.historyOvershootBias": "Across your history, you overshoot flicks more often than you undershoot ({overshoot} vs {undershoot}) — a small sensitivity reduction may help.",
    "tip.historyUndershootBias": "Across your history, you undershoot flicks more often than you overshoot ({undershoot} vs {overshoot}) — try a slightly higher sensitivity or fuller flicks.",

    // Weapons
    "weapon.rifle": "Rifle",
    "weapon.carbine": "Carbine",
    "weapon.smg": "SMG",
    "weapon.sniper": "Sniper",
    "weapon.shotgun": "Shotgun",
    "weapon.breacher": "Breacher",
    "weapon.pistol": "Pistol",
    "weapon.revolver": "Revolver",
    "weapon.pistol2": "Viper",
    "weapon.smg2": "Hornet",
    "weapon.rifle2": "Warden",
    "weapon.lmg": "Anvil",
    "weapon.class.pistol": "Pistol",
    "weapon.class.smg": "SMG",
    "weapon.class.rifle": "Rifle",
    "weapon.class.lmg": "LMG",
    "weapon.class.shotgun": "Shotgun",
    "weapon.class.sniper": "Sniper",
    "skin.rifle_ember": "Ember",
    "skin.carbine_glacier": "Glacier",
    "skin.smg_neon": "Neon",
    "skin.sniper_dune": "Dune",
    "skin.shotgun_oak": "Oak",
    "skin.breacher_rust": "Rust",
    "skin.pistol_ivory": "Ivory",
    "skin.revolver_gilded": "Gilded",
    "skin.pistol2_venom": "Venom",
    "skin.smg2_wasp": "Wasp",
    "skin.rifle2_slate": "Slate",
    "skin.lmg_iron": "Iron",

    // Weapon select
    "weaponSelect.title": "Select Weapon",
    "weaponSelect.confirm": "Equip",

    // In-range HUD
    "hud.reloading": "Reloading",
    "hud.cycling": "Cycling",
    "start.reloadHint": "reload",
    "start.adsHint": "aim",
    "start.rmb": "RMB",
    "start.weaponHint": "weapons",
    "controls.inspect": "Inspect",
    "home.controls": "Controls",

    // Suggestion box
    "nav.suggestions": "Suggestion Box",
    "nav.admin": "Admin",
    "suggestions.title": "Suggestion Box",
    "suggestions.signInRequired": "The suggestion box is a shared board. Sign in to read it and to post \u2014 that is also how a reply finds you again, wherever you next sign in.",
    "suggestions.unavailable": "This build has no shared board configured, so there is nowhere for a suggestion to go.",
    "suggestions.category": "Category",
    "suggestions.category.suggestion": "Suggestion",
    "suggestions.category.bug": "Error Correction",
    "suggestions.titlePlaceholder": "Title",
    "suggestions.bodyPlaceholder": "Describe it \u2014 up to 1,000 characters.",
    "suggestions.submit": "Post",
    "suggestions.filter.all": "All",
    "suggestions.filter.mine": "My Posts",
    "suggestions.empty": "Nothing here yet. Post the first one.",
    "suggestions.reply": "Comment",
    "suggestions.replyPlaceholder": "Add a comment\u2026",
    "suggestions.replyCount": "{value} comments",
    "suggestions.newReply": "New reply from the admin",
    "suggestions.you": "You",
    "suggestions.anonymous": "Anonymous",
    "suggestions.adminLabel": "Admin",
    "suggestions.status.open": "Open",
    "suggestions.status.planned": "Planned",
    "suggestions.status.resolved": "Resolved",
    "suggestions.status.declined": "Declined",
    "suggestions.error.empty": "A title and a description are both required.",
    "suggestions.error.storage": "Couldn't save \u2014 browser storage is unavailable.",
    "suggestions.error.signin": "Sign in to post — suggestions on the shared board are posted under your account.",
    "suggestions.error.forbidden": "That isn't something this account is allowed to do.",
    "suggestions.error.backend": "Couldn't reach the server. Your suggestion wasn't saved.",
    "account.signIn": "Sign in with Google",
    "account.signInFailed": "Sign-in is unavailable right now.",
    "account.toastSignedIn": "Signed in as {name}",
    "account.toastSignedOut": "Signed out",
    "home.humanTargetsNote": "Head, torso and leg zones",
    "home.magazineLimitNote": "Reloads, dry fire and a real magazine",
    "account.signOut": "Sign out",
    "account.sharedBoard": "Posting as {name}.",

    // Admin
    "admin.title": "Admin",
    "admin.warning": "Preview of the moderation screen, entered with ?admin=1. It carries no authority and shows this browser's own board. A real admin is granted in the database \u2014 see supabase/admin.sql \u2014 and moderates the shared one.",
    "admin.filter.unanswered": "Needs reply",
    "admin.summary.total": "Posts",
    "admin.summary.needsReply": "Needs reply",
    "admin.summary.bugs": "Error reports",
    "admin.setStatus": "Status",
    "admin.reply": "Reply as admin",
    "admin.replyPlaceholder": "Reply to this post\u2026",
    "admin.delete": "Delete",
    "admin.deleteConfirm": "Click again to delete",
    "admin.empty": "Nothing matches this filter.",
    "admin.signOut": "Leave admin mode",

    // Settings additions
    "settings.targetColor": "Target Color",
    "settings.targetColorNote": "Independent of the crosshair colour \u2014 set that under Customize Crosshair.",
    "crosshair.colorNote": "Target colour is set separately, under Settings.",
    "aria.targetColor": "Target color",
  },

  ko: {
    "common.back": "뒤로",
    "common.on": "켜짐",
    "common.off": "꺼짐",
    "common.reset": "기본값으로 재설정",

    "nav.history": "기록 보기",
    "nav.crosshair": "조준점 커스터마이징",
    "nav.sensitivity": "감도 변환",
    "nav.backToLanding": "소개 페이지로 돌아가기",
    "nav.settingsAria": "설정 열기",

    // Guided tour
    "nav.tutorial": "\uc0ac\uc6a9\ubc95",
    "tutorial.ariaLabel": "\uc548\ub0b4 \ud22c\uc5b4",
    "tutorial.next": "\ub2e4\uc74c",
    "tutorial.back": "\uc774\uc804",
    "tutorial.skip": "\uac74\ub108\ub6f0\uae30",
    "tutorial.done": "\uc2dc\uc791\ud558\uae30",
    "tutorial.welcome.title": "AimonSite\uc5d0 \uc624\uc2e0 \uac83\uc744 \ud658\uc601\ud569\ub2c8\ub2e4",
    "tutorial.welcome.body": "브라우저 탭에서 바로 돌아가는 에임 트레이너입니다. 네 가지 훈련 모드, 발사감과 반동과 소리가 전부 다른 열두 자루의 무기, 그리고 하나의 숫자로 뭉뚱그리지 않고 실제로 한 것을 그대로 보여 주는 기록. 설치할 것은 없고, 기록은 이 기기를 벗어나지 않습니다. 2분이면 전부 둘러볼 수 있습니다.",
    "tutorial.drills.title": "\ud6c8\ub828 \ubaa8\ub4dc \uace0\ub974\uae30",
    "tutorial.drills.body": "\uac01 \ubaa8\ub4dc\ub294 \uc11c\ub85c \ub2e4\ub978 \ub2a5\ub825\uc744 \ud6c8\ub828\ud558\uace0 \uac01\uc790\uc758 \uae30\uc900\uc73c\ub85c \ucc44\uc810\ub429\ub2c8\ub2e4. \uadf8\ub9ac\ub4dc\uc0f7\uc740 \ud55c \ubc88\uc5d0 \ud558\ub098\uc529 \ub098\ud0c0\ub098\ub294 \ud45c\uc801\uc73c\ub85c \ud50c\ub9ad\uc744 \ud6c8\ub828\ud569\ub2c8\ub2e4. \ud2b8\ub798\ud0b9\uc740 \uc6c0\uc9c1\uc774\ub294 \ud45c\uc801\uc5d0 \uc870\uc900\uc744 \ubd99\uc774\uace0 \uc788\ub294 \uc2dc\uac04\uc73c\ub85c \ucc44\uc810\ub429\ub2c8\ub2e4. \ud45c\uc801 \uc804\ud658\uc740 \uc5ec\ub7ec \ud45c\uc801\uc744 \uc5f0\ub2ec\uc544 \ucc98\ub9ac\ud558\uba70 \uc7ac\uc870\uc900 \uc18d\ub3c4\ub97c \ud6c8\ub828\ud569\ub2c8\ub2e4. \ubc18\uc751 \uc18d\ub3c4\ub294 \ud45c\uc801\uc774 \uc0ac\ub77c\uc9c0\uae30 \uc804\uc5d0 \ub9de\ud788\ub294 \ubaa8\ub4dc\uc785\ub2c8\ub2e4.",
    "tutorial.tune.title": "\uc138\uc158 \uc124\uc815\ud558\uae30",
    "tutorial.tune.body": "\ub09c\uc774\ub3c4\ub294 \ud45c\uc801 \ud06c\uae30\ub97c, \uadf8\ub9ac\uace0 \ud574\ub2f9\ud558\ub294 \ubaa8\ub4dc\uc5d0\uc11c\ub294 \uc774\ub3d9 \uc18d\ub3c4\uc640 \uc6e8\uc774\ube0c \ud06c\uae30\uae4c\uc9c0 \uc815\ud569\ub2c8\ub2e4. \uc9c0\uc18d \uc2dc\uac04\uc740 \ud55c \uc138\uc158\uc758 \uae38\uc774\uc785\ub2c8\ub2e4. \ubc18\ub3d9 \uc81c\uc5b4\ub294 \ub9e4 \ubc1c\uc758 \ubc18\ub3d9\uc744 \uc5bc\ub9c8\ub098 \uc798 \ub418\ub3cc\ub9ac\ub294\uc9c0 \ucc44\uc810\ud569\ub2c8\ub2e4. \uc0ac\ub78c \ud615\ud0dc \ud45c\uc801\uc744 \ucf1c\uba74 \uad6c\uccb4 \ub300\uc2e0 \uba38\ub9ac\u00b7\ubab8\ud1b5\u00b7\ub2e4\ub9ac \ubd80\uc704\uac00 \ub098\ub25c \uc778\uccb4\ud615 \ud45c\uc801\uc774 \ub098\uc624\uace0 \ud5e4\ub4dc\uc0f7\uc774 \uc9d1\uacc4\ub429\ub2c8\ub2e4. \ud0c4\ucc3d \uc81c\ud55c\uc744 \ucf1c\uba74 \ubaa8\ub4e0 \ubb34\uae30\uac00 \uc2e4\uc81c \ud0c4\ucc3d\uacfc \uc7ac\uc7a5\uc804, \ubd88\ubc1c\uc744 \uadf8\ub300\ub85c \ub530\ub985\ub2c8\ub2e4.",
    "tutorial.range.title": "\uc0ac\uaca9\uc7a5 \uc785\uc7a5",
    "tutorial.range.body": "\uc5ec\uae30\ub97c \ub204\ub974\uba74 \uc0ac\uaca9\uc7a5\uc73c\ub85c \ub4e4\uc5b4\uac00\uace0, \ud55c \ubc88 \ub354 \ud074\ub9ad\ud558\uba74 \ub9c8\uc6b0\uc2a4\uac00 \uc7a0\uae41\ub2c8\ub2e4. Esc\ub97c \ub204\ub974\uba74 \ub9c8\uc6b0\uc2a4\uac00 \ud480\ub9ac\uba74\uc11c \uc77c\uc2dc\uc815\uc9c0\ub429\ub2c8\ub2e4. \uc0ac\uaca9\uc7a5 \uc548\uc5d0\uc11c\ub294 \uc6b0\ud074\ub9ad\uc744 \ub204\ub974\uace0 \uc788\uc73c\uba74 \uc815\ubc00\uc870\uc900, R\uc740 \uc7ac\uc7a5\uc804, B\ub294 \ubb34\uae30 \uc120\ud0dd\ucc3d\uc785\ub2c8\ub2e4. \ubb34\uae30\ub294 \uc138\uc158 \ub3c4\uc911\uc5d0\ub3c4 \ubc14\uafc0 \uc218 \uc788\uc2b5\ub2c8\ub2e4 \u2014 \ubb34\uae30\ub97c \uace0\ub974\ub294 \uae30\uc900\uc740 \uacb0\uad6d \uc190\uc5d0 \uc7a1\ud788\ub294 \uac10\uac01\ubfd0\uc774\ub2c8\uae4c\uc694.",
    "tutorial.personalise.title": "\ub0b4 \uc190\uc5d0 \ub9de\ucd94\uae30",
    "tutorial.personalise.body": "\ud06c\ub85c\uc2a4\ud5e4\uc5b4 \uc124\uc815\uc5d0\uc11c \ubaa8\uc591, \uc0c9, \ud06c\uae30, \uac04\uaca9, \uc678\uacfd\uc120\uc744 \uc2e4\uc2dc\uac04\uc73c\ub85c \ubc14\uafc0 \uc218 \uc788\uc2b5\ub2c8\ub2e4. \uac10\ub3c4\ub294 cm/360\u00b0\ub85c \uc124\uc815\ud558\uace0 \uc990\uaca8 \ud558\ub294 \uac8c\uc784\uc758 \uac12\uc73c\ub85c \ubcc0\ud658\ud574 \uc90d\ub2c8\ub2e4. \uc5ec\uae30\uc11c \uae30\ub978 \uc5d0\uc784\uc744 \uadf8\ub300\ub85c \uac00\uc838\uac08 \uc218 \uc788\ub3c4\ub85d\uc694.",
    "tutorial.progress.title": "\uc2e4\ub825 \ubcc0\ud654 \ubcf4\uae30",
    "tutorial.progress.body": "\ubaa8\ub4e0 \uc138\uc158\uc774 \uc800\uc7a5\ub418\uace0 \uadf8\ub798\ud504\ub85c \uadf8\ub824\uc9d1\ub2c8\ub2e4 \u2014 \uc810\uc218, \uba85\uc911\ub960, \ud0c4\ucc29\uc810 \ud788\ud2b8\ub9f5\uae4c\uc9c0. \ucf54\uce58 \ud53c\ub4dc\ubc31\uc740 \ub0a8\uacfc \ube44\uad50\ud558\uc9c0 \uc54a\uace0 \ub2f9\uc2e0 \uc790\uc2e0\uc758 \ucd94\uc138\uc640 \ube44\uad50\ud569\ub2c8\ub2e4. \uc774 \uae30\ub85d\uc740 \ube0c\ub77c\uc6b0\uc800\uc5d0\ub9cc \uc800\uc7a5\ub418\uba70 \uc5b4\ub514\uc5d0\ub3c4 \uc5c5\ub85c\ub4dc\ub418\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.",
    "tutorial.account.title": "\uc758\uacac\uc744 \ub0a8\uae30\ub824\uba74 \ub85c\uadf8\uc778",
    "tutorial.account.body": "Google\ub85c \ub85c\uadf8\uc778\ud558\uba74 \uac74\uc758\ud568\uc774 \uc5f4\ub9bd\ub2c8\ub2e4. \uc544\uc774\ub514\uc5b4\ub97c \uc81c\uc548\ud558\uac70\ub098 \ubb38\uc81c\ub97c \uc2e0\uace0\ud558\uba74, \ub2e4\uc74c\uc5d0 \uc5b4\ub290 \uae30\uae30\uc5d0\uc11c \ub85c\uadf8\uc778\ud558\ub4e0 \ub2f5\ubcc0\uc744 \ubc1b\uc544\ubcfc \uc218 \uc788\uc2b5\ub2c8\ub2e4. \uacc4\uc815\uc774 \ubc14\uafb8\ub294 \uac83\uc740 \uadf8\uac83\ubfd0\uc774\uace0, \ud6c8\ub828 \uae30\ub85d\uc740 \uc5b4\ub290 \ucabd\uc774\ub4e0 \uc774 \uae30\uae30\uc5d0 \ub0a8\uc2b5\ub2c8\ub2e4. \uc774 \uc548\ub0b4\ub294 \uc5b8\uc81c\ub4e0 \ub2e4\uc2dc \ubcfc \uc218 \uc788\uc2b5\ub2c8\ub2e4.",



    "mode.gridshot.name": "그리드샷",
    "mode.gridshot.desc": "한 번에 하나의 타겟에 플릭",
    "mode.gridshot.landingDesc": "한 번에 하나씩. 처치 시간과 함께, 플릭이 지나쳤는지 모자랐는지를 기록합니다.",
    "mode.tracking.name": "트래킹",
    "mode.tracking.desc": "움직이는 타겟에 조준점 유지",
    "mode.tracking.landingDesc": "좌우로 움직이는 타겟에 조준점을 유지합니다. 명중 유지 시간으로 연속 채점됩니다.",
    "mode.switching.name": "타겟 스위칭",
    "mode.switching.short": "스위칭",
    "mode.switching.desc": "여러 타겟의 웨이브 처리",
    "mode.switching.landingDesc": "동시에 등장하는 표적들을 처리하며, 표적 사이를 얼마나 빨리 재조준하는지 훈련합니다.",
    "mode.reaction.name": "반응 속도",
    "mode.reaction.short": "반응",
    "mode.reaction.desc": "사라지기 전에 타겟 명중",
    "mode.reaction.landingDesc": "타겟이 번쩍 나타났다 사라집니다. 순수 반응 속도를 재고, 너무 일찍 쏜 사격도 함께 셉니다.",


    "targets.zone.torsoDesc": "팔 포함 \u2014 표적이 생성되는 기준점이자 중심",




    "footer.tagline": "브라우저에서 100% 동작합니다. 추적도, 광고도 없습니다.",
    "footer.credit": "무기 모델: Quaternius (CC0), 사운드: OpenGameArt·Kenney (CC0)",

    "app.title": "AimonSite — 사격장",
    "home.eyebrow": "훈련 사격장",
    "home.heroTitle": "훈련을 선택하세요.",
    "home.subtitle": "훈련을 선택하고, 설정을 조정한 뒤 사격장으로 들어가세요.",
    "option.difficulty": "난이도",
    "option.duration": "시간",
    "option.recoil": "리코일 컨트롤",
    "option.recoilNote": "그리드샷·스위칭 전용",
    "difficulty.easy": "쉬움",
    "difficulty.normal": "보통",
    "difficulty.hard": "어려움",
    "duration.30": "30초",
    "duration.60": "60초",
    "duration.90": "90초",
    "cta.enterRange": "사격장 입장",
    "home.best": "최고 {value}",
    "start.title": "클릭해서 시작",
    "start.hint": "Esc로 세션 중 마우스 잠금 해제",
    "loading.start": "시작하는 중…",
    "loading.renderer": "렌더러 준비 중…",
    "loading.range": "사격장 구성 중…",
    "loading.effects": "이펙트 로딩 중…",
    "loading.weapons": "무기 로딩 중…",

    "pause.title": "일시정지",
    "pause.hint": "아무 곳이나 클릭하면 재개됩니다",
    "pause.resume": "재개",
    "pause.quit": "메뉴로 나가기",
    "summary.title": "세션 완료",
    "summary.accuracy": "정확도 {value}%",
    "summary.score": "점수 {value}",
    "summary.gridshot.ttk": "평균 처치 시간: {value}ms",
    "summary.gridshot.bestStreak": "최고 연속 명중: {value}",
    "summary.tracking.onTarget": "명중 유지 시간: {value}초",
    "summary.tracking.bestStreak": "최고 연속 유지: {value}초",
    "summary.switching.avgSwitch": "평균 전환 시간: {value}ms",
    "summary.switching.waves": "완료한 웨이브: {value}",
    "summary.reaction.avg": "평균 반응 속도: {value}ms",
    "summary.reaction.fastestSlowest": "최고 / 최저: {fastest} / {slowest}ms",
    "summary.reaction.falseStarts": "성급한 클릭: {value}",
    "summary.recoil": "리코일 보정률: {value}%",
    "summary.headshots": "헤드샷: {hits}타 중 {value}타",
    "summary.coachHeading": "코치 피드백",

    "hud.score": "점수: {value}",
    "hud.streak": "연속: {value}",

    "history.title": "진행 상황",
    "table.date": "날짜",
    "table.mode": "모드",
    "table.score": "점수",
    "table.accuracy": "정확도",
    "table.empty": "아직 기록된 세션이 없습니다.",
    "metric.score": "점수",
    "metric.accuracy": "정확도",
    "heatmap.heading": "명중 위치",
    "heatmap.notTracked": "이 모드는 추적되지 않습니다.",
    "heatmap.empty": "아직 기록된 샷이 없습니다.",
    "chart.empty": "아직 세션이 없습니다 — 한 판 플레이하고 추세를 시작해 보세요.",

    "crosshair.title": "조준점",
    "crosshair.shape": "모양",
    "shape.cross": "십자",
    "shape.t": "T자",
    "shape.circle": "원",
    "shape.dot": "점",
    "crosshair.color": "색상",
    "crosshair.size": "크기",
    "crosshair.thickness": "두께",
    "crosshair.gap": "간격",
    "crosshair.opacity": "불투명도",
    "crosshair.outline": "외곽선",
    "crosshair.centerDot": "중앙 점",
    "aria.crosshairColor": "조준점 색상",

    "sensitivity.title": "감도 변환",
    "sensitivity.dpi": "마우스 DPI",
    "sensitivity.cm360": "cm/360°",
    "sensitivity.note": "AimonSite에서 실제로 사용할 마우스 감도를 설정합니다. 아래 표로 다른 게임에서 같은 감도를 맞춰보세요.",
    "table.game": "게임",
    "table.sensitivity": "감도",
    "sensitivity.disclaimer": "근사값입니다 — 널리 알려진 변환 상수를 기준으로 하며, 게임 내에서 약간의 차이가 있을 수 있습니다.",
    "aria.mouseDpi": "마우스 DPI",

    "settings.title": "설정",
    "settings.theme": "테마",
    "theme.dark": "다크",
    "theme.light": "라이트",
    "settings.sound": "효과음",
    // F3: D1 copy (docs/design/DESIGN.md §8)
    "landing.nav.drills": "훈련",
    "landing.nav.weapons": "무기",
    "landing.cta.start": "훈련 시작",
    "landing.cta.watch": "훈련 미리보기",
    "landing.hero.eyebrow": "에임 트레이너 · 브라우저에서 바로",
    "landing.hero.title": "에임을 측정하고, 바로잡으세요.",
    "landing.hero.sub": "훈련 4종, 무기 12종, 실제 반동. 설치 없이.",
    "landing.readout.drills": "훈련",
    "landing.readout.weapons": "무기",
    "landing.readout.installs": "설치",
    "landing.tile.drills.title": "훈련 4종",
    "landing.tile.drills.caption": "플릭, 트래킹, 타깃 전환, 순수 반응 속도.",
    "landing.tile.weapons.title": "무기 12종",
    "landing.tile.weapons.caption": "권총부터 벨트 급탄 경기관총까지, 반동이 전부 다릅니다.",
    "landing.tile.skins.title": "무기마다 스킨 하나",
    "landing.tile.skins.caption": "스킨을 바꾸면 외형과 재장전 동작이 바뀝니다.",
    "landing.tile.stats.title": "모든 사격이 기록됩니다",
    "landing.tile.stats.caption": "기록, 명중 히트맵, 그리고 그걸 읽어 주는 코치.",
    "landing.band.title": "하루 2분. 숫자가 달라지는 걸 확인하세요.",
    "landing.how.title": "사용 방법",
    "landing.how.sub": "클릭에서 점수까지, 몇 초면 됩니다",
    "landing.how.pick.title": "훈련 선택",
    "landing.how.pick.caption": "훈련 4종, 클릭 한 번이면 시작.",
    "landing.how.shoot.title": "사격",
    "landing.how.shoot.caption": "무기 12종, 실제 반동, 설치 없음.",
    "landing.how.read.title": "결과 확인",
    "landing.how.read.caption": "점수, 명중률, 샷별 시간, 코치.",
    "landing.bento.title": "왜 AimonSite인가",
    "landing.bento.sub": "설치 없음 · 한/영 · 데스크톱 앱",
    "landing.showcase.title": "무기 12종",
    "landing.showcase.sub": "실제 모델, 실제 반동. 스크롤로 무기를 넘겨보세요.",
    "landing.proof.title": "추측이 아닌, 샷마다 측정",
    "landing.proof.sub": "실제 Gridshot 세션의 결과 화면.",
    "landing.proof.caption": "설치 0 · 브라우저에서 실행 · 기록은 내 기기에만",
    "landing.proof.alt": "AimonSite Gridshot 결과 화면: 점수, 명중률, 평균 처치 시간, 최고 연속, 코치 피드백",
    "home.loadout.title": "장비",
    "home.loadout.change": "무기 변경",
    "home.loadout.skin": "스킨",
    "home.loadout.skinDefault": "기본",
    "home.drill.gridshot.caption": "타깃 3개 사이를 빠르게 플릭하세요.",
    "home.drill.tracking.caption": "움직이는 타깃에서 조준을 놓치지 마세요.",
    "home.drill.switching.caption": "가장 빠른 순서로 타깃을 정리하세요.",
    "home.drill.reaction.caption": "색이 바뀌는 순간 쏘세요.",
    "summary.again": "다시",
    "summary.home": "홈",
    "settings.music": "메뉴 음악",
    "settings.magazineLimit": "탄창 제한",
    "settings.humanTargets": "사람 형태 표적",
    "settings.wallColor": "벽 색상",
    "settings.floorColor": "바닥 색상",
    "settings.brightness": "밝기",
    "settings.fov": "시야각(FOV)",
    "aria.wallColor": "벽 색상",
    "aria.floorColor": "바닥 색상",

    "tip.trendUp": "최근 평균보다 정확도가 {delta}점 올랐습니다 — 방금 한 대로만 계속하세요.",
    "tip.trendDown": "최근 평균보다 정확도가 {delta}점 떨어졌습니다 — 워밍업을 조금 더 하거나 감도가 흔들리지 않았는지 확인해보세요.",
    "tip.gridshotLow": "그리드샷 기준으로 정확도 {accuracy}%는 다소 낮은 편입니다 — 속도를 살짝 줄이고 발사 전에 조준을 한 번 더 확인해보세요.",
    "tip.gridshotHigh": "정확도 {accuracy}%는 훌륭합니다 — 타겟 반경을 줄이거나 세션 시간을 줄여 난이도를 높여보세요.",
    "tip.gridshotOvershoot": "첫 플릭이 타겟을 지나치는 경향이 있습니다 — 감도를 조금 낮추거나 플릭 스윙을 짧게 가져가보세요.",
    "tip.gridshotUndershoot": "첫 플릭이 타겟에 못 미치는 경향이 있습니다 — 감도를 조금 높이거나 초기 스윙을 더 확실히 해보세요.",
    "tip.gridshotTtkVariance": "타겟마다 처치 시간 편차가 큽니다 — 서두르기보다 일정한 리듬을 유지하는 데 집중해보세요.",
    "tip.trackingLow": "명중 유지 비율이 {accuracy}%로 낮습니다 — 타겟 속도를 줄이거나 트래킹이 매끄러워질 때까지 타겟을 크게 해보세요.",
    "tip.trackingChoppy": "명중 유지 시간이 하나의 매끄러운 유지가 아니라 짧게 끊어져 이어지고 있습니다 — 재조준보다는 작고 연속적인 보정에 집중해보세요.",
    "tip.trackingSmooth": "훌륭한 지속 트래킹입니다 — 대부분의 유지 시간이 하나의 길고 끊김 없는 유지에서 나오고 있습니다.",
    "tip.switchingLow": "정확도 {accuracy}% — 속도보다 다음 타겟을 정확히 고르는 것을 우선하세요.",
    "tip.switchingInconsistent": "타겟 간 전환 시간이 일정하지 않습니다 — 일부 전환이 유독 느립니다. 현재 타겟을 마무리하기 전에 다음 타겟을 미리 스캔해보세요.",
    "tip.switchingConsistent": "타겟 간 전환 시간이 매우 일정합니다 — 타겟 대 타겟 리듬이 탄탄합니다.",
    "tip.reactionFalseStartOne": "성급한 클릭이 {count}회 있었습니다 — 타겟이 나타나기 전에 클릭하고 있습니다. 예측하지 말고 플래시를 보고 반응해보세요.",
    "tip.reactionFalseStartOther": "성급한 클릭이 {count}회 있었습니다 — 타겟이 나타나기 전에 클릭하고 있습니다. 예측하지 말고 플래시를 보고 반응해보세요.",
    "tip.reactionTimeouts": "노출 시간 안에 놓치는 타겟이 꽤 있습니다 — 더 빨리 클릭하는 것보다 플래시를 빨리 포착하는 게 핵심입니다.",
    "tip.reactionInconsistent": "반복마다 반응 속도 편차가 큽니다 — 긴장하기보다 편안하게 준비된 상태를 유지해보세요.",
    "tip.reactionFast": "평균 {ms}ms는 매우 빠릅니다 — 반응 속도가 뛰어납니다.",
    "tip.solidSession": "탄탄한 세션이었습니다 — 특별히 짚을 문제는 없네요. 이대로 계속하세요.",
    "tip.historyImproved": "이 모드의 초기 세션 대비 평균 정확도가 {delta}점 향상되었습니다.",
    "tip.historyDropped": "초기 세션 대비 평균 정확도가 {delta}점 하락했습니다 — 감도나 워밍업 루틴을 점검해볼 만합니다.",
    "tip.historyOvershootBias": "전체 기록을 보면 언더슈트보다 오버슈트가 더 잦습니다 ({overshoot} 대 {undershoot}) — 감도를 살짝 낮추면 도움이 될 수 있습니다.",
    "tip.historyUndershootBias": "전체 기록을 보면 오버슈트보다 언더슈트가 더 잦습니다 ({undershoot} 대 {overshoot}) — 감도를 살짝 높이거나 스윙을 더 확실히 해보세요.",

    // Weapons
    "weapon.rifle": "\ub77c\uc774\ud50c",
    "weapon.carbine": "\uce74\ube48",
    "weapon.smg": "SMG",
    "weapon.sniper": "\uc800\uaca9\ucd1d",
    "weapon.shotgun": "\uc0f7\uac74",
    "weapon.breacher": "\ube0c\ub9ac\ucc98",
    "weapon.pistol": "\uad8c\ucd1d",
    "weapon.revolver": "\ub9ac\ubcfc\ubc84",
    "weapon.pistol2": "바이퍼",
    "weapon.smg2": "호넷",
    "weapon.rifle2": "워든",
    "weapon.lmg": "앤빌",
    "weapon.class.pistol": "권총",
    "weapon.class.smg": "기관단총",
    "weapon.class.rifle": "소총",
    "weapon.class.lmg": "경기관총",
    "weapon.class.shotgun": "산탄총",
    "weapon.class.sniper": "저격총",
    "skin.rifle_ember": "엠버",
    "skin.carbine_glacier": "글레이셔",
    "skin.smg_neon": "네온",
    "skin.sniper_dune": "듄",
    "skin.shotgun_oak": "오크",
    "skin.breacher_rust": "러스트",
    "skin.pistol_ivory": "아이보리",
    "skin.revolver_gilded": "길디드",
    "skin.pistol2_venom": "베놈",
    "skin.smg2_wasp": "와스프",
    "skin.rifle2_slate": "슬레이트",
    "skin.lmg_iron": "아이언",

    // Weapon select
    "weaponSelect.title": "\ubb34\uae30 \uc120\ud0dd",
    "weaponSelect.confirm": "\uc7a5\ucc29",

    // In-range HUD
    "hud.reloading": "\uc7ac\uc7a5\uc804 \uc911",
    "hud.cycling": "\uc7a5\uc804 \uc911",
    "start.reloadHint": "\uc7ac\uc7a5\uc804",
    "start.adsHint": "\uc815\ubc00\uc870\uc900",
    "start.rmb": "\uc6b0\ud074\ub9ad",
    "start.weaponHint": "\ubb34\uae30 \uad50\uccb4",
    "controls.inspect": "\uc810\uac80",
    "home.controls": "\uc870\uc791 \ud0a4",

    // Suggestion box
    "nav.suggestions": "\uac74\uc758\ud568",
    "nav.admin": "\uad00\ub9ac\uc790",
    "suggestions.title": "\uac74\uc758\ud568",
    "suggestions.signInRequired": "\uac74\uc758\ud568\uc740 \ubaa8\ub450\uac00 \ud568\uaed8 \ubcf4\ub294 \uac8c\uc2dc\ud310\uc785\ub2c8\ub2e4. \ub85c\uadf8\uc778\ud558\uba74 \uae00\uc744 \uc77d\uace0 \uc4f8 \uc218 \uc788\uace0, \ub2f5\uae00\ub3c4 \uc5b4\ub290 \uae30\uae30\uc5d0\uc11c \ub85c\uadf8\uc778\ud558\ub4e0 \uadf8\ub300\ub85c \ubc1b\uc544\ubcfc \uc218 \uc788\uc2b5\ub2c8\ub2e4.",
    "suggestions.unavailable": "\uc774 \ube4c\ub4dc\uc5d0\ub294 \uacf5\uc6a9 \uac8c\uc2dc\ud310\uc774 \uc124\uc815\ub418\uc5b4 \uc788\uc9c0 \uc54a\uc544 \uac74\uc758\ub97c \ubcf4\ub0bc \uacf3\uc774 \uc5c6\uc2b5\ub2c8\ub2e4.",
    "suggestions.category": "\ubd84\ub958",
    "suggestions.category.suggestion": "\uac74\uc758\uc0ac\ud56d",
    "suggestions.category.bug": "\uc624\ub958 \uc218\uc815",
    "suggestions.titlePlaceholder": "\uc81c\ubaa9",
    "suggestions.bodyPlaceholder": "\ub0b4\uc6a9\uc744 \uc801\uc5b4\uc8fc\uc138\uc694 \u2014 \ucd5c\ub300 1,000\uc790.",
    "suggestions.submit": "\ub4f1\ub85d",
    "suggestions.filter.all": "\uc804\uccb4",
    "suggestions.filter.mine": "\ub0b4 \uae00",
    "suggestions.empty": "\uc544\uc9c1 \uae00\uc774 \uc5c6\uc2b5\ub2c8\ub2e4. \uccab \uae00\uc744 \ub0a8\uaca8\ubcf4\uc138\uc694.",
    "suggestions.reply": "\ub313\uae00",
    "suggestions.replyPlaceholder": "\ub313\uae00\uc744 \ub0a8\uae30\uc138\uc694\u2026",
    "suggestions.replyCount": "\ub313\uae00 {value}\uac1c",
    "suggestions.newReply": "\uad00\ub9ac\uc790\uc758 \uc0c8 \ub2f5\uae00",
    "suggestions.you": "\ub098",
    "suggestions.anonymous": "\uc775\uba85",
    "suggestions.adminLabel": "\uad00\ub9ac\uc790",
    "suggestions.status.open": "\uc811\uc218\ub428",
    "suggestions.status.planned": "\ubc18\uc601 \uc608\uc815",
    "suggestions.status.resolved": "\ucc98\ub9ac\ub428",
    "suggestions.status.declined": "\ubc18\uc601 \uc548 \ud568",
    "suggestions.error.empty": "\uc81c\ubaa9\uacfc \ub0b4\uc6a9\uc744 \ubaa8\ub450 \uc785\ub825\ud574\uc8fc\uc138\uc694.",
    "suggestions.error.storage": "\uc800\uc7a5\ud558\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4 \u2014 \ube0c\ub77c\uc6b0\uc800 \uc800\uc7a5\uc18c\ub97c \uc4f8 \uc218 \uc5c6\uc2b5\ub2c8\ub2e4.",
    "suggestions.error.signin": "글을 쓰려면 로그인하세요 — 공용 게시판의 글은 계정 이름으로 등록됩니다.",
    "suggestions.error.forbidden": "이 계정에게 허용되지 않은 작업입니다.",
    "suggestions.error.backend": "서버에 연결하지 못했습니다. 작성한 내용은 저장되지 않았습니다.",
    "account.signIn": "Google로 로그인",
    "account.signInFailed": "지금은 로그인할 수 없습니다.",
    "account.toastSignedIn": "{name} 계정으로 로그인되었습니다",
    "account.toastSignedOut": "로그아웃되었습니다",
    "home.humanTargetsNote": "머리·몸통·다리 부위 판정",
    "home.magazineLimitNote": "재장전과 불발, 실제 탄창 적용",
    "account.signOut": "로그아웃",
    "account.sharedBoard": "{name} 계정으로 작성 중입니다.",

    // Admin
    "admin.title": "\uad00\ub9ac\uc790",
    "admin.warning": "?admin=1\ub85c \ub4e4\uc5b4\uc628 \uc6b4\uc601 \ud654\uba74 \ubbf8\ub9ac\ubcf4\uae30\uc785\ub2c8\ub2e4. \uc544\ubb34 \uad8c\ud55c\ub3c4 \uc5c6\uace0, \uc774 \ube0c\ub77c\uc6b0\uc800\uc5d0\ub9cc \uc800\uc7a5\ub41c \uac8c\uc2dc\ud310\uc744 \ubcf4\uc5ec \uc90d\ub2c8\ub2e4. \uc2e4\uc81c \uad00\ub9ac\uc790\ub294 \ub370\uc774\ud130\ubca0\uc774\uc2a4\uc5d0\uc11c \uc9c0\uc815\ud558\uba70(supabase/admin.sql \ucc38\uace0) \uacf5\uc6a9 \uac8c\uc2dc\ud310\uc744 \uc6b4\uc601\ud569\ub2c8\ub2e4.",
    "admin.filter.unanswered": "\ub2f5\ubcc0 \ud544\uc694",
    "admin.summary.total": "\uc804\uccb4 \uae00",
    "admin.summary.needsReply": "\ub2f5\ubcc0 \ud544\uc694",
    "admin.summary.bugs": "\uc624\ub958 \uc81c\ubcf4",
    "admin.setStatus": "\uc0c1\ud0dc",
    "admin.reply": "\uad00\ub9ac\uc790\ub85c \ub2f5\ubcc0",
    "admin.replyPlaceholder": "\uc774 \uae00\uc5d0 \ub2f5\ubcc0\ud558\uae30\u2026",
    "admin.delete": "\uc0ad\uc81c",
    "admin.deleteConfirm": "\ud55c \ubc88 \ub354 \ub204\ub974\uba74 \uc0ad\uc81c",
    "admin.empty": "\uc870\uac74\uc5d0 \ub9de\ub294 \uae00\uc774 \uc5c6\uc2b5\ub2c8\ub2e4.",
    "admin.signOut": "\uad00\ub9ac\uc790 \ubaa8\ub4dc \uc885\ub8cc",

    // Settings additions
    "settings.targetColor": "\ud0c0\uac9f \uc0c9\uc0c1",
    "settings.targetColorNote": "\ud06c\ub85c\uc2a4\ud5e4\uc5b4 \uc0c9\uc0c1\uacfc\ub294 \ubcc4\uac1c\uc785\ub2c8\ub2e4 \u2014 \uadf8\ucabd\uc740 \ud06c\ub85c\uc2a4\ud5e4\uc5b4 \uc124\uc815\uc5d0\uc11c \ubc14\uafc9\ub2c8\ub2e4.",
    "crosshair.colorNote": "\ud0c0\uac9f \uc0c9\uc0c1\uc740 \uc124\uc815 \ud654\uba74\uc5d0\uc11c \ub530\ub85c \uc9c0\uc815\ud569\ub2c8\ub2e4.",
    "aria.targetColor": "\ud0c0\uac9f \uc0c9\uc0c1",
  },
};

export function getLanguage() {
  migrateKey("lang");
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "ko" || stored === "en" ? stored : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function setLanguage(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // localStorage unavailable — language choice just won't persist.
  }
  for (const cb of listeners) cb(lang);
}

const listeners = new Set();

export function onLanguageChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function t(key, params) {
  const lang = getLanguage();
  const dict = STRINGS[lang] || STRINGS.en;
  let str = dict[key] ?? STRINGS.en[key] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      str = str.replaceAll(`{${name}}`, String(value));
    }
  }
  return str;
}

// Walks `[data-i18n]` (textContent), `[data-i18n-html]` (innerHTML — only
// used for the couple of headline strings that need an embedded highlight
// span; every value comes from the static dictionary above, never user
// input) and `[data-i18n-attr]` (comma-separated "attr:key" pairs, e.g.
// aria-label translations) under `root`, plus <html lang>.
export function applyTranslations(root = document) {
  for (const el of root.querySelectorAll("[data-i18n]")) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of root.querySelectorAll("[data-i18n-html]")) {
    el.innerHTML = t(el.dataset.i18nHtml);
  }
  for (const el of root.querySelectorAll("[data-i18n-attr]")) {
    for (const pair of el.dataset.i18nAttr.split(",")) {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  }
  document.documentElement.lang = getLanguage();
}
