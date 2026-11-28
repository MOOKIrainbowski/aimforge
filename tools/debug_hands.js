const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

// T4 (v2): first-person arms posed per weapon in Blender (vendor/hands/build_hands.py)
// and played as clips by core/hands.js. Checks the asset, that every weapon's
// support hand sits on the weapon on screen with the shoulders out of view,
// that a reload takes the support hand off the gun, that the five skin
// profiles move the gun differently, and that F inspects. Writes
// tools/aimonsite_hands.png (four weapons) for a human to look at.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

(async () => {
  console.log("\n1. Asset");
  const glbPath = path.join(__dirname, "..", "vendor", "hands", "arms.glb");
  const glb = fs.readFileSync(glbPath);
  const json = JSON.parse(glb.slice(20, 20 + glb.readUInt32LE(12)));
  const clips = new Set(json.animations.map((a) => a.name));
  check("arms.glb under 1 MB", glb.length < 1024 * 1024, `${(glb.length / 1024).toFixed(0)} KB`);
  const credits = fs.readFileSync(path.join(__dirname, "..", "vendor", "hands", "CREDITS.md"), "utf8");
  check("credited as CC0 with its source", /CC0/.test(credits) && /opengameart\.org\/content\/fps-arms-rigged-only/.test(credits));

  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("aimonsite:tutorialSeen", "1"));
  await page.goto(`${ORIGIN}/app/index.html?debug=1&duration=60000`, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  const ids = await page.evaluate(async () => (await import(new URL("../core/weapons.js", location.href).href)).WEAPON_ORDER);
  check("a hold and a reload clip for every weapon", ids.every((id) => clips.has(`hold_${id}`) && clips.has(`reload_${id}`)), `${clips.size} clips`);

  console.log("\n2. Every weapon: support hand on the gun, shoulders out of view");
  await page.click("#home-start");
  await page.waitForTimeout(200);
  await page.mouse.click(480, 270);
  await page.waitForTimeout(500);
  const shots = [];
  for (const id of ids) {
    const r = await page.evaluate(async (wid) => {
      const { viewmodel: vm, camera } = window.__aimonsiteDebug;
      await vm.setWeapon(wid);
      await vm.hands.ready;
      for (let i = 0; i < 30; i++) vm.update(1 / 30); // settle the equip motion
      camera.updateMatrixWorld(true);
      const THREE = await import("three");
      const ndc = (name) => {
        const bone = vm.hands.root.getObjectByName(name);
        const p = bone.getWorldPosition(new THREE.Vector3());
        const behind = p.clone().applyMatrix4(camera.matrixWorldInverse).z > 0;
        p.project(camera);
        return { x: p.x, y: p.y, behind };
      };
      const pistol = vm.weapon.class === "pistol";
      // The middle knuckle, i.e. the palm on the grip (the hand bone itself is the wrist).
      const handName = pistol ? "f_middle01R" : "f_middle01L";
      const world = (name) => vm.hands.root.getObjectByName(name).getWorldPosition(new THREE.Vector3());
      // On the gun: world distance from the hand bone to the weapon's bounds, relative to its size.
      const box = new THREE.Box3().setFromObject(vm.currentMesh);
      const onGun = box.distanceToPoint(world(handName)) / box.getSize(new THREE.Vector3()).length();
      const inFrame = (n) => !n.behind && Math.abs(n.x) <= 1.02 && n.y >= -1.02 && n.y <= 1;
      const hipN = ndc(handName);
      const hipSeen = inFrame(hipN);
      const sL = ndc("upper_armL"), sR = ndc("upper_armR");
      vm.setAimed(true);
      for (let i = 0; i < 30; i++) vm.update(1 / 30);
      camera.updateMatrixWorld(true);
      const adsSeen = inFrame(ndc(handName));
      vm.setAimed(false);
      for (let i = 0; i < 30; i++) vm.update(1 / 30);
      const before = world("handL");
      vm.setReloadProgress(0.5);
      const during = world("handL");
      vm.setReloadProgress(null);
      return { cls: vm.weapon.class, visible: vm.hands.root.visible, onGun, hipN, hipSeen, adsSeen, sL, sR, reloadMove: before.distanceTo(during) };
    }, id);
    const pistol = r.cls === "pistol";
    check(`${id}: ${pistol ? "grip" : "support"} hand is on the gun`, r.visible && r.onGun < 0.07, `gap ${(r.onGun * 100).toFixed(1)}% of the gun's size`);
    check(`${id}: and on screen at hip or in ADS`, r.hipSeen || r.adsSeen, `hip ${r.hipSeen} (${r.hipN.x.toFixed(2)},${r.hipN.y.toFixed(2)}${r.hipN.behind ? ",behind" : ""}) ads ${r.adsSeen}`);
    const out = (s) => s.behind || s.y < -0.6 || Math.abs(s.x) > 1;
    check(`${id}: shoulders stay out of the frame`, out(r.sL) && out(r.sR), JSON.stringify({ L: r.sL, R: r.sR }, (k, v) => (typeof v === "number" ? +v.toFixed(2) : v)));
    check(`${id}: a reload takes the support hand off the gun`, r.reloadMove > 0.02, r.reloadMove.toFixed(3));
    if (["rifle", "lmg", "shotgun", "pistol2"].includes(id)) shots.push(await page.screenshot());
  }

  console.log("\n3. Skin profiles and inspect");
  const motion = await page.evaluate(async () => {
    const { viewmodel: vm } = window.__aimonsiteDebug;
    const { ANIM_PROFILE_IDS } = await import(new URL("../core/hands.js", location.href).href);
    await vm.setWeapon("rifle");
    await vm.hands.ready;
    const sig = {};
    for (const id of ANIM_PROFILE_IDS) {
      vm.hands.setSkin({ anim: id });
      vm.setReloadProgress(0.5);
      vm.update(0);
      sig[id] = [vm.group.rotation.x, vm.group.rotation.y, vm.group.rotation.z, vm.group.position.y].map((v) => v.toFixed(3)).join(",");
      vm.setReloadProgress(null);
    }
    vm.hands.setSkin(null);
    vm.update(0);
    const rest = vm.group.rotation.y;
    vm.hands.inspect();
    for (let i = 0; i < 24; i++) vm.update(1 / 30);
    return { sig, inspectTurn: Math.abs(vm.group.rotation.y - rest), profile: vm.hands.profile };
  });
  check("five profiles, five different reload motions", new Set(Object.values(motion.sig)).size === 5, JSON.stringify(motion.sig));
  check("F (inspect) turns the gun", motion.inspectTurn > 0.3, motion.inspectTurn.toFixed(2));
  check("without a skin the weapon's own profile is used", motion.profile === "standard", motion.profile);

  // Contact sheet: the four screenshots side by side.
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 540 } });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;background:#000">${shots.map((b) => `<img style="width:960px" src="data:image/png;base64,${b.toString("base64")}">`).join("")}</body>`);
  await sheet.screenshot({ path: path.join(__dirname, "aimonsite_hands.png"), fullPage: true });

  console.log(`\nPage errors: ${errors.length}`);
  for (const e of errors) console.log(e);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
