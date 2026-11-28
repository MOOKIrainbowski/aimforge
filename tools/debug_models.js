const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const fs = require("fs");
const path = require("path");

// T3: every weapon model loads fast, comes out PBR-textured, takes its skin
// and gives it back, the casing builds without a file, the model folder stays
// inside its size budget and holds no non-CC0 file. Writes a contact sheet
// (tools/aimonsite_models.png: default finish on top, skin below) for a human
// to look at, since "looks right" is not something a script can assert.

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
const MODEL_BUDGET_BYTES = 1.5 * 1024 * 1024;

let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}

(async () => {
  console.log("\n1. Files");
  const dir = path.join(__dirname, "..", "vendor", "models");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".glb"));
  const total = files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
  check("model folder within budget", total <= MODEL_BUDGET_BYTES, `${(total / 1024).toFixed(0)} KB for ${files.length} files`);
  check("the CC-BY casing.glb is gone", !files.includes("casing.glb"));
  const credits = fs.readFileSync(path.join(__dirname, "..", "vendor", "CREDITS.md"), "utf8");
  check("every model file is credited", files.every((f) => credits.includes(f)), files.filter((f) => !credits.includes(f)).join(", ") || "all");

  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 560 } });
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  await page.goto(`${ORIGIN}/app/index.html?debug=1`, { waitUntil: "load" });

  console.log("\n2. Loading and materials");
  const result = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const { WEAPON_ORDER, WEAPONS } = await import(`${base}weapons.js`);
    const { loadWeaponModel, applySkin } = await import(`${base}weaponAssets.js`);
    const { loadCasingModel } = await import(`${base}casings.js`);
    const THREE = await import("three");
    const out = { weapons: {}, casing: Boolean(await loadCasingModel()) };

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1600, 560);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.cssText = "position:fixed;inset:0;z-index:9999";
    document.body.append(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x15181e);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(2, 3, 4);
    scene.add(sun);
    const camera = new THREE.OrthographicCamera(-6.4, 6.4, 2.24, -2.24, 0.1, 50);
    camera.position.set(0, 0, 10);

    for (const [i, id] of WEAPON_ORDER.entries()) {
      const t0 = performance.now();
      const model = await loadWeaponModel(id);
      const ms = performance.now() - t0;
      const mats = [];
      model?.object.traverse((c) => c.isMesh && mats.push(c.material));
      const pbr = mats.length > 0 && mats.every((m) => m.isMeshStandardMaterial && m.roughnessMap && m.normalMap && m.envMap);
      const first = mats[0];
      const before = first && { color: first.color.getHex(), metalness: first.metalness };
      // Skins go on clones, exactly as the viewmodel and thumbnails use the
      // cached model: default finish on the top row, skinned on the bottom.
      const top = model.object.clone();
      const bottom = model.object.clone();
      const skin = WEAPONS[id].skin;
      const firstOf = (obj) => { let m = null; obj.traverse((c) => { if (!m && c.isMesh) m = c.material; }); return m; };
      applySkin(bottom, skin);
      const sm = firstOf(bottom);
      const skinned = sm && { color: sm.color.getHex(), metalness: sm.metalness, mapped: skin.material.pattern === "solid" || Boolean(sm.map) };
      const cacheUntouched = first.color.getHex() === before.color && first.metalness === before.metalness && firstOf(top) === first;
      applySkin(bottom, null);
      const rm = firstOf(bottom);
      const restored = { color: rm.color.getHex(), metalness: rm.metalness, cacheUntouched };
      applySkin(bottom, skin);
      const col = -5.6 + (i % 12) * 1.02;
      for (const [obj, y] of [[top, 0.9], [bottom, -1.0]]) {
        // The model's own rotation is its modelYaw correction; turn a holder instead.
        const holder = new THREE.Group();
        holder.add(obj);
        holder.rotation.set(0.25, -Math.PI / 2, 0); // barrel (-Z) to the right, tipped toward the light
        holder.scale.setScalar(0.95);
        holder.position.set(col, y, 0);
        scene.add(holder);
      }
      out.weapons[id] = { ms, pbr, before, skinned, restored, meshes: mats.length };
    }
    renderer.render(scene, camera);
    return out;
  });

  for (const [id, r] of Object.entries(result.weapons)) {
    check(`${id}: loads in under 1.5s`, r.ms < 1500, `${r.ms.toFixed(0)}ms`);
    check(`${id}: every part is PBR (roughness + normal + env map)`, r.pbr, `${r.meshes} meshes`);
    check(
      `${id}: a clone takes its skin and gives it back, the cached model untouched`,
      r.skinned && r.skinned.mapped && (r.skinned.color !== r.before.color || r.skinned.metalness !== r.before.metalness) &&
        r.restored.color === r.before.color && r.restored.metalness === r.before.metalness && r.restored.cacheUntouched,
      JSON.stringify(r.skinned)
    );
  }
  check("all 12 weapons covered", Object.keys(result.weapons).length === 12);
  check("casing builds without a model file", result.casing);

  await page.screenshot({ path: path.join(__dirname, "aimonsite_models.png") });
  console.log(`\nPage errors: ${pageErrors.length}`);
  for (const e of pageErrors) console.log(e);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
