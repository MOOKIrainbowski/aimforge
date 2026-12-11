"""P3 soldier model sheet: original 1944-motif infantry, 1.68 m (GDD §8, §13).
Usage: blender --background --python tools/blender/concept/soldier_sheet.py -- <out-dir>
Writes soldier_front.png, soldier_side.png, soldier_back.png, soldier_3q.png.
No real insignia: plain olive kit, no emblems, no flags.
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from common import *

OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)

CLOTH, CLOTH_D, LEATHER, STEEL, SKIN, WEBB, WOOD = "#5a6040", "#454a31", "#4a3626", "#3e4636", "#c79a7a", "#7a6f52", "#5b3d22"

reset()
world("#aab4bd", 0.9)
# ground
box("ground", (0, 0, -0.01), (6, 6, 0.02), "#5d6648", 0.95)

# legs (trousers + gaiters + boots)
for s, x in (("L", 0.1), ("R", -0.1)):
    limb(f"thigh{s}", (x, 0, 0.9), (x, 0.01, 0.5), 0.085, CLOTH)
    limb(f"shin{s}", (x, 0.01, 0.5), (x, 0, 0.14), 0.065, CLOTH)
    limb(f"gaiter{s}", (x, 0, 0.2), (x, 0, 0.1), 0.072, WEBB)
    box(f"boot{s}", (x, -0.03, 0.05), (0.1, 0.27, 0.1), LEATHER, 0.6)
# torso: tunic, belt, ammo pouches, pack, bedroll
box("tunic", (0, 0, 1.2), (0.36, 0.2, 0.48), CLOTH)
box("hips", (0, 0, 0.93), (0.34, 0.2, 0.14), CLOTH)
box("belt", (0, 0, 1.0), (0.37, 0.21, 0.05), LEATHER, 0.6)
for x in (-0.12, 0.0, 0.12):
    box("pouch", (x, -0.125, 1.02), (0.09, 0.05, 0.11), LEATHER, 0.6)
box("canteen", (0.2, 0.11, 0.98), (0.09, 0.07, 0.16), STEEL, 0.5, 0.3)
box("webbing_x1", (-0.07, -0.108, 1.22), (0.05, 0.015, 0.5), WEBB, rot=(0, math.radians(18), 0))
box("webbing_x2", (0.07, -0.108, 1.22), (0.05, 0.015, 0.5), WEBB, rot=(0, math.radians(-18), 0))
box("pack", (0, 0.17, 1.22), (0.3, 0.14, 0.34), CLOTH_D)
cyl("bedroll", (0, 0.17, 1.44), 0.055, 0.34, WEBB, rot=(0, math.radians(90), 0))
box("shovel", (0.12, 0.25, 1.15), (0.08, 0.015, 0.2), STEEL, 0.4, 0.5)
# arms (both forearms forward holding a rifle across the body, relaxed A-pose for the sheet)
for s, x in (("L", 0.23), ("R", -0.23)):
    limb(f"upper{s}", (x, 0, 1.38), (x * 1.25, 0.02, 1.12), 0.058, CLOTH)
    limb(f"fore{s}", (x * 1.25, 0.02, 1.12), (x * 1.4, -0.05, 0.88), 0.048, CLOTH)
    sphere(f"hand{s}", (x * 1.42, -0.06, 0.82), 0.045, SKIN, 0.7)
# neck + head + helmet (rounded steel pot with netting-like chin strap, no emblem)
cyl("neck", (0, 0, 1.46), 0.05, 0.08, SKIN, 0.7)
sphere("head", (0, 0, 1.55), 0.1, SKIN, 0.7, (0.9, 1.0, 1.1))
sphere("helmet", (0, 0, 1.6), 0.125, STEEL, 0.55, (1.0, 1.1, 0.78))
cyl("helmet_brim", (0, 0, 1.585), 0.17, 0.014, STEEL, 0.55, verts=32)
box("strap", (0, -0.04, 1.5), (0.19, 0.012, 0.05), LEATHER, 0.6)
# rifle slung on the right shoulder: wood stock + steel barrel (original generic bolt rifle)
box("stock", (-0.3, 0.02, 1.0), (0.05, 0.28, 0.07), WOOD, 0.6, rot=(math.radians(8), 0, 0))
limb("barrel", (-0.3, -0.12, 1.12), (-0.3, -0.5, 1.28), 0.012, STEEL, 0.35)
limb("rifle_body", (-0.3, 0.12, 0.96), (-0.3, -0.12, 1.12), 0.025, WOOD, 0.6)

sun((55, 0, 30), 3.0)
sun((60, 0, 210), 1.0, "#9fb4d0")

setup_render(800, 1200)
views = {
    "front": ((0, -9, 0.84), 1.9),
    "side": ((9, 0, 0.84), 1.9),
    "back": ((0, 9, 0.84), 1.9),
}
for name, (loc, scale) in views.items():
    camera(loc, (0, 0, 0.84), ortho=scale)
    render(os.path.join(OUT, f"soldier_{name}.png"))
    bpy.data.objects.remove(bpy.context.scene.camera)
camera((2.6, -3.2, 1.35), (0, 0, 0.85), lens=60)
render(os.path.join(OUT, "soldier_3q.png"))
