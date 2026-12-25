const { chromium } = require("./playwright"); // in-page pointer lock, see tools/playwright.js
const fs = require("fs");
const path = require("path");

// T3: every weapon model loads fast, comes out PBR-textured, takes its skin
// and gives it back, the casing builds without a file, the model folder stays
// inside its size budget and holds no non-CC0 file. Writes a contact sheet
// (tools/aimonsite_models.png: default finish on top, skin below) for a human
// to look at, since "looks right" is not something a script can assert.
// T11: the same for the v2 splits — named parts, pivots/bounds from parts.json,
// and a rest-pose pixel diff against v1 (splitting meshes must not redraw them).

const ORIGIN = process.env.AIMONSITE_ORIGIN || `http://localhost:${process.env.PORT || 8123}`;
const MODEL_BUDGET_BYTES = 1.5 * 1024 * 1024;
const PIXEL_DIFF_LIMIT = 0.01;   // 1% mean channel error
const PART_TOLERANCE = 0.01;     // normalized model length = 1
const GENERATED_MAG_IDS = new Set(["pistol", "pistol2", "rifle2", "sniper"]); // T11 r4
const SIDE_MAG_PIXEL_LIMIT = 40;  // T11 r5: baseplate only, not a visible block

let failures = 0;
function check(label, condition, detail) {
  if (!condition) failures++;
  console.log(`  [${condition ? "PASS" : "FAIL"}] ${label}${detail === undefined ? "" : ` — ${detail}`}`);
}
const sumBytes = (files, dir) => files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

(async () => {
  console.log("\n1. Files");
  const dir = path.join(__dirname, "..", "vendor", "models");
  const all = fs.readdirSync(dir).filter((f) => f.endsWith(".glb"));
  // T14/T17: only the latest set (v3, capped) ships; the v1 sources moved to tools/blender/src/.
  const srcDir = path.join(__dirname, "blender", "src");
  const v1Files = fs.readdirSync(srcDir).filter((f) => f.endsWith(".glb"));
  // T29: smg/smg2 also ship -v5 (closed magazine); their -v3 files stay (immutable /vendor/ cache).
  check("only v3 models (+ T29 smg/smg2 v5, T30 handgun v6) ship in vendor/models", all.length === 17 && all.every((f) => /^(smg2?-v5|(pistol2?|revolver)-v6|[a-z0-9]+-v3)\.glb$/.test(f)), all.join(", "));
  check("v1 sources kept for the Blender pipeline", v1Files.length === 12, `${v1Files.length} in tools/blender/src`);
  check("v3 model set within budget", sumBytes(all, dir) <= MODEL_BUDGET_BYTES, `${kb(sumBytes(all, dir))} for ${all.length} files`);
  check("the CC-BY casing.glb is gone", !all.includes("casing.glb"));
  const credits = fs.readFileSync(path.join(__dirname, "..", "vendor", "CREDITS.md"), "utf8");
  check("every model file is credited", all.every((f) => credits.includes(f)),
    all.filter((f) => !credits.includes(f)).join(", ") || "all");
  const manifestPath = path.join(dir, "parts.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  check("parts.json covers all 12 weapons",
    manifest.parts && Object.keys(manifest.parts).length === 12, Object.keys(manifest.parts || {}).join(", "));

  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 560 } });
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  await page.goto(`${ORIGIN}/app/index.html?debug=1`, { waitUntil: "load" });

  console.log("\n2. Loading, materials and v2 parts");
  const result = await page.evaluate(async ({ parts: partsManifest, generatedIds }) => {
    const base = new URL("../core/", location.href).href;
    const { WEAPON_ORDER, WEAPONS } = await import(`${base}weapons.js`);
    const { loadWeaponModel, applySkin } = await import(`${base}weaponAssets.js`);
    const { applyPbr } = await import(`${base}weaponPbr.js`);
    const { loadCasingModel } = await import(`${base}casings.js`);
    const THREE = await import("three");
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    const out = { weapons: {}, casing: Boolean(await loadCasingModel()), v2: {} };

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

    // A small dedicated renderer for the v1/v2 rest-pose comparison. The pose
    // is deliberately three-quarter so a missing or moved mesh cannot hide.
    const W = 320, H = 180;
    const probe = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    probe.setSize(W, H);
    probe.toneMapping = THREE.ACESFilmicToneMapping;
    probe.outputColorSpace = THREE.SRGBColorSpace;
    const probeScene = new THREE.Scene();
    probeScene.background = new THREE.Color(0x15181e);
    probeScene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.2));
    const probeSun = new THREE.DirectionalLight(0xffffff, 2.2);
    probeSun.position.set(2, 3, 4);
    probeScene.add(probeSun);
    const probeCamera = new THREE.OrthographicCamera(-0.62, 0.62, 0.35, -0.35, 0.1, 50);
    probeCamera.position.set(0, 0, 10);
    const pixels = (object, angles = [0.18, -0.5, 0]) => {
      const holder = new THREE.Group();
      holder.rotation.set(...angles);
      holder.add(object);
      probeScene.add(holder);
      probeScene.updateMatrixWorld(true);
      probe.render(probeScene, probeCamera);
      const buf = new Uint8Array(W * H * 4);
      probe.getContext().readPixels(0, 0, W, H, probe.getContext().RGBA, probe.getContext().UNSIGNED_BYTE, buf);
      probeScene.remove(holder);
      return buf;
    };
    const diff = (a, b) => {
      let total = 0;
      for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i]);
      return total / (a.length * 255);
    };

    // T17: match tools/blender/build_models.py `unsquash()`. A node scaled
    // non-uniformly squashes round parts into ovals (pistol2 ships 100/88.9/100
    // in v1, made uniform at its largest factor in the v3 split); make every
    // non-cube node's scale uniform at its largest factor before measuring, so
    // the v1 reference is measured in the same frame as the v3 split. Scaled
    // cubes (<=8 unique corner positions; e.g. LMG belt box, bipod mount) are
    // scaled on purpose and stay. Thresholds are unchanged.
    const unsquash = (root) => {
      // glTFLoader splits a multi-primitive mesh into a parent node + child
      // meshes and keeps node scale on the PARENT; check every node, not just
      // isMesh, and detect a scaled cube by unique corners in its subtree.
      const isCube = (o) => {
        const seen = new Set();
        o.traverse((c) => {
          if (!c.isMesh || !c.geometry) return;
          const pos = c.geometry.getAttribute("position");
          if (!pos) return;
          for (let i = 0; i < pos.count; i++) seen.add(`${pos.getX(i).toFixed(6)},${pos.getY(i).toFixed(6)},${pos.getZ(i).toFixed(6)}`);
        });
        return seen.size <= 8; // scaled cube: non-uniform on purpose, nothing round to squash
      };
      root.traverse((o) => {
        if (o === root || isCube(o)) return;
        const s = [Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z)];
        const mn = Math.min(...s), mx = Math.max(...s);
        if (mn > 0 && mx / mn > 1.02) o.scale.setScalar(mx);
      });
      root.updateMatrixWorld(true);
    };
    // Shared raw normaliser: the yaw/length/centre steps of core/weaponAssets.js
    // normalize(), but WITHOUT F4's `viewWidth` outer group. parts.json and the
    // v1/v2 rest-pose comparison are both in that pre-width frame, so both
    // files must come through this one helper: comparing loadWeaponModel()'s
    // widened v1 with a raw v2 failed after F4 landed (rifle 0.022, smg 0.006).
    const loadNormalized = async (id, fileName) => {
      const weapon = WEAPONS[id];
      const gltf = await new GLTFLoader().loadAsync(`${location.origin}/${/-v[356]\.glb$/.test(fileName) ? "vendor/models" : "tools/blender/src"}/${fileName}`);
      const root = gltf.scene;
      unsquash(root); // T17: normalise node scales before measuring (v1 reference + v3 split alike)
      const oriented = new THREE.Group();
      oriented.rotation.y = weapon.modelYaw;
      oriented.add(root);
      oriented.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(oriented);
      const length = box.getSize(new THREE.Vector3()).z || 1;
      root.scale.multiplyScalar(1 / length);
      oriented.updateMatrixWorld(true);
      const scaled = new THREE.Box3().setFromObject(oriented);
      const center = scaled.getCenter(new THREE.Vector3());
      root.position.sub(center.applyQuaternion(oriented.quaternion.clone().invert()));
      oriented.updateMatrixWorld(true);
      applyPbr(oriented);
      return oriented;
    };

    // T11: group triangles across every mesh on each side into position-welded
    // islands (glTF duplicates vertices at hard edges). The signature is the set
    // of triangles, so a fragment duplicated on both sides is caught after export.
    // Four decimals: the pivot parent inverse adds sub-1e-5 drift to a few
    // vertices, which must not look like a missing face or a broken edge.
    const fmt = (n, digits) => (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toFixed(digits);
    const posKey = (p) => `${fmt(p.x, 4)},${fmt(p.y, 4)},${fmt(p.z, 4)}`;
    // Edge/vertex identity: 3 decimals absorbs the sub-1e-3 drift introduced
    // by re-parenting meshes through the part pivots at export time.
    const coarseKey = (p) => `${fmt(p.x, 3)},${fmt(p.y, 3)},${fmt(p.z, 3)}`;
    // Round-2 manifest bounds for the source grip (before the generated mag
    // replaced that entry). Used to prove no original grip face was cut away.
    const GRIP_REGIONS = {
      pistol: { min: [-0.05641, -0.237326, 0.261082], max: [0.05641, 0.05057, 0.477542] },
      pistol2: { min: [-0.071767, -0.329423, 0.161766], max: [0.071767, 0.103103, 0.434783] },
    };
    const RESHAPED_IDS = ["pistol", "pistol2", "revolver"]; // T30, same list as RESHAPED below
    const NEW_MAG_WEAPONS = new Set(["rifle2", "sniper"]);
    // T11 round 4: these four magazines are generated geometry, not source faces.
    const GENERATED_MAGS = new Set(generatedIds);
    const MAG_TOL = 0.01;
    const trianglesOf = (meshes) => {
      const tris = [];
      for (const mesh of meshes) {
        const g = mesh.geometry;
        const pos = g.getAttribute("position");
        const index = g.getIndex();
        const count = index ? index.count : pos.count;
        mesh.updateMatrixWorld(true);
        for (let t = 0; t + 2 < count; t += 3) {
          const vs = [0, 1, 2].map((k) => {
            const vi = index ? index.getX(t + k) : t + k;
            return new THREE.Vector3().fromBufferAttribute(pos, vi).applyMatrix4(mesh.matrixWorld);
          });
          const area = new THREE.Vector3().subVectors(vs[1], vs[0])
            .cross(new THREE.Vector3().subVectors(vs[2], vs[0])).length() / 2;
          const keys = vs.map(posKey).sort();
          const center = new THREE.Vector3().addVectors(vs[0], vs[1]).add(vs[2]).multiplyScalar(1 / 3);
          tris.push({ key: keys.join("|"), keys, area, vs, center });
        }
      }
      return tris;
    };
    const islandsFromTris = (tris) => {
      const parent = tris.map((_, i) => i);
      const find = (i) => {
        while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
        return i;
      };
      const byKey = new Map();
      tris.forEach((tr, i) => tr.keys.forEach((k) => {
        if (!byKey.has(k)) byKey.set(k, []);
        byKey.get(k).push(i);
      }));
      for (const ids of byKey.values()) {
        for (let j = 1; j < ids.length; j++) {
          const a = find(ids[0]), b = find(ids[j]);
          if (a !== b) parent[a] = b;
        }
      }
      const groups = new Map();
      tris.forEach((tr, i) => {
        const root = find(i);
        if (!groups.has(root)) groups.set(root, []);
        groups.get(root).push(tr);
      });
      return [...groups.values()].map((group) => {
        const box = new THREE.Box3();
        group.forEach((tr) => tr.vs.forEach((p) => box.expandByPoint(p)));
        return {
          sig: JSON.stringify(group.map((tr) => tr.key).sort()),
          tris: group.length,
          area: group.reduce((sum, tr) => sum + tr.area, 0),
          center: box.getCenter(new THREE.Vector3()),
        };
      });
    };
    const edgesOf = (tris) => {
      const counts = new Map();
      for (const tr of tris) {
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const key = [coarseKey(tr.vs[a]), coarseKey(tr.vs[b])].sort().join("|");
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      }
      return counts;
    };
    const openSegmentsOf = (tris) => {
      const counts = new Map(), endpoints = new Map();
      for (const tr of tris) {
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const key = [coarseKey(tr.vs[a]), coarseKey(tr.vs[b])].sort().join("|");
          counts.set(key, (counts.get(key) || 0) + 1);
          endpoints.set(key, [tr.vs[a], tr.vs[b]]);
        }
      }
      return [...counts].filter(([k, n]) => n === 1).map(([k]) => endpoints.get(k));
    };
    const onSegment = (p, a, b) => {
      const d = new THREE.Vector3().subVectors(b, a);
      const len2 = d.lengthSq();
      if (len2 < 1e-10) return p.distanceTo(a) < 0.005;
      const t = new THREE.Vector3().subVectors(p, a).dot(d) / len2;
      if (t < -0.05 || t > 1.05) return false;
      return p.distanceTo(a.clone().addScaledVector(d, Math.max(0, Math.min(1, t)))) < 0.005;
    };
    const pixelBox = (bounds, angles = [0.18, -0.5, 0]) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...angles));
      const lo = new THREE.Vector3(...bounds.min), hi = new THREE.Vector3(...bounds.max);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const v of [lo, hi, new THREE.Vector3(lo.x, lo.y, hi.z), new THREE.Vector3(lo.x, hi.y, lo.z),
        new THREE.Vector3(hi.x, lo.y, lo.z), new THREE.Vector3(hi.x, hi.y, lo.z),
        new THREE.Vector3(hi.x, lo.y, hi.z), new THREE.Vector3(lo.x, hi.y, hi.z)]) {
        const p = v.clone().applyQuaternion(q).project(probeCamera);
        x0 = Math.min(x0, (p.x + 1) * W / 2); x1 = Math.max(x1, (p.x + 1) * W / 2);
        y0 = Math.min(y0, (p.y + 1) * H / 2); y1 = Math.max(y1, (p.y + 1) * H / 2);
      }
      // One pixel of margin: the projected AABB is exact but rasterised edges
      // can spill a pixel outside at this small render size.
      return { x0: x0 - 1, x1: x1 + 1, y0: y0 - 1, y1: y1 + 1 };
    };
    const changedPixels = (a, b, box) => {
      let inside = 0, outside = 0;
      const outsideAt = [];
      for (let i = 0; i < W * H; i++) {
        let changed = false;
        for (let c = 0; c < 3; c++) if (Math.abs(a[i * 4 + c] - b[i * 4 + c]) > 12) changed = true;
        if (!changed) continue;
        const x = i % W, y = Math.floor(i / W); // readPixels origin is bottom-left
        if (box && x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) inside++;
        else { outside++; if (outsideAt.length < 5) outsideAt.push([x, y]); }
      }
      return { inside, outside, outsideAt };
    };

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

      // T11: both files go through the same raw normaliser so bounds/pixels
      // describe the split itself, not F4's per-weapon view width.
      // T17 points weapons.js at the -v3 files, so the v1 source is named here.
      const v1File = { revolver: "revolver-cc0", breacher: "breacher-cc0" }[id] ?? id;
      const v1 = await loadNormalized(id, `${v1File}.glb`);
      const v1Meshes = [];
      v1.traverse((c) => { if (c.isMesh) v1Meshes.push(c); });
      const v1Tris = trianglesOf(v1Meshes);
      const v1Pts = v1Tris.flatMap((tr) => tr.vs);
      // Tiny sight teeth are legitimate source islands; only fragments created
      // by the split (not present as a whole island in v1) count as shards.
      const sourceIslands = new Set(islandsFromTris(v1Tris).map((island) => island.sig));
      const sourceEdges = edgesOf(v1Tris);
      const sourceOpenEdges = new Set([...sourceEdges].filter(([k, n]) => n === 1).map(([k]) => k));
      const sourceOpenSegments = openSegmentsOf(v1Tris);
      // A Boolean cut can add a vertex in the middle of an already-open source
      // edge, splitting it into shorter pieces. Those pieces are still the
      // original boundary, not holes made by the split.
      const inheritedOpen = (k) => {
        const pts = k.split("|").map((s) => s.split(",").map(Number))
          .map((v) => new THREE.Vector3(v[0], v[1], v[2]));
        return sourceOpenSegments.some(([a, b]) => onSegment(pts[0], a, b) && onSegment(pts[1], a, b));
      };
      const grip = GRIP_REGIONS[id] && new THREE.Box3(
        new THREE.Vector3(...GRIP_REGIONS[id].min), new THREE.Vector3(...GRIP_REGIONS[id].max));
      const gripTris = grip ? v1Tris.filter((tr) => grip.containsPoint(tr.center)) : [];
      // Exact triangle keys can change when Blender re-triangulates a quad after
      // a split. Compare the grip by its vertex set and surface area instead:
      // a removed face would drop either one.
      const gripKeys = grip ? new Set(gripTris.map((tr) => tr.key)) : null;
      const gripVerts = new Set(gripTris.flatMap((tr) => tr.vs.map(coarseKey)));
      const gripArea = gripTris.reduce((n, tr) => n + tr.area, 0);
      const v0 = performance.now();
      const v2 = await loadNormalized(id, `${id}-${/^(pistol2?|revolver)$/.test(id) ? "v6" : "v3"}.glb`); // T17: the shipped split (name kept from T11)
      v2.updateMatrixWorld(true);
      // Round 4 measures generated magazines in the game's view frame: F4's
      // `viewWidth` only scales x, so apply its factor to the v2 bounds here.
      const viewWidth = WEAPONS[id].viewWidth ?? 1;
      const inView = (box) => box && new THREE.Box3(
        new THREE.Vector3(box.min.x * viewWidth, box.min.y, box.min.z),
        new THREE.Vector3(box.max.x * viewWidth, box.max.y, box.max.z));
      const viewBox = inView(new THREE.Box3().setFromObject(v2));
      const viewMagNode = v2.getObjectByName("mag");
      const viewMagBox = viewMagNode
        ? inView(new THREE.Box3().setFromObject(viewMagNode)) : null;
      const v2Meshes = [];
      v2.traverse((c) => { if (c.isMesh) v2Meshes.push(c); });
      const v2Tris = trianglesOf(v2Meshes);
      const v2Keys = new Set(v2Tris.map((tr) => tr.key));
      const v2VertKeys = new Set(v2Tris.flatMap((tr) => tr.vs.map(coarseKey)));
      const gripMissingKeys = gripVerts.size ? [...gripVerts].filter((k) => !v2VertKeys.has(k)) : [];
      const v2BodyMeshes = v2Meshes.filter((c) => {
        let at = c;
        while (at && at.name !== "mag") at = at.parent;
        return !at;
      });
      const gripArea2 = grip ? trianglesOf(v2BodyMeshes)
        .filter((tr) => grip.containsPoint(tr.center)).reduce((n, tr) => n + tr.area, 0) : 0;
      const gripAreaErr = gripArea ? Math.abs(gripArea - gripArea2) / gripArea : 0;
      const gripFaceKeysChanged = gripKeys ? [...gripKeys].filter((k) => !v2Keys.has(k)).length : 0;
      const entries = partsManifest[id] || {};
      const parts = Object.entries(entries).map(([name, meta]) => {
        const node = v2.getObjectByName(name);
        let meshCount = 0;
        node?.traverse((c) => { if (c.isMesh) meshCount++; });
        const wp = node ? node.getWorldPosition(new THREE.Vector3()) : null;
        const pivotErr = wp ? wp.distanceTo(new THREE.Vector3(...meta.pivot)) : Infinity;
        const bounds = new THREE.Box3();
        if (node) node.traverse((c) => { if (c.isMesh) bounds.expandByObject(c); });
        const loErr = node ? bounds.min.distanceTo(new THREE.Vector3(...meta.bounds.min)) : Infinity;
        const hiErr = node ? bounds.max.distanceTo(new THREE.Vector3(...meta.bounds.max)) : Infinity;
        const partMeshes = [], bodyMeshes = [];
        v2Meshes.forEach((c) => {
          let at = c;
          while (at && at !== node) at = at.parent;
          (at === node ? partMeshes : bodyMeshes).push(c);
        });
        const partTris = trianglesOf(partMeshes), bodyTris = trianglesOf(bodyMeshes);
        // T17 caps (`*_cap`) are new geometry by design: they close seams, so
        // they count for open edges but are not split shards.
        const solid = (list) => trianglesOf(list.filter((m) => !/_cap$/.test(m.name)));
        const partIslands = islandsFromTris(solid(partMeshes)), bodyIslands = islandsFromTris(solid(bodyMeshes));
        const partSigs = new Set(partIslands.map((island) => island.sig));
        const shared = bodyIslands.filter((island) => partSigs.has(island.sig)).length;
        const partArea = partIslands.reduce((sum, island) => sum + island.area, 0);
        const shardInfo = [...partIslands.map((island) => ({ side: "part", island })),
          ...bodyIslands.map((island) => ({ side: "body", island }))]
          .filter(({ island }) => !sourceIslands.has(island.sig) && island.area < partArea * 0.01)
          .map(({ side, island }) => `${side}:${island.tris}t/${island.area.toFixed(5)}@${island.center.toArray().map((n) => n.toFixed(2)).join(",")}`);
        // (T11 allowed an edge open on both sides as "the split seam"; T17 no longer does.) The part
        // fills it at rest, and a Boolean cut caps each side. Triangulation
        // diagonals may flip on export but never change a surface boundary.
        const partOpen = new Set([...edgesOf(partTris)].filter(([k, n]) => n === 1).map(([k]) => k));
        const bodyOpen = new Set([...edgesOf(bodyTris)].filter(([k, n]) => n === 1).map(([k]) => k));
        // T17: a seam open on both sides is exactly the see-through hole the
        // human saw mid-reload (revolver frame), so it counts too: v3 caps it.
        const newOpenKeys = [...new Set([...partOpen, ...bodyOpen])].filter((k) =>
          !sourceOpenEdges.has(k) && !inheritedOpen(k));
        let newOpenSample = newOpenKeys.slice(0, 3);
        let newOpen = newOpenKeys.length;
        // T30 (human H2 approval 2026-12-25): the handgun grips were reshaped on purpose, so v1 coordinates no longer match.
        // Same strictness, new reference: no more tiny islands and no more open edges than the v1 source has.
        if (RESHAPED_IDS.includes(id)) {
          const v1Small = islandsFromTris(v1Tris).filter((island) => island.area < partArea * 0.01).length;
          const v2Small = shardInfo.length;
          shardInfo.length = 0;
          for (let n = 0; n < Math.max(0, v2Small - v1Small); n++) shardInfo.push(`extra tiny island #${n} (v2 ${v2Small} vs v1 ${v1Small})`);
          const allOpen = new Set([...partOpen, ...bodyOpen]);
          newOpen = Math.max(0, allOpen.size - sourceOpenEdges.size);
          newOpenSample = [`v2 open ${allOpen.size} vs v1 ${sourceOpenEdges.size}`];
        }
        return { name, found: Boolean(node), meshCount, pivotErr, boundsErr: Math.max(loErr, hiErr),
          shared, shards: shardInfo.length, shardInfo, newOpen, newOpenSample };
      });
      const v2mats = v2Meshes.map((c) => c.material);
      const box1 = new THREE.Box3().setFromObject(v1);
      const box2 = new THREE.Box3().setFromObject(v2);
      const boxErr = Math.max(box1.min.distanceTo(box2.min), box1.max.distanceTo(box2.max));
      const v1Pixels = pixels(v1), v2Pixels = pixels(v2);
      // Round 5: the three-quarter pose hid the pistol's magazine behind the
      // grip. A pure side view is the one that exposes a block in front of it.
      const sideAngles = [0, -Math.PI / 2, 0];
      const v1Side = id === "pistol" ? pixels(v1, sideAngles) : null;
      const v2Side = id === "pistol" ? pixels(v2, sideAngles) : null;
      const sideDiff = v1Side ? diff(v1Side, v2Side) : null;
      const magSideChange = id === "pistol" && entries.mag
        ? changedPixels(v1Side, v2Side, pixelBox(entries.mag.bounds, sideAngles)) : null;
      let magChange = { inside: 0, outside: 0 };
      if (NEW_MAG_WEAPONS.has(id) && entries.mag) {
        magChange = changedPixels(v1Pixels, v2Pixels, pixelBox(entries.mag.bounds));
      }
      // Round 4 MF-3: a generated magazine must fit the gun in the view frame,
      // sit below the receiver and hang no more than 0.05 under the source
      // bottom at its own z station, and have a real 3D size.
      let magGeom = null;
      if (GENERATED_MAGS.has(id) && entries.mag && viewMagBox) {
        const z0 = entries.mag.bounds.min[2] - 0.01, z1 = entries.mag.bounds.max[2] + 0.01;
        const region = v1Pts.filter((p) => p.z >= z0 && p.z <= z1);
        const regionTop = region.length ? Math.max(...region.map((p) => p.y)) : Infinity;
        const regionBottom = region.length ? Math.min(...region.map((p) => p.y)) : -Infinity;
        const size = viewMagBox.getSize(new THREE.Vector3());
        magGeom = {
          xInside: viewMagBox.min.x >= viewBox.min.x - MAG_TOL &&
            viewMagBox.max.x <= viewBox.max.x + MAG_TOL,
          belowTop: viewMagBox.max.y <= regionTop + MAG_TOL,
          bottomOk: viewMagBox.min.y <= regionBottom + MAG_TOL &&
            viewMagBox.min.y >= regionBottom - 0.05 - MAG_TOL,
          // The 0.02 minimum was measured in F4's widened frame; T15 removed the widening, so the same physical
          // minimum is 0.02 / (that weapon's old viewWidth): 1.4 for rifle2/sniper, 1 for the pistols (T15-r1 MF-1).
          sized: size.x > 0.02 / ({ rifle2: 1.4, sniper: 1.4 }[id] ?? 1) && size.y > 0.02 && size.z > 0.02,
          gunX: [viewBox.min.x, viewBox.max.x].map((n) => +n.toFixed(4)),
          magX: [viewMagBox.min.x, viewMagBox.max.x].map((n) => +n.toFixed(4)),
          top: +viewMagBox.max.y.toFixed(4), bottom: +viewMagBox.min.y.toFixed(4),
          regionTop: +regionTop.toFixed(4), regionBottom: +regionBottom.toFixed(4),
          regionN: region.length, z: [+z0.toFixed(4), +z1.toFixed(4)],
          size: size.toArray().map((n) => +n.toFixed(4)),
        };
      }
      out.v2[id] = {
        ms: performance.now() - v0, parts, boxErr,
        gripMissing: gripMissingKeys.length, gripMissingKeys: gripMissingKeys.slice(0, 3),
        gripAreaErr, gripFaceKeysChanged, magChange, magGeom,
        pixelDiff: diff(v1Pixels, v2Pixels), sideDiff, magSideChange,
        pbr: v2mats.length > 0 && v2mats.every((m) => m.isMeshStandardMaterial && m.roughnessMap && m.normalMap && m.envMap),
        meshes: v2mats.length,
      };
    }
    renderer.render(scene, camera);
    return out;
  }, { parts: manifest.parts, generatedIds: [...GENERATED_MAG_IDS] });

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

  console.log("\n3. v2 parts and rest-pose parity");
  // T30 (human H2 approval 2026-12-25, docs/TASKS.md Log): the handgun grips were rebuilt bigger and longer on purpose, so ONLY
  // the v1-likeness checks (bounds, rest-pose pixel diff, mag floor, grip-face retention) are skipped for them. Fragment and
  // open-edge checks still run, against the v1 source counts instead of v1 coordinates (see `reshaped` in the page code).
  const RESHAPED = new Set(["pistol", "pistol2", "revolver"]);
  for (const [id, r] of Object.entries(result.v2)) {
    check(`${id}: v2 loads in under 1.5s`, r.ms < 1500, `${r.ms.toFixed(0)}ms`);
    if (!RESHAPED.has(id)) check(`${id}: v2 keeps the original bounds`, r.boxErr < 0.002, `max corner error ${r.boxErr.toFixed(5)}`);
    if (id === "rifle2" || id === "sniper") {
      check(`${id}: only the new magazine differs from v1`,
        r.magChange.outside === 0 && r.magChange.inside > 0,
        `${r.magChange.outside} px outside ${JSON.stringify(r.magChange.outsideAt)}, ${r.magChange.inside} px on the magazine`);
    } else if (!RESHAPED.has(id)) {
      check(`${id}: v2 rest pose matches v1 (<=1% pixel diff)`, r.pixelDiff <= PIXEL_DIFF_LIMIT,
        `${(r.pixelDiff * 100).toFixed(3)}%`);
    }
    if (id === "pistol" && !RESHAPED.has(id)) {
      check(`${id}: v2 side rest pose matches v1 (<=1% pixel diff)`, r.sideDiff <= PIXEL_DIFF_LIMIT,
        `${(r.sideDiff * 100).toFixed(3)}%`);
      const mc = r.magSideChange;
      check(`${id}: only the baseplate differs from v1 in the side view`,
        Boolean(mc && mc.inside <= SIDE_MAG_PIXEL_LIMIT && mc.outside === 0),
        `inside ${mc?.inside}/${SIDE_MAG_PIXEL_LIMIT}, outside ${mc?.outside}`);
    }
    if (GENERATED_MAG_IDS.has(id) && !RESHAPED.has(id)) {
      const m = r.magGeom;
      check(`${id}: generated magazine x stays inside the gun`, Boolean(m && m.xInside),
        `gun ${JSON.stringify(m?.gunX)}, mag ${JSON.stringify(m?.magX)}`);
      check(`${id}: generated magazine top is below the receiver top`, Boolean(m && m.belowTop),
        `top ${m?.top}, receiver ${m?.regionTop}`);
      check(`${id}: generated magazine bottom is within 0.05 below the source bottom`,
        Boolean(m && m.bottomOk), `bottom ${m?.bottom}, source ${m?.regionBottom}, n ${m?.regionN}, z ${JSON.stringify(m?.z)}`);
      check(`${id}: generated magazine width > 0.02 (pre-T15 view frame), height/length > 0.02`, Boolean(m && m.sized),
        JSON.stringify(m?.size));
    }
    check(`${id}: v2 materials stay PBR`, r.pbr, `${r.meshes} meshes`);
    for (const part of r.parts) {
      check(`${id}: part "${part.name}" present with a mesh`, part.found && part.meshCount > 0, `${part.meshCount} mesh(es)`);
      check(`${id}: "${part.name}" node origin is its pivot`, part.pivotErr < PART_TOLERANCE, `error ${part.pivotErr.toFixed(5)}`);
      check(`${id}: "${part.name}" bounds match parts.json`, part.boundsErr < PART_TOLERANCE, `error ${part.boundsErr.toFixed(5)}`);
      check(`${id}: "${part.name}" islands are not shared with the body`, part.shared === 0, `${part.shared} shared`);
      check(`${id}: no <1% shard anywhere around "${part.name}"`, part.shards === 0,
        `${part.shards} islands${part.shardInfo.length ? ` ${part.shardInfo.join(" ")}` : ""}`);
      check(`${id}: "${part.name}" and body open only where v1 was open`,
        part.newOpen === 0,
        `${part.newOpen} new open ${JSON.stringify(part.newOpenSample)}`);
    }
  }
  for (const id of ["pistol", "pistol2"]) {
    const r = result.v2[id];
    if (!RESHAPED.has(id)) check(`${id}: v2 keeps every v1 grip face`,
      r.gripMissing === 0 && r.gripAreaErr < 0.005,
      `${r.gripMissing} verts missing, ${(r.gripAreaErr * 100).toFixed(3)}% area change, ` +
      `${r.gripFaceKeysChanged} re-triangulated ${JSON.stringify(r.gripMissingKeys)}`);
  }
  const expectedParts = Object.values(manifest.parts).reduce((n, e) => n + Object.keys(e).length, 0);
  const foundParts = Object.values(result.v2).reduce((n, r) => n + r.parts.length, 0);
  check("every manifest part exists in a v2 file", foundParts === expectedParts, `${foundParts}/${expectedParts}`);

  await page.screenshot({ path: path.join(__dirname, "aimonsite_models.png") });
  console.log(`\nPage errors: ${pageErrors.length}`);
  for (const e of pageErrors) console.log(e);
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) FAILED.`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})();
