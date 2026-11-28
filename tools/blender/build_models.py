# Blender (5.3) headless pipeline for T3 weapon models.
#   blender --background --python tools/blender/build_models.py -- <src_dir> <out_dir>
# For every source .glb (CC0 Quaternius models from poly.pizza, see vendor/CREDITS.md):
#   - measures which horizontal axis the barrel runs along and which end is the muzzle
#     (the muzzle end is the thinner one), and prints the `modelYaw` weapons.js needs;
#   - re-exports it to <out_dir>/<weapon id>.glb.
# `lmg` is kitbashed from the Quaternius "Rifle": a belt box under the receiver, a
# heavier barrel shroud and a folded bipod, so the new LMG class reads as its own gun.
import bpy, sys, os, json, math
from mathutils import Vector

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
# weapon id -> source file (downloaded names)
SOURCES = {
    "revolver": "revolver.glb", "breacher": "breacher.glb", "pistol2": "pistol2.glb",
    "smg2": "smg2.glb", "rifle2": "sn2.glb", "lmg": "rifle2.glb",
}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]

def world_verts():
    for o in meshes():
        m = o.matrix_world
        for v in o.data.vertices:
            yield m @ v.co

def measure():
    vs = list(world_verts())
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    size = hi - lo
    axis = 0 if size.x >= size.y else 1  # Blender X/Y are glTF X/-Z (Z is up)
    length = size[axis]
    def height_near(t0, t1):
        sel = [v.z for v in vs if t0 <= (v[axis] - lo[axis]) / length <= t1]
        return (max(sel) - min(sel)) if sel else 0
    low_end_h, high_end_h = height_near(0, 0.15), height_near(0.85, 1)
    muzzle_positive = high_end_h < low_end_h
    # glTF axes: Blender X = glTF X, Blender Y = glTF -Z. Yaw turns the muzzle to glTF -Z.
    if axis == 0:
        yaw = 90 if muzzle_positive else -90
    else:
        yaw = 0 if muzzle_positive else 180  # Blender +Y is glTF -Z
    return {"lo": list(lo), "hi": list(hi), "axis": "x" if axis == 0 else "y", "muzzlePositive": muzzle_positive, "modelYaw": yaw}

def material(name, rgb, metal, rough):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    return mat

def add_box(name, center, dims, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    o = bpy.context.active_object
    o.name = name
    o.scale = dims
    o.data.materials.append(mat)
    return o

def add_cyl(name, center, radius, depth, rot, mat, verts=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=center, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o

def kitbash_lmg(info):
    lo, hi = Vector(info["lo"]), Vector(info["hi"])
    a = 0 if info["axis"] == "x" else 1
    L = hi[a] - lo[a]
    H = hi.z - lo.z
    sign = 1 if info["muzzlePositive"] else -1
    def along(t):  # t=0 stock end, 1 muzzle end
        return lo[a] + (t if sign > 0 else 1 - t) * L
    mid_side = (lo[1 - a] + hi[1 - a]) / 2
    def at(t, z, side=0.0):
        v = [0, 0, z]
        v[a] = along(t)
        v[1 - a] = mid_side + side
        return Vector(v)
    dark = material("anvil_steel", (0.08, 0.085, 0.09), 0.85, 0.42)
    olive = material("anvil_box", (0.22, 0.24, 0.17), 0.1, 0.7)
    dims = [0, 0, 0]
    # belt box under the receiver, offset to the left like a real side-fed LMG
    d = [0.0, 0.0, 0.0]; d[a] = 0.17 * L; d[1 - a] = 0.11 * L; d[2] = 0.36 * H
    add_box("belt_box", at(0.46, lo.z + 0.12 * H, -0.03 * L), d, olive)
    # heavier barrel shroud over the front third
    rot = (0, math.pi / 2, 0) if a == 0 else (math.pi / 2, 0, 0)
    add_cyl("shroud", at(0.78, lo.z + 0.68 * H), 0.075 * H, 0.32 * L, rot, dark, 16)
    # folded bipod legs under the muzzle
    for side in (-1, 1):
        add_cyl(f"bipod_{side}", at(0.86, lo.z + 0.55 * H, side * 0.025 * L), 0.018 * H, 0.22 * L, rot, dark, 8)
    # bracket tying the folded legs to the shroud
    d = [0.0, 0.0, 0.0]; d[a] = 0.04 * L; d[1 - a] = 0.07 * L; d[2] = 0.14 * H
    add_box("bipod_mount", at(0.95, lo.z + 0.6 * H), d, dark)

def run():
    os.makedirs(out, exist_ok=True)
    report = {}
    for wid, fname in SOURCES.items():
        reset()
        bpy.ops.import_scene.gltf(filepath=os.path.join(src, fname))
        info = measure()
        if wid == "lmg":
            kitbash_lmg(info)
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, wid + ".glb"), export_format="GLB", export_apply=True)
        report[wid] = {"modelYaw": info["modelYaw"], "axis": info["axis"], "muzzlePositive": info["muzzlePositive"]}
    print("T3_REPORT " + json.dumps(report))
    # Calibration: the same measurement on the models already in vendor/models,
    # whose modelYaw in weapons.js is known to be right.
    vendor = os.path.join(os.path.dirname(__file__), "..", "..", "vendor", "models")
    calib = {}
    for f in sorted(os.listdir(vendor)):
        if f.endswith(".glb") and f != "casing.glb":
            reset()
            bpy.ops.import_scene.gltf(filepath=os.path.join(vendor, f))
            calib[f[:-4]] = measure()["modelYaw"]
    print("T3_CALIB " + json.dumps(calib))

run()
