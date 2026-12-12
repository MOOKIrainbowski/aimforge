const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const os = require("os");
const path = require("path");

// P4 (GDD §14.1 items 1-6, §15 M1 tests 1-6): greybox arena, movement speeds, F interaction, low-HP rules,
// shooting the bot, and a screenshot of the bottom-left HP bar + F prompt.
const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}
const near = (v, target, tol) => Math.abs(v - target) <= target * tol;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${ORIGIN}/app/bots/index.html?debug=1`, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__bots), null, { timeout: 30000 });
  await page.waitForTimeout(1500); // pistol model load
  await page.click("#overlay");
  await page.waitForFunction(() => window.__bots.state().locked, null, { timeout: 5000 });

  const S = () => page.evaluate(() => window.__bots.state());
  const tp = (x, z, yaw) => page.evaluate(([x, z, yaw]) => window.__bots.teleport(x, z, yaw), [x, z, yaw]);

  // ---- fresh spawn: the camera looks along the sim's yaw before any mouse movement (P4-r1 MF-1) ----
  const fresh = await page.evaluate(() => {
    const b = window.__bots, q = b.controls.camera.quaternion;
    const fwd = { x: 0, y: 0, z: -1 };
    const v = new (q.constructor)(q.x, q.y, q.z, q.w);
    // rotate (0,0,-1) by q
    const { x, y, z, w } = v, ix = w * fwd.x + y * fwd.z - z * fwd.y, iy = w * fwd.y + z * fwd.x - x * fwd.z, iz = w * fwd.z + x * fwd.y - y * fwd.x, iw = -x * fwd.x - y * fwd.y - z * fwd.z;
    return { x: ix * w + iw * -x + iy * -z - iz * -y, z: iz * w + iw * -z + ix * -y - iy * -x };
  });
  await page.keyboard.down("KeyW");
  const w0 = await S();
  await page.waitForTimeout(400);
  const w1 = await S();
  await page.keyboard.up("KeyW");
  const mx = w1.pos.x - w0.pos.x, mz = w1.pos.z - w0.pos.z;
  check("fresh spawn: W moves along the camera's forward vector", (mx * fresh.x + mz * fresh.z) / Math.hypot(mx, mz) > 0.98, `fwd=(${fresh.x.toFixed(2)},${fresh.z.toFixed(2)}) move=(${mx.toFixed(2)},${mz.toFixed(2)})`);

  // ---- crouch halves the hip spread ----
  const spreadStand = await page.evaluate(() => window.__bots.meanSpread());
  await page.keyboard.down("Control");
  const spreadCrouch = await page.evaluate(() => window.__bots.meanSpread());
  await page.keyboard.up("Control");
  check("Ctrl: hip spread ≈ 0.55x", near(spreadCrouch / spreadStand, 0.55, 0.15), (spreadCrouch / spreadStand).toFixed(3));

  // ---- (2) movement speeds, measured against the sim clock over ~500 ms ----
  await page.evaluate(() => window.__bots.setBot(18, 18, false));
  async function speed(keys) {
    await tp(-16, -18, Math.PI);
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(150);
    const a = await S();
    await page.waitForTimeout(500);
    const b = await S();
    for (const k of keys.slice().reverse()) await page.keyboard.up(k);
    return Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) / (b.simTime - a.simTime);
  }
  const walk = await speed(["KeyW"]);
  check("WASD ≈ 5.0 m/s (±10%)", near(walk, 5.0, 0.1), walk.toFixed(2));
  const sneak = await speed(["Shift", "KeyW"]);
  check("Shift+WASD ≈ 2.6 m/s (±10%)", near(sneak, 2.6, 0.1), sneak.toFixed(2));
  const crouch = await speed(["Control", "KeyW"]);
  check("Ctrl+WASD ≈ 2.1 m/s (±10%)", near(crouch, 2.1, 0.1), crouch.toFixed(2));
  await page.keyboard.down("Control");
  await page.waitForTimeout(500);
  const crouched = await S();
  await page.keyboard.up("Control");
  check("Ctrl lowers the eye to 1.05 m", Math.abs(crouched.eye - 1.05) < 0.02, crouched.eye.toFixed(2));

  // ---- (3) F prompt + door / shutter / crate / pickups ----
  await tp(-16, -16, Math.PI);
  await page.waitForTimeout(150);
  check("no F prompt far from everything", (await S()).prompt === null);
  await tp(4.4, 0, -Math.PI / 2);
  await page.waitForTimeout(200);
  let s = await S();
  check("F prompt on the door within 2.2 m", s.prompt?.id === "door" && s.prompt.visible && s.prompt.dist <= 2.2, JSON.stringify(s.prompt));
  const closedAngle = s.doors.door.angle;
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(600);
  s = await S();
  check("F opens the door (angle changes)", Math.abs(s.doors.door.angle - closedAngle) > 1.2, `${closedAngle.toFixed(2)} -> ${s.doors.door.angle.toFixed(2)}`);
  await page.keyboard.press("KeyF"); // toggle: close it again
  await page.waitForTimeout(600);
  // Walk +x from outside: the closed door blocks, the open one lets through.
  await tp(3, 0, -Math.PI / 2);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1200);
  await page.keyboard.up("KeyW");
  s = await S();
  check("closed door blocks the player (Rapier KCC)", s.pos.x < 6.0, `x=${s.pos.x.toFixed(2)}`);
  await tp(4.4, 0, -Math.PI / 2);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(600);
  await tp(3, 0, -Math.PI / 2);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1200);
  await page.keyboard.up("KeyW");
  s = await S();
  check("open door lets the player into the house", s.pos.x > 7, `x=${s.pos.x.toFixed(2)}`);

  await tp(9.9, 1.2, 0);
  await page.evaluate(() => window.__bots.lookAt(10, 1.6, 2.85));
  await page.waitForTimeout(200);
  s = await S();
  check("F prompt on the shutter", s.prompt?.id === "shutter", JSON.stringify(s.prompt));
  const shutterClosed = s.doors.shutter.angle;
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(600);
  s = await S();
  check("F opens the shutter", Math.abs(s.doors.shutter.angle - shutterClosed) > 1.2);

  await tp(-4, -11.5, Math.PI);
  await page.waitForTimeout(200);
  s = await S();
  check("F prompt on the crate", s.prompt?.id === "crate" && s.prompt.dist <= 2.2, JSON.stringify(s.prompt));
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(700);
  s = await S();
  check("F opens the crate and reveals the rifle", s.crateOpen && s.prompt?.id === "rifle", JSON.stringify(s.prompt));
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(800);
  s = await S();
  check("picking up the rifle equips it (viewmodel + WeaponRuntime)", s.weapon === "rifle" && s.owned.includes("rifle"), s.weapon);
  await tp(2, -12.5, 0);
  await page.waitForTimeout(200);
  s = await S();
  check("F prompt on the bandage pickup", s.prompt?.id === "bandage", JSON.stringify(s.prompt));
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(200);
  check("bandage picked up", (await S()).bandages === 1);

  // ---- (4) HP <= 35 -> 0.85x speed + red tint; bandage clears it ----
  await page.evaluate(() => window.__bots.setHp(100));
  await page.waitForTimeout(100);
  check("full HP: no tint", (await S()).tint === 0);
  const full = await speed(["KeyW"]);
  await page.evaluate(() => window.__bots.setHp(30));
  await page.waitForTimeout(150);
  const low = await speed(["KeyW"]);
  s = await S();
  check("HP=30: speed ≈ 0.85x", near(low / full, 0.85, 0.05), `${(low / full).toFixed(3)} (${low.toFixed(2)} m/s)`);
  check("HP=30: red tint opacity > 0", s.tint > 0, s.tint.toFixed(2));
  await page.keyboard.press("Digit3");
  await page.waitForTimeout(2300);
  s = await S();
  check("bandage +25 HP, clears the low-HP state at 55", s.hp === 55 && s.tint === 0 && s.bandages === 0, `hp=${s.hp} tint=${s.tint}`);

  // ---- (5) shooting the bot ----
  await page.evaluate(async () => { await window.__bots.equip("pistol"); });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__bots.setBot(-18, -12, false));
  await tp(-18, -18, Math.PI);
  const aim = (y) => page.evaluate((y) => window.__bots.lookAt(-18, y, -12), y);
  await aim(1.2);
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(100);
  s = await S();
  check("a torso hit reduces the bot's HP", s.bot.hp < 100 && s.bot.alive, `hp=${s.bot.hp}`);
  for (let i = 0; i < 12 && (await S()).bot.alive; i++) {
    await aim(1.2);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(300);
  }
  s = await S();
  check("bot dies at 0 HP", !s.bot.alive && s.bot.hp === 0 && s.bot.state === "DEAD", JSON.stringify(s.bot));

  // ---- bot AI: path + hearing (GDD §8) ----
  const pathLen = await page.evaluate(() => window.__bots.nav.path({ x: -10, z: 16 }, { x: 0, z: -12 }).length);
  check("navmesh path around the hedgerows", pathLen > 2, `${pathLen} waypoints`);
  await page.evaluate(() => { const b = window.__bots.bot; b.hp = 100; b.state = "PATROL"; b.group.rotation.x = 0; b.group.position.y = 0; });
  await page.evaluate(() => window.__bots.setBot(-18, -12, true, 0));
  await tp(-18, -17, 0);
  await page.keyboard.down("Shift");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(400);
  await page.keyboard.up("KeyW");
  await page.keyboard.up("Shift");
  s = await S();
  check("Shift+WASD 5 m behind the bot leaves it in PATROL", s.bot.state === "PATROL", s.bot.state);
  await tp(-18, -19, 0);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(900);
  await page.keyboard.up("KeyW");
  s = await S();
  check("WASD within 12 m alerts the bot (INVESTIGATE/ENGAGE)", ["INVESTIGATE", "ENGAGE"].includes(s.bot.state), s.bot.state);

  // ---- (6) screenshot: bottom-left HP bar + F prompt ----
  await page.evaluate(() => { window.__bots.setBot(18, 18, false); window.__bots.setHp(80); });
  await tp(4.4, 0, -Math.PI / 2);
  await page.waitForTimeout(300);
  const png = path.join(os.tmpdir(), "bots_p4.png");
  await page.screenshot({ path: png });
  const rects = await page.evaluate(() => {
    const r = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
    return { hp: r("hpbar"), prompt: r("fprompt") };
  });
  check("HP bar sits bottom-left", rects.hp.left < 200 && rects.hp.bottom > 620 && rects.hp.width > 100, JSON.stringify(rects.hp));
  check("F prompt visible on screen", rects.prompt.width > 0 && rects.prompt.left > 0 && rects.prompt.right < 1280 && rects.prompt.top > 0 && rects.prompt.bottom < 720, JSON.stringify(rects.prompt));
  console.log(`  screenshot: ${png}`);

  // ---- (1) no console / page errors ----
  check("zero console/page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
