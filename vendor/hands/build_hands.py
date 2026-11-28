"""Builds vendor/hands/arms.glb: the CC0 "fps arms (rigged only)" rig posed onto every weapon.

    blender --background "FPS ARMS RIG 1.blend" --python vendor/hands/build_hands.py -- \
        <models_dir> <weapons.json> <out.glb> [<render_dir>]

`weapons.json` is exported from core/weapons.js (id, model, modelYaw, viewLength, viewOffsetY, cls).

Why this shape: one rest pose fitted at runtime cannot hold twelve different guns (T4 rounds 1-3). Here each
weapon is placed exactly as the game's viewmodel shows it at hip fire, the rig's eye is put on the game camera,
and the rig's own IK controls (hand.R/L.control) are moved onto that weapon's grip and support points. The
solved pose is baked into two clips per weapon, `hold_<id>` and `reload_<id>` (support hand off the gun), which
core/hands.js plays. All spaces below are Blender world space = the viewmodel group's space at hip, FOV 96,
converted glTF -> Blender as (x, y, z)_gltf -> (x, -z, y).
"""
import bpy, json, math, os, sys
from mathutils import Matrix, Vector

models_dir, weapons_json, out_glb = sys.argv[sys.argv.index("--") + 1:][:3]
render_dir = (sys.argv[sys.argv.index("--") + 1:] + [None] * 4)[3]
ONLY = set(filter(None, os.environ.get("HANDS_ONLY", "").split(",")))  # iterate on a few weapons
WEAPONS = json.load(open(weapons_json))

RIG_SCALE = 0.27          # rig units -> viewmodel units; sets arm reach and hand size vs. the guns
RIG_EYE = Vector((0, 0, 1.19))  # the source file's camera, i.e. the rig's eye, in rig space
HIP_X, HIP_Y, HIP_DEPTH = 0.4, -0.58, -0.62  # core/viewmodel.js
CURL = {"pistol": 1.15, "default": 1.05}     # finger curl (radians) around a grip
SUPPORT_CURL = 0.75
SHOULDER_DROP = 0.12

arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
# The source file keeps a "T-Pose" action on the rig; left assigned, every evaluation would reset our pose.
if arm.animation_data:
    arm.animation_data.action = None
for act in list(bpy.data.actions):
    bpy.data.actions.remove(act)
body = next(o for o in bpy.data.objects if o.type == "MESH")
for o in list(bpy.data.objects):
    if o.type in {"LIGHT"}:
        bpy.data.objects.remove(o)
cam = next((o for o in bpy.data.objects if o.type == "CAMERA"), None)
# The source material exports as metallic and untextured, which reads as black-and-white chrome
# next to the viewmodel light. A plain matte skin tone instead.
for slot in body.material_slots:
    bsdf = slot.material and slot.material.node_tree and slot.material.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.72, 0.55, 0.45, 1)
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.75

def camera_for(w):
    # The group sits at (HIP_X, HIP_Y + viewOffsetY, HIP_DEPTH) from the camera, so the camera sits at minus that.
    gx, gy, gz = -HIP_X, -(HIP_Y + w["viewOffsetY"]), -HIP_DEPTH
    return Vector((gx, -gz, gy))

# The rig is placed once (for viewOffsetY = 0); per-weapon offsets move the shoulder roots in the pose.
base_cam = camera_for({"viewOffsetY": 0})
arm.scale = (RIG_SCALE,) * 3
arm.location = base_cam - RIG_SCALE * RIG_EYE
bpy.context.view_layer.update()

pb = arm.pose.bones
def rest_frame(hand):
    """Hand frame in armature space at rest: f = wrist->knuckles, s = pinky->index knuckle."""
    h = arm.data.bones[hand]
    f = (h.tail_local - h.head_local).normalized()
    side = hand[-1]
    s = (arm.data.bones[f"palm_index.{side}"].tail_local - arm.data.bones[f"palm_pinky.{side}"].tail_local)
    s = (s - f * s.dot(f)).normalized()
    return Matrix((f, s, f.cross(s))).transposed()

REST = {side: rest_frame(f"hand.{side}") for side in "RL"}
# Wrist -> palm centre (halfway to the middle knuckle), in each hand's rest frame.
PALM = {side: REST[side].inverted() @ ((arm.data.bones[f"palm_middle.{side}"].tail_local - arm.data.bones[f"hand.{side}"].head_local) * 0.55)
        for side in "RL"}
TO_ARM = arm.matrix_world.inverted()
ROT_TO_ARM = TO_ARM.to_3x3().normalized()

def desired_frame(f, s):
    f = Vector(f).normalized()
    s = Vector(s)
    s = (s - f * s.dot(f)).normalized()
    return Matrix((f, s, f.cross(s))).transposed()

def place_control(side, world_pos, f_world, s_world):
    """Puts hand.<side>.control (the IK target the hand hangs off) at world_pos with the hand facing f/s."""
    ctrl = pb[f"hand.{side}.control"]
    want = desired_frame(ROT_TO_ARM @ Vector(f_world), ROT_TO_ARM @ Vector(s_world))
    rot = want @ REST[side].inverted()          # rest hand frame -> wanted, in armature space
    rest = arm.data.bones[f"hand.{side}.control"].matrix_local
    m = rot.to_4x4() @ Matrix.Translation(-rest.translation) @ rest
    # world_pos is where the palm should be; the control sits at the wrist behind it.
    m.translation = TO_ARM @ Vector(world_pos) - want @ PALM[side]
    ctrl.matrix = m

def curl(side, amount):
    for finger in ("index", "middle", "ring", "pinky"):
        b = pb[f"f_{finger}.01.{side}"]
        b.rotation_mode = "XYZ"
        ax = os.environ.get("CURL_AXIS", "X")
        sign = -1 if ax.startswith("-") else 1
        e = [0, 0, 0]
        e["XYZ".index(ax[-1])] = sign * amount
        b.rotation_euler = e
    t = pb[f"thumb.02.{side}"]
    t.rotation_mode = "XYZ"
    t.rotation_euler = (amount * 0.5, 0, 0)

def shift_shoulders(dz_world):
    d = ROT_TO_ARM @ Vector((0, 0, dz_world))
    for side in "RL":
        c = pb[f"clavicle.{side}"]
        c.matrix = Matrix.Translation(d) @ arm.data.bones[f"clavicle.{side}"].matrix_local

def reset_pose():
    for b in pb:
        b.matrix_basis = Matrix.Identity(4)

def load_weapon(w):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(models_dir, w["model"] + ".glb"))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new("weapon_root", None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    root.rotation_euler = (0, 0, w["modelYaw"])  # glTF yaw about Y == Blender yaw about Z
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == "MESH"]
    vs = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    k = w["viewLength"] / (hi.y - lo.y)  # game normalises length along glTF Z = Blender Y, then scales by viewLength
    c = (lo + hi) / 2
    root.matrix_world = Matrix.Translation(-c * k) @ Matrix.Scale(k, 4) @ root.matrix_world
    bpy.context.view_layer.update()
    vs = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
    return root, new, vs

def grips(w, vs):
    """Right hand on the pistol grip, left hand under the handguard (or cupping the right on handguns)."""
    L = w["viewLength"]
    zmax = max(v.z for v in vs)
    def lowest(t0, t1):
        sel = [v for v in vs if t0 * L <= v.y <= t1 * L]
        return min(sel, key=lambda v: v.z)
    pistol = w["cls"] == "pistol"
    # Long guns: behind the magazine (which is often the lowest part) and in front of the stock.
    g = lowest(-0.5, 0.0) if pistol else lowest(-0.36, -0.12)
    # Handguns: hold high on the grip (web of the hand under the slide) so the hand shows at hip.
    right = Vector((0.0, g.y + 0.02 * L, g.z + (0.78 if pistol else 0.38) * (zmax - g.z)))
    if pistol:
        left = right + Vector((-0.05, -0.01, -0.035))
    else:
        band = [v for v in vs if 0.16 * L <= v.y <= 0.28 * L] or [v for v in vs if v.y >= 0]
        lz = min(v.z for v in band)
        left = Vector((0.0, sum(v.y for v in band) / len(band), lz - 0.012))
    under = Vector((0.0, -0.02 * L, min(v.z for v in vs) - 0.12))  # reload: support hand drops below the gun
    return right, left, under, pistol

def bake(name):
    arm.animation_data_create()
    arm.animation_data.action = None
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.nla.bake(frame_start=1, frame_end=1, only_selected=False, visual_keying=True,
                     clear_constraints=False, use_current_action=False, bake_types={"POSE"})
    act = arm.animation_data.action
    act.name = name
    act.use_fake_user = True
    arm.animation_data.action = None
    bpy.ops.object.mode_set(mode="OBJECT")

def render(path):
    if not render_dir:
        return
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x, scene.render.resolution_y = int(os.environ.get("HANDS_W", 480)), int(os.environ.get("HANDS_H", 270))
    scene.render.resolution_percentage = 100
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

if cam and render_dir:
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle_y = math.radians(96)
    cam.data.clip_start = 0.01
    cam.rotation_euler = (math.radians(90), 0, 0)  # look down +Y
    bpy.context.scene.camera = cam

report = {}
for w in WEAPONS:
    if ONLY and w["id"] not in ONLY:
        continue
    root, objs, vs = load_weapon(w)
    right, left, under, pistol = grips(w, vs)
    cam_pos = camera_for(w)
    if cam and render_dir:
        cam.location = cam_pos
    for clip, left_pos in (("hold", left), ("reload", under)):
        reset_pose()
        # Shoulders a little below the eye line so no shoulder mass enters the bottom corner.
        shift_shoulders(cam_pos.z - base_cam.z - SHOULDER_DROP)
        # Right hand: knuckles across the back of the grip to the left, index on top.
        place_control("R", right, (-0.8, 0.45, -0.1), (0.0, 0.25, 1.0))
        if pistol and clip == "hold":
            place_control("L", left, (0.9, 0.35, 0.1), (0.0, 0.2, 1.0))
        elif clip == "hold":
            # Support hand under the handguard, palm up, knuckles over the right side, index forward.
            place_control("L", left, (1.0, 0.1, 0.45), (0.0, 1.0, 0.0))
        else:
            place_control("L", left_pos, (0.3, 0.6, -0.6), (0.0, 0.3, 1.0))
        curl("R", CURL["pistol" if pistol else "default"])
        curl("L", SUPPORT_CURL if clip == "hold" else 0.3)
        bpy.context.view_layer.update()
        bake(f"{clip}_{w['id']}")
        if clip == "hold" and render_dir:
            render(os.path.join(render_dir, f"{w['id']}.png"))
    hr = arm.matrix_world @ pb["hand.R"].head
    sh = arm.matrix_world @ pb["upper_arm.R"].head
    report[w["id"]] = {"cam": [round(v, 3) for v in cam_pos], "right": [round(v, 3) for v in right], "left": [round(v, 3) for v in left],
                       "handR": [round(v, 3) for v in hr], "shoulderR": [round(v, 3) for v in sh],
                       "wlo": [round(min(v[i] for v in vs), 3) for i in range(3)], "whi": [round(max(v[i] for v in vs), 3) for i in range(3)]}
    for o in objs + [root]:
        bpy.data.objects.remove(o, do_unlink=True)

reset_pose()
# Each clip is a single held pose; keep the exporter from sampling the file's 250-frame range.
bpy.context.scene.frame_start = bpy.context.scene.frame_end = 1
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
body.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=out_glb, export_format="GLB", use_selection=True, export_animations=True,
                          export_animation_mode="ACTIONS", export_skins=True)
print("HANDS_REPORT " + json.dumps(report))
