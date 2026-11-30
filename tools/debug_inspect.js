const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const path = require("path");

// T20 (PLAN §4.3): weapon inspect on V. Checks:
//   1. V starts it (only when idle), F no longer does; re-press is ignored;
//   2. all 12 weapons: duration from the table, the kind's parts move during the
//      check phase and are back at rest afterwards, the gun turns;
//   3. cancel on fire / ADS / reload / pointer-lock loss blends out within 0.15 s,
//      a weapon switch drops it at once, and a shot during inspect is not delayed;
//   4. never starts while reloading, cycling, equipping or aimed.
// Writes tools/aimonsite_inspect.png: 12 weapons × 3 moments (right side, left side, check).

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
const SEC = { pistol: 2.0, pistol2: 2.0, revolver: 2.2, smg: 2.6, smg2: 2.6, carbine: 2.6, rifle: 2.6, rifle2: 2.6, shotgun: 2.8, breacher: 2.8, sniper: 3.0, lmg: 3.2 };
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

// Headless capture now and then fails under swiftshader load; a retry gets it.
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
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("aimonsite:tutorialSeen", "1"));
  await page.goto(`${ORIGIN}/app/index.html?debug=1&duration=600000`, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  const ids = await page.evaluate(async () => (await import(new URL("../core/weapons.js", location.href).href)).WEAPON_ORDER);
  await page.click("#home-start");
  await page.waitForTimeout(200);
  await page.mouse.click(320, 180);
  await page.waitForTimeout(500);

  // Helpers run in the page. `settle` brings a weapon to a quiet idle hold.
  await page.evaluate(() => {
    window.__t20 = {
      async equip(id) {
        const { viewmodel: vm } = window.__aimonsiteDebug;
        await vm.setWeapon(id);
        await vm.hands.ready;
        vm.setAimed(false);
        vm.setReloadProgress(null);
        vm.setActionProgress(null);
        for (let i = 0; i < 40; i++) vm.update(1 / 30);
        return vm;
      },
    };
  });

  const relock = async () => {
    if (await page.evaluate(() => Boolean(document.pointerLockElement))) return;
    const resume = page.locator("#pause-resume");
    if (await resume.isVisible()) await resume.click();
    else await page.mouse.click(320, 180);
    await page.waitForFunction(() => Boolean(document.pointerLockElement));
    await page.waitForTimeout(200);
  };

  console.log("\n1. V starts it, F does not");
  await page.evaluate(() => window.__t20.equip("rifle"));
  await page.keyboard.press("f");
  let r = await page.evaluate(() => window.__aimonsiteDebug.viewmodel.hands.inspectT);
  check("F does nothing", r === null, String(r));
  await page.keyboard.press("v");
  r = await page.evaluate(() => window.__aimonsiteDebug.viewmodel.hands.inspectT);
  check("V starts the inspect", r !== null, String(r));
  await page.evaluate(() => { const vm = window.__aimonsiteDebug.viewmodel; for (let i = 0; i < 15; i++) vm.update(1 / 30); });
  const mid = await page.evaluate(() => window.__aimonsiteDebug.viewmodel.hands.inspectT);
  await page.keyboard.press("v");
  r = await page.evaluate(() => window.__aimonsiteDebug.viewmodel.hands.inspectT);
  check("a second V while inspecting does not restart it", r !== null && r >= mid, `${mid} → ${r}`);

  console.log("\n2. Every weapon: duration, parts move and return, gun turns");
  const shots = [];
  for (const id of ids) {
    const m = await page.evaluate(async (id) => {
      const THREE = await import("three");
      const vm = await window.__t20.equip(id);
      const rest = vm.group.rotation.y;
      const names = Object.keys(vm.rig.inspectKind.parts ?? {}).filter((n) => vm.rig.parts[n]);
      const restPose = names.map((n) => vm.rig.parts[n].node.position.clone().add(new THREE.Vector3().setFromEuler(new THREE.Euler().setFromQuaternion(vm.rig.parts[n].node.quaternion))));
      const dist = (i) => {
        const n = names[i];
        const q = vm.rig.parts[n].node;
        const cur = q.position.clone().add(new THREE.Vector3().setFromEuler(new THREE.Euler().setFromQuaternion(q.quaternion)));
        return cur.distanceTo(restPose[i]);
      };
      // Moments for the contact sheet and the part-motion probe.
      const moved = names.map(() => 0);
      let maxYaw = 0;
      vm.startInspect();
      const sec = vm.hands.inspectSec;
      let frames = 0;
      while (vm.hands.inspectT !== null && frames < 600) {
        vm.update(1 / 60);
        frames++;
        maxYaw = Math.max(maxYaw, Math.abs(vm.group.rotation.y - rest));
        names.forEach((_, i) => (moved[i] = Math.max(moved[i], dist(i))));
      }
      vm.update(0);
      const after = names.map((_, i) => dist(i));
      // The check phase also moves a hand (a charging-handle tug has no part).
      const c0 = vm.rig.inspect(0), c1 = vm.rig.inspect(0.76);
      const hand = Math.max(c0.left.contact.distanceTo(c1.left.contact), c1.right ? c0.right.contact.distanceTo(c1.right.contact) : 0);
      vm.rig.rest();
      return { hand, sec, seconds: frames / 60, names, moved, after, maxYaw, endYaw: Math.abs(vm.group.rotation.y - rest) };
    }, id);
    check(`${id}: lasts ${SEC[id]} s`, Math.abs(m.sec - SEC[id]) < 1e-6 && Math.abs(m.seconds - SEC[id]) < 0.05, `${m.sec} / played ${m.seconds.toFixed(2)}`);
    check(`${id}: turns the gun`, m.maxYaw > 0.3, m.maxYaw.toFixed(2));
    check(`${id}: ${m.names.join("+") || "(no part)"} and the hand move in the check phase; parts return to rest`,
      (m.names.length > 0 || m.hand > 0.01) && m.moved.every((d) => d > 0.003) && m.after.every((d) => d < 1e-4),
      JSON.stringify({ moved: m.moved.map((d) => +d.toFixed(3)), after: m.after.map((d) => +d.toFixed(5)), hand: +m.hand.toFixed(3) }));
    check(`${id}: the gun is back at rest`, m.endYaw < 0.02, m.endYaw.toFixed(3));
    // Contact sheet frames: right side, left side, class check.
    for (const t of [0.35, 0.58, 0.74]) {
      await page.evaluate(({ t }) => {
        const vm = window.__aimonsiteDebug.viewmodel;
        vm.hands.inspectT = t;
        vm.update(0);
        window.__aimonsiteDebug.step();
        vm.hands.inspectT = t;
        vm.update(0);
      }, { t });
      shots.push(await shoot(page));
    }
    await page.evaluate(() => window.__aimonsiteDebug.viewmodel.cancelInspect(true));
  }

  console.log("\n3. Cancel rules");
  // Yaw offset while inspecting at progress .35 (no other source moves yaw).
  const yawProbe = (how) =>
    page.evaluate(async (how) => {
      const vm = await window.__t20.equip("rifle");
      const rest = vm.group.rotation.y;
      vm.startInspect();
      vm.hands.inspectT = 0.35;
      vm.update(0);
      const before = Math.abs(vm.group.rotation.y - rest);
      if (how === "fire") vm.kick();
      else if (how === "ads") vm.setAimed(true);
      else if (how === "reload") vm.setReloadProgress(0.0);
      else if (how === "switch") await vm.setWeapon("rifle");
      vm.update(0);
      const at0 = Math.abs(vm.group.rotation.y - rest);
      vm.update(0.075);
      const half = Math.abs(vm.group.rotation.y - rest);
      vm.update(0.09);
      const end = Math.abs(vm.group.rotation.y - rest);
      const state = { inspectT: vm.hands.inspectT };
      vm.setAimed(false);
      vm.setReloadProgress(null);
      return { before, at0, half, end, ...state };
    }, how);
  for (const how of ["fire", "ads", "reload"]) {
    const y = await yawProbe(how);
    check(`${how} cancels the inspect, blending out within 0.15 s`, y.inspectT === null && y.before > 0.3 && y.at0 > 0.25 && y.half < y.at0 * 0.75 && y.end < 0.01, JSON.stringify(y, (k, v) => (typeof v === "number" ? +v.toFixed(3) : v)));
  }
  const sw = await yawProbe("switch");
  check("a weapon switch drops it at once", sw.inspectT === null && sw.at0 < 0.01, JSON.stringify(sw, (k, v) => (typeof v === "number" ? +v.toFixed(3) : v)));
  // Real lock loss through the app's pointerlockchange handler.
  await page.evaluate(() => window.__t20.equip("rifle"));
  await relock();
  await page.keyboard.press("v");
  r = await page.evaluate(() => {
    const vm = window.__aimonsiteDebug.viewmodel;
    const before = vm.hands.inspectT !== null;
    document.exitPointerLock();
    return before;
  });
  await page.waitForTimeout(100);
  const lost = await page.evaluate(() => window.__aimonsiteDebug.viewmodel.hands.inspectT);
  check("pointer-lock loss (Esc) cancels it", r && lost === null, `before=${r} after=${lost}`);
  await page.mouse.click(320, 180);
  await page.waitForTimeout(300);

  console.log("\n4. Only when idle; a shot is not delayed");
  const idle = await page.evaluate(async () => {
    const vm = await window.__t20.equip("rifle");
    const out = {};
    vm.setReloadProgress(0.3);
    out.reload = vm.startInspect();
    vm.setReloadProgress(null);
    vm.setActionProgress(0.4);
    out.action = vm.startInspect();
    vm.setActionProgress(null);
    vm.setAimed(true);
    vm.update(1 / 30);
    out.aimed = vm.startInspect();
    vm.setAimed(false);
    for (let i = 0; i < 40; i++) vm.update(1 / 30);
    vm.equipT = 0.5;
    out.equip = vm.startInspect();
    vm.equipT = 0;
    out.idle = vm.startInspect();
    vm.cancelInspect(true);
    return out;
  });
  check("not while reloading, cycling or aimed, or while equipping; yes when idle", !idle.reload && !idle.action && !idle.aimed && !idle.equip && idle.idle, JSON.stringify(idle));
  await relock();
  await page.evaluate(() => window.__t20.equip("rifle"));
  await page.keyboard.press("v");
  await page.evaluate(() => { const vm = window.__aimonsiteDebug.viewmodel; for (let i = 0; i < 20; i++) vm.update(1 / 30); });
  const fired = await page.evaluate(() => {
    const vm = window.__aimonsiteDebug.viewmodel;
    const before = vm.hands.inspectT !== null;
    const rt = window.__aimonsiteDebug.weaponRuntime;
    window.__shotsBefore = rt ? rt.ammo : null;
    const down = new MouseEvent("mousedown", { button: 0, bubbles: true });
    document.querySelector("canvas").dispatchEvent(down);
    document.querySelector("canvas").dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true }));
    return { before, cancelled: vm.hands.inspectT === null, kicked: vm.recoilBack.velocity !== 0 || vm.recoilBack.value !== 0 };
  });
  check("a shot during the inspect fires on the same frame and cancels it", fired.before && fired.cancelled && fired.kicked, JSON.stringify(fired));

  // Contact sheet: 12 rows × 3 frames.
  const sheet = await browser.newPage({ viewport: { width: 3 * 320, height: ids.length * 180 } });
  await sheet.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(3,320px)">${shots.map((b) => `<img width=320 height=180 src="data:image/png;base64,${b.toString("base64")}">`).join("")}</body>`);
  await shoot(sheet, { path: path.join(__dirname, "aimonsite_inspect.png") });

  check("no page errors", errors.length === 0, errors.join(" | "));
  await browser.close();
  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
