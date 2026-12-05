"""Build twelve v4 themed weapon-skin models from T17 v3 bases (R4 / T25).

Usage: blender --background --python tools/blender/build_skins.py -- <base-model-dir> <output-dir>
The source GLBs are read only. Original mesh nodes, material slots and part pivots are retained.
"""
import bpy, sys, os, json, math, colorsys, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

BASE_DIR, OUT_DIR = sys.argv[sys.argv.index("--") + 1:][:2]

# (weapon, primary, secondary, accent, pattern, gilded, emissive_hex, emissive_strength)
SKINS = {
    "rifle_ember": ("rifle", "#b84a22", "#1c1e24", "#ff6a1a", "worn", False, "#ff6a1a", 2.2),
    "carbine_glacier": ("carbine", "#9dd2eb", "#1e334a", "#4ef2ff", "camo", False, "#4ef2ff", 1.6),
    "smg_neon": ("smg", "#1ea896", "#112c33", "#b6ff2e", "stripe", False, "#b6ff2e", 2.4),
    "sniper_dune": ("sniper", "#c7aa72", "#4a3b28", "#dfd0a8", "camo", False, None, 0.0),
    "shotgun_oak": ("shotgun", "#b87a3d", "#422712", "#d4a63a", "wood", False, None, 0.0),
    "breacher_rust": ("breacher", "#9e4829", "#2c2421", "#e06e2b", "worn", False, None, 0.0),
    "pistol_ivory": ("pistol", "#efe8d8", "#2c2d33", "#d4b254", "solid", False, "#ffd866", 2.0),
    "revolver_gilded": ("revolver", "#dfb948", "#1a171a", "#fff0a1", "engraved", True, "#ffe175", 1.5),
    "pistol2_venom": ("pistol2", "#2d6e32", "#132419", "#9eff2b", "hex", False, "#9eff2b", 2.3),
    "smg2_wasp": ("smg2", "#f0c419", "#1b1c1f", "#ff7828", "stripe", False, None, 0.0),
    "rifle2_slate": ("rifle2", "#54626f", "#232a32", "#dce5ec", "solid", False, "#5ec8ff", 2.4),
    "lmg_iron": ("lmg", "#525962", "#22262c", "#ff5e14", "worn", False, "#ff5e14", 2.5),
}


def linear(hex_color):
    c = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def skin_material(name, hex_color, pattern, metal, rough, emission_hex=None, emission_strength=1.5):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*linear(hex_color), 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*linear(hex_color), 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if emission_hex:
        p.inputs["Emission Color"].default_value = (*linear(emission_hex), 1)
        p.inputs["Emission Strength"].default_value = emission_strength
    return m


def bevel(obj, amount=0.14):
    if min(obj.dimensions) <= 1e-6:
        return
    mod = obj.modifiers.new("soft_machined_edges", "BEVEL")
    mod.width = amount * min(obj.dimensions)
    mod.segments = 1
    obj.modifiers.new("weighted_normals", "WEIGHTED_NORMAL")


def make_mesh_obj(name, verts, faces, material, bevel_amount=0.1):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel_amount > 0:
        bevel(obj, bevel_amount)
    return obj


def bar(name, center, dims, material, bevel_amount=0.16, rot_euler=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = [max(1e-5, abs(d)) for d in dims]
    obj.rotation_euler = rot_euler
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(material)
    if bevel_amount > 0:
        bevel(obj, bevel_amount)
    return obj


def extruded_profile(name, axis, cross, origin, profile_2d, lateral_span, material, bevel_amount=0.08):
    """Extrude a 2D (along_axis, up_z) polygon symmetrically across `lateral_span`."""
    verts = []
    for lat in (-lateral_span * 0.5, lateral_span * 0.5):
        for along, up in profile_2d:
            p = [0.0, 0.0, origin[2] + up]
            p[axis] = origin[axis] + along
            p[cross] = origin[cross] + lat
            verts.append(p)
    n = len(profile_2d)
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return make_mesh_obj(name, verts, faces, material, bevel_amount)


def extruded_fin(name, axis, start, side, width, length, height, material, direction=1):
    profile = [(0, 0), (0.04 * length * direction, height), (0.72 * length * direction, 0.72 * height), (length * direction, 0.08 * height)]
    verts = []
    for lateral in (side * (width * 0.5), side * (width * 0.5 + 0.05 * width)):
        for along, up in profile:
            p = [0.0, 0.0, start[2] + up]
            p[axis] = start[axis] + along
            p[1 - axis] = start[1 - axis] + lateral
            verts.append(p)
    n = len(profile)
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return make_mesh_obj(name, verts, faces, material, 0.08)


def muzzle_ring(name, axis, at, radius, inner_radius, depth, material, segments=16, slots=0, prong_len=0.0):
    """Open annulus (plus optional crown prongs/slots) so the bore stays visible."""
    n = segments
    verts = []
    for along in (-depth * 0.5, depth * 0.5):
        for r in (radius, inner_radius):
            for i in range(n):
                a = 2 * math.pi * i / n
                p = [at[0], at[1], at[2]]
                p[axis] += along
                p[1 - axis] += r * math.cos(a)
                p[2] += r * math.sin(a)
                verts.append(p)
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.extend([
            (i, j, n + j, n + i),
            (2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j),
            (i, 2 * n + i, 2 * n + j, j),
            (n + i, n + j, 3 * n + j, 3 * n + i),
        ])
    obj = make_mesh_obj(name, verts, faces, material, 0.0)
    if slots > 0 and prong_len != 0.0:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        for s in range(slots):
            a = 2 * math.pi * (s + 0.5) / slots
            p_base = Vector(at)
            p_base[axis] += (depth * 0.45 if prong_len > 0 else -depth * 0.45)
            p_base[1 - axis] += radius * 0.94 * math.cos(a)
            p_base[2] += radius * 0.94 * math.sin(a)
            mat = Matrix.Translation(p_base)
            bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
            # Scale last 8 verts as a small crown prong
            prong_verts = bm.verts[-8:]
            for v in prong_verts:
                d = v.co - p_base
                d[axis] *= abs(prong_len)
                d[1 - axis] *= radius * 0.22
                d[2] *= radius * 0.22
                v.co = p_base + d
                v.co[axis] += prong_len * 0.5
        bm.to_mesh(obj.data)
        bm.free()
    return obj


def join_objects(name, objs):
    if not objs:
        return None
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    return joined


def recolor_source_materials(objects, primary, secondary, accent, pattern, gilded, skin_id):
    mapped = set()
    for obj in objects:
        for slot in obj.material_slots:
            source = slot.material
            if not source or source in mapped:
                continue
            mapped.add(source)
            old_name = source.name.lower()
            base = source.diffuse_color
            finish = pattern
            if skin_id == "smg2_wasp" and "mag_mesh" in old_name and "darkgrey" in old_name:
                part, shade, metal, rough = "polymer", primary, 0.14, 0.44
            elif skin_id == "smg2_wasp" and "mag_mesh" in old_name:
                part, shade, metal, rough = "grip", secondary, 0.06, 0.76
            elif skin_id == "smg2_wasp" and "black" in old_name:
                part, shade, metal, rough = "grip", secondary, 0.06, 0.76
            elif skin_id == "smg2_wasp":
                part, shade, metal, rough = "polymer", primary, 0.14, 0.44
            elif skin_id == "shotgun_oak" and "pump" in old_name:
                if "black" in old_name:
                    part, shade, metal, rough, finish = "grip", secondary, 0.04, 0.70, "engraved"
                else:
                    part, shade, metal, rough = "wood", primary, 0.02, 0.62
            elif skin_id == "shotgun_oak" and "wood" in old_name:
                part, shade, metal, rough = "wood", primary, 0.02, 0.62
            elif skin_id == "shotgun_oak" and "metal" in old_name:
                part, shade, metal, rough = "accent", accent, 0.88, 0.24
            elif skin_id == "shotgun_oak" and "black" in old_name:
                part, shade, metal, rough, finish = "grip", secondary, 0.04, 0.70, "engraved"
            elif skin_id == "revolver_gilded" and ("wood" in old_name or "grip" in old_name):
                part, shade, metal, rough, finish = "grip", secondary, 0.18, 0.22, "engraved"
            elif "wood" in old_name or (colorsys.rgb_to_hsv(*base[:3])[0] > 0.04 and colorsys.rgb_to_hsv(*base[:3])[0] < 0.16):
                part = "wood"
                shade = secondary if gilded else primary
                metal, rough = 0.08, 0.74
            elif any(key in old_name for key in ("black", "grip", "polymer")):
                part, shade, metal, rough = "grip", secondary, 0.06, 0.76
            elif "metal" in old_name or "steel" in old_name or "gold" in old_name:
                part, shade, metal, rough = "metal", primary, (0.94 if gilded else 0.78), (0.20 if gilded else 0.34)
            elif max(base[:3]) < 0.18:
                part, shade, metal, rough = "grip", secondary, 0.06, 0.76
            else:
                part, shade, metal, rough = "metal", primary, (0.94 if gilded else 0.78), (0.20 if gilded else 0.34)
            source.name = f"skin_{part}_{finish}_{source.name}"
            source.diffuse_color = (*linear(shade), 1)
            source.use_nodes = True
            source.node_tree.nodes.clear()
            p = source.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
            out = source.node_tree.nodes.new("ShaderNodeOutputMaterial")
            source.node_tree.links.new(p.outputs["BSDF"], out.inputs["Surface"])
            p.inputs["Base Color"].default_value = (*linear(shade), 1)
            p.inputs["Metallic"].default_value = metal
            p.inputs["Roughness"].default_value = rough


def measure(objects):
    verts = [o.matrix_world @ v.co for o in objects for v in o.data.vertices]
    lo = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    hi = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    size = hi - lo
    axis = 0 if size.x >= size.y else 1
    length, width, height = size[axis], size[1 - axis], size.z

    def end_height(t0, t1):
        values = [v.z for v in verts if t0 <= (v[axis] - lo[axis]) / length <= t1]
        return max(values) - min(values) if values else 0

    muzzle_positive = end_height(0.85, 1.0) < end_height(0.0, 0.15)
    return lo, hi, axis, length, width, height, (1 if muzzle_positive else -1), verts


def muzzle_profile(verts, lo, hi, axis, cross, length, direction):
    near = [v for v in verts if ((v[axis] - lo[axis]) / length >= 0.97 if direction > 0 else (v[axis] - lo[axis]) / length <= 0.03)]
    if not near:
        raise RuntimeError("No vertices at muzzle end")
    side_values = [v[cross] for v in near]
    up_values = [v.z for v in near]
    barrel_radius = 0.5 * min(max(side_values) - min(side_values), max(up_values) - min(up_values))
    if barrel_radius <= 0:
        raise RuntimeError("Invalid muzzle profile")
    muzzle = hi[axis] if direction > 0 else lo[axis]
    cx = (min(side_values) + max(side_values)) * 0.5
    cz = (min(up_values) + max(up_values)) * 0.5
    return muzzle, cx, cz, barrel_radius


def add_accessories(skin_id, objects, spec, base_measure):
    weapon, primary, secondary, accent, pattern, gilded, emissive_hex, emissive_strength = spec
    lo, hi, axis, length, width, height, direction, verts = base_measure
    cross = 1 - axis
    center = (lo + hi) * 0.5

    def along_x(t):
        return lo[axis] + (t if direction > 0 else 1.0 - t) * length

    def make_pt(t, lat_norm, z_norm):
        p = center.copy()
        p[axis] = along_x(t)
        p[cross] = center[cross] + lat_norm * width
        p.z = lo.z + z_norm * height
        return p

    def make_dims(l_t, w_n, h_n):
        d = [0.0, 0.0, h_n * height]
        d[axis] = l_t * length
        d[cross] = w_n * width
        return d

    primary_mat = skin_material(f"skin_trim_{pattern}", primary, pattern, 0.78, 0.30)
    dark_mat = skin_material(f"skin_grip_{pattern}", secondary, pattern, 0.14, 0.68)
    accent_mat = skin_material(f"skin_accent_{pattern}", accent, pattern, 0.80, 0.24)
    glow_mat = skin_material(f"skin_accent_{pattern}_emissive", emissive_hex or accent, pattern, 0.4, 0.25, emissive_hex, emissive_strength) if emissive_hex else accent_mat

    muzzle, m_cross, m_z, barrel_r = muzzle_profile(verts, lo, hi, axis, cross, length, direction)
    m_at = [center.x, center.y, m_z]
    m_at[cross] = m_cross

    if skin_id == "rifle_ember":
        # Crown-slotted muzzle brake + finned hot-handguard + skeleton stock struts + emissive vents
        depth = 0.020 * length
        m_at[axis] = muzzle + direction * (depth * 0.28)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.18, barrel_r * 0.94, depth, accent_mat, slots=4, prong_len=direction * 0.006 * length)

        fins = []
        for i in range(4):
            t = 0.67 + i * 0.055
            for s in (-1, 1):
                p = make_pt(t, s * 0.54, 0.64)
                fins.append(bar(f"tmp_fin_{i}_{s}", p, make_dims(0.028, 0.16, 0.22), primary_mat, 0.12))
        join_objects("skin_ember_fins", fins)

        vents = []
        for i in range(4):
            t = 0.68 + i * 0.05
            for s in (-1, 1):
                p = make_pt(t, s * 0.44, 0.58)
                vents.append(bar(f"tmp_vent_{i}_{s}", p, make_dims(0.022, 0.06, 0.08), glow_mat, 0.05))
        join_objects("skin_ember_vents", vents)

        # Skeleton stock frame (rearward of mag well t<=0.32)
        struts = [
            bar("tmp_stock_top", make_pt(0.16, 0.0, 0.72), make_dims(0.24, 0.22, 0.07), dark_mat, 0.12),
            bar("tmp_stock_bot", make_pt(0.15, 0.0, 0.46), make_dims(0.22, 0.16, 0.05), accent_mat, 0.12),
            bar("tmp_stock_pad", make_pt(0.03, 0.0, 0.58), make_dims(0.035, 0.28, 0.30), dark_mat, 0.14),
        ]
        join_objects("skin_ember_stock", struts)

    elif skin_id == "carbine_glacier":
        # Angular ice-shard shroud + faceted muzzle collar + top prism rail + cyan seam
        depth = 0.022 * length
        m_at[axis] = muzzle + direction * (depth * 0.35)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.16, barrel_r * 0.94, depth, primary_mat, segments=6)

        shards = []
        for s in (-1, 1):
            st = make_pt(0.64, 0.0, 0.54)
            shards.append(extruded_fin(f"tmp_shard_{s}", axis, st, s, 0.52 * width, 0.26 * length, 0.26 * height, primary_mat, direction))
            p = make_pt(0.72, s * 0.52, 0.54)
            shards.append(bar(f"tmp_plate_{s}", p, make_dims(0.20, 0.12, 0.16), dark_mat, 0.10))
        join_objects("skin_glacier_shroud", shards)

        seams = [bar("tmp_seam_L", make_pt(0.72, -0.46, 0.62), make_dims(0.24, 0.05, 0.03), glow_mat, 0.05),
                 bar("tmp_seam_R", make_pt(0.72, 0.46, 0.62), make_dims(0.24, 0.05, 0.03), glow_mat, 0.05)]
        join_objects("skin_glacier_seam", seams)

        # Top angular ice-crest rail above receiver/handguard
        crest = [
            bar("tmp_crest_1", make_pt(0.56, 0.0, 0.98), make_dims(0.32, 0.24, 0.07), primary_mat, 0.10),
            bar("tmp_crest_2", make_pt(0.45, 0.0, 1.03), make_dims(0.10, 0.18, 0.06), glow_mat, 0.10),
        ]
        join_objects("skin_glacier_crest", crest)

    elif skin_id == "smg_neon":
        # Wide ring muzzle + ribbed top rail + forward-slanted foregrip shroud + lime emissive stripes
        depth = 0.025 * length
        m_at[axis] = muzzle + direction * (depth * 0.35)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.24, barrel_r * 0.94, depth, glow_mat, segments=12)

        ribs = []
        for i in range(6):
            t = 0.38 + i * 0.075
            ribs.append(bar(f"tmp_rib_{i}", make_pt(t, 0.0, 0.96), make_dims(0.035, 0.34, 0.07), primary_mat if i % 2 == 0 else glow_mat, 0.10))
        join_objects("skin_neon_rail", ribs)

        # Side pulse stripes (clear of mag at t~0.72, y below)
        stripes = []
        for s in (-1, 1):
            stripes.append(bar(f"tmp_stripe_top_{s}", make_pt(0.48, s * 0.52, 0.66), make_dims(0.26, 0.08, 0.045), glow_mat, 0.05))
            stripes.append(bar(f"tmp_shroud_{s}", make_pt(0.84, s * 0.48, 0.56), make_dims(0.14, 0.14, 0.14), dark_mat, 0.12))
        join_objects("skin_neon_stripes", stripes)

        # Forward-slanted fore-lug ahead of left grip
        lug = bar("skin_neon_forelug", make_pt(0.88, 0.0, 0.36), make_dims(0.09, 0.22, 0.16), primary_mat, 0.14)
        join_objects("skin_neon_forelug_grp", [lug])

    elif skin_id == "sniper_dune":
        # Long fluted barrel ribs + wrapped stock cheek-rest + folded sand-cloth scope hood (no emission)
        depth = 0.022 * length
        m_at[axis] = muzzle + direction * (depth * 0.35)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.15, barrel_r * 0.94, depth, dark_mat, segments=8)

        flutes = []
        for s in (-1, 1):
            flutes.append(bar(f"tmp_flute_{s}", make_pt(0.76, s * 0.22, 0.56), make_dims(0.32, 0.07, 0.06), dark_mat, 0.10))
        join_objects("skin_dune_flutes", flutes)

        # Scope hood over upper optic (above bolt y>0.085 -> z_norm>0.82)
        hood = [
            bar("tmp_hood_top", make_pt(0.50, 0.0, 1.00), make_dims(0.22, 0.34, 0.07), accent_mat, 0.14),
            bar("tmp_hood_L", make_pt(0.50, -0.18, 0.94), make_dims(0.20, 0.06, 0.10), primary_mat, 0.12),
            bar("tmp_hood_R", make_pt(0.50, 0.18, 0.94), make_dims(0.20, 0.06, 0.10), primary_mat, 0.12),
        ]
        join_objects("skin_dune_hood", hood)

        # Wrapped stock bands (rearward of mag t<=0.32)
        wraps = []
        for i in range(4):
            wraps.append(bar(f"tmp_wrap_{i}", make_pt(0.08 + i * 0.06, 0.0, 0.58), make_dims(0.032, 0.32, 0.24), accent_mat if i % 2 == 0 else primary_mat, 0.14))
        join_objects("skin_dune_wrap", wraps)

    elif skin_id == "shotgun_oak":
        # Carved wooden stock panels + comb rest + brass receiver collar + barrel band + short muzzle collar
        depth = 0.020 * length
        m_at[axis] = muzzle + direction * (depth * 0.35)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.14, barrel_r * 0.95, depth, accent_mat, segments=16)

        panel_mat = skin_material("skin_grip_engraved_oak_panel", secondary, "engraved", 0.04, 0.70)
        for side, edge in (("near", lo[cross]), ("far", hi[cross])):
            face = make_pt(0.11, 0.0, 0.44)
            face[cross] = edge + (0.002 if edge == hi[cross] else -0.002) * width
            bar(f"skin_oak_stock_panel_{side}", face, make_dims(0.16, 0.04, 0.26), panel_mat, 0.08)

        comb = bar("skin_oak_comb", make_pt(0.14, 0.0, 0.62), make_dims(0.18, 0.24, 0.08), primary_mat, 0.16)
        # Brass barrel band forward of pump (pump ends around t=0.53 -> put band at t=0.76)
        band = [
            bar("tmp_band_1", make_pt(0.76, 0.0, 0.68), make_dims(0.045, 0.44, 0.16), accent_mat, 0.14),
            bar("tmp_band_2", make_pt(0.86, 0.0, 0.70), make_dims(0.035, 0.40, 0.14), accent_mat, 0.14),
        ]
        join_objects("skin_oak_brass_bands", band)
        # Top receiver engraving rib behind pump (t=0.28..0.44)
        bar("skin_oak_receiver_rib", make_pt(0.34, 0.0, 0.94), make_dims(0.14, 0.28, 0.06), accent_mat, 0.12)

    elif skin_id == "breacher_rust":
        # Door-ram muzzle collar + welded rear receiver plates + stock shells (strictly behind barrels hinge z>0.17 => t<=0.31)
        depth = 0.020 * length
        m_at[axis] = muzzle + direction * (depth * 0.25)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.18, barrel_r * 0.94, depth, accent_mat, slots=4, prong_len=direction * 0.006 * length)

        plates = []
        for s in (-1, 1):
            plates.append(bar(f"tmp_plate_{s}", make_pt(0.22, s * 0.48, 0.46), make_dims(0.14, 0.12, 0.22), primary_mat, 0.10))
            plates.append(bar(f"tmp_rib_{s}", make_pt(0.14, s * 0.46, 0.50), make_dims(0.10, 0.10, 0.14), dark_mat, 0.08))
        join_objects("skin_rust_plates", plates)

        shells = []
        for i in range(3):
            shells.append(bar(f"tmp_shell_{i}", make_pt(0.08 + i * 0.05, 0.0, 0.64), make_dims(0.036, 0.34, 0.12), accent_mat, 0.24))
        join_objects("skin_stock_shells", shells)

    elif skin_id == "pistol_ivory":
        # Extended vented compensator + gold frame rail + ringed hammer spur + emissive sight dots (all clear of slide/mag!)
        depth = 0.020 * length
        m_at[axis] = muzzle + direction * (depth * 0.28)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.18, barrel_r * 0.92, depth, primary_mat, slots=2, prong_len=direction * 0.005 * length)

        # Gold under-frame rail + trim below slide (y < 0.095 => z_norm < 0.62) & ahead of mag (z < 0.28 => t > 0.22)
        rail = [
            bar("tmp_rail_bot", make_pt(0.72, 0.0, 0.52), make_dims(0.28, 0.42, 0.07), accent_mat, 0.14),
            bar("tmp_rail_L", make_pt(0.68, -0.44, 0.56), make_dims(0.26, 0.08, 0.05), accent_mat, 0.10),
            bar("tmp_rail_R", make_pt(0.68, 0.44, 0.56), make_dims(0.26, 0.08, 0.05), accent_mat, 0.10),
        ]
        join_objects("skin_ivory_gold_rail", rail)

        # Ringed hammer spur at rear (behind slide z>0.22 => t<0.24)
        hammer = bar("skin_ivory_hammer", make_pt(0.16, 0.0, 0.78), make_dims(0.08, 0.18, 0.10), accent_mat, 0.20)
        # Emissive sight dots on frame / front comp top & rear housing (clear of slide bbox)
        dots = [
            bar("tmp_dot_front", make_pt(0.96, 0.0, 0.98), make_dims(0.035, 0.12, 0.05), glow_mat, 0.10),
            bar("tmp_dot_rear", make_pt(0.18, 0.0, 0.85), make_dims(0.03, 0.16, 0.045), glow_mat, 0.10),
        ]
        join_objects("skin_ivory_sights", dots)

    elif skin_id == "revolver_gilded":
        # Ornamental top barrel rib + underlug (ahead of cylinder t>=0.54) + scroll grip plates + hammer spur (behind cylinder t<=0.25)
        depth = 0.024 * length
        m_at[axis] = muzzle + direction * (depth * 0.4)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.18, barrel_r * 0.93, depth, primary_mat, segments=8)

        rib = [
            bar("tmp_rib_top", make_pt(0.72, 0.0, 0.94), make_dims(0.36, 0.30, 0.09), primary_mat, 0.14),
            bar("tmp_underlug", make_pt(0.74, 0.0, 0.52), make_dims(0.30, 0.26, 0.10), primary_mat, 0.14),
            bar("tmp_front_sight", make_pt(0.92, 0.0, 1.01), make_dims(0.06, 0.14, 0.07), glow_mat, 0.10),
        ]
        join_objects("skin_gilded_barrel_rib", rib)

        grips = []
        for s in (-1, 1):
            grips.append(bar(f"tmp_grip_{s}", make_pt(0.12, s * 0.36, 0.28), make_dims(0.16, 0.10, 0.24), primary_mat, 0.14))
        join_objects("skin_gilded_scroll_grips", grips)

        bar("skin_gilded_hammer", make_pt(0.19, 0.0, 0.88), make_dims(0.07, 0.16, 0.11), primary_mat, 0.18)

    elif skin_id == "pistol2_venom":
        # Fang-shaped muzzle shroud + angular hex frame plates (below slide y<0.14, ahead of mag) + hooked grip spur
        depth = 0.020 * length
        m_at[axis] = muzzle + direction * (depth * 0.28)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.16, barrel_r * 0.93, depth, primary_mat, slots=2, prong_len=direction * 0.006 * length)

        plates = []
        for s in (-1, 1):
            plates.append(bar(f"tmp_hex_{s}", make_pt(0.70, s * 0.48, 0.58), make_dims(0.24, 0.12, 0.12), primary_mat, 0.14))
            plates.append(bar(f"tmp_line_{s}", make_pt(0.70, s * 0.54, 0.60), make_dims(0.20, 0.05, 0.04), glow_mat, 0.05))
        join_objects("skin_venom_plates", plates)

        # Hooked grip spur at rear bottom of grip (t <= 0.14, clear of mag z <= 0.341)
        spur = [
            bar("tmp_spur_1", make_pt(0.09, 0.0, 0.22), make_dims(0.12, 0.34, 0.09), dark_mat, 0.14),
            bar("tmp_spur_2", make_pt(0.05, 0.0, 0.16), make_dims(0.08, 0.28, 0.07), glow_mat, 0.12),
        ]
        join_objects("skin_venom_spur", spur)

    elif skin_id == "smg2_wasp":
        # Stinger muzzle spike + wing-like swept side shrouds + 3 hazard receiver bands (clear of mag & grip zones!)
        depth = 0.024 * length
        m_at[axis] = muzzle + direction * (depth * 0.25)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.14, barrel_r * 0.94, depth, accent_mat, slots=1, prong_len=direction * 0.006 * length)

        # Bottom stinger spike under muzzle
        spike_p = make_pt(0.95, 0.0, 0.46)
        bar("skin_wasp_stinger", spike_p, make_dims(0.10, 0.14, 0.10), accent_mat, 0.12)

        # Wing-like swept side shrouds on upper forward receiver (above mag y>0.065 => z_norm>0.64, t=0.66..0.88)
        for s in (-1, 1):
            st = make_pt(0.66, 0.0, 0.72)
            extruded_fin(f"skin_fin_{s}", axis, st, s, 0.60 * width, 0.22 * length, 0.16 * height, primary_mat, direction)

        # Receiver hazard bands (rearward of mag t=0.22..0.42, above grip)
        band_mat = skin_material("skin_wasp_black_band", secondary, "solid", 0.06, 0.54)
        for i in range(3):
            t = 0.24 + i * 0.08
            for side, lat in (("near", -0.50), ("far", 0.50)):
                bar(f"skin_wasp_band_{i}_{side}", make_pt(t, lat, 0.74), make_dims(0.025, 0.08, 0.20), band_mat, 0.10)

        # Top crisp hazard sight rib
        bar("skin_wasp_sight_rib", make_pt(0.45, 0.0, 0.98), make_dims(0.30, 0.24, 0.06), primary_mat, 0.10)

    elif skin_id == "rifle2_slate":
        # Heavy armour-plate shroud + shield muzzle cover + bar sight + sliding aegis side plates & glowing core
        depth = 0.024 * length
        m_at[axis] = muzzle + direction * (depth * 0.4)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.22, barrel_r * 0.94, depth, accent_mat, segments=6)

        # Fore-end heavy armour shroud (ahead of mag t>=0.54)
        shroud = [
            bar("tmp_shroud_L", make_pt(0.68, -0.50, 0.60), make_dims(0.28, 0.14, 0.22), primary_mat, 0.12),
            bar("tmp_shroud_R", make_pt(0.68, 0.50, 0.60), make_dims(0.28, 0.14, 0.22), primary_mat, 0.12),
            bar("tmp_shroud_edge_L", make_pt(0.68, -0.56, 0.68), make_dims(0.26, 0.05, 0.05), accent_mat, 0.08),
            bar("tmp_shroud_edge_R", make_pt(0.68, 0.56, 0.68), make_dims(0.26, 0.05, 0.05), accent_mat, 0.08),
        ]
        join_objects("skin_slate_shroud", shroud)

        # Bar sight on top receiver (t=0.38..0.54)
        bar("skin_slate_bar_sight", make_pt(0.46, 0.0, 0.98), make_dims(0.18, 0.28, 0.07), accent_mat, 0.10)

        # Glowing steel-blue core + sliding armour plates (clear of mag z=0.06..0.13, placed forward z<0.04 => t>=0.48)
        cores = [
            bar("tmp_core_L", make_pt(0.54, -0.42, 0.66), make_dims(0.14, 0.08, 0.10), glow_mat, 0.06),
            bar("tmp_core_R", make_pt(0.54, 0.42, 0.66), make_dims(0.14, 0.08, 0.10), glow_mat, 0.06),
        ]
        join_objects("skin_aegis_core", cores)
        bar("skin_aegis_plate_L", make_pt(0.54, -0.52, 0.66), make_dims(0.16, 0.07, 0.14), dark_mat, 0.10)
        bar("skin_aegis_plate_R", make_pt(0.54, 0.52, 0.66), make_dims(0.16, 0.07, 0.14), dark_mat, 0.10)

    elif skin_id == "lmg_iron":
        # Exposed barrel jacket with 5 coolant fins + hot orange emissive barrel band + angled forward bipod fins
        depth = 0.025 * length
        m_at[axis] = muzzle + direction * (depth * 0.4)
        muzzle_ring("skin_muzzle_brake", axis, m_at, barrel_r * 1.20, barrel_r * 0.94, depth, primary_mat, segments=8)

        # Coolant fins around barrel (ahead of cover/box t>=0.66)
        coolants = []
        for i in range(5):
            t = 0.66 + i * 0.055
            coolants.append(bar(f"tmp_cool_{i}", make_pt(t, 0.0, 0.68), make_dims(0.024, 0.56, 0.24), primary_mat, 0.10))
        join_objects("skin_iron_coolant_fins", coolants)

        # Hot orange emissive barrel band
        band = [
            bar("tmp_heat_L", make_pt(0.75, -0.26, 0.68), make_dims(0.22, 0.08, 0.10), glow_mat, 0.06),
            bar("tmp_heat_R", make_pt(0.75, 0.26, 0.68), make_dims(0.22, 0.08, 0.10), glow_mat, 0.06),
        ]
        join_objects("skin_iron_heat_band", band)

        # Bipod-style side fins + feed-tray ribs
        bipod = []
        for s in (-1, 1):
            st = make_pt(0.74, 0.0, 0.72)
            bipod.append(extruded_fin(f"tmp_bipod_{s}", axis, st, s, 0.54 * width, 0.18 * length, 0.12 * height, dark_mat, direction))
            bipod.append(bar(f"tmp_tray_{s}", make_pt(0.32, s * 0.48, 0.68), make_dims(0.18, 0.10, 0.12), primary_mat, 0.12))
        join_objects("skin_iron_bipod", bipod)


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
        for c in (target, point):
            verts.extend(c + u * math.cos(i * math.tau / 8) + v * math.sin(i * math.tau / 8) for i in range(8))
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


def restore_wasp_magazine(mag_obj, base_dir):
    before = set(bpy.context.scene.objects)
    src = os.path.join(base_dir, "smg2.glb")
    if not os.path.exists(src):
        src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "src", "smg2.glb")
    bpy.ops.import_scene.gltf(filepath=src)
    source = next(o for o in bpy.context.scene.objects if o not in before and o.type == "MESH")
    source.data.calc_loop_triangles()
    bm = bmesh.new(); bm.from_mesh(source.data)
    target_points = [mag_obj.matrix_world @ v.co for v in mag_obj.data.vertices]
    lo = Vector((min(p.x for p in target_points), min(p.y for p in target_points), min(p.z for p in target_points)))
    hi = Vector((max(p.x for p in target_points), max(p.y for p in target_points), max(p.z for p in target_points)))
    seen, magazine_verts = set(), set()
    for vertex in bm.verts:
        if vertex in seen:
            continue
        stack, component = [vertex], []
        seen.add(vertex)
        while stack:
            current = stack.pop(); component.append(current)
            for edge in current.link_edges:
                other = edge.other_vert(current)
                if other not in seen:
                    seen.add(other); stack.append(other)
        world = [source.matrix_world @ v.co for v in component]
        low = Vector((min(p.x for p in world), min(p.y for p in world), min(p.z for p in world)))
        high = Vector((max(p.x for p in world), max(p.y for p in world), max(p.z for p in world)))
        if (low.x >= lo.x - 0.06 and high.x <= hi.x + 0.06 and low.z >= lo.z - 0.01
                and high.z <= hi.z + 0.02 and low.z < hi.z - 0.05):
            magazine_verts.update(component)
    faces = [f for f in bm.faces if all(v in magazine_verts for v in f.verts)]
    if not faces:
        raise RuntimeError("Could not identify the curved source magazine")
    vertex_map, vertices, polygons = {}, [], []
    inverse = mag_obj.matrix_world.inverted()
    for face in faces:
        polygon = []
        for vertex in face.verts:
            if vertex not in vertex_map:
                vertex_map[vertex] = len(vertices)
                vertices.append(inverse @ (source.matrix_world @ vertex.co))
            polygon.append(vertex_map[vertex])
        polygons.append((polygon, face.material_index))
    mesh = bpy.data.meshes.new("mag_mesh")
    mesh.from_pydata(vertices, [], [p[0] for p in polygons]); mesh.update()
    for material in source.data.materials:
        copy = material.copy(); copy.name = f"{material.name}_mag_mesh"; mesh.materials.append(copy)
    for polygon, (_, material_index) in zip(mesh.polygons, polygons):
        polygon.material_index = material_index
    mag_obj.data = mesh
    bm.free()
    body = next((o for o in bpy.context.scene.objects if o.name == "SMG" and o.type == "MESH"), None)
    if body:
        body_bm = bmesh.new(); body_bm.from_mesh(body.data)
        stale = []
        for face in body_bm.faces:
            center = body.matrix_world @ face.calc_center_median()
            if (lo.x - 0.01 <= center.x <= hi.x + 0.01 and lo.y - 0.01 <= center.y <= hi.y + 0.01
                    and lo.z - 0.01 <= center.z < min(0.04, hi.z)):
                stale.append(face)
        bmesh.ops.delete(body_bm, geom=stale, context="FACES_ONLY")
        body_bm.to_mesh(body.data); body_bm.free()
    for obj in set(bpy.context.scene.objects) - before:
        bpy.data.objects.remove(obj, do_unlink=True)


def build(skin_id, spec):
    weapon, primary, secondary, accent, pattern, gilded, _, _ = spec
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = os.path.join(BASE_DIR, weapon + "-v3.glb")
    bpy.ops.import_scene.gltf(filepath=source)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not objects:
        raise RuntimeError("No meshes in " + source)
    if skin_id == "smg2_wasp":
        restore_wasp_magazine(next(o for o in objects if o.name == "mag_mesh"), BASE_DIR)
    base_bounds = measure(objects)
    recolor_source_materials(objects, primary, secondary, accent, pattern, gilded, skin_id)
    add_accessories(skin_id, objects, spec, base_bounds)
    connect_skin_islands(objects, base_bounds[3])
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.name = obj.name
    skin_bounds = measure([o for o in bpy.context.scene.objects if o.type == "MESH"])
    if skin_bounds[3] / base_bounds[3] > 1.03:
        raise RuntimeError(f"Skin exceeds the 3% muzzle length budget: {skin_id} ({skin_bounds[3] / base_bounds[3]:.4f})")
    os.makedirs(OUT_DIR, exist_ok=True)
    target = os.path.join(OUT_DIR, skin_id + "-v4.glb")
    bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", export_apply=True)
    print("T25_SKIN " + json.dumps({"id": skin_id, "bytes": os.path.getsize(target), "len_ratio": round(skin_bounds[3] / base_bounds[3], 4), "parts": [o.name for o in bpy.context.scene.objects if o.type == "MESH"]}))


# SKIN_ONLY=<id>[,<id>] rebuilds just those (the others stay byte-identical).
ONLY = set(filter(None, os.environ.get("SKIN_ONLY", "").split(",")))
for skin, details in SKINS.items():
    if not ONLY or skin in ONLY:
        build(skin, details)
