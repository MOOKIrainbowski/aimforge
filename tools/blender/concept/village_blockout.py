"""P3 map blockout: Saint-Clair-des-Haies, 140 x 140 m (GDD §9). Original layout, no real-place data.
Usage: blender --background --python tools/blender/concept/village_blockout.py -- <abs-out-dir>
Blender axes: +X east, +Y north (GDD z = -Y). Writes map_top.png and map_eye_{drop,crossroads,tower}.png.
"""
import bpy, bmesh, sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
from common import *

OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)
random.seed(1944)
STONE, ROOF, OAK, MOSS, HEDGE, SOIL, COBBLE, OLIVE = "#a69f8c", "#5b4a43", "#4a3520", "#59663d", "#34502b", "#6b5a42", "#8a8578", "#4f5a3a"


def prism(name, cx, cy, z0, w, d, h, color, rough=0.85):
    """Gable roof: ridge along Y, w across X."""
    me = bpy.data.meshes.new(name)
    hw, hd = w / 2, d / 2
    v = [(-hw, -hd, 0), (hw, -hd, 0), (hw, hd, 0), (-hw, hd, 0), (0, -hd, h), (0, hd, h)]
    f = [(0, 1, 2, 3), (0, 4, 1), (2, 5, 3), (1, 4, 5, 2), (3, 5, 4, 0)]
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = (cx, cy, z0)
    o.data.materials.append(mat(color, rough))
    return o


def house(name, x, y, w, d, floors, rot=0):
    h = 3.2 * floors
    box(name + "_walls", (x, y, h / 2), (w, d, h), STONE, 0.9)
    r = prism(name + "_roof", x, y, h, w + 0.8, d + 0.8, 2.2, ROOF)
    box(name + "_door", (x, y - d / 2 - 0.02, 1.05), (1.0, 0.08, 2.1), OAK, 0.78)
    for i in (-1, 1):
        box(name + f"_shutter{i}", (x + i * w * 0.28, y - d / 2 - 0.03, 2.0), (0.9, 0.06, 1.2), OAK, 0.78)
    box(name + "_chimney", (x + w * 0.3, y, h + 2.2), (0.7, 0.7, 2.4), STONE, 0.9)


def hedge(name, x, y, w, d, h=2.4):
    box(name + "_bank", (x, y, h * 0.35), (w, d, h * 0.7), SOIL, 0.92)
    box(name + "_leaf", (x, y, h * 0.7 + 0.5), (w * 0.92, d * 1.1, 1.3), HEDGE, 0.95)


def bush(x, y, r=2.0):
    sphere("bush", (x, y, r * 0.55), r, HEDGE, 0.95, (1, 1, 0.65))


def tree(x, y):
    cyl("trunk", (x, y, 1.1), 0.18, 2.2, OAK, 0.9, verts=8)
    sphere("crown", (x, y, 3.4), 2.1, "#4f6b36", 0.95, (1, 1, 0.8))


def crate(x, y, smoke=True):
    box("supply_crate", (x, y, 0.5), (1.6, 1.0, 1.0), OLIVE, 0.55, 0.6)
    if smoke:
        cyl("smoke", (x, y, 9), 0.7, 18, "#9ca7b2", 1.0, verts=12).scale = (1, 1, 1)


def wall(name, x, y, w, d, h=1.05):
    box(name, (x, y, h / 2), (w, d, h), STONE, 0.9)


reset()
world("#9aa8b8", 1.0)
box("ground", (0, 0, -0.1), (200, 200, 0.2), MOSS, 0.95)
box("basin_floor", (0, 0, 0.0), (140, 140, 0.02), "#6a6c45", 0.95)
# perimeter embankment + hedgerow (basin rim)
for sx, sy, w, d in ((0, 71.5, 146, 3), (0, -71.5, 146, 3), (71.5, 0, 3, 146), (-71.5, 0, 3, 146)):
    hedge("rim", sx, sy, w, d, 3.0)
# cobble crossroads plaza (x -18..18, GDD z -22..5 -> y -5..22)
box("plaza", (0, 8.5, 0.03), (36, 27, 0.06), COBBLE, 0.95)
box("lane_ns", (0, -5, 0.025), (6, 120, 0.05), SOIL, 0.95)
box("lane_ew", (0, 8.5, 0.025), (130, 5, 0.05), SOIL, 0.95)
cyl("well", (-6, 12, 0.5), 1.0, 1.0, STONE, 0.9)
box("cart", (7, 5, 0.6), (2.6, 1.3, 0.9), OAK, 0.78, rot=(0, 0, math.radians(25)))
# 1 south drop + sunken lane (GDD z +48..+65 -> y -48..-65)
hedge("lane_bankW", -8, -56, 2.2, 22); hedge("lane_bankE", 8, -56, 2.2, 22)
for x, y in ((-10, -50), (10, -52), (-11, -60), (11, -61)):
    bush(x, y, 2.0)
# 2 orchard + crate 1 (GDD x -10..20, z 15..40 -> y -15..-40)
for i in range(14):
    tree(random.uniform(-10, 20), random.uniform(-40, -15))
for x, y in ((-3, -22), (8, -31), (15, -18), (2, -36)):
    bush(x, y, 2.2)
for x, y, w, d in ((4, -26, 8, 0.5), (12, -38, 6, 0.5)):
    wall("orchard_wall", x, y, w, d)
crate(7, -27)
# 3 farmhouses (SE, NE, NW) + barn
house("farm1", 40, -48, 12, 8, 1)
house("farm2", 42, 30, 11, 9, 2)
house("farm3", -42, 25, 11, 9, 2)
house("barn", 32, -24, 14, 9, 1)
# 4 sunken hedgerow lanes W/E flanks
for side in (-1, 1):
    for k in range(6):
        hedge(f"flank{side}{k}", side * (22 + (k % 2) * 4), -45 + k * 20, 2.6, 12)
# 5 plaza low walls
wall("plaza_wall_a", -14, 17, 5, 0.5); wall("plaza_wall_b", 15, -2, 5, 0.5)
# 6 church, bell tower, cemetery wall, crate 2 (GDD z -65..-30 -> y 30..65)
box("church_nave", (0, 50, 4.5), (11, 22, 9), STONE, 0.9)
prism("church_roof", 0, 50, 9, 12, 23, 4.2, ROOF)
box("bell_tower", (0, 66, 8.5), (6, 6, 17), STONE, 0.9)
prism("tower_cap", 0, 66, 17, 6.6, 6.6, 4.5, ROOF)
box("church_door", (0, 38.96, 1.6), (2.2, 0.1, 3.2), OAK, 0.78)
wall("yard_wall_w", -20, 40, 0.6, 22, 1.1); wall("yard_wall_e", 20, 40, 0.6, 22, 1.1)
wall("yard_wall_s", 0, 29, 40, 0.6, 1.1)
for i in range(8):
    box("gravestone", (24 + (i % 4) * 2.4, 52 + (i // 4) * 3, 0.45), (0.7, 0.2, 0.9), "#8d8f8a", 0.9)
crate(-30, 50)
sun((48, 0, -35), 3.4)
sun((70, 0, 150), 0.7, "#9fb4d0")

setup_render(1600, 1600, 64)
camera((0, 0, 230), (0, 0, 0), ortho=160)
render(os.path.join(OUT, "map_top.png"))
bpy.data.objects.remove(bpy.context.scene.camera)
setup_render(1600, 900, 64)
for name, loc, tgt in (
    ("drop", (0, -60, 1.65), (0, -20, 2.0)),             # player drop, looking north up the lane
    ("crossroads", (-4, -8, 1.65), (6, 40, 4.0)),         # plaza looking at church
    ("tower", (0, 63.5, 24), (0, 5, 0.0)),               # above the tower landing, looking south
):
    camera(loc, tgt, lens=24)
    render(os.path.join(OUT, f"map_eye_{name}.png"))
    bpy.data.objects.remove(bpy.context.scene.camera)
