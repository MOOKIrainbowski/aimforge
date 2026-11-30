import * as THREE from "three";

// Procedural PBR for the weapon models (T3). The source .glb files are flat-
// colour low-poly meshes without UVs or textures, so everything here is built
// at runtime: box-projected UVs, a shared grain (roughness + normal) for the
// surface, a small studio environment so metal has something to reflect on the
// web build (desktop also sets scene.environment), and the skin patterns.
// Nothing is downloaded, so this adds no bytes to the model budget.

const TEX_SIZE = 256;
const UV_SCALE = 6; // texture repeats per model length (models are normalised to length 1)

function canvas(size = TEX_SIZE) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")];
}

// Deterministic so every load (and every test run) produces the same textures.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function texture(c, { color = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Fine machining grain: greyscale noise streaked along U.
let grain = null;
function grainMaps() {
  if (grain) return grain;
  const [c, g] = canvas();
  const r = rng(7);
  const img = g.createImageData(TEX_SIZE, TEX_SIZE);
  const height = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    let streak = r();
    for (let x = 0; x < TEX_SIZE; x++) {
      streak = streak * 0.92 + r() * 0.08;
      const v = 0.55 * streak + 0.45 * r();
      height[y * TEX_SIZE + x] = v;
      const i = (y * TEX_SIZE + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 150 + v * 90;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // Normal map from the same height field (central differences, wrapped).
  const [nc, ng] = canvas();
  const nimg = ng.createImageData(TEX_SIZE, TEX_SIZE);
  const h = (x, y) => height[((y + TEX_SIZE) % TEX_SIZE) * TEX_SIZE + ((x + TEX_SIZE) % TEX_SIZE)];
  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * 2;
      const dy = (h(x, y + 1) - h(x, y - 1)) * 2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * TEX_SIZE + x) * 4;
      nimg.data[i] = (0.5 - dx / len / 2) * 255;
      nimg.data[i + 1] = (0.5 - dy / len / 2) * 255;
      nimg.data[i + 2] = (0.5 + 0.5 / len) * 255;
      nimg.data[i + 3] = 255;
    }
  }
  ng.putImageData(nimg, 0, 0);
  grain = { roughness: texture(c), normal: texture(nc) };
  return grain;
}

// A soft studio: dark floor, bright top, two softboxes. Equirect, so three
// converts it to a prefiltered map the first time a material uses it.
let studio = null;
function studioEnv() {
  if (studio) return studio;
  const [c, g] = canvas(256);
  c.height = 128;
  const sky = g.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, "#d8dde6");
  sky.addColorStop(0.5, "#5a6070");
  sky.addColorStop(1, "#14161b");
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "#ffffff";
  g.fillRect(40, 18, 46, 26);
  g.fillRect(170, 24, 36, 20);
  studio = new THREE.CanvasTexture(c);
  studio.mapping = THREE.EquirectangularReflectionMapping;
  studio.colorSpace = THREE.SRGBColorSpace;
  return studio;
}

// Skin patterns: greyscale multipliers (white = the skin's tint unchanged).
const patternCache = new Map();
const PATTERNS = {
  solid: null,
  worn(g, r) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "60,60,60"},${0.08 + r() * 0.25})`;
      g.fillRect(r() * TEX_SIZE, r() * TEX_SIZE, 1 + r() * 6, 1 + r() * 2);
    }
  },
  camo(g, r) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    for (const shade of ["#b8b8b8", "#7a7a7a", "#4a4a4a"]) {
      g.fillStyle = shade;
      for (let i = 0; i < 14; i++) {
        g.beginPath();
        g.ellipse(r() * TEX_SIZE, r() * TEX_SIZE, 10 + r() * 30, 6 + r() * 18, r() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    }
  },
  stripe(g) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    g.strokeStyle = "#090909";
    g.lineWidth = 20;
    for (let x = -TEX_SIZE; x < TEX_SIZE * 2; x += 40) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + TEX_SIZE, TEX_SIZE);
      g.stroke();
    }
  },
  hex(g) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    g.strokeStyle = "#555";
    g.lineWidth = 2;
    const s = 16, w = s * Math.sqrt(3);
    for (let row = -1; row < TEX_SIZE / (s * 1.5) + 1; row++) {
      for (let col = -1; col < TEX_SIZE / w + 1; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * s * 1.5;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k * Math.PI) / 3;
          g.lineTo(cx + s * Math.cos(a), cy + s * Math.sin(a));
        }
        g.closePath();
        g.stroke();
      }
    }
  },
  wood(g, r) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    for (let y = 0; y < TEX_SIZE; y += 2) {
      const wave = Math.sin(y * 0.09 + r() * 0.4) * 0.5 + 0.5;
      g.fillStyle = `rgba(70,45,25,${0.24 + wave * 0.42})`;
      g.fillRect(0, y, TEX_SIZE, 1 + (r() < 0.2 ? 1 : 0));
    }
  },
  engraved(g) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    g.strokeStyle = "#6a6a6a";
    g.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        g.beginPath();
        g.arc(i * 32 + 16, j * 32 + 16, 11, 0.3, Math.PI * 1.6);
        g.stroke();
      }
    }
  },
};

export const SKIN_PATTERNS = Object.keys(PATTERNS);

function patternTexture(name) {
  if (!PATTERNS[name]) return null;
  if (patternCache.has(name)) return patternCache.get(name);
  const [c, g] = canvas();
  PATTERNS[name](g, rng(name.length * 97));
  const t = texture(c, { color: true });
  patternCache.set(name, t);
  return t;
}

// Box projection: each vertex takes the two position axes across its normal's
// dominant axis as UV. Works for these hard-edged low-poly meshes, whose faces
// do not share vertices across sharp corners.
function boxUVs(geometry) {
  const pos = geometry.attributes.position;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const nrm = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) [u, v] = [pos.getZ(i), pos.getY(i)];
    else if (ay >= az) [u, v] = [pos.getX(i), pos.getZ(i)];
    else [u, v] = [pos.getX(i), pos.getY(i)];
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

// What a flat source colour most likely is: dark neutral = steel, warm brown
// = wood, anything else = polymer/painted furniture.
function surfaceOf(color) {
  const hsl = color.getHSL({});
  if (hsl.h > 0.03 && hsl.h < 0.14 && hsl.s > 0.25 && hsl.l > 0.12 && hsl.l < 0.6) return "wood";
  if (hsl.s < 0.2 && hsl.l < 0.35) return "metal";
  return "polymer";
}
const SURFACE = {
  metal: { metalness: 0.85, roughness: 0.36, normalScale: 0.35 },
  polymer: { metalness: 0.05, roughness: 0.62, normalScale: 0.2 },
  wood: { metalness: 0.0, roughness: 0.7, normalScale: 0.3 },
  grip: { metalness: 0.04, roughness: 0.78, normalScale: 0.2 },
  accent: { metalness: 0.7, roughness: 0.25, normalScale: 0.25 },
  trim: { metalness: 0.82, roughness: 0.3, normalScale: 0.3 },
};

// Each part's default finish, keyed by its geometry. Object3D.clone() shares
// geometry but JSON-copies userData (which would turn a Color into a number),
// so this survives the clones the viewmodel and thumbnails make.
const baseOf = new WeakMap();
// Which mesh a material belongs to once applySkin has made it private, so a
// clone never mutates the material it shares with the cached model.
const ownerOf = new WeakMap();

// Replaces every mesh's flat material with a PBR one. The model is already
// normalised (length 1), so the UVs come out at the same scale on every gun.
export function applyPbr(root) {
  const maps = grainMaps();
  root.updateMatrixWorld(true);
  root.traverse((child) => {
    if (!child.isMesh) return;
    const geometry = child.geometry;
    const source = child.material;
    // Keep authored UVs only where a texture depends on them; everything else
    // is re-projected so grain and patterns have one texel density.
    if (!geometry.attributes.uv || !source.map) boxUVs(geometry);
    // Scale UVs by the mesh's own world scale so the grain is the same size on every part.
    const s = child.getWorldScale(new THREE.Vector3());
    const repeat = UV_SCALE * Math.max(s.x, s.y, s.z);
    const base = (source.color ?? new THREE.Color(0x777777)).clone();
    const skinSlot = source.name.match(/skin_(metal|polymer|wood|grip|accent|trim)_([a-z]+)/);
    const kind = skinSlot?.[1] ?? surfaceOf(base);
    const spec = SURFACE[kind];
    const map = skinSlot ? patternTexture(skinSlot[2])?.clone() ?? null : source.map ?? null;
    const roughnessMap = maps.roughness.clone();
    const normalMap = maps.normal.clone();
    for (const t of [roughnessMap, normalMap]) t.repeat.set(repeat, repeat);
    child.material = new THREE.MeshStandardMaterial({
      name: skinSlot ? source.name : kind,
      color: base,
      emissive: source.emissive ?? 0x000000,
      emissiveIntensity: source.emissiveIntensity ?? 1,
      map,
      metalness: skinSlot ? source.metalness : spec.metalness,
      roughness: skinSlot ? source.roughness : spec.roughness,
      roughnessMap,
      normalMap,
      normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
      envMap: studioEnv(),
      envMapIntensity: 0.9,
      // T17: the CC0 sources are not closed solids (the revolver has 126 open
      // edges before any split). Single-sided, a moving reload part reveals
      // the void behind it and the gun reads as broken; double-sided shows the
      // inner wall instead. The split seams themselves are capped in v3.
      side: THREE.DoubleSide,
    });
    baseOf.set(geometry, { color: base, kind, repeat, map: source.map ?? null });
    if (source.map) source.map = null; // the texture lives on in the new material
    source.dispose?.();
  });
  return root;
}

// Applies a skin from weapons.js (`skin.material`) to a PBR'd model (or any
// clone of one), or puts the weapon's own finish back with `null`. The first
// call on a clone gives each of its meshes a private material, so the cached
// model and other clones keep their own finish.
export function applySkin(root, skin) {
  root.traverse((child) => {
    const base = child.isMesh && baseOf.get(child.geometry);
    if (!base) return;
    if (ownerOf.get(child.material) !== child) {
      child.material = child.material.clone();
      ownerOf.set(child.material, child);
    } else if (child.material.map && child.material.map !== base.map) {
      child.material.map.dispose(); // this mesh's pattern clone from its previous skin
    }
    const m = child.material;
    if (!skin) {
      const spec = SURFACE[base.kind];
      m.color.copy(base.color);
      m.map = base.map;
      m.metalness = spec.metalness;
      m.roughness = spec.roughness;
    } else {
      const mat = skin.material;
      // Keep the part's own light/dark so receiver, grip and barrel stay readable.
      const lum = base.color.getHSL({}).l;
      m.color.set(mat.albedoTint).multiplyScalar(0.55 + lum);
      const pattern = patternTexture(mat.pattern);
      m.map = pattern ? pattern.clone() : null;
      if (m.map) m.map.repeat.set(base.repeat / 3, base.repeat / 3);
      m.metalness = mat.metalness;
      m.roughness = mat.roughness;
    }
    m.needsUpdate = true;
    child.userData.skinId = skin?.id ?? null;
  });
}
