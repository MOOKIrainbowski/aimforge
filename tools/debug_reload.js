const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const path = require("path");

// T10: per-weapon reload choreography (core/reloadAnim.js). For all 12
// weapons: the model is the T17 v3 file (T11 parts, capped seams) and has the parts its reload kind
// moves; mid-reload those parts are really displaced (a magazine leaves and
// comes back, a cylinder swings, barrels drop…) and every part is back at
// rest when the reload ends; the support hand travels with the part it
// carries; the gun is brought on screen; the foley timeline matches the kind.
// A bolt/pump/slide also moves during the between-shot cycle. Writes
// tools/aimonsite_reload.png (12 weapons x 4 reload phases, close-up) for a human.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
const SHEET_PHASES = [0.15, 0.35, 0.55, 0.8];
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
  const rows = [];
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
    check(`${id}: v3 model with its "${r.partName}" part (${r.kind})`, /-v[356]$/.test(r.model) && r.hasPart, r.model);
    check(`${id}: the ${r.partName} really moves mid-reload`, moved, `move ${(r.maxMove * 100).toFixed(1)}% of length, turn ${r.maxTurn.toFixed(2)} rad${r.hidden ? ", swapped out of sight" : ""}`);
    check(`${id}: every part back at rest after the reload`, r.back);
    check(`${id}: the support hand works the gun`, r.maxHand > 0.08, `${(r.maxHand * 100).toFixed(0)}% of length`);
    if (r.kind === "mag" || r.kind === "box") check(`${id}: the hand carries the ${r.partName}`, r.carryGap < 0.06, r.carryGap.toFixed(3));
    if (r.kind === "boltMag") check(`${id}: the strong hand works the bolt`, r.boltGap < 0.06, r.boltGap.toFixed(3));
    check(`${id}: the gun is brought toward the centre`, r.minX < r.restX - 0.05, `${r.restX.toFixed(2)} → ${r.minX.toFixed(2)}`);
    check(`${id}: foley follows the kind`, MAIN_CUES[r.kind].every((c) => r.cues.includes(c)), r.cues.join(","));
    if (r.actionMove !== null) check(`${id}: the between-shot action moves its part`, r.actionMove > 0.01, r.actionMove.toFixed(3));

    // T17: close-up of the gun alone (offscreen render, own scene) at four reload phases.
    rows.push(await page.evaluate(async ({ wid, phases }) => {
      const THREE = await import("three");
      const { viewmodel: vm } = window.__aimonsiteDebug;
      await vm.setWeapon(wid, null);
      const W = 420, H = 300;
      const canvas = document.createElement("canvas");
      canvas.width = W * phases.length; canvas.height = H;
      const ctx = canvas.getContext("2d");
      const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      r.setSize(W, H);
      for (let p = 0; p < phases.length; p++) {
        vm.setReloadProgress(phases[p]); vm.update(0);
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x8890a0);
        scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 2));
        const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(2, 3, 2); scene.add(dl);
        const clone = vm.currentMesh.clone(true);
        scene.add(clone);
        const box = new THREE.Box3().setFromObject(clone);
        clone.position.sub(box.getCenter(new THREE.Vector3()));
        const cam = new THREE.PerspectiveCamera(30, W / H, 0.001, 100);
        cam.position.set(1, 0.25, 0.2).normalize().multiplyScalar(box.getSize(new THREE.Vector3()).length() * 1.9);
        cam.lookAt(0, 0, 0);
        r.render(scene, cam);
        ctx.drawImage(r.domElement, p * W, 0);
      }
      r.dispose();
      vm.setReloadProgress(null);
      vm.update(0);
      return canvas.toDataURL("image/png");
    }, { wid: id, phases: SHEET_PHASES }));
  }

  // T24 (B3): the tube kind loads through a port on the receiver's underside, with a visible shell.
  console.log("\n2. Pump shotgun: shells go into the loading port");
  const tubeIds = await page.evaluate(async () => {
    const { WEAPONS } = await import(new URL("../core/weapons.js", location.href).href);
    return Object.values(WEAPONS).filter((w) => w.reload?.kind === "tube").map((w) => w.id);
  });
  for (const id of tubeIds) {
    const r = await page.evaluate(async (wid) => {
      const THREE = await import("three");
      const { reloadCues } = await import(new URL("../core/reloadAnim.js", location.href).href);
      const { viewmodel: vm } = window.__aimonsiteDebug;
      await vm.setWeapon(wid, null);
      await vm.hands.ready;
      vm.setReloadProgress(null);
      for (let i = 0; i < 40; i++) vm.update(1 / 30);
      const rig = vm.rig;
      const inv = vm.holder.matrixWorld.clone().invert();
      // Independent measure: nearest vertex of a non-pump mesh to the port point.
      let nearest = Infinity;
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      vm.currentMesh.updateWorldMatrix(true, true);
      vm.currentMesh.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        const m = o.matrixWorld.clone().premultiply(inv);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m);
          box.expandByPoint(v);
          if (!rig._inPart(o) && Math.abs(v.x) < 0.03) nearest = Math.min(nearest, Math.abs(v.y - rig.portPoint.y) + Math.max(0, Math.abs(v.z - rig.portPoint.z) - 0.04)); // a receiver vertex at the port height within the port band
        }
      });
      const cues = reloadCues(vm.weapon).filter((c) => c[1] === "shell").map((c) => c[0]);
      const shell = rig.shell;
      let windows = 0, was = false, outside = 0, atCue = 0, afterCue = 0;
      const grown = box.clone().expandByScalar(0.011);
      for (let t = 0.001; t < 1; t += 0.002) {
        vm.setReloadProgress(t);
        vm.update(0);
        if (shell.visible && !was) windows++;
        was = shell.visible;
        if (shell.visible && !grown.containsPoint(shell.position)) outside++;
      }
      for (const c of cues) {
        vm.setReloadProgress(c - 0.04); vm.update(0); if (shell.visible) atCue++;
        vm.setReloadProgress(c); vm.update(0); if (!shell.visible) afterCue++;
      }
      vm.setReloadProgress(null);
      vm.update(0);
      return { port: rig.portPoint.toArray(), minY: box.min.y, nearest, cues: cues.length, windows, outside, atCue, afterCue, restHidden: !shell.visible };
    }, id);
    check(`${id}: port anchor sits on the receiver mesh, not the bbox bottom`, r.nearest < 0.01 && r.port[1] > r.minY + 0.05, `port y ${r.port[1].toFixed(3)}, bbox min ${r.minY.toFixed(3)}, mesh gap ${r.nearest.toFixed(4)}`);
    check(`${id}: one visible shell per shell cue`, r.cues > 0 && r.windows === r.cues, `${r.windows} windows / ${r.cues} cues`);
    check(`${id}: shell is in hand just before each cue and gone inside the port at it`, r.atCue === r.cues && r.afterCue === r.cues);
    check(`${id}: shell never leaves the gun's bounds`, r.outside === 0, `${r.outside} samples outside`);
    check(`${id}: shell hidden when not reloading`, r.restHidden);
  }

  // T29: breacher shells reach the chambers; SMG mags stay one closed piece; Venom reload has no jumps.
  console.log("\n3. T29 reload fixes");
  const t29 = await page.evaluate(async () => {
    const THREE = await import("three");
    const { viewmodel: vm } = window.__aimonsiteDebug;
    const out = {};
    const step = async (wid, fn) => {
      await vm.setWeapon(wid, null); await vm.hands.ready; vm.setReloadProgress(null);
      for (let i = 0; i < 40; i++) vm.update(1 / 30);
      return fn();
    };
    out.breacher = await step("breacher", () => {
      const rig = vm.rig, inv = vm.holder.matrixWorld.clone().invert();
      let seated = 0, worst = 0, spentGone = 0;
      for (const [i, s] of rig.breakShells.entries()) {
        if (s.spent) { vm.setReloadProgress(s.row[3] + 0.02); vm.update(0); if (!s.mesh.visible) spentGone++; continue; }
        vm.setReloadProgress(s.row[3] + 0.01); vm.update(0);
        const home = rig._anchor(s.row[0]);
        const d = s.mesh.position.distanceTo(home); worst = Math.max(worst, d);
        if (s.mesh.visible && d < 0.012) seated++;
      }
      vm.setReloadProgress(null); vm.update(0);
      return { seated, worst, spentGone, spent: rig.breakShells.filter((s) => s.spent).length, fresh: rig.breakShells.filter((s) => !s.spent).length };
    });
    for (const wid of ["smg", "smg2"]) {
      out[wid] = await step(wid, () => {
        const mag = vm.currentMesh.getObjectByName("mag");
        let open = 0;
        // Weld by position (glTF splits vertices per normal/UV), then every edge must have two faces.
        mag.traverse((o) => { if (o.isMesh && o.geometry.index) { const pos = o.geometry.attributes.position, id = new Map(), w = []; for (let i = 0; i < pos.count; i++) { const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((n) => Math.round(n * 1e4)).join(","); if (!id.has(k)) id.set(k, id.size); w.push(id.get(k)); } const e = new Map(), ix = o.geometry.index.array; for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = w[ix[i + k]], b = w[ix[i + (k + 1) % 3]], key = a < b ? a + "_" + b : b + "_" + a; e.set(key, (e.get(key) || 0) + 1); } for (const c of e.values()) if (c !== 2) open++; } });
        return { open };
      });
    }
    out.venom = await (async () => {
      await vm.setWeapon("pistol2", "pistol2_venom");
      await vm.hands.ready; vm.setReloadProgress(null);
      for (let i = 0; i < 40; i++) vm.update(1 / 30);
      const jumps = []; let prev = null;
      for (let t = 0; t <= 1.0001; t += 1 / 90) {
        vm.setReloadProgress(Math.min(t, 0.9999)); vm.update(1 / 60);
        const p = [vm.hands.bones.L.hand, vm.hands.bones.R.hand, vm.currentMesh].map((o) => o.getWorldPosition(new THREE.Vector3()));
        if (prev) jumps.push(Math.max(...p.map((q, i) => q.distanceTo(prev[i]))));
        prev = p;
      }
      vm.setReloadProgress(null); vm.update(0);
      const sorted = [...jumps].sort((a, b) => a - b), med = sorted[sorted.length >> 1];
      return { max: Math.max(...jumps), med, at: (jumps.indexOf(Math.max(...jumps)) + 1) * 0.005 };
    })();
    return out;
  });
  const b = t29.breacher;
  check("breacher: both fresh shells sit in their chambers before the barrels shut", b.seated === b.fresh && b.fresh === 2, `${b.seated}/${b.fresh}, worst gap ${b.worst.toFixed(4)}`);
  check("breacher: both spent shells are gone after the flick", b.spentGone === b.spent && b.spent === 2);
  for (const w of ["smg", "smg2"]) {
    check(`${w}: mag mesh is closed (every edge shared by 2 faces)`, t29[w].open === 0, `${t29[w].open} open edges`);
  }
  check("pistol2_venom: pose continuous (no step > max(0.05, 6x median))", t29.venom.max < Math.max(0.05, 6 * t29.venom.med), `max ${t29.venom.max.toFixed(4)} at t=${t29.venom.at.toFixed(3)}, median ${t29.venom.med.toFixed(4)}`);

  // Contact sheet: 12 weapons (rows) x 4 reload phases (columns).
  const sheet = await browser.newPage({ viewport: { width: 420 * SHEET_PHASES.length, height: 300 * rows.length } });
  await sheet.setContent(`<body style="margin:0;background:#000">${rows.map((u) => `<img style="display:block" src="${u}">`).join("")}</body>`);
  await sheet.screenshot({ path: path.join(__dirname, "aimonsite_reload.png"), fullPage: true });

  console.log(`\nPage errors: ${errors.length}`);
  for (const e of errors) console.log(e);
  check("no page errors", errors.length === 0);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
