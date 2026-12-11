"""Shared helpers for P3 concept renders (Blender 5.3, background mode)."""
import bpy, math
from mathutils import Vector


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


_mats = {}


def mat(hex_color, rough=0.8, metal=0.0):
    key = (hex_color, rough, metal)
    if key not in _mats:
        m = bpy.data.materials.new(hex_color)
        m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
        p.inputs["Roughness"].default_value = rough
        p.inputs["Metallic"].default_value = metal
        _mats[key] = m
    return _mats[key]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()


def box(name, loc, size, color, rough=0.8, metal=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    o.data.materials.append(mat(color, rough, metal))
    return o


def cyl(name, loc, r, h, color, rough=0.8, metal=0.0, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat(color, rough, metal))
    return o


def sphere(name, loc, r, color, rough=0.8, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=r, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat(color, rough))
    return o


def limb(name, a, b, r, color, rough=0.85):
    """Tapered-free capsule-ish cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl(name, (a + b) / 2, r, d.length, color, rough)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    bpy.ops.object.shade_smooth()
    return o


def world(color_hex, strength=1.0):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (*srgb(color_hex), 1)
    bg.inputs[1].default_value = strength


def sun(rot_deg, energy=3.0, color="#fff1d6"):
    bpy.ops.object.light_add(type="SUN", rotation=[math.radians(v) for v in rot_deg])
    s = bpy.context.object
    s.data.energy = energy
    s.data.color = srgb(color)
    s.data.angle = math.radians(4)
    return s


def camera(loc, target, ortho=None, lens=35):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.object
    c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if ortho:
        c.data.type = "ORTHO"
        c.data.ortho_scale = ortho
    else:
        c.data.lens = lens
    c.data.clip_end = 400
    bpy.context.scene.camera = c
    return c


def setup_render(w, h, samples=48):
    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.image_settings.file_format = "PNG"
    try:
        s.eevee.taa_render_samples = samples
    except Exception:
        pass
    s.view_settings.view_transform = "Standard"


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
