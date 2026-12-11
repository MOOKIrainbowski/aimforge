const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const fs = require("fs");
const path = require("path");

// T9: first-person arms posed at runtime by core/hands.js (camera-rooted
// shoulders, palm contacts raycast onto the gun, two-bone IK). Checks, for all
// 12 weapons: both palms land on the gun's surface, the wrists stay joined to
// the forearms, the hands are on screen at hip, nothing of the arms enters
// the scope lens circle in ADS (human report 2026-11-28), the shoulders stay
// out of frame, few hand vertices sit inside the gun, and a reload takes the
// support hand off. Then the five skin profiles and F inspect. Writes
// tools/aimonsite_hands.png (hip + ADS of four weapons) for a human to look at.
// T23 adds section 4 (handgun fingers) and tools/aimonsite_handguns.png.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

// Headless capture now and then fails with "Unable to capture screenshot"
// under swiftshader load (seen in the T16 suite run); a retry gets it.
async function shoot(p, opts = {}) {
  for (let i = 0; ; i++) {
    try {
      return await p.screenshot(opts);
    } catch (e) {
      if (i === 2) throw e;
      await p.waitForTimeout(500);
    }
  }
}

(async () => {
  console.log("\n1. Asset");
  const glb = fs.readFileSync(path.join(__dirname, "..", "vendor", "hands", "arms.glb"));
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

  console.log("\n2. Every weapon: hands on the gun, lens clear in ADS");
  await page.click("#home-start");
  await page.waitForTimeout(200);
  await page.mouse.click(480, 270);
  await page.waitForTimeout(500);
  const shots = [];
  const settle = (aimed) =>
    page.evaluate((a) => {
      const { viewmodel: vm, camera } = window.__aimonsiteDebug;
      vm.setAimed(a);
      for (let i = 0; i < 40; i++) vm.update(1 / 30);
      camera.updateMatrixWorld(true);
    }, aimed);
  for (const id of ids) {
    const r = await page.evaluate(async (wid) => {
      // T16: the arms are drawn by the viewmodel's own camera.
      const { viewmodel: vm } = window.__aimonsiteDebug;
      const camera = vm.camera;
      const THREE = await import("three");
      await vm.setWeapon(wid);
      await vm.hands.ready;
      const settle = (aimed) => {
        vm.setAimed(aimed);
        for (let i = 0; i < 40; i++) vm.update(1 / 30);
        camera.updateMatrixWorld(true);
      };
      settle(false);
      const hands = vm.hands;
      const B = (n) => hands.root.getObjectByName(n);
      const mesh = hands.mesh;
      const handBones = new Set();
      mesh.skeleton.bones.forEach((b, i) => {
        if (/^(hand[LR]$|palm_|f_|thumb)/.test(b.name)) handBones.add(i);
      });
      // Posed vertices (every 7th), world space, flagged when mostly hand.
      const verts = () => {
        mesh.skeleton.update();
        mesh.updateMatrixWorld(true);
        const out = [];
        const si = mesh.geometry.attributes.skinIndex;
        const sw = mesh.geometry.attributes.skinWeight;
        const v = new THREE.Vector3();
        for (let i = 0; i < si.count; i += 7) {
          let hw = 0;
          for (let k = 0; k < 4; k++) if (handBones.has(si.getComponent(i, k))) hw += sw.getComponent(i, k);
          mesh.getVertexPosition(i, v);
          out.push({ p: v.clone().applyMatrix4(mesh.matrixWorld), hand: hw > 0.5 });
        }
        return out;
      };
      const project = (p) => {
        const inFront = p.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
        const n = p.clone().project(camera);
        return { inFront, x: n.x, y: n.y };
      };
      const onScreen = (p) => {
        const q = project(p);
        return q.inFront && Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1;
      };
      // Palms on their contacts; forearm ends on the wrists. Distances are in
      // the gun's own frame: the holder's scale (viewLength × the viewmodel's
      // FOV compensation, T16), not viewLength alone.
      const scale = hands.rig.scale.x / hands.baseScale; // world units per rig unit
      const g = hands.grip;
      const palmGap = {};
      const wristGap = {};
      for (const s of ["R", "L"]) {
        const b = hands.bones[s];
        const handQ = b.hand.getWorldQuaternion(new THREE.Quaternion());
        const handP = b.hand.getWorldPosition(new THREE.Vector3());
        const contact = g[s].contact.clone().applyMatrix4(vm.holder.matrixWorld);
        const palm = b.palm.clone().multiplyScalar(scale).applyQuaternion(handQ).add(handP);
        palmGap[s] = palm.distanceTo(contact) / vm.holder.scale.x;
        const foreQ = b.fore.getWorldQuaternion(new THREE.Quaternion());
        const foreEnd = new THREE.Vector3(0, b.foreLen * scale, 0).applyQuaternion(foreQ).add(b.fore.getWorldPosition(new THREE.Vector3()));
        wristGap[s] = foreEnd.distanceTo(handP) / (b.foreLen * scale);
      }
      // Hand vertices inside the gun: odd ray-crossing count along +x. The gun's
      // materials are one-sided, so a ray from outside would count the face it
      // enters and skip the one it leaves (always odd): test double-sided (T15).
      const ray = new THREE.Raycaster();
      const sides = [];
      vm.currentMesh.traverse((o) => {
        if (o.isMesh) for (const m of [o.material].flat()) { sides.push([m, m.side]); m.side = THREE.DoubleSide; }
      });
      const hip = verts();
      const handVerts = hip.filter((x) => x.hand);
      let inside = 0;
      for (const { p } of handVerts) {
        ray.set(p, new THREE.Vector3(1, 0, 0));
        if (ray.intersectObject(vm.currentMesh, true).length % 2 === 1) inside++;
      }
      // T15 (human): the arms must not pass through the gun either.
      const armVerts = hip.filter((x) => !x.hand);
      let armInside = 0;
      for (const { p } of armVerts) {
        ray.set(p, new THREE.Vector3(1, 0, 0));
        if (ray.intersectObject(vm.currentMesh, true).length % 2 === 1) armInside++;
      }
      for (const [m, side] of sides) m.side = side;
      const handsShare = handVerts.filter(({ p }) => onScreen(p)).length / Math.max(1, handVerts.length);
      // Joint angles (T9 human feedback; T9-r1 S-1): wrist bend from the
      // forearm's rest line, elbow interior angle.
      const joints = {};
      for (const s of ["L", "R"]) {
        const b = hands.bones[s];
        const sh = b.upper.getWorldPosition(new THREE.Vector3());
        const el = b.fore.getWorldPosition(new THREE.Vector3());
        const wr = b.hand.getWorldPosition(new THREE.Vector3());
        const handQ = b.hand.getWorldQuaternion(new THREE.Quaternion());
        const rest = b.restFore.clone().applyQuaternion(handQ);
        joints[s] = {
          wrist: THREE.MathUtils.radToDeg(wr.clone().sub(el).normalize().angleTo(rest)),
          elbow: THREE.MathUtils.radToDeg(sh.clone().sub(el).angleTo(wr.clone().sub(el))),
          // T26: the fold you SEE at the elbow: angle on screen between the upper arm's travel
          // (shoulder→elbow) and the forearm's (elbow→wrist). An arm that rises to its elbow and
          // then runs back down to the hand is the "ㄱ" arm the human reported (≈ 150° on the old
          // revolver grip); a natural arm keeps going the same way (small angle).
          screenFold: (() => {
            const px = (v) => { const n = v.clone().project(camera); return new THREE.Vector2(n.x * innerWidth / innerHeight, n.y); };
            const u = px(el).sub(px(sh)).normalize(), f = px(wr).sub(px(el)).normalize();
            return THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, u.dot(f)))));
          })(),
        };
      }
      const sL = project(B("upper_armL").getWorldPosition(new THREE.Vector3()));
      const sR = project(B("upper_armR").getWorldPosition(new THREE.Vector3()));
      // ADS: a scoped weapon (adsFov ≤ 20, the sniper) shows the lens, 44vmin
      // across (app/style.css): radius 0.44 of the half-height in NDC, a
      // circle of 0.44 in (x·aspect, y). Every other weapon keeps the sight
      // picture around the crosshair clear: radius 0.25.
      const radius = vm.weapon.adsFov <= 20 ? 0.44 : 0.25;
      settle(true);
      const aspect = innerWidth / innerHeight;
      // Only what is actually seen counts: a vertex the gun hides from the
      // eye (a finger wrapped behind the handguard) is not in the way.
      const eye = camera.getWorldPosition(new THREE.Vector3());
      const inLens = verts().filter(({ p }) => {
        const q = project(p);
        if (!q.inFront || (q.x * aspect) ** 2 + q.y ** 2 >= radius ** 2) return false;
        const dist = p.distanceTo(eye);
        ray.set(eye, p.clone().sub(eye).normalize());
        const hit = ray.intersectObject(vm.currentMesh, true)[0];
        return !hit || hit.distance > dist - 1e-3;
      }).length;
      settle(false);
      const before = B("handL").getWorldPosition(new THREE.Vector3());
      vm.setReloadProgress(0.5);
      vm.update(0);
      const during = B("handL").getWorldPosition(new THREE.Vector3());
      vm.setReloadProgress(null);
      vm.update(0);
      return {
        visible: hands.root.visible, hit: [g.R.hit, g.L.hit], palmGap, wristGap,
        insideShare: inside / Math.max(1, handVerts.length), armInsideShare: armInside / Math.max(1, armVerts.length), handsShare, sL, sR, inLens, radius, joints,
        reloadMove: before.distanceTo(during) / vm.holder.scale.x,
      };
    }, id);
    const fmt = (o) => JSON.stringify(o, (k, val) => (typeof val === "number" ? +val.toFixed(3) : val));
    check(`${id}: both palm rays hit the gun`, r.visible && r.hit[0] && r.hit[1], fmt(r.hit));
    check(`${id}: palms sit on their contacts`, r.palmGap.R < 0.01 && r.palmGap.L < 0.01, fmt(r.palmGap));
    check(`${id}: wrists joined to the forearms`, r.wristGap.R < 0.05 && r.wristGap.L < 0.05, fmt(r.wristGap));
    const j = r.joints;
    check(`${id}: wrists bend ≤ 30° and elbows open ≥ 104°`,
      Math.max(j.L.wrist, j.R.wrist) <= 30 && Math.min(j.L.elbow, j.R.elbow) >= 104, fmt(j));
    check(`${id}: support arm does not fold back at the elbow on screen (≤ 100°)`, j.L.screenFold <= 100, j.L.screenFold.toFixed(1));
    check(`${id}: arm vertices inside the gun under 2%`, r.armInsideShare < 0.02, `${(r.armInsideShare * 100).toFixed(1)}%`);
    check(`${id}: hand vertices inside the gun under 12%`, r.insideShare < 0.12, `${(r.insideShare * 100).toFixed(1)}%`);
    check(`${id}: hands drawn on screen at hip`, r.handsShare >= 0.2, `${(r.handsShare * 100).toFixed(0)}% of hand vertices in frame`);
    check(`${id}: ADS — no visible arm vertex inside the ${r.radius === 0.44 ? "scope lens" : "crosshair zone"} (r ${r.radius})`, r.inLens === 0, `${r.inLens} vertices`);
    const out = (s) => !s.inFront || s.y < -1 || Math.abs(s.x) > 1;
    check(`${id}: shoulders stay out of the frame`, out(r.sL) && out(r.sR), fmt({ L: r.sL, R: r.sR }));
    check(`${id}: a reload takes the support hand off the gun`, r.reloadMove > 0.05, r.reloadMove.toFixed(3));
    if (["rifle", "pistol", "shotgun", "sniper"].includes(id)) {
      await page.evaluate(() => window.__aimonsiteDebug.step());
      shots.push(await shoot(page));
      await settle(true);
      await page.evaluate(() => window.__aimonsiteDebug.step());
      shots.push(await shoot(page));
      await settle(false);
    }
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

  // T23 (human report 2026-12-02): on the handguns a finger or thumb must never
  // sit inside the gun. Per finger (thumb, index..pinky of each hand): the share
  // of its skin vertices inside the gun's solid, at hip, ADS, five reload phases
  // and three inspect phases. "Inside" = solidGrid() of the LIVE mesh (all parts
  // at the current pose, 5 mm cells, grid frame = the holder's), a different
  // build from the runtime collider (core/hands.js GunCollider).
  console.log("\n4. Handguns: no finger or thumb inside the gun");
  const handgunShots = [];
  for (const id of ["pistol", "pistol2", "revolver"]) {
    const r = await page.evaluate(async (wid) => {
      const { viewmodel: vm } = window.__aimonsiteDebug;
      const THREE = await import("three");
      const { solidGrid } = await import(new URL("../core/hands.js", location.href).href);
      await vm.setWeapon(wid);
      await vm.hands.ready;
      const hands = vm.hands;
      const mesh = hands.mesh;
      const bones = mesh.skeleton.bones;
      const si = mesh.geometry.attributes.skinIndex;
      const sw = mesh.geometry.attributes.skinWeight;
      // Each skin vertex belongs to the finger bone (> 50 % of its weight) it follows.
      const owner = [];
      for (let i = 0; i < si.count; i++) {
        const acc = {};
        for (let k = 0; k < 4; k++) {
          const m = /^(f_(index|middle|ring|pinky)|thumb)\d*[LR]$/.exec(bones[si.getComponent(i, k)].name);
          if (m) acc[`${m[2] || "thumb"}.${bones[si.getComponent(i, k)].name.slice(-1)}`] = (acc[`${m[2] || "thumb"}.${bones[si.getComponent(i, k)].name.slice(-1)}`] || 0) + sw.getComponent(i, k);
        }
        let best = null;
        let bw = 0.5;
        for (const f in acc) if (acc[f] > bw) [best, bw] = [f, acc[f]];
        owner.push(best);
      }
      const v = new THREE.Vector3();
      const measure = () => {
        vm.holder.updateWorldMatrix(true, true);
        const meshes = [];
        vm.currentMesh.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
        const toLocal = vm.holder.matrixWorld.clone().invert();
        const grid = solidGrid(meshes, toLocal, 0.005);
        mesh.skeleton.update();
        mesh.updateMatrixWorld(true);
        const tot = {};
        const ins = {};
        for (let i = 0; i < si.count; i++) {
          const f = owner[i];
          if (!f) continue;
          tot[f] = (tot[f] || 0) + 1;
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(toLocal);
          if (grid.solid(v)) ins[f] = (ins[f] || 0) + 1;
        }
        return Object.fromEntries(Object.keys(tot).map((f) => [f, (100 * (ins[f] || 0)) / tot[f]]));
      };
      const settle = (aimed) => {
        vm.setAimed(aimed);
        for (let i = 0; i < 40; i++) vm.update(1 / 30);
      };
      // Contact (T23 review r1): share of each finger's / the palm's skin that lies in the band
      // between the gun's surface and 2 cm (real) off it (the gun is drawn at 3 units per metre). A hand that hangs off the grip scores 0 however clear of it it is.
      const BAND = (0.02 * 3) / vm.weapon.viewLength; // 2 cm in gun units: (0.02 m * 3 units/m) / viewLength
      const contact = () => {
        vm.holder.updateWorldMatrix(true, true);
        const meshes = [];
        vm.currentMesh.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
        const toLocal = vm.holder.matrixWorld.clone().invert();
        const solid = solidGrid(meshes, toLocal, 0.005);
        const near = solidGrid(meshes, toLocal, 0.005, Math.round(BAND / 0.005));
        mesh.skeleton.update();
        mesh.updateMatrixWorld(true);
        const tot = {};
        const hit = {};
        for (let i = 0; i < si.count; i++) {
          let f = owner[i];
          if (!f) {
            // palm: mostly the hand bone itself
            let hw = 0;
            let side = null;
            for (let k = 0; k < 4; k++) {
              const m = /^hand([LR])$/.exec(bones[si.getComponent(i, k)].name);
              if (m) { hw += sw.getComponent(i, k); side = m[1]; }
            }
            if (hw < 0.5) continue;
            f = `palm.${side}`;
          }
          tot[f] = (tot[f] || 0) + 1;
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(toLocal);
          if (!solid.solid(v) && near.solid(v)) hit[f] = (hit[f] || 0) + 1;
        }
        return Object.fromEntries(Object.keys(tot).map((f) => [f, (100 * (hit[f] || 0)) / tot[f]]));
      };
      const out = {};
      settle(false);
      out.contactHip = contact();
      out.hip = measure();
      // Thumb on the grip side, fingers over the front strap, at hip (gun frame).
      const toLocal = vm.holder.matrixWorld.clone().invert();
      const at = (b) => b.getWorldPosition(new THREE.Vector3()).applyMatrix4(toLocal);
      const R = hands.bones.R;
      const L = hands.bones.L;
      out.sides = {
        thumbR: at(R.fingers.thumb[2]).x,
        thumbL: at(L.fingers.thumb[2]).x,
        tipsR: ["middle", "ring", "pinky"].map((f) => at(R.fingers[f][2]).x),
      };
      settle(true);
      out.ads = measure();
      settle(false);
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        vm.setReloadProgress(t);
        vm.update(0);
        out[`reload ${t}`] = measure();
      }
      vm.setReloadProgress(null);
      vm.update(0);
      for (const t of [0.25, 0.5, 0.75]) {
        vm.hands.inspectT = t;
        vm.update(0);
        out[`inspect ${t}`] = measure();
      }
      vm.hands.cancelInspect();
      vm.update(0);
      // Hip view for the contact sheet.
      settle(false);
      return out;
    }, id);
    const { sides, contactHip, ...phases } = r;
    let worst = { share: 0 };
    for (const [phase, shares] of Object.entries(phases)) {
      for (const [finger, share] of Object.entries(shares)) if (share > worst.share) worst = { share, phase, finger };
    }
    check(`${id}: every finger and thumb ≤ 2 % inside the gun in all 10 phases`, worst.share <= 2,
      worst.share === 0 ? "0 %" : `worst ${worst.finger} ${worst.share.toFixed(1)} % at ${worst.phase}`);
    check(`${id}: thumbs rest on their own side of the gun`, sides.thumbR > 0 && sides.thumbL < 0, `R ${sides.thumbR.toFixed(3)}, L ${sides.thumbL.toFixed(3)}`);
    // Each hand rests ON the grip: at least 3 of its 4 fingers have a quarter of their skin within
    // 2 cm of the gun (they wrap it), and the palm or the thumb touches too. Not just "clear of it".
    for (const h of ["R", "L"]) {
      const c = contactHip;
      const wrapped = ["index", "middle", "ring", "pinky"].filter((f) => c[`${f}.${h}`] >= 25).length;
      check(`${id}: ${h} hand holds the grip — ${wrapped}/4 fingers within 2 cm, palm or thumb touching`,
        wrapped >= 3 && Math.max(c[`palm.${h}`], c[`thumb.${h}`]) >= 5,
        ["index", "middle", "ring", "pinky", "thumb", "palm"].map((f) => `${f} ${c[`${f}.${h}`].toFixed(0)}%`).join(", "));
    }
    await page.evaluate(() => window.__aimonsiteDebug.step());
    handgunShots.push(await shoot(page));
  }
  const handgunSheet = await browser.newPage({ viewport: { width: 2880, height: 540 } });
  await handgunSheet.setContent(`<body style="margin:0;display:flex;background:#000">${handgunShots.map((b) => `<img style="width:960px" src="data:image/png;base64,${b.toString("base64")}">`).join("")}</body>`);
  await shoot(handgunSheet, { path: path.join(__dirname, "aimonsite_handguns.png"), fullPage: true });

  // Contact sheet: hip and ADS of four weapons.
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 540 } });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;background:#000">${shots.map((b) => `<img style="width:960px" src="data:image/png;base64,${b.toString("base64")}">`).join("")}</body>`);
  await shoot(sheet, { path: path.join(__dirname, "aimonsite_hands.png"), fullPage: true });

  console.log(`\nPage errors: ${errors.length}`);
  for (const e of errors) console.log(e);
  check("no page errors", errors.length === 0);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
