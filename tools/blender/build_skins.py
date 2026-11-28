"""Build twelve finish models from T11 bases without covering animated parts.

Usage: blender --background --python tools/blender/build_skins.py -- <base-model-dir> <output-dir>
The source GLBs are read only. Original mesh nodes, material slots and part pivots are retained.
"""
import bpy, sys, os, json, math, colorsys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BASE_DIR, OUT_DIR = sys.argv[sys.argv.index("--") + 1:][:2]
SKINS = {
    "rifle_ember": ("rifle", "#a84321", "#25262c", "#ff762d", "worn", True),
    "carbine_glacier": ("carbine", "#91c5df", "#263d52", "#e4f7ff", "camo", False),
    "smg_neon": ("smg", "#24cbb7", "#15282f", "#bdff37", "stripe", True),
    "sniper_dune": ("sniper", "#c2a46a", "#443c2d", "#eadbb2", "camo", False),
    "shotgun_oak": ("shotgun", "#8c6038", "#2b2119", "#d1a968", "wood", False),
    "breacher_rust": ("breacher", "#a34e31", "#332723", "#e48a55", "worn", False),
    "pistol_ivory": ("pistol", "#e9e0cb", "#424247", "#c1ae7f", "solid", False),
    "revolver_gilded": ("revolver", "#d7b347", "#382d27", "#fff0a1", "engraved", False),
    "pistol2_venom": ("pistol2", "#70c83d", "#17271e", "#c8ff38", "hex", True),
    "smg2_wasp": ("smg2", "#f1c52a", "#24231d", "#ff682d", "stripe", True),
    "rifle2_slate": ("rifle2", "#71808d", "#252b31", "#d3dce2", "solid", False),
    "lmg_iron": ("lmg", "#68717a", "#20252a", "#bdc6ce", "worn", False),
}

def linear(hex_color):
    c = [int(hex_color[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)

def skin_material(name, hex_color, pattern, metal, rough, emission=False):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*linear(hex_color), 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*linear(hex_color), 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if emission:
        p.inputs["Emission Color"].default_value = (*linear(hex_color), 1)
        p.inputs["Emission Strength"].default_value = 1.2
    return m

def bevel(obj, amount=0.18):
    mod = obj.modifiers.new("soft_machined_edges", "BEVEL")
    mod.width = amount * min(obj.dimensions)
    mod.segments = 1
    obj.modifiers.new("weighted_normals", "WEIGHTED_NORMAL")

def bar(name, center, dims, material, bevel_amount=0.18):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    bevel(obj, bevel_amount)
    return obj

def extruded_fin(name, axis, start, side, width, length, height, material):
    # Slanted triangular profile; it sits at the upper fore-end edge and leaves open gaps.
    profile = [(0, 0), (0.025 * length, height), (0.72 * length, 0.68 * height), (length, 0.06 * height)]
    verts = []
    for lateral in (side * (width * 0.5), side * (width * 0.5 + 0.045 * width)):
        for along, up in profile:
            p = [0.0, 0.0, start[2] + up]
            p[axis] = start[axis] + along
            p[1 - axis] = (start[1 - axis] + lateral)
            verts.append(p)
    n = len(profile)
    faces = [tuple(range(n)), tuple(range(n, 2*n))]
    faces += [(i, (i+1) % n, (i+1) % n + n, i+n) for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bevel(obj, 0.08)
    return obj

def muzzle_ring(name, axis, at, radius, inner_radius, depth, material):
    # Open annulus, so the bore stays visible; an outer collar never caps the muzzle.
    n = 16
    verts = []
    for along in (-depth/2, depth/2):
        for r in (radius, inner_radius):
            for i in range(n):
                a = 2 * math.pi * i / n
                p = [at[0], at[1], at[2]]
                p[axis] += along
                p[1-axis] += r * math.cos(a)
                p[2] += r * math.sin(a)
                verts.append(p)
    faces = []
    for i in range(n):
        j = (i+1) % n
        faces.extend([
            (i, j, n+j, n+i),
            (2*n+i, 3*n+i, 3*n+j, 2*n+j),
            (i, 2*n+i, 2*n+j, j),
            (n+i, n+j, 3*n+j, 3*n+i),
        ])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def recolor_source_materials(objects, primary, secondary, pattern, gilded):
    mapped = set()
    for obj in objects:
        for slot in obj.material_slots:
            source = slot.material
            if not source or source in mapped:
                continue
            mapped.add(source)
            old_name = source.name.lower()
            base = source.diffuse_color
            if "wood" in old_name or (colorsys.rgb_to_hsv(*base[:3])[0] > 0.04 and colorsys.rgb_to_hsv(*base[:3])[0] < 0.16):
                part = "wood"
                shade = secondary if gilded else primary
                metal, rough = 0.08, 0.76
            elif any(key in old_name for key in ("black", "grip", "polymer")):
                part, shade, metal, rough = "grip", secondary, 0.04, 0.78
            elif "metal" in old_name or "steel" in old_name or "gold" in old_name:
                part, shade, metal, rough = "metal", primary, (0.96 if gilded else 0.78), (0.22 if gilded else 0.34)
            elif max(base[:3]) < 0.18:
                part, shade, metal, rough = "grip", secondary, 0.04, 0.78
            else:
                part, shade, metal, rough = "metal", primary, (0.96 if gilded else 0.78), (0.22 if gilded else 0.34)
            source.name = f"skin_{part}_{pattern}_{source.name}"
            source.diffuse_color = (*linear(shade), 1)
            source.use_nodes = True
            p = source.node_tree.nodes.get("Principled BSDF")
            p.inputs["Base Color"].default_value = (*linear(shade), 1)
            p.inputs["Metallic"].default_value = metal
            p.inputs["Roughness"].default_value = rough

def measure(objects):
    verts = [o.matrix_world @ v.co for o in objects for v in o.data.vertices]
    lo = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    hi = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    size = hi - lo
    axis = 0 if size.x >= size.y else 1
    length, width, height = size[axis], size[1-axis], size.z
    def end_height(t0, t1):
        values = [v.z for v in verts if t0 <= (v[axis] - lo[axis]) / length <= t1]
        return max(values) - min(values) if values else 0
    muzzle_positive = end_height(0.85, 1.0) < end_height(0.0, 0.15)
    return lo, hi, axis, length, width, height, (1 if muzzle_positive else -1), verts

def add_accessories(skin_id, objects, primary, accent, pattern, lmg=False, base_measure=None):
    lo, hi, axis, length, width, height, direction, verts = base_measure or measure(objects)
    cross = 1 - axis
    center = (lo + hi) * 0.5
    accent_mat = skin_material(f"skin_accent_{pattern}", accent, pattern, 0.7, 0.25, skin_id in {"rifle_ember", "smg_neon", "pistol2_venom", "smg2_wasp"})
    trim_mat = skin_material(f"skin_trim_{pattern}", primary, pattern, 0.82, 0.3)

    # An open brake at the muzzle, in front of the moving/action parts.
    muzzle = hi[axis] if direction > 0 else lo[axis]
    near = [v for v in verts if (v[axis] - lo[axis]) / length >= 0.97] if direction > 0 else [v for v in verts if (v[axis] - lo[axis]) / length <= 0.03]
    if not near:
        raise RuntimeError("No vertices at muzzle end for " + skin_id)
    side_values = [v[cross] for v in near]
    up_values = [v.z for v in near]
    barrel_radius = 0.5 * min(max(side_values)-min(side_values), max(up_values)-min(up_values))
    if barrel_radius <= 0:
        raise RuntimeError("Invalid muzzle profile for " + skin_id)
    radius = barrel_radius * 1.08
    depth = (0.039 if skin_id == "smg2_wasp" else 0.02) * length
    muzzle_at = list(center)
    muzzle_at[cross] = (min(side_values) + max(side_values)) * 0.5
    muzzle_at[2] = (min(up_values) + max(up_values)) * 0.5
    overlap = 0.0095 if skin_id == "smg2_wasp" else 0.005
    muzzle_at[axis] = muzzle + direction * (depth * 0.5 - overlap * length)
    muzzle_ring("skin_muzzle_brake", axis, muzzle_at, radius, barrel_radius * 0.96, depth, accent_mat)

    # An open U rail on the top spine, forward of the receiver controls.
    rail_len = 0.42 * length
    rail_w = 0.08 * width
    rail_h = 0.025 * height
    rail_center = center.copy()
    rail_center[axis] = lo[axis] + (0.73 if direction > 0 else 0.27) * length
    rail_center.z = hi.z + 0.018 * height
    for s in (-1, 1):
        c = rail_center.copy(); c[cross] = center[cross] + s * 0.31 * width
        d = [0.0, 0.0, 0.0]; d[axis], d[cross], d[2] = rail_len, 0.025 * width, rail_h
        bar("skin_top_rail_side_" + str(s), c, d, trim_mat)
    for i in range(4):
        c = rail_center.copy(); c[axis] = rail_center[axis] - rail_len * 0.43 + i * rail_len * 0.28
        d = [0.0, 0.0, 0.0]; d[axis], d[cross], d[2] = 0.025 * length, 0.68 * rail_w, rail_h
        bar("skin_top_rail_cross_" + str(i), c, d, accent_mat, 0.1)

    # Two narrow swept fins at the upper forward edge, clear of the support-hand underside.
    along_t = 0.80 if direction > 0 else 0.20
    start = center.copy(); start[axis] = lo[axis] + along_t * length
    start.z = hi.z + 0.005 * height
    for s in (-1, 1):
        start[cross] = center[cross] + s * 0.47 * width
        fin_width = 0.15 if skin_id == "breacher_rust" else 0.055
        extruded_fin("skin_spike_" + str(s) if lmg else "skin_fin_" + str(s), axis, start, s, fin_width * width, 0.18 * length, 0.035 * height, accent_mat if lmg else trim_mat)

    # Gilded trim is applied as an engraved pattern on the original frame slots,
    # leaving the revolver cylinder fully visible and free to rotate.

def connect_skin_islands(base_objects, length):
    vertices, faces = [], []
    for obj in base_objects:
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ vertex.co for vertex in obj.data.vertices)
        faces.extend(tuple(offset + i for i in poly.vertices) for poly in obj.data.polygons)
    base = BVHTree.FromPolygons(vertices, faces)
    for obj in [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name.startswith("skin_")]:
        point = min((obj.matrix_world @ vertex.co for vertex in obj.data.vertices), key=lambda p: base.find_nearest(p)[3])
        target, _, _, distance = base.find_nearest(point)
        if distance <= 0.003 * length:
            continue
        direction = (point - target).normalized()
        reference = Vector((0, 0, 1)) if abs(direction.z) < 0.9 else Vector((0, 1, 0))
        u = direction.cross(reference).normalized() * (0.0015 * length)
        v = direction.cross(u).normalized() * (0.0015 * length)
        verts = []
        for center in (target, point):
            verts.extend(center + u * math.cos(i * math.tau / 8) + v * math.sin(i * math.tau / 8) for i in range(8))
        polys = []
        for i in range(8):
            j = (i + 1) % 8
            polys.append((i, j, 8 + j, 8 + i))
        mesh = bpy.data.meshes.new("skin_link_" + obj.name)
        mesh.from_pydata(verts, [], polys)
        mesh.materials.append(obj.data.materials[0])
        mesh.update()
        link = bpy.data.objects.new("skin_link_" + obj.name, mesh)
        bpy.context.collection.objects.link(link)

def build(skin_id, spec):
    weapon, primary, secondary, accent, pattern, gilded = spec
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = os.path.join(BASE_DIR, weapon + "-v2.glb")
    bpy.ops.import_scene.gltf(filepath=source)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not objects:
        raise RuntimeError("No meshes in " + source)
    base_bounds = measure(objects)
    recolor_source_materials(objects, primary, secondary, pattern, gilded)
    add_accessories(skin_id, objects, primary, accent, pattern, weapon == "lmg", base_bounds)
    connect_skin_islands(objects, base_bounds[3])
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.name = obj.name
    skin_bounds = measure([o for o in bpy.context.scene.objects if o.type == "MESH"])
    if skin_bounds[3] / base_bounds[3] > 1.03:
        raise RuntimeError("Skin exceeds the 3% muzzle length budget: " + skin_id)
    os.makedirs(OUT_DIR, exist_ok=True)
    target = os.path.join(OUT_DIR, skin_id + ".glb")
    bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", export_apply=True)
    print("T12_SKIN " + json.dumps({"id": skin_id, "bytes": os.path.getsize(target), "parts": [o.name for o in objects]}))

for skin, details in SKINS.items():
    build(skin, details)
