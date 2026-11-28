"""Build the twelve AimonSite finish models with Blender 5.3.

Usage: blender --background --python tools/blender/build_skins.py -- <base-model-dir> <output-dir>
Base files are read only; each output retains the source object's transforms and named reload parts.
"""
import bpy, sys, os, json, math
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:]
BASE_DIR, OUT_DIR = ARGS[:2]
SKINS = {
    "rifle_ember": ("rifle", "#a9341b", "#20252d", "#ff6a1b", True),
    "carbine_glacier": ("carbine", "#91cde5", "#263b50", "#d9f6ff", False),
    "smg_neon": ("smg", "#20d6bd", "#172b32", "#a8ff38", True),
    "sniper_dune": ("sniper", "#c4a66b", "#44402f", "#e5d9b2", False),
    "shotgun_oak": ("shotgun", "#8a5a32", "#29221c", "#d8ba7a", False),
    "breacher_rust": ("breacher", "#ad5031", "#302723", "#df9b52", False),
    "pistol_ivory": ("pistol", "#e9e1cc", "#3f4246", "#b6a579", False),
    "revolver_gilded": ("revolver", "#d8b341", "#282626", "#fff0a3", False),
    "pistol2_venom": ("pistol2", "#73c933", "#17271d", "#c2ff35", True),
    "smg2_wasp": ("smg2", "#f4c72e", "#25231c", "#ff6428", True),
    "rifle2_slate": ("rifle2", "#697887", "#242a30", "#bac8d3", False),
    "lmg_iron": ("lmg", "#59616a", "#202328", "#b4bdc5", False),
}

def color(value):
    value = value.lstrip("#")
    srgb = [int(value[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92 for c in srgb)

def mat(name, hex_color, metal, rough, emissive=False):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color(hex_color), 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color(hex_color), 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if emissive:
        p.inputs["Emission Color"].default_value = (*color(hex_color), 1)
        p.inputs["Emission Strength"].default_value = 1.4
    return m

def box(name, loc, dims, material, bevel=0.08):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    if bevel:
        mod = o.modifiers.new("machined_edges", "BEVEL")
        mod.width = bevel * min(dims)
        mod.segments = 1
        o.modifiers.new("weighted_normals", "WEIGHTED_NORMAL")
    return o

def build(skin_id, spec):
    weapon, primary, secondary, accent, emissive = spec
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = os.path.join(BASE_DIR, weapon + "-v2.glb")
    bpy.ops.import_scene.gltf(filepath=source)
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not objs:
        raise RuntimeError("No weapon meshes in " + source)
    bpy.context.view_layer.update()
    coords = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    lo = Vector((min(v.x for v in coords), min(v.y for v in coords), min(v.z for v in coords)))
    hi = Vector((max(v.x for v in coords), max(v.y for v in coords), max(v.z for v in coords)))
    size = hi - lo
    axis = 0 if size.x >= size.y else 1
    L, W, H = size[axis], size[1-axis], size.z
    mid = (lo + hi) / 2
    primary_mat = mat(skin_id + "_primary", primary, 0.72, 0.3)
    secondary_mat = mat(skin_id + "_secondary", secondary, 0.18, 0.58)
    accent_mat = mat(skin_id + "_accent", accent, 0.65, 0.24, emissive)
    gold = skin_id == "revolver_gilded"
    if gold:
        primary_mat.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.95
        accent_mat.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 1.0

    # Retain each reload part object/name and local transform while applying the finish.
    for obj in objs:
        obj.data.materials.clear()
        dark_part = any(part in obj.name.lower() for part in ("mag", "grip", "stock", "box", "cover", "cylinder"))
        obj.data.materials.append(secondary_mat if dark_part else primary_mat)

    center = list(mid)
    # Receiver shroud, two side armor panels and a raised optic/rail change the outline
    # while staying inside the source's +/-10% overall bounds.
    dims = [0.0, 0.0, 0.0]
    dims[axis], dims[1-axis], dims[2] = 0.3 * L, min(0.24 * W, 0.07 * L), min(0.2 * H, 0.06 * L)
    loc = center.copy(); loc[axis] = lo[axis] + 0.55 * L; loc[2] = lo.z + 0.56 * H
    shroud = box("skin_shroud", loc, dims, secondary_mat)
    side_dims = dims.copy(); side_dims[axis] = 0.44 * L; side_dims[1-axis] = 0.1 * W; side_dims[2] = 0.4 * H
    for s in (-1, 1):
        loc = center.copy(); loc[axis] = lo[axis] + 0.57 * L; loc[1-axis] = mid[1-axis] + s * (0.5 * W)
        loc[2] = lo.z + 0.55 * H
        box("skin_grip_panel_" + str(s), loc, side_dims, primary_mat)
    rail_dims = [0.0, 0.0, 0.0]
    rail_dims[axis], rail_dims[1-axis], rail_dims[2] = 0.38 * L, min(0.12 * W, 0.035 * L), min(0.18 * H, 0.08 * L)
    loc = center.copy(); loc[axis] = lo[axis] + 0.54 * L; loc[2] = hi.z + 0.1 * H - rail_dims[2] * 0.5
    box("skin_optic_rail", loc, rail_dims, accent_mat, 0.04)
    if gold:
        trim = [0.0, 0.0, 0.0]; trim[axis], trim[1-axis], trim[2] = 0.34 * L, min(0.03 * W, 0.012 * L), min(0.03 * H, 0.012 * L)
        loc = center.copy(); loc[axis] = lo[axis] + 0.52 * L; loc[2] = hi.z - 0.09 * H
        for s in (-1, 1):
            loc[1-axis] = mid[1-axis] + s * 0.19 * W
            box("engraved_gold_trim_" + str(s), loc, trim, accent_mat, 0.02)

    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_DIR, skin_id + ".glb"), export_format="GLB", export_apply=True)
    out_size = os.path.getsize(os.path.join(OUT_DIR, skin_id + ".glb"))
    print("T12_SKIN " + json.dumps({"id": skin_id, "bytes": out_size, "parts": [o.name for o in objs]}))

for sid, data in SKINS.items():
    build(sid, data)
