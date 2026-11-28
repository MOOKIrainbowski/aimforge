const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js

// T6: every weapon's skin can be chosen (home loadout and the picker), the
// choice persists across reloads, it reaches the range (material, and the
// hands' animation profile once T4's hands are present), and choosing a skin
// for one weapon leaves every other weapon on its default finish.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
const BASE = `${ORIGIN}/app/index.html?debug=1&duration=30000`;

let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("aimonsite:tutorialSeen", "1");
    localStorage.setItem("aimonsite:settings", JSON.stringify({ weaponId: "rifle" }));
    localStorage.removeItem("aimonsite:skins");
  });
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });

  console.log("\n1. All 12 skins round-trip through core/skins.js");
  const data = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const { WEAPON_ORDER, WEAPONS } = await import(`${base}weapons.js`);
    const { getSelectedSkin, setSelectedSkin } = await import(`${base}skins.js`);
    const ok = WEAPON_ORDER.filter((id) => {
      setSelectedSkin(id, WEAPONS[id].skin.id);
      const on = getSelectedSkin(id)?.id === WEAPONS[id].skin.id;
      setSelectedSkin(id, null);
      return on && getSelectedSkin(id) === null;
    });
    setSelectedSkin("rifle", "not-a-skin");
    return { ok: ok.length, bogus: getSelectedSkin("rifle"), stored: localStorage.getItem("aimonsite:skins") };
  });
  check("12 skins selectable and clearable", data.ok === 12, `${data.ok}/12`);
  check("an unknown skin id reads as the default finish", data.bogus === null, data.stored);

  console.log("\n2. Home loadout swatches choose the finish and it persists");
  await page.click('#loadout-skins .loadout-swatch[data-skin="rifle_ember"]');
  const afterClick = await page.evaluate(() => ({
    stored: JSON.parse(localStorage.getItem("aimonsite:skins") || "{}"),
    selected: document.querySelector("#loadout-skins .selected")?.dataset.skin,
  }));
  check("clicking the skin swatch stores it", afterClick.stored.rifle === "rifle_ember", JSON.stringify(afterClick.stored));
  check("and marks it selected", afterClick.selected === "rifle_ember", afterClick.selected);
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__aimonsiteDebug), null, { timeout: 15000 });
  const afterReload = await page.evaluate(() => document.querySelector("#loadout-skins .selected")?.dataset.skin);
  check("still selected after a reload", afterReload === "rifle_ember", afterReload);

  console.log("\n3. Change weapon from home opens the picker with a skin row");
  await page.click("#loadout-change");
  await page.waitForTimeout(300);
  check("the picker opens over home", await page.$eval("#weapon-screen", (el) => !el.classList.contains("hidden")));
  await page.click('.weapon-option[data-weapon="lmg"]');
  await page.click('#weapon-skins .weapon-skin[data-skin="lmg_iron"]');
  await page.click("#weapon-confirm");
  await page.waitForTimeout(400);
  const home = await page.evaluate(() => ({
    picker: !document.getElementById("weapon-screen").classList.contains("hidden"),
    homeVisible: !document.getElementById("home-screen").classList.contains("hidden"),
    weapon: JSON.parse(localStorage.getItem("aimonsite:settings")).weaponId,
    skins: JSON.parse(localStorage.getItem("aimonsite:skins") || "{}"),
    loadoutSkin: document.querySelector("#loadout-skins .selected")?.dataset.skin,
  }));
  check("confirming returns to home with the new weapon", !home.picker && home.homeVisible && home.weapon === "lmg", JSON.stringify(home));
  check("the picker's skin choice is stored and shown", home.skins.lmg === "lmg_iron" && home.loadoutSkin === "lmg_iron", JSON.stringify(home.skins));
  check("the other weapon keeps its own choice", home.skins.rifle === "rifle_ember");

  console.log("\n4. The skin reaches the range");
  await page.click("#home-start");
  await page.waitForTimeout(300);
  await page.mouse.click(640, 450);
  await page.waitForFunction(() => window.__aimonsiteDebug.viewmodel.currentMesh, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const range = await page.evaluate(() => {
    const vm = window.__aimonsiteDebug.viewmodel;
    const ids = [];
    vm.currentMesh.traverse((c) => c.isMesh && ids.push(c.userData.skinId ?? null));
    // The reload motion the skin's profile produces, against the default finish's.
    const reloadPose = () => {
      vm.setReloadProgress(0.5);
      vm.update(0);
      const r = [vm.group.rotation.x, vm.group.rotation.y, vm.group.rotation.z, vm.group.position.y].map((v) => v.toFixed(3)).join(",");
      vm.setReloadProgress(null);
      return r;
    };
    const skinned = reloadPose();
    const profile = vm.hands?.profile ?? null;
    vm.hands.setSkin(null);
    const plain = reloadPose();
    vm.hands.setSkin(vm.weapon.skin);
    return { ids, profile, skinned, plain };
  });
  check("every part of the held weapon wears the skin", range.ids.length > 0 && range.ids.every((id) => id === "lmg_iron"), range.ids.join(","));
  check("the hands use the skin's animation profile", range.profile === "heavy", String(range.profile));
  check("so the skin reloads differently from the default finish", range.skinned !== range.plain, `${range.skinned} vs ${range.plain}`);

  console.log("\n5. Default finish is unaffected");
  await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const { setSelectedSkin } = await import(`${base}skins.js`);
    setSelectedSkin("lmg", null);
  });
  await page.waitForTimeout(200);
  const cleared = await page.evaluate(() => {
    const ids = [];
    window.__aimonsiteDebug.viewmodel.currentMesh.traverse((c) => c.isMesh && ids.push(c.userData.skinId ?? null));
    return ids;
  });
  check("clearing the skin puts the default finish back in the range", cleared.every((id) => id === null), cleared.join(","));

  console.log(`\nPage errors: ${errors.length}`);
  for (const e of errors) console.log(e);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
