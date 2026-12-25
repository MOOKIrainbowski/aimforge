# Blender (5.3) headless pipeline for AimonSite weapon models.
#   blender --background --python tools/blender/build_models.py -- t3 <src_dir> <out_dir>
#   blender --background --python tools/blender/build_models.py -- parts <src_dir> <out_dir>
# The old two-argument form is still T3, so the original Revolver/breacher kitbash
# can be reproduced unchanged. T11's `parts` mode reads the v1 source files (moved
# to tools/blender/src/ in T14 — the game only ships the v2 files) and writes
# <id>-v3.glb plus parts.json into vendor/models (new names: /vendor/ is
# immutable-cached; T17 replaced v2). T17 also caps every opening a part split
# leaves in the body or the part (a moving part used to reveal a see-through
# hole: revolver frame mid-reload) and makes squashed source nodes uniform. A part is an Empty node at its pivot with the split mesh as a
# child: the mesh keeps its original local coordinates, so weaponPbr.js' box UVs
# and the rest pose stay identical to v1 while rotating the Empty animates the part.
import bpy, sys, os, json, math, bmesh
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
# s across the side. Boxes identify whole welded islands that can simply move.
# Fused magazines and pistol grips cannot be box-split without cutting faces, so
# they are handled by BOOLEAN_MAGS / GENERATED_MAGS below instead.
PARTS_BOXES = {
    "rifle": {"mag": (.46, .58, 0, .55, 0, 1)},
    "sniper": {"bolt": (.45, .60, .55, .85, 0, .55)},
    "shotgun": {"pump": (.35, .55, .30, .75, 0, 1)},
    "breacher": {"barrels": (.325, 1.0, .50, .97, 0, 1)},  # T17: both barrels + fore-end, whole (strict)
    "pistol": {"slide": (.30, .98, .68, 1.0, 0, 1)},
    "pistol2": {"slide": (.25, .98, .72, .94, 0, 1)},
    "revolver": {"cylinder": (.20, .48, .50, .88, 0, 1)},
    "lmg": {"cover": (.30, .61, .83, 1.0, 0, 1)},  # T17: the top rail lid only (strict)  # belt box is already its own object
}
# T17: parts that are their own closed island in the source. The majority rule
# above also took the revolver's frame (t .15-.53, h .41-.91: barrel-to-grip
# bridge) with the cylinder, so mid-reload the barrel floated free of the grip
# (the "broken revolver" the human saw). The breacher box took half of each
# barrel and the fore-end, so only the wood hinged down; the LMG cover took half the
# receiver and the grip with it. Strict = whole islands inside the box only.
STRICT_PARTS = {"revolver": ("cylinder",), "breacher": ("barrels",), "lmg": ("cover",)}
# T11 round 3: these sources fuse the magazine into the body. EXACT Boolean
# INTERSECT/DIFFERENCE gives both sides closed cap faces instead of shards.
BOOLEAN_MAGS = {
    "carbine": {"mag": (.40, .54, 0, .52, 0, 1)},
    "smg": {"mag": (.61, .72, 0, .62, 0, 1)},
    "smg2": {"mag": (.395, .635, 0, .62, 0, 1)},  # T29: was .45; the column reaches t=.40, the rest stayed in the body
}
# Pistols' "mag" box is the grip: add a closed magazine inside it instead of
# cutting. Bolt rifles' "mag" box is the stock: add a closed box magazine just
# ahead of the trigger guard (canonical t=0 is the stock, t=1 the muzzle).
GENERATED_MAGS = {
    "pistol": (.00, .24, 0, .45, 0, 1),  # raked grip: t follows the source well
    "pistol2": (.15, .35, 0, .60, 0, 1),
    "rifle2": (.37, .44, 0, 1, 0, 1),
    "sniper": (.37, .44, 0, 1, 0, 1),
}

# T29 (B5): the SMG sources are not manifold, so the Boolean-cut magazine came out with open edges
# and non-manifold faces ("the mag mesh breaks during reload"). These weapons keep the Boolean cut of
# the body but swap the moving magazine for a closed prism over the same bounds (like pistol2's).
CLEAN_MAGS = {"smg", "smg2"}
MODEL_SUFFIX = os.environ.get("MODEL_SUFFIX", "v3")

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

def tag_normals(o, attr_name, saved, counter):
    """Carry authored corner normals through a split as a temporary attribute;
    new cap faces fall back to Blender's computed normal."""
    attr = o.data.attributes.get(attr_name)
    if attr is None:
        attr = o.data.attributes.new(attr_name, "INT", "CORNER")
    for li in range(len(o.data.loops)):
        i = counter[0]
        counter[0] += 1
        attr.data[li].value = i
        saved[i] = tuple(o.data.corner_normals[li].vector)

def restore_normals(o, attr_name, saved):
    attr = o.data.attributes.get(attr_name)
    if attr is None:
        return
    vals = [saved.get(attr.data[li].value, tuple(o.data.corner_normals[li].vector))
            for li in range(len(o.data.loops))]
    o.data.normals_split_custom_set(vals)
    o.data.attributes.remove(attr)

def object_bbox(o):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return Vector(tuple(min(p[k] for p in pts) for k in range(3))), \
           Vector(tuple(max(p[k] for p in pts) for k in range(3)))

def boxes_overlap(a, b):
    return all(a[0][k] <= b[1][k] and b[0][k] <= a[1][k] for k in range(3))

def box_cutter(box, fr):
    """Axis-aligned cutter in Blender world space, sized to the source extent.
    Widening the sides would add cap faces outside an open-sided source."""
    t0, t1, h0, h1, s0, s1 = box
    lo_pt = fr["from_canonical"](t0, h0, s0)
    hi_pt = fr["from_canonical"](t1, h1, s1)
    lo = Vector(tuple(min(lo_pt[k], hi_pt[k]) for k in range(3)))
    hi = Vector(tuple(max(lo_pt[k], hi_pt[k]) for k in range(3)))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(lo + hi) / 2)
    cutter = bpy.context.active_object
    cutter.name = "__t11_cutter"
    cutter.scale = hi - lo
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return cutter

def boolean_part(part, box, fr, exclude, claimed):
    """Cut a fused magazine out of the body with an EXACT Boolean. Both sides
    get closed cap faces at the cut, so neither a hole nor a sliver is left."""
    cutter = box_cutter(box, fr)
    cb = object_bbox(cutter)
    attr_name = "__t11_bool_id"
    saved, counter = {}, [0]
    part_objs, cpts = [], []
    for o in meshes():
        if o.name == cutter.name or o.name in exclude or not boxes_overlap(object_bbox(o), cb):
            continue
        tag_normals(o, attr_name, saved, counter)
        piece = o.copy()
        piece.data = o.data.copy()
        bpy.context.collection.objects.link(piece)
        for target, op in ((o, "DIFFERENCE"), (piece, "INTERSECT")):
            mod = target.modifiers.new("t11_exact", "BOOLEAN")
            mod.operation = op
            mod.solver = "EXACT"
            mod.object = cutter
            bpy.ops.object.select_all(action="DESELECT")
            target.select_set(True)
            bpy.context.view_layer.objects.active = target
            bpy.ops.object.modifier_apply(modifier=mod.name)
            restore_normals(target, attr_name, saved)
        if not piece.data.polygons:
            bpy.data.objects.remove(piece, do_unlink=True)
            continue
        part_objs.append(piece)
        claimed[o.name] = set(range(len(o.data.polygons)))
        cpts.extend(fr["canonical"](piece.matrix_world @ v.co) for v in piece.data.vertices)
    bpy.data.objects.remove(cutter, do_unlink=True)
    if not cpts:
        raise RuntimeError(f"part {part}: Boolean found no faces in box {box}")
    pivot = pivot_of(part, cpts, fr)
    attach_pivot(part, pivot, part_objs)
    exclude.update(o.name for o in part_objs)
    return pivot, cpts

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
            if part in STRICT_PARTS.get(fr.get("wid"), ()):
                if all(flags):
                    whole.update(group)  # T17: only islands wholly inside the box move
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
    # (1.8% pixel diff on the LMG cover). tag_normals/restore_normals carry the
    # authored normals through the split by a temporary CORNER attribute.
    attr_name = "__t11_loop_id"
    saved, counter = {}, [0]
    created = []
    for o in meshes():
        idxs = cands.get(o.name)
        if not idxs:
            continue
        before = set(bpy.context.scene.objects)
        tag_normals(o, attr_name, saved, counter)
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
        restore_normals(o, attr_name, saved)
        made = [x for x in bpy.context.scene.objects if x not in before and x.type == "MESH"]
        for x in made:
            restore_normals(x, attr_name, saved)
        created.extend(made)
    attach_pivot(part, pivot, created)
    exclude.update(o.name for o in created)
    return pivot, cpts


def edge_key(m, a, b):
    pa = tuple(round(c, 5) for c in (m @ a))
    pb = tuple(round(c, 5) for c in (m @ b))
    return (pa, pb) if pa <= pb else (pb, pa)

def boundary_keys(o):
    """Open edges by position: glTF splits vertices at hard edges, so an edge is
    open when exactly one face of this object uses that pair of positions."""
    m, vs, count = o.matrix_world, o.data.vertices, {}
    for poly in o.data.polygons:
        ids = list(poly.vertices)
        for i in range(len(ids)):
            k = edge_key(m, vs[ids[i]].co, vs[ids[(i + 1) % len(ids)]].co)
            count[k] = count.get(k, 0) + 1
    return {k for k, n in count.items() if n == 1}

def unsquash(wid):
    """T17: a node scaled non-uniformly squashes round parts into ovals
    (pistol2 is 100/88.9/100, its muzzle reads as an oval). Make it uniform at
    the largest factor; the normaliser rescales the gun to length 1 anyway.
    Box primitives (LMG belt box, bipod mount) are scaled cubes and stay as they are."""
    for o in meshes():
        if len({tuple(round(c, 6) for c in v.co) for v in o.data.vertices}) <= 8:
            continue  # a scaled cube: non-uniform on purpose, nothing round to squash
        s = [abs(x) for x in o.scale]
        if max(s) / min(s) > 1.02:
            k = max(s)
            o.scale = (k, k, k)
            print(f"T17_UNSQUASH {wid}:{o.name} -> uniform {k}")
    bpy.context.view_layer.update()

def cap_material():
    mat = bpy.data.materials.get("cap_interior") or material("cap_interior", (0.02, 0.02, 0.022), 0.3, 0.7)
    return mat

def cap_new_openings(wid, before):
    """T17: fill every edge loop that is open now but was not open in the
    source, i.e. the seams the part split created, with a dark interior cap
    hung off the same parent so it moves with its mesh."""
    report = {}
    for o in list(meshes()):
        new = [k for k in boundary_keys(o) if k not in before]
        if not new:
            continue
        inv = o.matrix_world.inverted()
        bm = bmesh.new()
        verts = {}
        def vert(p):
            if p not in verts:
                verts[p] = bm.verts.new(inv @ Vector(p))
            return verts[p]
        for a, b in new:
            va, vb = vert(a), vert(b)
            if va is not vb and bm.edges.get((va, vb)) is None:
                bm.edges.new((va, vb))
        try:
            bmesh.ops.edgeloop_fill(bm, edges=list(bm.edges), use_smooth=False)
        except RuntimeError:
            pass  # some loops are not simple rings; the triangulator below takes them
        rest = [e for e in bm.edges if not e.link_faces]
        if rest:
            bmesh.ops.triangle_fill(bm, edges=rest, use_beauty=True, use_dissolve=False)
        # Whatever is still open is an open path (a seam that ends on the
        # source's mirror plane or a Boolean sliver): fan it to its centroid.
        rest = [e for e in bm.edges if not e.link_faces]
        if rest:
            centre = bm.verts.new(sum((v.co for e in rest for v in e.verts), Vector()) / (2 * len(rest)))
            for e in rest:
                if bm.faces.get((e.verts[0], e.verts[1], centre)) is None:
                    bm.faces.new((e.verts[0], e.verts[1], centre))
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        wire = [e for e in bm.edges if not e.link_faces]
        bmesh.ops.delete(bm, geom=wire, context="EDGES")
        if not bm.faces:
            bm.free()
            report[o.name] = {"open": len(new), "capped": 0}
            continue
        mesh = bpy.data.meshes.new(o.name + "_cap")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(cap_material())
        cap = bpy.data.objects.new(o.name + "_cap", mesh)
        bpy.context.collection.objects.link(cap)
        cap.parent = o.parent
        cap.matrix_world = o.matrix_world.copy()
        report[o.name] = {"open": len(new), "capped": len(mesh.polygons)}
    bpy.context.view_layer.update()
    # A cap is one sheet, so its rim is open by construction and matches the
    # seam it closes; what is left uncapped is a new seam with no cap rim on it.
    left = 0
    for o in meshes():
        if o.name.endswith("_cap"):
            continue
        cap = bpy.data.objects.get(o.name + "_cap")
        rim = boundary_keys(cap) if cap else set()
        miss = [k for k in boundary_keys(o) if k not in before and k not in rim]
        left += len(miss)
    print("T17_CAPS " + json.dumps({"weapon": wid, "caps": report, "uncapped_new_open_edges": left}))
    return left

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
            if not m:
                continue  # Boolean can leave an empty slot; keep polygon indices stable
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

def dark_material():
    """Reuse the gun's darkest metal material for a generated magazine."""
    best, best_score = None, None
    for o in meshes():
        for m in o.data.materials:
            if not m:
                continue
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            rgb = bsdf.inputs["Base Color"].default_value[:3] if bsdf else (0.05, 0.05, 0.05)
            name = m.name.lower()
            priority = (3 if any(k in name for k in ("darkmetal", "maindark", "darkgrey")) else
                        2 if "black" in name else 1 if "metal" in name else 0)
            score = (priority, -sum(rgb) / 3)
            if best_score is None or score > best_score:
                best, best_score = m, score
    mat = best.copy() if best else material("mag_dark", (0.03, 0.03, 0.035), 0.4, 0.5)
    mat.name = "mag_dark"
    return mat

def canonical_bounds_in_box(box, fr):
    pts = [fr["canonical"](o.matrix_world @ v.co) for o in meshes() for v in o.data.vertices]
    sel = [p for p in pts if inside_box(box, p)]
    if not sel:
        raise RuntimeError(f"no source vertices in canonical box {box}")
    return tuple((min(p[k] for p in sel), max(p[k] for p in sel)) for k in range(3))

def box_from_canonical(name, box, fr, mat, bevel_ratio=0.0):
    a = fr["from_canonical"](box[0], box[2], box[4])
    b = fr["from_canonical"](box[1], box[3], box[5])
    lo = Vector(tuple(min(a[k], b[k]) for k in range(3)))
    hi = Vector(tuple(max(a[k], b[k]) for k in range(3)))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(lo + hi) / 2)
    o = bpy.context.active_object
    o.name = name
    o.scale = hi - lo
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    if bevel_ratio:
        mod = o.modifiers.new("t11_bevel", "BEVEL")
        mod.width = min(hi - lo) * bevel_ratio
        mod.segments = 2
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o

def prism_from_rings(name, rings, fr, mat):
    """One closed mesh through rectangular rings; no loose baseplate object."""
    verts = [tuple(fr["from_canonical"](*c)) for ring in rings for c in ring]
    faces = [tuple(range(4))]
    for r in range(len(rings) - 1):
        lo, hi = 4 * r, 4 * (r + 1)
        for i in range(4):
            j = (i + 1) % 4
            faces.append((lo + i, lo + j, hi + j, hi + i))
    faces.append(tuple(range(4 * (len(rings) - 1), 4 * len(rings))))
    mesh = bpy.data.meshes.new(name + "_mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    return ob

def rect_ring(t0, t1, h, s0, s1):
    return [(t0, h, s0), (t1, h, s0), (t1, h, s1), (t0, h, s1)]

def grip_slice(h, fr, tlimit=.26):
    """Source grip outline at canonical height h, before the slide begins."""
    pts = []
    for o in meshes():
        cv = [fr["canonical"](o.matrix_world @ v.co) for v in o.data.vertices]
        for p in o.data.polygons:
            tri = [cv[i] for i in p.vertices[:3]]
            hs = [c[1] for c in tri]
            if min(hs) > h or max(hs) < h:
                continue
            for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
                if abs(a[1] - b[1]) < 1e-9 or (a[1] - h) * (b[1] - h) > 0:
                    continue
                f = (h - a[1]) / (b[1] - a[1])
                pts.append((a[0] + f * (b[0] - a[0]), a[2] + f * (b[2] - a[2])))
    sel = [p for p in pts if 0 <= p[0] <= tlimit]
    if not sel:
        raise RuntimeError(f"no grip outline at canonical h={h}")
    return (min(p[0] for p in sel), max(p[0] for p in sel),
            min(p[1] for p in sel), max(p[1] for p in sel))

def clean_mag(part, cpts, fr, exclude):
    """Replace the cut magazine pieces by one closed prism spanning the same canonical bounds."""
    pivot_obj = bpy.data.objects[part]
    for child in list(pivot_obj.children):
        exclude.discard(child.name)
        bpy.data.objects.remove(child, do_unlink=True)
    ts, hs, ss = ([c[k] for c in cpts] for k in range(3))
    t0, t1, h0, h1, s0, s1 = min(ts), max(ts), min(hs), max(hs), min(ss), max(ss)
    tc, sc, dt, ds = (t0 + t1) / 2, (s0 + s1) / 2, t1 - t0, s1 - s0
    base_h = min(0.02, (h1 - h0) * 0.08)
    rings = [
        rect_ring(tc - dt * .475, tc + dt * .475, h0, sc - ds * .475, sc + ds * .475),
        rect_ring(tc - dt * .425, tc + dt * .425, h0 + base_h, sc - ds * .425, sc + ds * .425),
        rect_ring(tc - dt * .425, tc + dt * .425, h1, sc - ds * .425, sc + ds * .425),
    ]
    ob = prism_from_rings("mag_src", rings, fr, dark_material())
    ob.parent = pivot_obj
    ob.matrix_parent_inverse = pivot_obj.matrix_world.inverted()
    ob.name = part + "_mesh"
    bpy.context.view_layer.update()
    exclude.add(ob.name)

def generate_mag(wid, fr, exclude, norm):
    """Add a purpose-built magazine where the source has only grip or stock."""
    mat = dark_material()
    box = GENERATED_MAGS[wid]
    if wid == "pistol":
        # T11 r5: the grip is raked, so a vertical prism pokes through its front
        # face. Trace the source outline at several heights and inset each ring
        # by 85%; the slightly wider foot is part of the same closed mesh.
        levels = [-.28, -.18, -.08, .04, .14, .24, .32] if os.environ.get("GRIP_WIDEN") else [.02, .10, .20, .30, .40]
        slices = [grip_slice(h, fr, .36 if os.environ.get("GRIP_WIDEN") else .26) for h in levels]
        def ring(slice_h, out_h, scale):
            tlo, thi, slo, shi = slices[levels.index(slice_h)]
            tc, sc = (tlo + thi) / 2, (slo + shi) / 2
            dt, ds = (thi - tlo) * scale, (shi - slo) * scale
            return rect_ring(tc - dt / 2, tc + dt / 2, out_h,
                             sc - ds / 2, sc + ds / 2)
        rings = [ring(levels[0], levels[0] - .02 if os.environ.get("GRIP_WIDEN") else 0.0, .95)]  # baseplate: flush with the grip bottom
        rings += [ring(h, h, .85) for h in levels]
        objs = [prism_from_rings("mag_src", rings, fr, mat)]
    elif wid == "pistol2":
        if os.environ.get("GRIP_WIDEN"):
            box = (box[0], box[1] + .02, -.5, box[3], box[4], box[5])  # T30: the widened grip reaches below h=0 and slightly forward
        (t0, t1), (h0, h1), (s0, s1) = canonical_bounds_in_box(box, fr)
        tc, sc = (t0 + t1) / 2, (s0 + s1) / 2
        dt, ds, h = t1 - t0, s1 - s0, h1 - h0
        base_h = min(0.02, h * 0.08)
        # Body = 85% of the grip well, full grip height. The 95% foot is a
        # stepped part of the same closed prism, flush with the grip bottom.
        rings = [
            rect_ring(tc - dt * .475, tc + dt * .475, h0, sc - ds * .475, sc + ds * .475),
            rect_ring(tc - dt * .425, tc + dt * .425, h0 + base_h, sc - ds * .425, sc + ds * .425),
            rect_ring(tc - dt * .425, tc + dt * .425, h1, sc - ds * .425, sc + ds * .425),
        ]
        objs = [prism_from_rings("mag_src", rings, fr, mat)]
    else:
        # Sample the stock ahead of the trigger guard for its underside and
        # width, then hang a bevelled box 0.03 (normalised) below that line.
        stock = (.36, .44, .28, .72, 0, 1)
        _, (h0, _), (s0, s1) = canonical_bounds_in_box(stock, fr)
        # The sampled stock island is narrower than the gun at this station;
        # 86% of it reads as ~70% of the visible width in the view frame.
        sc, sw = (s0 + s1) / 2, (s1 - s0) * .86
        mid_t = (box[0] + box[1]) / 2
        y0 = norm(fr["from_canonical"](mid_t, h0, sc))[1]
        y1 = norm(fr["from_canonical"](mid_t, h0 + 1, sc))[1]
        bottom = h0 - .03 / (y1 - y0)  # Blender Z is glTF Y after the yaw
        objs = [box_from_canonical("mag_src", (box[0], box[1], bottom, h0 + .18,
            sc - sw / 2, sc + sw / 2), fr, mat, bevel_ratio=.12)]
    cpts = [fr["canonical"](o.matrix_world @ v.co) for o in objs for v in o.data.vertices]
    pivot = pivot_of("mag", cpts, fr)
    attach_pivot("mag", pivot, objs)
    exclude.update(o.name for o in objs)
    return pivot, cpts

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
        if f.endswith(".glb") and f != "casing.glb":
            reset()
            bpy.ops.import_scene.gltf(filepath=os.path.join(vendor, f))
            calib[f[:-4]] = measure()["modelYaw"]
    print("T3_CALIB " + json.dumps(calib))

def bounds_norm(cpts, fr, norm):
    pts = [norm(fr["from_canonical"](*c)) for c in cpts]
    return {"min": [round(min(p[k] for p in pts), 6) for k in range(3)],
            "max": [round(max(p[k] for p in pts), 6) for k in range(3)]}

# T30 (B4): at real scale a 0.19 m hand cannot wrap the thin, short source grips. With GRIP_WIDEN=1 the grip region of the
# three handguns is warped before the parts are split: wider (s), deeper front-to-back (t, rear stays flush) and longer
# downward (h). Region = canonical box below/behind (t1..t2, h1..h2) with smooth falloff; k* are the growth factors.
GRIP_WIDEN = {
    "pistol": {"t": (.22, .42), "h": (.40, .55), "kt": .30, "ks": .35, "ext": .30},
    "pistol2": {"t": (.28, .45), "h": (.50, .66), "kt": .18, "ks": .26, "ext": .14},
    "revolver": {"t": (.20, .38), "h": (.30, .45), "kt": .30, "ks": .40, "ext": .30},
}

def _smooth_fall(x, a, b):
    """1 for x <= a, 0 for x >= b, smoothstep between."""
    if x <= a: return 1.0
    if x >= b: return 0.0
    u = (x - a) / (b - a)
    return 1 - u * u * (3 - 2 * u)

def widen_grip(wid, fr):
    spec = GRIP_WIDEN[wid]
    for o in meshes():
        m, mi = o.matrix_world, o.matrix_world.inverted()
        for v in o.data.vertices:
            t, h, sd = fr["canonical"](m @ v.co)
            w = _smooth_fall(t, *spec["t"]) * _smooth_fall(h, *spec["h"])
            if w <= 0:
                continue
            # t grows from the rear (t=0 stays flush); h drops the bottom by up to `ext`, tapering to 0 at the grip top
            t2 = t * (1 + spec["kt"] * w)
            s2 = .5 + (sd - .5) * (1 + spec["ks"] * w)
            h2 = h - spec["ext"] * w * (1 - h / spec["h"][1]) if h < spec["h"][1] else h
            v.co = mi @ fr["from_canonical"](t2, h2, s2)
        o.data.update()
    bpy.context.view_layer.update()

def run_parts():
    os.makedirs(out, exist_ok=True)
    manifest = {"frame": "length 1, muzzle -Z, centred on the model bounds", "parts": {}}
    existing = os.path.join(out, "parts.json")
    if os.environ.get("PARTS_ONLY") and os.path.exists(existing):
        with open(existing, encoding="utf-8") as f:
            manifest = json.load(f)  # partial rebuild: keep the other weapons' entries
    report = {}
    # PARTS_ONLY=<id>[,<id>] rebuilds just those weapons; parts.json keeps the others.
    only = set(filter(None, os.environ.get("PARTS_ONLY", "").split(",")))
    for wid, fname in [x for x in PARTS_SOURCES.items() if not only or x[0] in only]:
        reset()
        bpy.ops.import_scene.gltf(filepath=os.path.join(src, fname))
        unsquash(wid)
        info = measure()
        fr = frame(info)
        if os.environ.get("GRIP_WIDEN") and wid in GRIP_WIDEN:
            widen_grip(wid, fr)  # the frame stays the ORIGINAL one: part boxes keep their meaning; the grip now reaches below h=0
        fr["wid"] = wid
        all_v = list(world_verts())
        before = set().union(*(boundary_keys(o) for o in meshes()))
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
        for part, box in BOOLEAN_MAGS.get(wid, {}).items():
            pivot, cpts = boolean_part(part, box, fr, exclude, claimed)
            if wid in CLEAN_MAGS:
                clean_mag(part, cpts, fr, exclude)
            entries[part] = {"pivot": list(norm(pivot)), "bounds": bounds_norm(cpts, fr, norm)}
        if wid in GENERATED_MAGS:
            pivot, cpts = generate_mag(wid, fr, exclude, norm)
            entries["mag"] = {"pivot": list(norm(pivot)), "bounds": bounds_norm(cpts, fr, norm)}
        cap_new_openings(wid, before)
        unique_materials()
        manifest["parts"][wid] = entries
        # Keep node transforms instead of baking them: export_apply re-evaluates
        # the mesh and drops custom corner normals on split components.
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"{wid}-{MODEL_SUFFIX}.glb"), export_format="GLB")
        report[wid] = {"parts": sorted(entries), "modelYaw": info["modelYaw"]}
    with open(os.path.join(out, "parts.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")
    print("T11_REPORT " + json.dumps(report))

if mode == "parts":
    run_parts()
else:
    run_t3()
