const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const path = require("path");

// T10: per-weapon reload choreography (core/reloadAnim.js). For all 12
// weapons: the model is the T17 v3 file (T11 parts, capped seams) and has the parts its reload kind
// moves; mid-reload those parts are really displaced (a magazine leaves and
// comes back, a cylinder swings, barrels drop…) and every part is back at
// rest when the reload ends; the support hand travels with the part it
// carries; the gun is brought on screen; the foley timeline matches the kind.
// A bolt/pump/slide also moves during the between-shot cycle. Writes
// tools/aimonsite_reload.png (six frames of four weapons) for a human.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

// The part each kind must visibly move, and where to look for it.
const MAIN_PART = { mag: "mag", boltMag: "mag", tube: "pump", breakOpen: "barrels", revolver: "cylinder", box: "box" };
// Cue names each kind must play.
const MAIN_CUES = { mag: ["magOut", "magIn"], boltMag: ["magOut", "magIn", "cycle"], tube: ["shell", "cycle"], breakOpen: ["shell", "cycle"], revolver: ["shell", "magIn"], box: ["magOut", "magIn", "belt"] };

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("aimonsite:tutorialSeen", "1"));
  await page.goto(`${ORIGIN}/app/index.html?debug=1&duration=60000`, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  const ids = await page.evaluate(async () => (await import(new URL("../core/weapons.js", location.href).href)).WEAPON_ORDER);

  console.log("\n1. Every weapon reloads with its own parts and hands");
  const strips = [];
  for (const id of ids) {
    const r = await page.evaluate(async ({ wid, mainParts }) => {
      const THREE = await import("three");
      const { reloadCues } = await import(new URL("../core/reloadAnim.js", location.href).href);
      const { viewmodel: vm } = window.__aimonsiteDebug; const camera = vm.camera; // T16: the gun is drawn by the viewmodel camera
      await vm.setWeapon(wid, null);
      await vm.hands.ready;
      vm.setReloadProgress(null);
      for (let i = 0; i < 40; i++) vm.update(1 / 30);
      const kind = vm.weapon.reload.kind;
      const partName = mainParts[kind];
      const part = vm.currentMesh.getObjectByName(partName);
      const where = () => part.getWorldPosition(new THREE.Vector3()).applyMatrix4(vm.holder.matrixWorld.clone().invert());
      // The part's rotation relative to the gun (the whole gun turns too).
      const rel = () => vm.holder.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(part.getWorldQuaternion(new THREE.Quaternion()));
      const rest = where();
      const restRel = rel();
      const turn = () => rel().angleTo(restRel);
      const handL = () => vm.hands.bones.L.hand.getWorldPosition(new THREE.Vector3());
      const restHand = handL();
      let maxMove = 0;
      let maxTurn = 0;
      let maxHand = 0;
      let carryGap = Infinity;
      let boltGap = Infinity;
      let hidden = false;
      const ndc = [];
      for (let t = 0.02; t < 1; t += 0.02) {
        vm.setReloadProgress(t);
        vm.update(0);
        maxMove = Math.max(maxMove, where().distanceTo(rest));
        maxTurn = Math.max(maxTurn, turn());
        maxHand = Math.max(maxHand, handL().distanceTo(restHand) / vm.weapon.viewLength);
        if (!part.visible) hidden = true;
        // While the hand carries the part (mag/box kinds, t in the carry window)
        // the palm stays on it.
        if ((kind === "mag" || kind === "box") && t > 0.2 && t < 0.28 && vm.rig.anchors[partName]) {
          const anchor = vm.holder.localToWorld(vm.rig._anchor(partName));
          // The palm, not the wrist: the contact point hands.js places.
          const b = vm.hands.bones.L;
          const scale = vm.hands.rig.scale.x / vm.hands.baseScale;
          const palm = b.palm.clone().multiplyScalar(scale).applyQuaternion(b.hand.getWorldQuaternion(new THREE.Quaternion())).add(handL());
          carryGap = Math.min(carryGap, anchor.distanceTo(palm) / vm.weapon.viewLength);
        }
        // T15: the strong hand works the bolt (boltMag) — its palm stays on the bolt.
        if (kind === "boltMag" && t > 0.72 && t < 0.84) {
          const bolt = vm.holder.localToWorld(vm.rig._anchor("bolt"));
          const b = vm.hands.bones.R;
          const scale = vm.hands.rig.scale.x / vm.hands.baseScale;
          const palm = b.palm.clone().multiplyScalar(scale).applyQuaternion(b.hand.getWorldQuaternion(new THREE.Quaternion())).add(b.hand.getWorldPosition(new THREE.Vector3()));
          boltGap = Math.min(boltGap, bolt.distanceTo(palm) / vm.weapon.viewLength);
        }
        camera.updateMatrixWorld(true);
        ndc.push(vm.holder.getWorldPosition(new THREE.Vector3()).project(camera).toArray());
      }
      vm.setReloadProgress(null);
      vm.update(0);
      const back = where().distanceTo(rest) < 1e-4 && turn() < 1e-3 && part.visible;
      // The gun comes toward the middle of the frame at some point.
      const minX = Math.min(...ndc.map((p) => p[0]));
      const restX = vm.holder.getWorldPosition(new THREE.Vector3()).project(camera).x;
      // Between-shot action (bolt/pump/slide) moves its part.
      let actionMove = null;
      const actionPart = ["pump", "bolt", "slide"].map((n) => vm.currentMesh.getObjectByName(n)).find(Boolean);
      if (actionPart) {
        const p0 = actionPart.getWorldPosition(new THREE.Vector3());
        const q0 = actionPart.getWorldQuaternion(new THREE.Quaternion());
        vm.setActionProgress(0.5);
        vm.update(0);
        actionMove = actionPart.getWorldPosition(new THREE.Vector3()).distanceTo(p0) + actionPart.getWorldQuaternion(new THREE.Quaternion()).angleTo(q0);
        vm.setActionProgress(null);
        vm.update(0);
      }
      return {
        kind, model: vm.weapon.model, partName, hasPart: Boolean(part), maxMove, maxTurn, // holder-local = normalised gun frame: already a fraction of the length (T15 unit fix)
        hidden, back, maxHand, carryGap, boltGap, restX, minX, actionMove, cues: reloadCues(vm.weapon).map((c) => c[1]),
      };
    }, { wid: id, mainParts: MAIN_PART });
    const moved = r.kind === "revolver" || r.kind === "breakOpen" ? r.maxTurn > 0.5 : r.maxMove > 0.05;
    check(`${id}: v3 model with its "${r.partName}" part (${r.kind})`, /-v3$/.test(r.model) && r.hasPart, r.model);
    check(`${id}: the ${r.partName} really moves mid-reload`, moved, `move ${(r.maxMove * 100).toFixed(1)}% of length, turn ${r.maxTurn.toFixed(2)} rad${r.hidden ? ", swapped out of sight" : ""}`);
    check(`${id}: every part back at rest after the reload`, r.back);
    check(`${id}: the support hand works the gun`, r.maxHand > 0.08, `${(r.maxHand * 100).toFixed(0)}% of length`);
    if (r.kind === "mag" || r.kind === "box") check(`${id}: the hand carries the ${r.partName}`, r.carryGap < 0.06, r.carryGap.toFixed(3));
    if (r.kind === "boltMag") check(`${id}: the strong hand works the bolt`, r.boltGap < 0.06, r.boltGap.toFixed(3));
    check(`${id}: the gun is brought toward the centre`, r.minX < r.restX - 0.05, `${r.restX.toFixed(2)} → ${r.minX.toFixed(2)}`);
    check(`${id}: foley follows the kind`, MAIN_CUES[r.kind].every((c) => r.cues.includes(c)), r.cues.join(","));
    if (r.actionMove !== null) check(`${id}: the between-shot action moves its part`, r.actionMove > 0.01, r.actionMove.toFixed(3));

    if (["rifle", "pistol", "shotgun", "revolver"].includes(id)) {
      for (const t of [0.05, 0.2, 0.35, 0.5, 0.65, 0.85]) {
        await page.evaluate((tt) => {
          const { viewmodel: vm, renderer, scene, camera } = window.__aimonsiteDebug;
          vm.setReloadProgress(tt);
          vm.update(0);
          camera.updateMatrixWorld(true);
          renderer.render(scene, camera);
        }, t);
        strips.push(await page.screenshot({ clip: { x: 240, y: 200, width: 720, height: 340 } }));
      }
      await page.evaluate(() => window.__aimonsiteDebug.viewmodel.setReloadProgress(null));
    }
  }

  // Contact sheet: one row of six frames per weapon.
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 400 } });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(6,320px);background:#000">${strips.map((b) => `<img style="width:320px" src="data:image/png;base64,${b.toString("base64")}">`).join("")}</body>`);
  await sheet.screenshot({ path: path.join(__dirname, "aimonsite_reload.png"), fullPage: true });

  console.log(`\nPage errors: ${errors.length}`);
  for (const e of errors) console.log(e);
  check("no page errors", errors.length === 0);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
