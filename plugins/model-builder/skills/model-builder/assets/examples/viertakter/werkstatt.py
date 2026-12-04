"""Blender workshop for the four-stroke engine: crankcase, cylinder, head and ports as real sections with baked AO.

    blender -b --factory-startup --python werkstatt.py -- --out <folder>
    node build.mjs model.js --glb <folder>/motor_static.glb

Dimensions follow the CALC block of model.js (model units, three.js coordinates). Object names must match
MODEL.asset.map in model.js (Case, Cylinder, Head, PortIn, PortEx).
"""
import os, sys
sys.path.insert(0, os.environ.get("MODEL_BUILDER_SCRIPTS", os.path.expanduser("~/.claude/skills/model-builder/scripts")))
from blender_kit import *          # noqa: E402,F403

out = args()["out"]
setup(ao_distance=0.35)

R, L, PIN_OFF, CLEAR = 0.43, 1.45, 0.30, 0.12
HEAD_Y = R + L + PIN_OFF + CLEAR            # 2.30
HEAD_H, STEM, RB = 0.55, 0.85, 0.08
CAM_Y = HEAD_Y + STEM + RB
VX = 0.24

# crankcase: hollow back half with bore, bearing, foot, boss
case = box("Case", (0, 0, -0.375), (1.7, 1.5, 0.75))
cut(case, box("t", (0, 0, -0.25), (1.4, 1.2, 0.8)))                     # cavity, open towards the cut
cut(case, cyl("t", (0, 0.75, 0), 0.445, 0.5))                           # bore into the cylinder
cut(case, cyl("t", (0, 0, -0.7), 0.11, 0.3, axis="z"))                  # main bearing
boss = cyl("boss", (0, 0, -0.77), 0.2, 0.06, axis="z")
cut(boss, cyl("t", (0, 0, -0.77), 0.11, 0.2, axis="z"))
join(case, [box("foot", (0, -0.72, -0.4), (1.95, 0.08, 0.8)), boss])

# cylinder with cooling fins: profile spun through the back half
prof = [(0.44, 0.75), (0.57, 0.75)]
y = 0.91
while y < HEAD_Y - 0.1:
    prof += [(0.57, y), (0.84, y + 0.01), (0.84, y + 0.045), (0.57, y + 0.055)]
    y += 0.12
prof += [(0.57, HEAD_Y), (0.44, HEAD_Y)]
cylo = lathe_half("Cylinder", prof)

# cylinder head: valve guides, seat pockets, plug thread, inner port channels, cam towers, bolts
head = box("Head", (0, HEAD_Y + HEAD_H / 2, -0.31), (1.5, HEAD_H, 0.62))
for x in (-VX, VX):
    cut(head, cyl("t", (x, HEAD_Y + 0.3, 0), 0.032, 0.7))
    cut(head, cone("t", (x, HEAD_Y + 0.025, 0), 0.135, 0.07, 0.06))
cut(head, cyl("t", (0, HEAD_Y + 0.3, 0), 0.045, 0.7))
cut(head, tube("t", [(-VX, HEAD_Y + 0.03, 0), (-0.3, HEAD_Y + 0.2, 0), (-0.52, HEAD_Y + 0.27, 0), (-0.85, HEAD_Y + 0.2, 0)], 0.075))
cut(head, tube("t", [(VX, HEAD_Y + 0.03, 0), (0.3, HEAD_Y + 0.2, 0), (0.52, HEAD_Y + 0.25, 0), (0.85, HEAD_Y + 0.2, 0)], 0.075))
extra = []
for x in (-VX, VX):
    tw = box("tower", (x, (CAM_Y + HEAD_Y + HEAD_H) / 2, -0.42), (0.2, CAM_Y - HEAD_Y - HEAD_H + 0.04, 0.12))
    cut(tw, cyl("t", (x, CAM_Y, -0.42), 0.04, 0.3, axis="z"))
    extra.append(tw)
for x in (-0.62, 0.62):
    for z in (-0.12, -0.5):
        extra.append(cyl("bolt", (x, HEAD_Y + HEAD_H + 0.03, z), 0.04, 0.07, verts=6))
join(head, extra)

# outer ports with open mouths
pin = hollow_tube("PortIn", [(-0.72, HEAD_Y + 0.2, 0), (-0.95, HEAD_Y + 0.3, 0), (-1.2, HEAD_Y + 0.5, 0), (-1.45, HEAD_Y + 0.62, 0)], 0.095, 0.07)
pex = hollow_tube("PortEx", [(0.72, HEAD_Y + 0.2, 0), (0.98, HEAD_Y + 0.17, 0), (1.25, HEAD_Y, 0), (1.6, HEAD_Y - 0.18, 0)], 0.095, 0.07)

for o, bev in ((case, 0.015), (cylo, 0.006), (head, 0.012), (pin, 0), (pex, 0)):
    finish(o, bevel=bev)

bake_and_export([(case, "body", 2048), (cylo, "body", 2048), (head, "body", 2048), (pin, "body", 512), (pex, "heat", 512)],
                out, "motor_static")
