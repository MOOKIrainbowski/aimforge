# Blender (5.3) headless pipeline for AimonSite weapon models.
#   blender --background --python tools/blender/build_models.py -- t3 <src_dir> <out_dir>
#   blender --background --python tools/blender/build_models.py -- parts <src_dir> <out_dir>
# The old two-argument form is still T3, so the original Revolver/breacher kitbash
# can be reproduced unchanged. T11's `parts` mode reads the CURRENT vendor/models
# files and writes <id>-v2.glb plus parts.json (never overwriting v1: /vendor/ is
# immutable-cached). A part is an Empty node at its pivot with the split mesh as a
# child: the mesh keeps its original local coordinates, so weaponPbr.js' box UVs
# and the rest pose stay identical to v1 while rotating the Empty animates the part.
import bpy, sys, os, json, math
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
mode = "t3"
if args and args[0] in ("t3", "parts"):
    mode = args.pop(0)
src, out = args[:2]

# weapon id -> source file (downloaded names), used by the T3 rebuild
SOURCES = {
    "revolver": "revolver.glb", "breacher": "breacher.glb", "pistol2": "pistol2.glb",
    "smg2": "smg2.glb", "rifle2": "sn2.glb", "lmg": "rifle2.glb",
}
# T11 reads what is actually vendored today (the CC0 replacements carry -cc0).
PARTS_SOURCES = {
    "rifle": "rifle.glb", "carbine": "carbine.glb", "smg": "smg.glb", "sniper": "sniper.glb",
    "shotgun": "shotgun.glb", "breacher": "breacher-cc0.glb", "pistol": "pistol.glb",
    "revolver": "revolver-cc0.glb", "pistol2": "pistol2.glb", "smg2": "smg2.glb",
    "rifle2": "rifle2.glb", "lmg": "lmg.glb",
}
# Canonical box: (t0,t1,h0,h1,s0,s1) where t runs stock->muzzle, h bottom->top and
# s across the side. Boxes identify which welded mesh island is the moving piece.
# Whole islands move; when a piece is stitched into a bigger island, the largest
# connected in-box cluster moves so its boundary follows existing edge loops.
PARTS_BOXES = {
    "rifle": {"mag": (.46, .58, 0, .55, 0, 1)},
    "carbine": {"mag": (.40, .54, 0, .52, 0, 1)},
    "smg": {"mag": (.58, .72, 0, .62, 0, 1)},
    "smg2": {"mag": (.45, .60, 0, .62, 0, 1)},
    "rifle2": {"mag": (.27, .38, .15, .55, 0, 1)},
    "sniper": {"mag": (.28, .38, .25, .60, 0, 1), "bolt": (.45, .60, .55, .85, 0, .55)},
    "shotgun": {"pump": (.35, .55, .30, .75, 0, 1)},
    "breacher": {"barrels": (.60, 1.0, .65, 1.0, 0, 1)},
    "pistol": {"mag": (.12, .32, 0, .55, 0, 1), "slide": (.30, .98, .68, 1.0, 0, 1)},
    "pistol2": {"mag": (.15, .35, 0, .60, 0, 1), "slide": (.25, .98, .72, .94, 0, 1)},
    "revolver": {"cylinder": (.20, .48, .50, .88, 0, 1)},
    "lmg": {"cover": (.30, .60, .72, 1.0, 0, 1)},  # belt box is already its own object
}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]

def world_verts(objs=None):
    for o in (objs if objs is not None else meshes()):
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
    return {"lo": list(lo), "hi": list(hi), "axis": "x" if axis == 0 else "y",
            "muzzlePositive": muzzle_positive, "modelYaw": yaw}

def frame(info):
    """Conversions between Blender world, the canonical weapon frame and the
    normalised three.js frame (length 1, centred, muzzle toward -Z)."""
    lo, hi = Vector(info["lo"]), Vector(info["hi"])
    size = hi - lo
    a = 0 if info["axis"] == "x" else 1
    side = 1 - a
    yaw = Matrix.Rotation(math.radians(info["modelYaw"]), 4, "Z")

    def canonical(v):
        t = (v[a] - lo[a]) / size[a]
        if not info["muzzlePositive"]:
            t = 1 - t
        return (t, (v.z - lo[2]) / size[2], (v[side] - lo[side]) / size[side])

    def from_canonical(t, h, s):
        v = [0.0, 0.0, lo.z + h * size.z]
        v[a] = lo[a] + (t if info["muzzlePositive"] else 1 - t) * size[a]
        v[side] = lo[side] + s * size[side]
        return Vector(v)

    def raw(v):
        r = yaw @ Vector(v)
        return Vector((r.x, r.z, -r.y))

    return {"canonical": canonical, "from_canonical": from_canonical, "raw": raw}

def normaliser(info, all_v):
    """Mirrors core/weaponAssets.js: yaw, scale so the long axis is 1, then centre."""
    raw = frame(info)["raw"]
    pts = [raw(v) for v in all_v]
    lo = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
    hi = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
    scale = 1 / (hi.z - lo.z)
    center = (lo + hi) / 2
    return lambda v: tuple(round(x, 6) for x in (raw(v) - center) * scale)

def pivot_of(part, cpts, fr):
    ts = [c[0] for c in cpts]; hs = [c[1] for c in cpts]; ss = [c[2] for c in cpts]
    t0, t1, h0, h1, s0, s1 = min(ts), max(ts), min(hs), max(hs), min(ss), max(ss)
    mt, mh, ms = (t0 + t1) / 2, (h0 + h1) / 2, (s0 + s1) / 2
    # Pivots follow PLAN.md §6: mag well top, slide centre, bolt rear axis,
    # pump centre, barrel hinge, crane axis, belt-box top, cover rear hinge.
    rules = {
        "mag": (mt, h1, ms), "slide": (mt, mh, ms), "bolt": (t0, mh, ms),
        "pump": (mt, mh, ms), "barrels": (t0, h0, ms),
        "cylinder": (mt, h0, s0), "box": (mt, h1, ms), "cover": (t0, h1, ms),
    }
    return fr["from_canonical"](*rules[part])

def attach_pivot(name, pivot, part_objs):
    empty = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(empty)
    empty.location = pivot
    bpy.context.view_layer.update()
    for i, o in enumerate(part_objs):
        o.parent = empty
        o.matrix_parent_inverse = empty.matrix_world.inverted()
        o.name = name if len(part_objs) == 1 else f"{name}_mesh_{i + 1}"
        if len(part_objs) == 1:
            o.name = name + "_mesh"
    bpy.context.view_layer.update()
    return empty

def vertex_key(o, vi):
    """Position key for a vertex. glTF duplicates vertices at hard edges, so
    vertex *indices* are not island boundaries: a single magazine can be 30+
    index components. Only coincident positions make a real mesh island."""
    return tuple(round(c, 5) for c in (o.matrix_world @ o.data.vertices[vi].co))

def face_components(o, face_ids=None):
    """Whole welded face islands: faces connected through coincident vertices.
    A part must never be assembled from individual faces — that leaves slivers
    and holes and carries flat triangles of the neighbouring body with it."""
    ids = list(range(len(o.data.polygons))) if face_ids is None else list(face_ids)
    parent = {}
    def find(a):
        while parent.get(a, a) != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    for i in ids:
        # Union all welded corners of a face; identical position keys are the
        # same node even when glTF gave them different vertex indices.
        ks = list({vertex_key(o, vi) for vi in o.data.polygons[i].vertices})
        for k in ks:
            parent.setdefault(k, k)
        for k in ks[1:]:
            union(ks[0], k)
    groups = {}
    for i in ids:
        k = find(vertex_key(o, o.data.polygons[i].vertices[0]))
        groups.setdefault(k, []).append(i)
    return list(groups.values())

def inside_box(box, c):
    return all(box[2 * k] <= c[k] <= box[2 * k + 1] for k in range(3))

def edge_loop_patches(o, inside_ids, island_size):
    """A part stitched into a bigger island: each connected group of faces in
    the region has a border made only of existing mesh edges. Small scattered
    groups are body fragments at the box edge, not part of the moving piece."""
    return [c for c in face_components(o, inside_ids)
            if len(c) >= max(8, math.ceil(0.01 * island_size))]

def face_area(o, i):
    scale = o.matrix_world.to_scale()
    return o.data.polygons[i].area * sum(s * s for s in scale) / 3

def refine_islands(o, chosen, box, fr, small, source_groups):
    """Absorb fragments under 1% of the part's area so neither side is left
    with a stray sliver; whole islands only, boundary stays on real edges.
    The browser check uses the same area test on the exported GLB."""
    all_ids = set(range(len(o.data.polygons)))
    # The GLB exporter triangulates quads and splits by material, so a fragment
    # can land just outside the authored box. A small margin keeps the two
    # views in agreement without moving any significant geometry.
    margin = 0.02
    def near(c):
        return all(box[2 * k] - margin <= c[k] <= box[2 * k + 1] + margin for k in range(3))
    for _ in range(3):
        originals = {frozenset(g) for g in source_groups}
        owner = {i: g for g in source_groups for i in g}
        for ids in face_components(o, chosen):
            c = [fr["canonical"](o.matrix_world @ o.data.polygons[i].center) for i in ids]
            mid = tuple(sum(p[k] for p in c) / len(c) for k in range(3))
            if sum(face_area(o, i) for i in ids) >= small:
                continue
            if frozenset(ids) in originals:
                if not near(mid):
                    chosen.difference_update(ids)
                continue
            # Part of a small source island: move the WHOLE island rather than
            # leaving the other half as a body sliver. A large island is body
            # geometry — send the fragment back instead of dragging the frame.
            full = owner[ids[0]]
            if len(full) <= 24 and sum(face_area(o, i) for i in full) <= small * 5:
                chosen.update(full)
            else:
                chosen.difference_update(ids)
        for ids in face_components(o, all_ids - chosen):
            c = [fr["canonical"](o.matrix_world @ o.data.polygons[i].center) for i in ids]
            mid = tuple(sum(p[k] for p in c) / len(c) for k in range(3))
            # Only a whole source island may join the part; absorbing a subset
            # would leave a new sliver island behind in the body.
            if sum(face_area(o, i) for i in ids) < small and near(mid) and (
                    frozenset(ids) in originals):
                chosen.update(ids)
    return chosen

def split_part(part, box, fr, exclude, claimed):
    """Separate whole welded islands (or an edge-loop patch when the piece is
    stitched into a larger island), then hang the meshes off a pivot Empty."""
    cands, cpts, plans = {}, [], {}
    for o in meshes():
        if o.name in exclude:
            continue
        whole, patches = set(), []
        source_groups = face_components(o)
        for group in source_groups:
            centers = [fr["canonical"](o.matrix_world @ o.data.polygons[i].center) for i in group]
            flags = [inside_box(box, c) for c in centers]
            if not any(flags):
                continue
            if sum(flags) * 2 >= len(group):
                whole.update(group)  # most of the island is this part: move it whole
            else:
                inside_ids = [i for i, flag in zip(group, flags) if flag]
                patches.extend(edge_loop_patches(o, inside_ids, len(group)))
        plans[o.name] = (whole, patches, source_groups)
    # Only the dominant stitched patch moves; smaller in-box clusters are frame
    # details (pistol grip ears, sight teeth) and must stay with the body.
    best = max((p for whole, patches, _ in plans.values() for p in patches), key=len, default=None)
    choices = {}
    for o in meshes():
        if o.name in plans:
            whole, patches, _ = plans[o.name]
            chosen = set(whole)
            if best is not None and any(p is best for p in patches):
                chosen.update(best)
            choices[o.name] = chosen
    # One threshold for the whole part, not per object: a small island in a
    # mesh with few selected faces must be measured against the entire part.
    small = 0.01 * sum(face_area(o, i) for o in meshes() if o.name in choices for i in choices[o.name])
    for o in meshes():
        if o.name not in choices:
            continue
        idxs = sorted(refine_islands(o, choices[o.name], box, fr, small,
                                     plans[o.name][2]) - claimed[o.name])
        claimed[o.name].update(idxs)
        for i in idxs:
            for vi in o.data.polygons[i].vertices:
                cpts.append(fr["canonical"](o.matrix_world @ o.data.vertices[vi].co))
        if idxs:
            cands[o.name] = idxs
    if not cpts:
        raise RuntimeError(f"part {part}: no faces matched box {box}")
    pivot = pivot_of(part, cpts, fr)

    # Separating faces duplicates shared boundary vertices, so Blender
    # recalculates their corner normals and the rest pose visibly changes
    # (1.8% pixel diff on the LMG cover). Restore every corner normal by a
    # unique loop id carried through the split as a temporary CORNER attribute.
    # A face-centre key is not enough: duplicate quads can share the same
    # centre/vertex position while having different authored normals.
    attr_name = "__t11_loop_id"
    saved, counter = {}, [0]

    def tag(o):
        attr = o.data.attributes.get(attr_name)
        if attr is None:
            attr = o.data.attributes.new(attr_name, "INT", "CORNER")
        for li in range(len(o.data.loops)):
            i = counter[0]
            counter[0] += 1
            attr.data[li].value = i
            saved[i] = tuple(o.data.corner_normals[li].vector)

    def restore(o):
        attr = o.data.attributes.get(attr_name)
        if attr is None:
            return
        vals = [saved.get(attr.data[li].value, tuple(o.data.corner_normals[li].vector))
                for li in range(len(o.data.loops))]
        o.data.normals_split_custom_set(vals)
        o.data.attributes.remove(attr)

    created = []
    for o in meshes():
        idxs = cands.get(o.name)
        if not idxs:
            continue
        before = set(bpy.context.scene.objects)
        tag(o)
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_mode(type="FACE")
        bpy.ops.mesh.select_all(action="DESELECT")
        bpy.ops.object.mode_set(mode="OBJECT")
        for i in idxs:
            o.data.polygons[i].select = True
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.separate(type="SELECTED")
        bpy.ops.object.mode_set(mode="OBJECT")
        restore(o)
        made = [x for x in bpy.context.scene.objects if x not in before and x.type == "MESH"]
        for x in made:
            restore(x)
        created.extend(made)
    attach_pivot(part, pivot, created)
    exclude.update(o.name for o in created)
    return pivot, cpts

def unique_materials():
    """Give every mesh its own material datablocks. core/weaponPbr.js clears
    `source.map` after moving a texture into the PBR material; when a split part
    and its parent mesh share one GLB material, the second mesh then looks
    untextured and gets box-projected UVs, changing the rest pose."""
    for o in meshes():
        slots = list(o.data.materials)
        if not slots:
            continue
        # Assign in place: clearing the slots would clamp every polygon's
        # material_index to 0 and change the colouring of multi-material parts.
        for i, m in enumerate(slots):
            c = m.copy()
            c.name = f"{m.name}_{o.name}"
            o.data.materials[i] = c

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

def run_t3():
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
        if f.endswith(".glb") and not f.endswith("-v2.glb") and f != "casing.glb":
            reset()
            bpy.ops.import_scene.gltf(filepath=os.path.join(vendor, f))
            calib[f[:-4]] = measure()["modelYaw"]
    print("T3_CALIB " + json.dumps(calib))

def bounds_norm(cpts, fr, norm):
    pts = [norm(fr["from_canonical"](*c)) for c in cpts]
    return {"min": [round(min(p[k] for p in pts), 6) for k in range(3)],
            "max": [round(max(p[k] for p in pts), 6) for k in range(3)]}

def run_parts():
    os.makedirs(out, exist_ok=True)
    manifest = {"frame": "length 1, muzzle -Z, centred on the model bounds", "parts": {}}
    report = {}
    for wid, fname in PARTS_SOURCES.items():
        reset()
        bpy.ops.import_scene.gltf(filepath=os.path.join(src, fname))
        info = measure()
        fr = frame(info)
        all_v = list(world_verts())
        norm = normaliser(info, all_v)
        exclude, entries = set(), {}
        if wid == "lmg":
            # The kitbashed belt box is already a separate loose mesh; just give
            # it a pivot Empty and rename its mesh so T9/T10 see `box`.
            box_obj = bpy.data.objects.get("belt_box")
            if box_obj is None:
                raise RuntimeError("lmg: belt_box mesh missing")
            cpts = [fr["canonical"](box_obj.matrix_world @ v.co) for v in box_obj.data.vertices]
            pivot = pivot_of("box", cpts, fr)
            box_obj.name = "box_mesh"
            attach_pivot("box", pivot, [box_obj])
            exclude.add("box_mesh")
            entries["box"] = {"pivot": list(norm(pivot)), "bounds": bounds_norm(cpts, fr, norm)}
        claimed = {o.name: set() for o in meshes()}  # a face can only belong to one part
        for part, box in PARTS_BOXES.get(wid, {}).items():
            pivot, cpts = split_part(part, box, fr, exclude, claimed)
            entries[part] = {"pivot": list(norm(pivot)), "bounds": bounds_norm(cpts, fr, norm)}
        unique_materials()
        manifest["parts"][wid] = entries
        # Keep node transforms instead of baking them: export_apply re-evaluates
        # the mesh and drops custom corner normals on split components.
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, wid + "-v2.glb"), export_format="GLB")
        report[wid] = {"parts": sorted(entries), "modelYaw": info["modelYaw"]}
    with open(os.path.join(out, "parts.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")
    print("T11_REPORT " + json.dumps(report))

if mode == "parts":
    run_parts()
else:
    run_t3()
