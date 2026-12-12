const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const path = require("path");

// T16 (PLAN §4.1): the viewmodel has its own camera and the world FOV setting
// is horizontal. Checks:
//   1. the world camera's vertical FOV is derived from the horizontal setting
//      and the aspect (also after a resize), and ADS keeps the zoom ratio;
//   2. the viewmodel camera's vertical FOV is fixed (user FOV, ADS);
//   3. no wide-angle squash: a small round disc facing the eye (what a sphere
//      or a scope/muzzle ring looks like) at the muzzle and on the sight line
//      projects with aspect ≤ 1.05, hip and ADS, user FOV 70/96/110;
//   4. the tracer start (getMuzzleWorld, world camera) lands ≤ 4 px from the
//      muzzle drawn by the viewmodel pass;
//   5. sizes at 1280×720: sniper and rifle2 hip visible length ≥ 1.4× the
//      T15 build, and visible length still follows real length.
// Writes tools/aimonsite_sizes.png (12 weapons at hip, 1280×720, FOV 96).

// T27 r1: independent muzzle reference, holder space (x, y, z), one per weapon and per v4 skin.
// Values were derived from the mesh and then hand-checked (front-face geometry / renders), so a 0.5 px result
// shows the anchor is stable, not that the bore is measured to that accuracy. smg2:skin x = suppressor face centre (T27 r2).
// Each value was checked by eye on a render (red dot at the tracer start on the barrel tip);
// it is NOT computed by core/viewmodel.js, so a regression in the mesh-derived anchor fails here.
// Regenerate only when a model file changes, and re-check the render.
const MUZZLE_FIXTURE = {"pistol": [0, 0.166, -0.5], "pistol:skin": [0, 0.157, -0.5], "pistol2": [0, 0.234, -0.5], "pistol2:skin": [0, 0.229, -0.5], "revolver": [0, 0.147, -0.5], "revolver:skin": [0, 0.138, -0.5], "smg": [0, 0.125, -0.5], "smg:skin": [0, 0.121, -0.5], "smg2": [0, 0.175, -0.5], "smg2:skin": [-0.001, 0.166, -0.5], "rifle": [0, 0.1, -0.5], "rifle:skin": [0, 0.112, -0.5], "carbine": [0, 0.089, -0.5], "carbine:skin": [0, 0.077, -0.5], "rifle2": [-0.011, 0.026, -0.5], "rifle2:skin": [-0.011, 0.023, -0.5], "lmg": [-0.025, 0.096, -0.5], "lmg:skin": [-0.021, 0.063, -0.5], "shotgun": [0, 0.053, -0.5], "shotgun:skin": [0, 0.049, -0.5], "breacher": [0, 0.095, -0.5], "breacher:skin": [0, 0.086, -0.5], "sniper": [-0.01, 0.043, -0.5], "sniper:skin": [-0.01, 0.04, -0.5]};

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
// Hip visible length (px, muzzle → right grip, clipped to the 1280×720 frame, user FOV
// 96) measured on main a1f63e1 (T15) with this harness's own measure.
const T15_VISIBLE_PX = { sniper: 287, rifle2: 280 };
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

async function open(browser, fov, viewport = { width: 1280, height: 720 }) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((f) => {
    localStorage.setItem("aimonsite:tutorialSeen", "1");
    localStorage.setItem("aimonsite:rangeConfig", JSON.stringify({ fov: f }));
  }, fov);
  await page.goto(`${ORIGIN}/app/index.html?debug=1&duration=600000`, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  await page.click("#home-start");
  await page.waitForTimeout(200);
  await page.mouse.click(viewport.width / 2, viewport.height / 2);
  await page.waitForTimeout(400);
  return { page, errors };
}

// Everything measured in the page for one weapon in one pose.
function measure(page, wid, aimed, withSkin = false) {
  return page.evaluate(
    async ({ wid, aimed, withSkin, fixture }) => {
      const THREE = await import("three");
      const { viewmodel: vm } = window.__aimonsiteDebug;
      const { WEAPONS } = await import(new URL("../core/weapons.js", location.href).href);
      await vm.setWeapon(wid, withSkin ? WEAPONS[wid].skin : null);
      await vm.hands.ready;
      vm.setAimed(aimed);
      for (let i = 0; i < 40; i++) vm.update(1 / 30);
      const cam = vm.camera; // the camera the viewmodel pass draws with
      cam.updateWorldMatrix(true, true);
      const W = innerWidth, H = innerHeight;
      const px = (p) => {
        const v = p.clone().applyMatrix4(cam.matrixWorldInverse);
        const n = p.clone().project(cam);
        return { front: v.z < 0, x: (n.x + 1) * W / 2, y: (1 - n.y) * H / 2 };
      };
      const eye = cam.getWorldPosition(new THREE.Vector3());
      // A disc of radius r centred on p, facing the eye: projected aspect.
      const disc = (p) => {
        const n = p.clone().sub(eye).normalize();
        const a = new THREE.Vector3().crossVectors(n, new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()))).normalize();
        const b = new THREE.Vector3().crossVectors(n, a).normalize();
        const r = 0.004 * p.distanceTo(eye);
        const pts = [];
        for (let i = 0; i < 64; i++) {
          const t = (i / 64) * Math.PI * 2;
          pts.push(px(p.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r)));
        }
        const cx = pts.reduce((s, q) => s + q.x, 0) / pts.length, cy = pts.reduce((s, q) => s + q.y, 0) / pts.length;
        let xx = 0, yy = 0, xy = 0;
        for (const q of pts) { xx += (q.x - cx) ** 2; yy += (q.y - cy) ** 2; xy += (q.x - cx) * (q.y - cy); }
        const tr = xx + yy, det = xx * yy - xy * xy, d = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
        return Math.sqrt((tr / 2 + d) / Math.max(1e-12, tr / 2 - d));
      };
      vm.holder.updateWorldMatrix(true, true);
      // Round parts, read off the mesh in holder space: the real muzzle
      // (centre of the front 2 % slice) and the sight line (the model's top,
      // at mid-length: where scopes and sights sit).
      const inv = vm.holder.matrixWorld.clone().invert();
      const verts = [];
      vm.currentMesh.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position, mat = inv.clone().multiply(o.matrixWorld), v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) verts.push(v.fromBufferAttribute(pos, i).applyMatrix4(mat).clone());
      });
      const minZ = Math.min(...verts.map((v) => v.z));
      const front = new THREE.Box3().setFromPoints(verts.filter((v) => v.z < minZ + 0.02));
      const muzzle = vm.holder.localToWorld(front.getCenter(new THREE.Vector3()));
      const sight = vm.holder.localToWorld(new THREE.Vector3(0, Math.max(...verts.map((v) => v.y)), 0));
      // Tracer start as main.js computes it, drawn by the world camera.
      const world = window.__aimonsiteDebug.camera;
      const tracer = vm.getMuzzleWorld(new THREE.Vector3()).project(world);
      const m = px(vm.holder.localToWorld(new THREE.Vector3(...fixture)));
      const tracerGap = Math.hypot((tracer.x + 1) * W / 2 - m.x, (1 - tracer.y) * H / 2 - m.y);
      // Visible length: muzzle → the shooting hand's grip contact (the part
      // of the gun the player sees ahead of the hand; it follows real length
      // and, unlike a butt-to-muzzle line, does not depend on stock drop or
      // where the stock leaves the frame), the part inside the frame.
      const tip = front.getCenter(new THREE.Vector3());
      const grip = vm.hands.grip.R.contact;
      const seen = [];
      for (let t = 0; t <= 1; t += 0.005) {
        const q = px(vm.holder.localToWorld(tip.clone().lerp(grip, t)));
        if (q.front && q.x >= 0 && q.x <= W && q.y >= 0 && q.y <= H) seen.push(q);
      }
      const visible = seen.length < 2 ? 0 : Math.hypot(seen[0].x - seen.at(-1).x, seen[0].y - seen.at(-1).y);
      return {
        vmFov: cam.fov, worldFov: world.fov, aspect: world.aspect,
        muzzleAspect: disc(muzzle), sightAspect: disc(sight), tracerGap, visible, viewLength: vm.weapon.viewLength,
      };
    },
    { wid, aimed, withSkin, fixture: MUZZLE_FIXTURE[wid + (withSkin ? ":skin" : "")] }
  );
}

// Headless capture now and then fails with "Unable to capture screenshot"
// under swiftshader load; a retry gets it.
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

const vFov = (h, aspect) => (2 * Math.atan(Math.tan((h * Math.PI) / 360) / aspect) * 180) / Math.PI;
const near = (a, b, eps = 0.05) => Math.abs(a - b) <= eps;

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const ids = [];
  let errors = [];

  console.log("\n1. World FOV is horizontal; ADS keeps the zoom ratio");
  {
    const { page, errors: e } = await open(browser, 96);
    errors = errors.concat(e);
    ids.push(...(await page.evaluate(async () => (await import(new URL("../core/weapons.js", location.href).href)).WEAPON_ORDER)));
    const hip = await page.evaluate(() => ({ fov: window.__aimonsiteDebug.camera.fov, aspect: window.__aimonsiteDebug.camera.aspect }));
    check("FOV 96 → vertical 2·atan(tan(48°)/aspect) at 16:9", near(hip.fov, vFov(96, 1280 / 720)), `${hip.fov.toFixed(2)}° (want ${vFov(96, 1280 / 720).toFixed(2)}°)`);
    await page.setViewportSize({ width: 960, height: 720 });
    await page.waitForTimeout(100);
    const r = await page.evaluate(() => window.__aimonsiteDebug.camera.fov);
    check("resize to 4:3 recomputes the vertical FOV", near(r, vFov(96, 960 / 720)), `${r.toFixed(2)}° (want ${vFov(96, 960 / 720).toFixed(2)}°)`);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(100);
    // ADS on the rifle (the default weapon): right mouse held, eased in.
    const hip0 = await page.evaluate(() => {
      const d = window.__aimonsiteDebug;
      const out = { hipV: d.camera.fov, hipSens: d.controls.sensitivity, adsFov: d.viewmodel.weapon.adsFov };
      document.querySelector("canvas").dispatchEvent(new MouseEvent("mousedown", { button: 2, bubbles: true }));
      return out;
    });
    await page.waitForTimeout(500); // the 0.15 s ease runs on the frame clock
    const zoom = await page.evaluate((h) => {
      const d = window.__aimonsiteDebug;
      d.step();
      const out = { ...h, adsV: d.camera.fov, sensRatio: d.controls.sensitivity / h.hipSens };
      document.querySelector("canvas").dispatchEvent(new MouseEvent("mouseup", { button: 2, bubbles: true }));
      return out;
    }, hip0);
    const t = (deg) => Math.tan((deg * Math.PI) / 360);
    const want = t(zoom.adsFov) / t(96);
    check("ADS magnification ratio unchanged (tan ratio)", near(t(zoom.adsV) / t(zoom.hipV), want, 0.005), `${(t(zoom.adsV) / t(zoom.hipV)).toFixed(4)} (want ${want.toFixed(4)})`);
    check("ADS sensitivity follows the zoom (adsFov/fov)", near(zoom.sensRatio, zoom.adsFov / 96, 0.005), zoom.sensRatio.toFixed(4));
    await page.close();
  }

  console.log("\n2–4. Viewmodel camera, round discs, tracer start");
  const vmFovs = new Set();
  let worst = { aspect: 0 }, worstGap = { gap: 0 };
  for (const fov of [70, 96, 110]) {
    const { page, errors: e } = await open(browser, fov);
    errors = errors.concat(e);
    for (const id of ids) {
      for (const aimed of [false, true]) {
        const r = await measure(page, id, aimed);
        vmFovs.add(r.vmFov.toFixed(3));
        const a = Math.max(r.muzzleAspect, r.sightAspect);
        if (a > worst.aspect) worst = { aspect: a, at: `${id} ${aimed ? "ADS" : "hip"} FOV ${fov}` };
        if (r.tracerGap > worstGap.gap) worstGap = { gap: r.tracerGap, at: `${id} ${aimed ? "ADS" : "hip"} FOV ${fov}` };
        if (a > 1.05) check(`${id} ${aimed ? "ADS" : "hip"} FOV ${fov}: round disc stays round`, false, `muzzle ${r.muzzleAspect.toFixed(3)} sight ${r.sightAspect.toFixed(3)}`);
        if (r.tracerGap > 4) check(`${id} ${aimed ? "ADS" : "hip"} FOV ${fov}: tracer starts at the drawn muzzle`, false, `${r.tracerGap.toFixed(1)} px`);
      }
    }
    await page.close();
  }
  // T27: the v4 skin models have their own silhouettes; the tracer must start at their muzzle too.
  {
    const { page, errors: e } = await open(browser, 96);
    errors = errors.concat(e);
    let sg = { gap: 0 };
    for (const id of ids) for (const aimed of [false, true]) {
      const r = await measure(page, id, aimed, true);
      if (r.tracerGap > sg.gap) sg = { gap: r.tracerGap, at: `${id} skin ${aimed ? "ADS" : "hip"}` };
    }
    check("skins: tracer start ≤ 4 px from the drawn muzzle everywhere", sg.gap <= 4, `worst ${sg.gap.toFixed(2)} px (${sg.at})`);
    await page.close();
  }
  check("viewmodel vertical FOV is fixed (user FOV 70/96/110, hip and ADS)", vmFovs.size === 1, [...vmFovs].join(", "));
  check("every round disc projects with aspect ≤ 1.05", worst.aspect <= 1.05, `worst ${worst.aspect.toFixed(3)} (${worst.at})`);
  check("tracer start ≤ 4 px from the drawn muzzle everywhere", worstGap.gap <= 4, `worst ${worstGap.gap.toFixed(2)} px (${worstGap.at})`);

  console.log("\n5. Sizes at 1280×720, FOV 96, hip");
  const { page, errors: e } = await open(browser, 96);
  errors = errors.concat(e);
  const sizes = {};
  const shots = [];
  for (const id of ids) {
    sizes[id] = await measure(page, id, false);
    await page.evaluate(() => window.__aimonsiteDebug.step());
    shots.push({ id, png: await shoot(page) });
  }
  console.log(`  visible px: ${ids.map((id) => `${id} ${sizes[id].visible.toFixed(0)}`).join(", ")}`);
  for (const id of ["sniper", "rifle2"]) {
    const ratio = sizes[id].visible / T15_VISIBLE_PX[id];
    check(`${id}: hip visible length ≥ 1.4× T15`, ratio >= 1.4, `${sizes[id].visible.toFixed(0)} px = ${ratio.toFixed(2)}× of ${T15_VISIBLE_PX[id]}`);
  }
  // viewLength follows real length (weapons.js VIEW); pairs more than 10 %
  // apart in real length must keep their order on screen.
  const misordered = [];
  for (const a of ids) for (const b of ids) {
    if (sizes[a].viewLength > sizes[b].viewLength * 1.1 && sizes[a].visible < sizes[b].visible) misordered.push(`${a}<${b}`);
  }
  check("on-screen length keeps the real-length order", misordered.length === 0, misordered.join(", ") || "ok");

  // Contact sheet: 12 hip frames, 4 × 3 at 3/8 size.
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 810 } });
  await sheet.setContent(
    `<body style="margin:0;display:grid;grid-template-columns:repeat(4,480px);background:#000;font:16px sans-serif;color:#fff">${shots
      .map((s) => `<div style="position:relative"><img style="width:480px;display:block" src="data:image/png;base64,${s.png.toString("base64")}"><span style="position:absolute;left:8px;top:6px;background:#000a;padding:2px 6px">${s.id}</span></div>`)
      .join("")}</body>`
  );
  await page.close();
  await shoot(sheet, { path: path.join(__dirname, "aimonsite_sizes.png"), fullPage: true });

  console.log(`\nPage errors: ${errors.length}`);
  for (const x of errors) console.log(x);
  check("no page errors", errors.length === 0);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
