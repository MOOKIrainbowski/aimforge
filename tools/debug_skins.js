const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const fs = require("fs");
const path = require("path");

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
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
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
    previewSkin: document.querySelector("#loadout-thumb")?.dataset.skin,
  }));
  check("clicking the skin swatch stores it", afterClick.stored.rifle === "rifle_ember", JSON.stringify(afterClick.stored));
  check("and marks it selected", afterClick.selected === "rifle_ember", afterClick.selected);
  await page.waitForFunction(() => document.querySelector("#loadout-thumb")?.src.startsWith("data:image/png"));
  check("the home loadout preview renders the selected skin model", afterClick.previewSkin === "rifle_ember");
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
  await page.waitForFunction(() => document.querySelector('.weapon-option[data-weapon="lmg"] img')?.src.startsWith("data:image/png"));
  const pickerImage = await page.$eval('.weapon-option[data-weapon="lmg"] img', (image) => image.src);
  check("the picker card renders its selected skin model", pickerImage.startsWith("data:image/png"));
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
    return { ids, model: vm.currentMesh.userData.skinModel, profile, skinned, plain };
  });
  check("the held weapon is the equipped skin model", range.model === "lmg_iron", String(range.model));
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

  console.log("\n6. Skin GLBs preserve reload parts, change the silhouette, and fit the budget");
  const models = await page.evaluate(async () => {
    const core = new URL("../core/", location.href).href;
    const { WEAPON_ORDER, WEAPONS } = await import(`${core}weapons.js`);
    const { loadWeaponModel } = await import(`${core}weaponAssets.js`);
    const { getWeaponThumbnail } = await import(`${core}weaponThumb.js`);
    const THREE = await import("three");
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    const rawLoader = new GLTFLoader();
    const loadRaw = (model) => rawLoader.loadAsync(new URL(`../vendor/models/${model}.glb`, location.href).href);
    const parts = {
      rifle: ["mag"], carbine: ["mag"], smg: ["mag"], smg2: ["mag"], rifle2: ["mag"],
      pistol: ["mag", "slide"], pistol2: ["mag", "slide"], sniper: ["mag", "bolt"],
      shotgun: ["pump"], breacher: ["barrels"], revolver: ["cylinder"], lmg: ["box", "cover"],
    };
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
    renderer.setSize(256, 144);
    renderer.setClearColor(0x000000, 0);
    const gl = renderer.getContext();
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.8));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(-2, 3, 5);
    scene.add(light);
    const camera = new THREE.PerspectiveCamera(28, 256 / 144, 0.05, 30);
    const holder = new THREE.Group();
    scene.add(holder);
    const renderMask = (object, frame) => {
      holder.clear();
      const model = object.clone();
      holder.rotation.set(-0.12, 1.83, 0);
      holder.add(model);
      holder.updateMatrixWorld(true);
      camera.position.set(frame.center.x, frame.center.y, frame.center.z + frame.distance);
      camera.lookAt(frame.center);
      renderer.render(scene, camera);
      const rgba = new Uint8Array(256 * 144 * 4);
      gl.readPixels(0, 0, 256, 144, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      return rgba;
    };
    const results = [];
    const thumbs = [];
    for (const id of WEAPON_ORDER) {
      const weapon = WEAPONS[id];
      const [base, skin] = await Promise.all([loadWeaponModel(id), loadWeaponModel(id, weapon.skin)]);
      const [rawBase, rawSkin] = await Promise.all([loadRaw(weapon.model), loadRaw(weapon.skin.model)]);
      const barrelLength = (root) => {
        const oriented = new THREE.Group();
        oriented.rotation.y = weapon.modelYaw;
        oriented.add(root.clone(true));
        oriented.updateMatrixWorld(true);
        return new THREE.Box3().setFromObject(oriented).getSize(new THREE.Vector3()).z;
      };
      const baseBarrelLength = barrelLength(rawBase.scene);
      const skinBarrelLength = barrelLength(rawSkin.scene);
      const baseFrame = new THREE.Group(), skinFrame = new THREE.Group();
      baseFrame.rotation.y = skinFrame.rotation.y = weapon.modelYaw;
      baseFrame.add(rawBase.scene); skinFrame.add(rawSkin.scene);
      baseFrame.updateMatrixWorld(true);
      const sourceBox = new THREE.Box3().setFromObject(baseFrame);
      const sourceLength = sourceBox.getSize(new THREE.Vector3()).z;
      const sourceCenter = sourceBox.getCenter(new THREE.Vector3()).applyQuaternion(baseFrame.quaternion.clone().invert()).multiplyScalar(1 / sourceLength);
      for (const root of [rawBase.scene, rawSkin.scene]) {
        root.scale.multiplyScalar(1 / sourceLength);
        root.position.sub(sourceCenter);
      }
      baseFrame.updateMatrixWorld(true); skinFrame.updateMatrixWorld(true);
      const expected = parts[id];
      const names = [];
      const meshes = [];
      skin.object.traverse((o) => { if (o.isMesh) { names.push(o.name.toLowerCase()); meshes.push(o); } });
      const hasParts = expected.every((name) => names.some((n) => n.includes(name)));
      const criticalParts = meshes.filter((o) => expected.some((name) => o.name.toLowerCase().includes(name)));
      const accessories = meshes.filter((o) => o.name.toLowerCase().startsWith("skin_") && !o.name.toLowerCase().startsWith("skin_link_"));
      const handClearances = id === "smg2" ? Object.entries({
        support: weapon.grips.left,
        trigger: weapon.grips.right,
      }).map(([hand, grip]) => {
        const anchor = new THREE.Vector3(grip.x ?? 0, grip.y, grip.z);
        const nearest = meshes.filter((o) => /^(skin_fin_|skin_spike_|skin_top_rail|skin_muzzle_brake|skin_wasp_band)/i.test(o.name)).map((o) => ({
          name: o.name,
          distance: new THREE.Box3().setFromObject(o).distanceToPoint(anchor),
        })).sort((a, b) => a.distance - b.distance)[0];
        return { hand, ...nearest };
      }) : [];
      const links = new Map();
      baseFrame.updateMatrixWorld(true); skinFrame.updateMatrixWorld(true);
      const baseTriangles = [];
      skinFrame.traverse((o) => {
        if (!o.isMesh || o.name.toLowerCase().startsWith("skin_")) return;
        const position = o.geometry.attributes.position, index = o.geometry.index;
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        for (let i = 0; i < (index ? index.count : position.count); i += 3) {
          a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld);
          b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld);
          c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
          baseTriangles.push(new THREE.Triangle(a.clone(), b.clone(), c.clone()));
        }
      });
      const skinIslands = [];
      skinFrame.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name.toLowerCase().startsWith("skin_link_")) links.set(o.name.slice("skin_link_".length).toLowerCase(), o);
        else if (o.name.toLowerCase().startsWith("skin_")) skinIslands.push(o);
      });
      const islandDistances = skinIslands.map((o) => {
        const parts = [o, links.get(o.name.toLowerCase())].filter(Boolean);
        let min = Infinity;
        for (const part of parts) {
          const position = part.geometry.attributes.position, point = new THREE.Vector3(), closest = new THREE.Vector3();
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
            for (const triangle of baseTriangles) {
              triangle.closestPointToPoint(point, closest);
              min = Math.min(min, point.distanceTo(closest));
              if (min < 0.004) break;
            }
            if (min < 0.004) break;
          }
          if (min < 0.004) break;
        }
        return { name: o.name, distance: min };
      });
      const overlaps = [];
      for (const accessory of accessories.filter((o) => o.name !== "skin_muzzle_brake")) {
        const a = new THREE.Box3().setFromObject(accessory);
        for (const part of criticalParts) if (a.intersectsBox(new THREE.Box3().setFromObject(part))) overlaps.push(`${accessory.name}:${part.name}`);
      }
      const hidesPart = overlaps.length > 0;
      const baseBox = new THREE.Box3().setFromObject(base.object);
      const skinBox = new THREE.Box3().setFromObject(skin.object);
      const baseCenter = baseBox.getCenter(new THREE.Vector3());
      const baseSize = baseBox.getSize(new THREE.Vector3());
      const skinSize = skinBox.getSize(new THREE.Vector3());
      const boundsDelta = Math.max(...["x", "y", "z"].map((axis) => Math.abs(skinSize[axis] / (baseSize[axis] || 1) - 1)));
      const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max(baseSize.y / 2 / halfTan, baseSize.x / 2 / (halfTan * camera.aspect)) * 1.35 + baseSize.z / 2;
      const frame = { center: baseCenter, distance };
      const a = renderMask(base.object, frame);
      const b = renderMask(skin.object, frame);
      let xor = 0, union = 0;
      for (let i = 3; i < a.length; i += 4) {
        const aa = a[i] > 20, bb = b[i] > 20;
        if (aa || bb) union++;
        if (aa !== bb) xor++;
      }
      const maskDiff = union ? xor / union : 0;
      const colors = new Set();
      const slots = new Set();
      let patternMaps = 0;
      let emissive = false;
      skin.object.traverse((o) => {
        if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          colors.add(m.color.getHexString());
          const slot = m.name.match(/skin_(metal|polymer|wood|grip|accent|trim)_/);
          if (slot) slots.add(slot[1]);
          if (m.map) patternMaps++;
          emissive ||= Boolean(m.emissive && m.emissive.getHex() && m.emissiveIntensity > 0);
        }
      });
      let waspMagCurved = false, waspMagDetails = "", waspYellowBands = false, waspReceiverBands = false, waspAmberLine = false, oakFinish = false, oakPanels = false;
      if (id === "smg2") {
        const magPoints = (root) => {
          root.updateMatrixWorld(true);
          const points = [], p = new THREE.Vector3();
          const mag = root.getObjectByName("mag");
          mag.traverse((mesh) => {
            if (!mesh.isMesh) return;
            const pos = mesh.geometry.attributes.position;
            for (let i = 0; i < pos.count; i++) points.push(p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
          });
          return points;
        };
        const points = magPoints(skinFrame).map((point) => point.sub(skinFrame.position).applyQuaternion(skinFrame.quaternion.clone().invert()));
        const minZ = Math.min(...points.map((p) => p.z)), maxZ = Math.max(...points.map((p) => p.z));
        const bins = Array.from({ length: 8 }, () => []);
        for (const point of points) bins[Math.max(0, Math.min(7, Math.floor((point.z - minZ) / Math.max(1e-6, maxZ - minZ) * 8)))].push(point);
        const center = (group) => group.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, group.length));
        const ends = [center(bins[0]), center(bins[7])];
        const curve = Math.max(...bins.slice(1, 7).map((group, i) => {
          const t = (i + 2) / 8, chord = ends[0].clone().lerp(ends[1], t);
          return center(group).distanceTo(chord);
        }));
        waspMagCurved = points.length > 100 && curve > 0.025;
        waspMagDetails = `${points.length} verts, curved-profile offset=${curve.toFixed(3)}`;
        const yellowStripe = (m) => {
          const hsl = m.color.getHSL({});
          return m.name.includes("_stripe_") && hsl.h > 0.10 && hsl.h < 0.18 && hsl.s > 0.5;
        };
        const slotsFor = (prefix) => meshes.filter((o) => o.name.toLowerCase().startsWith(prefix)).flatMap((o) => Array.isArray(o.material) ? o.material : [o.material]);
        const magSlots = slotsFor("mag_mesh");
        const receiverSlots = slotsFor("smg_");
        waspYellowBands = magSlots.some((m) => m.name.includes("skin_grip_stripe"))
          && receiverSlots.some(yellowStripe) && receiverSlots.some((m) => m.name.includes("skin_grip_stripe"));
        waspReceiverBands = meshes.filter((o) => o.name.startsWith("skin_wasp_band_")).length === 6;
        const line = meshes.find((o) => o.name === "skin_emissive_line");
        waspAmberLine = Boolean(line && line.material.emissive && line.material.emissive.getHex());
      }
      if (id === "shotgun") {
        const materials = meshes.flatMap((o) => Array.isArray(o.material) ? o.material : [o.material]);
        oakFinish = materials.some((m) => m.name.includes("skin_wood_wood"))
          && materials.some((m) => m.name.includes("skin_grip_engraved"))
          && materials.some((m) => m.name.includes("skin_accent_wood"));
        oakPanels = meshes.filter((o) => o.name.startsWith("skin_oak_stock_panel_")).length === 2
          && materials.some((m) => m.name.includes("skin_grip_engraved_oak_panel"));
      }
      results.push({ id, ok: Boolean(skin && skin.object.userData.skinModel === weapon.skin.id), hasParts, partNames: names, hidesPart, overlaps, accessoryCount: accessories.length, islandDistances, handClearances, baseBarrelLength, skinBarrelLength, boundsDelta, maskDiff, colors: colors.size, slots: slots.size, patternMaps, pattern: weapon.skin.material.pattern, emissive, waspMagCurved, waspMagDetails, waspYellowBands, waspReceiverBands, waspAmberLine, oakFinish, oakPanels });
      thumbs.push([id, await getWeaponThumbnail(id, null), await getWeaponThumbnail(id, weapon.skin)]);
    }
    renderer.dispose();
    const canvas = document.createElement("canvas");
    canvas.width = 12 * 384; canvas.height = 2 * 240;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#11151b"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < thumbs.length; i++) {
      for (let row = 0; row < 2; row++) {
        const img = new Image(); img.src = thumbs[i][row + 1];
        await img.decode();
        const x = i * 384, y = row * 240;
        ctx.drawImage(img, x, y + 20, 384, 216);
        ctx.fillStyle = "#fff"; ctx.font = "14px sans-serif";
        ctx.fillText(`${thumbs[i][0]} · ${row ? "skin" : "default"}`, x + 8, y + 16);
      }
    }
    return { results, sheet: canvas.toDataURL("image/png") };
  });
  for (const r of models.results) {
    check(`${r.id}: model loads and retains its reload nodes`, r.ok && r.hasParts, `parts=${r.hasParts}; ${r.partNames.join(",")}`);
    check(`${r.id}: has 3+ separate parts clear of moving mechanisms`, r.accessoryCount >= 3 && !r.hidesPart, `${r.accessoryCount} parts, overlaps=${r.overlaps.join(",")}`);
    check(`${r.id}: every skin-only island touches the base mesh`, r.islandDistances.every((island) => island.distance < 0.004), r.islandDistances.map((island) => `${island.name}=${island.distance.toFixed(4)}`).join(", "));
    check(`${r.id}: muzzle length extends at most 3%`, r.skinBarrelLength / r.baseBarrelLength <= 1.03, `${(100 * (r.skinBarrelLength / r.baseBarrelLength - 1)).toFixed(2)}%`);
    for (const c of r.handClearances) check(`smg2: ${c.hand} contact zone stays clear by 0.03`, c.distance >= 0.03, `${c.name} is ${c.distance.toFixed(3)} away`);
    check(`${r.id}: stays within the base bounds ±10%`, r.boundsDelta <= 0.101, `${(r.boundsDelta * 100).toFixed(1)}%`);
    // T29: the Wasp keeps the closed base magazine, so it differs a little less
    check(`${r.id}: silhouette mask differs by at least ${r.id === "smg2" ? 12 : 15}%`, r.maskDiff >= (r.id === "smg2" ? 0.12 : 0.15), `${(r.maskDiff * 100).toFixed(1)}%`);
    check(`${r.id}: preserves distinct material slots and a palette`, r.colors >= 3 && r.slots >= 2, `${r.colors} colors, ${r.slots} slots`);
    if (r.pattern !== "solid") check(`${r.id}: applies its procedural material pattern`, r.patternMaps > 0, `${r.patternMaps} mapped materials`);
    // r.id is the weapon id (T12-r4-code MF-1: comparing skin ids never ran this).
    const EMISSIVE = { rifle: "rifle_ember", smg: "smg_neon", pistol2: "pistol2_venom", smg2: "smg2_wasp" };
    if (EMISSIVE[r.id]) check(`${EMISSIVE[r.id]}: has its emissive accent`, r.emissive);
    if (r.id === "smg2") {
      // T29 (B5): the curved source magazine tore apart in reloads; the Wasp keeps the base closed prism, so no curved-profile check.
      check("smg2_wasp: stripes the magazine and receiver yellow/black", r.waspYellowBands);
      check("smg2_wasp: adds three receiver band accents", r.waspReceiverBands);
      check("smg2_wasp: has its small emissive amber line", r.waspAmberLine);
    }
    if (r.id === "shotgun") {
      check("shotgun_oak: has honey grain, dark carved panels and brass", r.oakFinish);
      check("shotgun_oak: adds patterned stock and pump inlays", r.oakPanels);
    }
  }

  console.log("\n7. T9 hands still grip every skin at hip and clear ADS");
  const handResults = await page.evaluate(async () => {
    const core = new URL("../core/", location.href).href;
    const { WEAPON_ORDER, WEAPONS } = await import(`${core}weapons.js`);
    const { viewmodel: vm } = window.__aimonsiteDebug; const camera = vm.camera; // T16: the gun is drawn by the viewmodel camera
    const THREE = await import("three");
    const results = [];
    for (const id of WEAPON_ORDER) {
      await vm.setWeapon(id, WEAPONS[id].skin);
      await vm.hands.ready;
      const settle = (aimed) => {
        vm.setAimed(aimed);
        for (let i = 0; i < 40; i++) vm.update(1 / 30);
        camera.updateMatrixWorld(true);
      };
      settle(false);
      const hands = vm.hands, mesh = hands.mesh, grip = hands.grip;
      const handBones = new Set();
      mesh.skeleton.bones.forEach((b, i) => { if (/^(hand[LR]$|palm_|f_|thumb)/.test(b.name)) handBones.add(i); });
      const handVertices = () => {
        mesh.skeleton.update(); mesh.updateMatrixWorld(true);
        const out = [], si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
        const v = new THREE.Vector3();
        for (let i = 0; i < si.count; i++) {
          let weight = 0;
          for (let k = 0; k < 4; k++) if (handBones.has(si.getComponent(i, k))) weight += sw.getComponent(i, k);
          mesh.getVertexPosition(i, v);
          if (weight > 0.5) out.push(v.clone().applyMatrix4(mesh.matrixWorld));
        }
        return out;
      };
      const inside = (vertices) => {
        const ray = new THREE.Raycaster(); let count = 0;
        const collisionMeshes = [];
        vm.currentMesh.traverse((o) => {
          if (o.isMesh && /^(skin_fin_|skin_spike_|skin_top_rail|skin_muzzle_brake|skin_wasp_band)/i.test(o.name)) collisionMeshes.push(o);
        });
        for (const p of vertices) {
          ray.set(p, new THREE.Vector3(1, 0, 0));
          const hits = ray.intersectObjects(collisionMeshes, false);
          let crossings = 0, previous = -Infinity;
          for (const hit of hits) if (hit.distance - previous > 1e-4) { crossings++; previous = hit.distance; }
          if (crossings % 2 === 1) count++;
        }
        return count / Math.max(1, vertices.length);
      };
      const hit = [grip.R.hit, grip.L.hit];
      const penetration = inside(handVertices());
      settle(true);
      const radius = vm.weapon.adsFov <= 20 ? 0.44 : 0.25;
      const aspect = innerWidth / innerHeight;
      const eye = camera.getWorldPosition(new THREE.Vector3()), ray = new THREE.Raycaster();
      const inLens = handVertices().filter((p) => {
        const q = p.clone().applyMatrix4(camera.matrixWorldInverse);
        if (q.z >= 0) return false;
        const n = p.clone().project(camera);
        if ((n.x * aspect) ** 2 + n.y ** 2 >= radius ** 2) return false;
        const dist = p.distanceTo(eye);
        ray.set(eye, p.clone().sub(eye).normalize());
        const blocker = ray.intersectObject(vm.currentMesh, true)[0];
        return !blocker || blocker.distance > dist - 1e-3;
      }).length;
      results.push({ id, hit, penetration, inLens });
      settle(false);
    }
    return results;
  });
  for (const r of handResults) {
    check(`${r.id}: both skin grip rays hit`, r.hit[0] && r.hit[1], `${r.hit}`);
    check(`${r.id}: skin-only accessory hand penetration stays under 12%`, r.penetration < 0.12, `${(r.penetration * 100).toFixed(1)}%`);
    check(`${r.id}: skin leaves ADS crosshair/lens clear`, r.inLens === 0, `${r.inLens} visible hand vertices`);
  }
  const skinDir = path.join(__dirname, "..", "vendor", "models", "skins");
  const skinFiles = fs.readdirSync(skinDir).filter((f) => f.endsWith("-v4.glb"));
  check("all 12 skin models are present and under 200 KB", skinFiles.length === 12 && skinFiles.every((f) => fs.statSync(path.join(skinDir, f)).size < 200 * 1024), `${skinFiles.length} files`);
  // T25: every skin carries tier + vfx (flash/tracer/equip; kill burst is optional by design) + sound (fire/reload) + flourish (equip/reload/inspect), all distinct.
  const specInfo = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const { WEAPON_ORDER, WEAPONS } = await import(`${base}weapons.js`);
    const { resolveSkinSpec } = await import(`${base}skinFx.js`);
    const specs = WEAPON_ORDER.map((id) => resolveSkinSpec(WEAPONS[id].skin));
    return {
      n: specs.length,
      missing: specs.flatMap((s, i) => ["tier", "vfx.flash", "vfx.tracer", "vfx.equip", "sound.fire", "sound.reload", "flourish.equip", "flourish.reload", "flourish.inspect"]
        .filter((k) => k.split(".").reduce((o, p) => o?.[p], s) == null).map((k) => `${WEAPON_ORDER[i]}:${k}`)),
      flashes: new Set(specs.map((s) => s.vfx?.flash?.color)).size,
      tracers: new Set(specs.map((s) => s.vfx?.tracer?.color)).size,
      v4: WEAPON_ORDER.every((id) => /-v4$|^skins\/smg2?_\w+-v5$|^skins\/(pistol_ivory|pistol2_venom|revolver_gilded)-v6$/.test(WEAPONS[id].skin.model)),
    };
  });
  check("all 12 skins have tier, vfx, sound and flourish data", specInfo.n === 12 && specInfo.missing.length === 0, specInfo.missing.join(", "));
  check("flash and tracer colours differ per skin", specInfo.flashes === 12 && specInfo.tracers === 12, `${specInfo.flashes}/${specInfo.tracers}`);
  check("every skin points at its v4 model (smg/smg2: v5, T29)", specInfo.v4);
  // Review T25-r1 MF-1: equip each skin in the range and prove the runtime hooks fire (equip, flash, tracer colour).
  const runtime = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const THREE = await import("three");
    const { WEAPON_ORDER, WEAPONS } = await import(`${base}weapons.js`);
    const { resolveSkinSpec } = await import(`${base}skinFx.js`);
    const { spawnTracer } = await import(`${base}tracer.js`);
    const { scene, viewmodel: vm } = window.__aimonsiteDebug;
    const out = [];
    for (const id of WEAPON_ORDER) {
      const skin = WEAPONS[id].skin;
      const spec = resolveSkinSpec(skin);
      const before = vm.skinFx.getDebugState();
      await vm.setWeapon(id, skin);
      const equipped = vm.skinFx.getDebugState();
      vm.update(0.016);
      const equipRunning = vm.skinFx.getDebugState().equipActive;
      vm.kick();
      const fired = vm.skinFx.getDebugState();
      spawnTracer(scene, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -20), "#ffffff");
      const tracer = scene.children[scene.children.length - 1];
      for (let i = 0; i < 200; i++) vm.update(0.016); // run out the equip sweep and the flash
      const after = vm.skinFx.getDebugState();
      out.push({
        id,
        skinId: equipped.skinId === skin.id,
        equip: equipped.equipTriggerCount - before.equipTriggerCount,
        equipRunning,
        equipDone: !after.equipActive,
        flash: fired.flashTriggerCount - equipped.flashTriggerCount,
        flashLive: fired.activeFlashes,
        flashGone: after.activeFlashes === 0,
        tracer: tracer?.userData.tracerColor === new THREE.Color(spec.vfx.tracer.color).getHexString(),
      });
    }
    return out;
  });
  for (const r of runtime) {
    check(`${r.id}: equipping the skin runs its equip effect and clears it`, r.skinId && r.equip === 1 && r.equipRunning && r.equipDone, JSON.stringify(r));
    check(`${r.id}: firing spawns the skin's flash, which then expires`, r.flash === 1 && r.flashLive > 0 && r.flashGone);
    check(`${r.id}: the tracer takes the skin's colour`, r.tracer);
  }
  // Review T25-r2 MF-1b: skin fire/reload sound variant (AudioContext as in tools/debug_audio.js) and reload/inspect flourish poses.
  const extra = await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const { WEAPON_ORDER, WEAPONS } = await import(`${base}weapons.js`);
    const { resolveSkinSpec } = await import(`${base}skinFx.js`);
    const { playShotSound, playReloadSound } = await import(`${base}ui/feedback.js`);
    const { getLastSkinFireId } = await import(`${base}audio/gunshot.js`);
    const { getSkinReloadAccentCount } = await import(`${base}audio/samples.js`);
    const { viewmodel: vm } = window.__aimonsiteDebug;
    const pose = (fn, t) => JSON.stringify(fn(t).gun);
    const ts = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    const out = [];
    for (const id of WEAPON_ORDER) {
      const skin = WEAPONS[id].skin;
      const spec = resolveSkinSpec(skin);
      await vm.setWeapon(id, skin);
      playShotSound({ ...WEAPONS[id], skin });
      const fireId = getLastSkinFireId();
      const acc0 = getSkinReloadAccentCount();
      playReloadSound(1000);
      const accents = getSkinReloadAccentCount() - acc0;
      let threw = null;
      let reloadDiffers = false;
      let inspectDiffers = false;
      try {
        const rig = vm.rig;
        const poses = { reload: ts.map((t) => pose((x) => rig.reload(x), t)), inspect: ts.map((t) => pose((x) => rig.inspect(x), t)) };
        const keep = rig.skin;
        rig.skin = null; // the same choreography without the skin flourish
        const plain = { reload: ts.map((t) => pose((x) => rig.reload(x), t)), inspect: ts.map((t) => pose((x) => rig.inspect(x), t)) };
        rig.skin = keep;
        reloadDiffers = poses.reload.some((p, i) => p !== plain.reload[i]);
        inspectDiffers = poses.inspect.some((p, i) => p !== plain.inspect[i]);
        for (const t of [0.25, 0.5, 0.75]) { vm.setReloadProgress(t); vm.update(0.016); }
        vm.setReloadProgress(null);
        vm.startInspect();
        for (let i = 0; i < 30; i++) vm.update(0.05);
      } catch (e) {
        threw = String(e);
      }
      out.push({ id, fireId, skinId: skin.id, hasAccent: Boolean(spec.sound?.reload?.accent), accents, threw, reloadDiffers, inspectDiffers });
    }
    return out;
  });
  for (const r of extra) {
    check(`${r.id}: the skin's fire sound variant plays`, r.fireId === r.skinId, `${r.fireId}`);
    check(`${r.id}: the skin's reload accent plays`, r.hasAccent && r.accents > 0, `accents=${r.accents}`);
    check(`${r.id}: reload and inspect flourish poses run and differ from the plain pose`, !r.threw && r.reloadDiffers && r.inspectDiffers, JSON.stringify(r));
  }
  // Range screenshot with a live flash and tracer, for a human check (tools/*.png is git-ignored).
  await page.evaluate(async () => {
    const base = new URL("../core/", location.href).href;
    const THREE = await import("three");
    const { spawnTracer } = await import(`${base}tracer.js`);
    const { WEAPONS } = await import(`${base}weapons.js`);
    const { scene, viewmodel: vm } = window.__aimonsiteDebug;
    await vm.setWeapon("rifle", WEAPONS.rifle.skin);
    for (let i = 0; i < 200; i++) vm.update(0.016);
    vm.kick();
    vm.update(0.016);
    const cam = window.__aimonsiteDebug.camera;
    const from = cam ? cam.localToWorld(new THREE.Vector3(0.25, -0.2, -0.8)) : new THREE.Vector3(0.25, -0.2, -0.8);
    const to = cam ? cam.localToWorld(new THREE.Vector3(-1.5, 0.5, -25)) : new THREE.Vector3(0, 0, -30);
    spawnTracer(scene, from, to, "#ffffff");
    window.__aimonsiteDebug.step(); // headless has no rAF: render this frame
  });
  await page.screenshot({ path: path.join(__dirname, "aimonsite_skin_range_fx.png") });
  check("range screenshot with flash and tracer saved", fs.existsSync(path.join(__dirname, "aimonsite_skin_range_fx.png")));
  const creditText = fs.readFileSync(path.join(__dirname, "..", "vendor", "CREDITS.md"), "utf8");
  check("generated skin models have a credit and licence record", skinFiles.every((f) => creditText.includes(f)));
  fs.writeFileSync(path.join(__dirname, "aimonsite_skins.png"), Buffer.from(models.sheet.split(",")[1], "base64"));
  check("default and skin contact sheet saved", fs.existsSync(path.join(__dirname, "aimonsite_skins.png")));

  console.log(`\nPage errors: ${errors.length}`);
  for (const e of errors) console.log(e);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
