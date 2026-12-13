"""
Builds every 3D model of the site into public/models/*.glb.

    python tools/blender/build_assets.py            # all assets
    python tools/blender/build_assets.py car pine   # just some

Needs the `bpy` module (Blender as a Python package): `pip install bpy`
in a Python 3.13 virtualenv. Everything is original, generated from code.

Coordinates are three.js ones (see lib.py). Module origins match the frames
used in src/world/structures.ts:
  - circuit modules: +X along the direction of travel, +Y up, +Z towards the
    RIGHT of travel (the pit side), origin on the ground;
  - the car: -Z forward, origin at the chassis centre (0.5 above the ground).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import lib  # noqa: E402
from lib import Part  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'models')
PI = math.pi

C = dict(
    orange='#ff7a3d', cream='#f4ead8', teal='#2ec4b6', slate='#3a4152', dark='#23262f', steel='#c9cfd8',
    concrete='#d6d0c4', wood='#a4774c', woodDark='#7e5a39', straw='#e0bf6e', carbon='#2b2c35', tyre='#232329',
    gold='#ffd36b', paint='#ff7a3d', white='#f7f4ee', red='#d9583b',
)


def out(name):
    return os.path.join(OUT, f'{name}.glb')


def finish(solid, glow=None, size=512, samples=96, extra=()):
    """Bake the solid part (with a ground plane for contact shadows) and export it with its glow part."""
    g = lib.ground()
    lib.bake(solid, size, samples)
    import bpy
    bpy.data.objects.remove(g)
    objs = [solid] + ([glow] if glow else []) + list(extra)
    lib.export(out(solid.name), objs)


# ---- the car ---------------------------------------------------------------------------------------------

WHEELS = [(-0.82, 1.15), (0.82, 1.15), (-0.86, -1.05), (0.86, -1.05)]  # (right, forward), like vehicle.ts


def wheel_part(name):
    w = Part(name)
    w.cyl(0.46, 0.46, 0.42, C['tyre'], rz=PI / 2, seg=28, bevel=0.13, bseg=4)
    w.cyl(0.29, 0.29, 0.44, C['gold'], rz=PI / 2, seg=20, bevel=0.03)
    w.cyl(0.1, 0.1, 0.48, C['carbon'], rz=PI / 2, seg=10, bevel=0.02)
    for sx in (-0.212, 0.212):
        w.torus(0.37, 0.014, C['cream'], x=sx, ry=PI / 2, seg=32, rseg=5)
    for k in range(5):  # rim spokes
        a = k / 5 * 2 * PI
        w.box(0.46, 0.05, 0.05, C['gold'], 0, math.sin(a) * 0.17, math.cos(a) * 0.17, rx=-a, bevel=0.01)
    return w.build(roughness=0.85)


def car():
    lib.reset()
    import bpy
    b = Part('car')
    p, cr, cb, tl = C['paint'], '#fff1dc', C['carbon'], C['teal']
    b.box(1.5, 0.06, 3.5, cb, 0, -0.24, 0.05, bevel=0.02)                              # floor
    b.taper(0.95, 0.46, 0.72, 0.36, 1.9, p, 0, 0.04, -0.05, bevel=0.12, seg=3)        # tub
    b.taper(0.66, 0.34, 0.24, 0.15, 1.35, p, 0, 0.0, -1.67, dy1=-0.09, bevel=0.07, seg=3)  # nose
    b.cyl(0.13, 0.13, 0.03, cr, 0, 0.17, -1.35, rx=-0.08, seg=20, bevel=0.0)           # nose roundel
    for sx in (-1, 1):
        b.taper(0.44, 0.3, 0.5, 0.4, 1.25, p, sx * 0.68, -0.03, 0.28, bevel=0.1, seg=3)  # sidepod
        b.box(0.36, 0.26, 0.05, cb, sx * 0.68, -0.02, -0.36, bevel=0.02)                 # intake
        b.box(0.07, 0.02, 1.05, tl, sx * 0.68, 0.175, 0.32, bevel=0.005)                 # stripe
        # suspension wishbones
        for yy in (0.06, -0.12):
            b.box(0.5, 0.04, 0.07, cb, sx * 0.6, yy, -1.15, rz=sx * (0.08 if yy > 0 else -0.05), bevel=0.01)
            b.box(0.55, 0.04, 0.07, cb, sx * 0.62, yy, 1.05, rz=sx * (0.08 if yy > 0 else -0.05), bevel=0.01)
        b.box(0.18, 0.08, 0.05, cb, sx * 0.47, 0.32, -0.55, bevel=0.015)                 # mirror
        b.box(0.18, 0.03, 0.03, cb, sx * 0.4, 0.27, -0.55, bevel=0.005)
    b.taper(0.32, 0.28, 0.46, 0.5, 1.2, cr, 0, 0.3, 0.7, dy1=0.14, bevel=0.1, seg=3)  # engine cover
    b.box(0.24, 0.18, 0.1, cb, 0, 0.66, 0.12, bevel=0.04)                              # airbox intake
    b.box(0.05, 0.42, 0.85, p, 0, 0.58, 0.86, bevel=0.02)                              # shark fin
    b.box(0.5, 0.05, 0.72, cb, 0, 0.27, -0.27, bevel=0.02)                             # cockpit rim
    # Front wing.
    b.box(2.05, 0.06, 0.5, cr, 0, -0.27, -2.25, bevel=0.025)
    b.box(1.9, 0.05, 0.26, p, 0, -0.17, -2.12, rx=-0.35, bevel=0.02)
    for sx in (-1, 1):
        b.box(0.05, 0.3, 0.62, cb, sx * 1.03, -0.16, -2.25, bevel=0.015)
    # Rear wing.
    b.box(1.7, 0.08, 0.42, p, 0, 0.82, 1.42, bevel=0.03)
    b.box(1.7, 0.06, 0.28, cr, 0, 0.98, 1.5, rx=0.4, bevel=0.02)
    for sx in (-1, 1):
        b.box(0.06, 0.72, 0.62, cb, sx * 0.86, 0.66, 1.42, bevel=0.02)
    b.box(0.1, 0.5, 0.12, cb, 0, 0.45, 1.3, bevel=0.02)
    b.box(1.2, 0.05, 0.25, cb, 0, 0.18, 1.45, bevel=0.015)
    b.cyl(0.06, 0.07, 0.3, cb, 0, 0.12, 1.32, rx=PI / 2, seg=10, bevel=0.01)          # exhaust
    # Driver: helmet, visor, halo.
    b.sphere(0.24, cr, 0, 0.38, -0.12, seg=20, rings=12)
    b.sphere(0.2, '#1b2a4a', 0, 0.4, -0.26, sx=1.05, sy=0.5, sz=0.62, seg=16, rings=10)
    b.torus(0.245, 0.02, tl, 0, 0.38, -0.12, ry=PI / 2, seg=28, rseg=5)
    b.torus(0.36, 0.045, cb, 0, 0.45, -0.12, rx=-PI / 2, seg=18, rseg=8, arc=PI)
    b.box(0.06, 0.3, 0.06, cb, 0, 0.33, -0.48, bevel=0.02)
    body = b.build(roughness=0.4)

    glow = Part('glow-tail')
    glow.box(0.14, 0.08, 0.04, '#ff3b30', 0, -0.05, 1.62, bevel=0.01)
    glow_obj = glow.build(emissive=True)

    # Wheels as occluders during the bake (and one exported wheel).
    wheels = []
    for i, (x, f) in enumerate(WHEELS):
        w = wheel_part(f'wheel-occ{i}')
        w.location = (x, -0.04, -f)
        wheels.append(w)
    g = lib.ground(-0.5, 12, '#5a5f6b')
    lib.bake(body, 1024, 128)
    for w in wheels:
        bpy.data.objects.remove(w)
    bpy.data.objects.remove(g)

    wheel = wheel_part('wheel')
    lib.bake(wheel, 256, 32)
    lib.export(out('car'), [body, glow_obj, wheel])


# ---- start/finish gantry -------------------------------------------------------------------------------

def gantry():
    lib.reset()
    s = Part('gantry')
    gl = Part('glow')
    span, H = 4.2 + 0.9 + 1.2, 5.6
    for z in (-span, span):
        for dx, dz in ((-0.35, -0.35), (0.35, -0.35), (-0.35, 0.35), (0.35, 0.35)):
            s.box(0.14, H, 0.14, C['cream'], dx, H / 2, z + dz, bevel=0.03)
        for k in range(5):
            y = 0.6 + k * 1.0
            s.box(0.08, 1.2, 0.08, C['cream'], -0.35, y + 0.5, z, rx=0.6 if k % 2 else -0.6, bevel=0.02)
            s.box(0.08, 1.2, 0.08, C['cream'], 0.35, y + 0.5, z, rx=-0.6 if k % 2 else 0.6, bevel=0.02)
            s.box(0.7, 0.06, 0.06, C['cream'], 0, y, z - 0.35, bevel=0.015)
            s.box(0.7, 0.06, 0.06, C['cream'], 0, y, z + 0.35, bevel=0.015)
        s.box(1.1, 0.25, 1.1, C['dark'], 0, 0.12, z, bevel=0.06)
        s.cyl(0.04, 0.04, 1.6, C['steel'], 0, H + 1.6, z, seg=8)
        s.box(0.06, 0.55, 0.85, C['teal'] if z < 0 else C['orange'], 0, H + 2.1, z + (-0.45 if z < 0 else 0.45), bevel=0.02)
    length = span * 2 + 0.8
    for y, x in ((H - 0.45, -0.35), (H - 0.45, 0.35), (H + 0.45, -0.35), (H + 0.45, 0.35)):
        s.box(0.14, 0.14, length, C['cream'], x, y, 0, bevel=0.03)
    for k in range(12):
        z = -span + 0.5 + k * ((span * 2 - 1) / 11)
        s.box(0.08, 1.1, 0.08, C['cream'], 0.35, H, z, rx=0.7 if k % 2 else -0.7, bevel=0.02)
    s.box(0.12, 1.25, span * 1.6, C['orange'], -0.46, H, 0, bevel=0.05)
    for k in range(-4, 5):
        z = k * 1.05
        s.box(0.06, 0.55, 0.16, C['cream'], -0.53, H + 0.12, z - 0.12, rx=0.7, bevel=0.02)
        s.box(0.06, 0.55, 0.16, C['cream'], -0.53, H - 0.12, z - 0.12, rx=-0.7, bevel=0.02)
    squares = 24
    for k in range(squares):
        z = -span * 0.8 + (k + 0.5) * (span * 1.6 / squares)
        for r in range(2):
            s.box(0.06, 0.13, span * 1.6 / squares, C['dark'] if (k + r) % 2 else '#ffffff', -0.53, H + 0.75 + r * 0.13, z, bevel=0.0)
    for k in range(5):
        z = (k - 2) * 0.75
        s.box(0.4, 0.9, 0.5, C['dark'], -0.3, H - 1.05, z, bevel=0.06)
        s.box(0.05, 0.5, 0.05, C['dark'], -0.3, H - 0.45, z, bevel=0.01)
        for y in (H - 0.85, H - 1.25):
            gl.ico(0.15, '#ff4a3a', -0.52, y, z, sub=2)
    finish(s.build(roughness=0.6), gl.build(emissive=True), 1024, 48)


# ---- pit wall segment + timing screen unit ----------------------------------------------------------------

def pitwall():
    lib.reset()
    s = Part('pitwall')  # 3 units long, along X
    s.box(3.0, 1.0, 0.5, C['concrete'], 0, 0.5, 0, bevel=0.06)
    s.box(3.0, 0.12, 0.56, C['orange'], 0, 1.04, 0, bevel=0.03)
    for x in (-1.2, 0, 1.2):  # fence posts
        s.cyl(0.035, 0.035, 1.6, C['steel'], x, 1.9, 0.1, seg=8)
    s.box(3.0, 0.04, 0.04, C['steel'], 0, 2.68, 0.1, bevel=0.01)
    finish(s.build(roughness=0.8), None, 256, 32)


def screen_unit():
    lib.reset()
    s = Part('screen')  # the display face itself is added in the browser
    for x in (-1.2, 1.2):
        s.box(0.16, 2.4, 0.16, C['dark'], x, 2.1, 0.1, bevel=0.03)
    s.box(3.5, 2.05, 0.3, C['dark'], 0, 3.3, 0.12, bevel=0.06)
    s.box(3.5, 0.12, 0.34, C['teal'], 0, 4.36, 0.12, bevel=0.03)
    s.box(3.3, 1.85, 0.02, '#0b0e1c', 0, 3.3, -0.035, bevel=0.0)
    finish(s.build(roughness=0.5), None, 256, 32)


# ---- garages ------------------------------------------------------------------------------------------------

BW, GD, GH = 3.6, 7.0, 3.3


def garage_bay(open_bay):
    lib.reset()
    name = 'garage-open' if open_bay else 'garage'
    s = Part(name)  # front (doors) at z = -GD/2, towards the track (-Z)
    gl = Part('glow')
    s.box(BW, 0.15, GD, '#a3a4a8', 0, 0.07, 0, bevel=0.02)
    s.box(BW + 0.02, GH, 0.3, C['cream'], 0, GH / 2, GD / 2 - 0.15, bevel=0.04)
    s.box(0.3, GH, GD, C['cream'], -BW / 2, GH / 2, 0, bevel=0.04)
    s.box(BW + 0.04, 0.35, GD + 1.8, C['slate'], 0, GH + 0.17, -0.9, bevel=0.06)
    s.box(BW + 0.04, 0.42, 0.12, C['orange'], 0, GH + 0.1, -GD / 2 - 1.8, bevel=0.03)
    s.box(BW, 0.6, 0.3, C['cream'], 0, GH - 0.3, -GD / 2 + 0.15, bevel=0.04)
    gl.box(BW * 0.7, 0.06, 0.18, '#fff1d6', 0, GH - 0.02, -GD / 2 - 1.2, bevel=0.0)
    if open_bay:
        s.box(BW - 0.4, GH - 0.2, 0.1, '#d9cdb8', 0, GH / 2, GD / 2 - 0.35, bevel=0.0)
        s.box(1.6, 0.9, 0.7, C['woodDark'], -0.6, 0.6, GD / 2 - 0.8, bevel=0.04)
        s.box(0.7, 1.1, 0.5, '#d8453b', 1.2, 0.7, GD / 2 - 0.7, bevel=0.05)
        for k in range(3):
            s.box(0.6, 0.03, 0.45, C['steel'], 1.2, 0.35 + k * 0.32, GD / 2 - 0.95, bevel=0.0)
        for t in range(4):
            s.torus(0.32, 0.14, C['dark'], -1.2, 0.25 + t * 0.28, 0.6, rx=PI / 2, seg=16, rseg=8)
        s.box(0.9, 0.06, 0.4, '#8a8f9a', 0.5, 0.95, 1.2, bevel=0.01)  # trolley
        gl.box(1.4, 0.08, 0.3, '#fff1d6', 0, GH - 0.4, 0, bevel=0.0)
    else:
        s.box(BW - 0.3, GH - 0.6, 0.12, C['steel'], 0, (GH - 0.6) / 2 + 0.1, -GD / 2 + 0.32, bevel=0.02)
        for g in range(7):
            s.box(BW - 0.35, 0.05, 0.14, '#aab1bd', 0, 0.35 + g * 0.36, -GD / 2 + 0.3, bevel=0.01)
    finish(s.build(roughness=0.75), gl.build(emissive=True), 512, 48)


def garage_cap():
    """End wall + floodlight mast. +X points away from the garages."""
    lib.reset()
    s = Part('garage-cap')
    gl = Part('glow')
    s.box(0.3, GH, GD, C['cream'], 0, GH / 2, 0, bevel=0.04)
    s.cyl(0.12, 0.16, 8, C['steel'], 0.9, 4, 0, seg=10)
    s.box(1.4, 0.7, 0.4, C['dark'], 0.9, 8.1, -0.2, rx=-0.5, bevel=0.06)
    gl.box(1.2, 0.5, 0.06, '#fff6e0', 0.9, 8.05, -0.42, rx=-0.5, bevel=0.0)
    finish(s.build(), gl.build(emissive=True), 256, 32)


# ---- grandstand bay --------------------------------------------------------------------------------------

def grandstand():
    lib.reset()
    import random
    rnd = random.Random(77)
    s = Part('grandstand')  # track towards +Z; rows rise towards -Z
    gl = Part('glow')
    depth, bw = 7.0, 3.42
    seats = [C['orange'], C['teal'], C['cream'], C['gold']]
    for r in range(5):
        z = depth / 2 - 0.7 - r * 1.25
        y = 0.5 + r * 0.7
        s.box(bw, y, 1.3, C['concrete'], 0, y / 2, z, bevel=0.03)
        for k in range(6):
            x = -bw / 2 + 0.3 + k * ((bw - 0.6) / 5)
            col = seats[rnd.randrange(4)]
            s.box(0.42, 0.22, 0.4, col, x, y + 0.11, z - 0.2, bevel=0.06)
            s.box(0.42, 0.42, 0.08, col, x, y + 0.3, z + 0.02, bevel=0.03)
    s.box(bw, 5.2, 0.25, C['slate'], 0, 2.6, -depth / 2 + 0.1, bevel=0.04)
    s.box(0.2, 6.4, 0.2, C['steel'], -bw / 2 + 0.1, 3.2, -depth / 2 + 0.3, bevel=0.04)
    s.box(bw + 0.05, 0.22, depth + 0.6, C['cream'], 0, 6.2, 0.1, rx=0.16, bevel=0.05)
    s.box(bw + 0.05, 0.3, 0.1, C['orange'], 0, 5.65, depth / 2 + 0.38, rx=0.16, bevel=0.02)
    gl.box(bw * 0.6, 0.05, 0.14, '#fff1d6', 0, 5.95, 1.5, rx=0.16, bevel=0.0)
    finish(s.build(roughness=0.8), gl.build(emissive=True), 512, 48)


# ---- lamp post (+X points at the track) ------------------------------------------------------------------

def lamp():
    lib.reset()
    s = Part('lamp')
    gl = Part('glow')
    s.cyl(0.09, 0.14, 5.6, C['slate'], 0, 2.8, 0, seg=10)
    s.cyl(0.22, 0.25, 0.3, C['slate'], 0, 0.15, 0, seg=10)
    s.box(1.7, 0.12, 0.12, C['slate'], 0.8, 5.5, 0, bevel=0.03)
    s.box(0.7, 0.2, 0.36, C['dark'], 1.55, 5.42, 0, bevel=0.06)
    gl.box(0.55, 0.06, 0.26, '#ffe7b8', 1.55, 5.3, 0, bevel=0.0)
    finish(s.build(roughness=0.6), gl.build(emissive=True), 256, 32)


# ---- pier (one 2.1-unit section along +X) + end lantern --------------------------------------------------

def pier():
    lib.reset()
    s = Part('pier')
    planks = 5
    for k in range(planks):
        x = -1.05 + (k + 0.5) * 0.42
        s.box(0.38, 0.14, 2.3, C['wood'] if k % 3 else '#b4875a', x, 0, 0, bevel=0.03)
    for z in (-1.1, 1.1):
        s.cyl(0.12, 0.14, 6.0, C['woodDark'], 0, -3.0, z, seg=8)
        s.cyl(0.1, 0.1, 0.8, C['woodDark'], 0, 0.4, z, seg=8)
        s.box(2.1, 0.08, 0.08, C['woodDark'], 0, 0.7, z, bevel=0.02)  # rope rail
    finish(s.build(roughness=0.9), None, 256, 32)


def pier_end():
    lib.reset()
    s = Part('pier-end')
    gl = Part('glow')
    s.cyl(0.07, 0.07, 1.8, C['woodDark'], -0.1, 0.9, 1.0, seg=8)
    s.box(0.4, 0.45, 0.4, C['dark'], -0.1, 1.95, 1.0, bevel=0.05)
    s.cone(0.32, 0.25, C['dark'], -0.1, 2.3, 1.0, seg=4, ry=PI / 4)
    gl.box(0.3, 0.32, 0.3, '#ffcf7a', -0.1, 1.95, 1.0, bevel=0.0)
    # Ring buoy hanging on the post.
    s.torus(0.25, 0.07, C['orange'], -0.1, 1.2, 0.88, seg=18, rseg=8)
    finish(s.build(), gl.build(emissive=True), 256, 32)


# ---- beach shack (+X faces the water) ----------------------------------------------------------------------

def shack():
    lib.reset()
    s = Part('shack')
    gl = Part('glow')
    for x, z in ((-1.5, -1.5), (1.5, -1.5), (-1.5, 1.5), (1.5, 1.5)):
        s.cyl(0.12, 0.14, 1.0, C['woodDark'], x, 0.5, z, seg=8)
    for k in range(9):  # floor planks
        s.box(3.8, 0.2, 0.4, C['wood'] if k % 2 else '#b4875a', 0, 1.05, -1.7 + k * 0.425, bevel=0.03)
    for z in (-1.6, 1.6):
        s.box(3.2, 2.2, 0.15, '#c79a63', 0, 2.2, z, bevel=0.03)
    s.box(0.15, 2.2, 3.4, '#c79a63', -1.6, 2.2, 0, bevel=0.03)
    s.box(0.5, 1.0, 3.2, C['woodDark'], 1.5, 1.65, 0, bevel=0.04)
    s.box(0.7, 0.08, 3.4, C['cream'], 1.55, 2.2, 0, bevel=0.02)
    s.cone(3.4, 1.8, C['straw'], 0, 4.15, 0, ry=PI / 4, seg=4)
    s.cone(3.6, 0.25, '#c9a557', 0, 3.3, 0, ry=PI / 4, seg=4)
    s.box(1.6, 0.1, 3.8, C['orange'], 2.2, 3.05, 0, rz=-0.35, bevel=0.03)
    for k in range(5):  # awning stripes
        s.box(1.62, 0.11, 0.3, C['cream'], 2.2, 3.05, -1.5 + k * 0.75, rz=-0.35, bevel=0.0)
    s.box(0.12, 2.3, 0.6, C['teal'], -1.85, 1.9, 0.9, rx=0.12, bevel=0.05)  # surfboard
    s.box(0.1, 0.5, 1.8, C['cream'], 1.75, 3.55, 0, rz=-0.35, bevel=0.03)   # sign board (blank)
    s.cyl(0.15, 0.15, 0.6, C['tyre'], 1.4, 2.55, 0.9, seg=10)                # a little stool / jar
    for k in range(9):
        z = -1.7 + k * 0.425
        col = '#ffd36b' if k % 3 == 0 else '#ff9a6b' if k % 3 == 1 else '#8fe6d8'
        gl.ico(0.08, col, 2.0, 3.15 - math.sin(k / 8 * PI) * 0.18, z, sub=1)
    finish(s.build(roughness=0.85), gl.build(emissive=True), 512, 48)


# ---- observatory ---------------------------------------------------------------------------------------------

def observatory():
    lib.reset()
    s = Part('observatory')
    gl = Part('glow')
    s.cyl(4.2, 4.4, 0.4, C['concrete'], 0, 0.2, 0, seg=28, bevel=0.06)
    s.cyl(2.8, 3.0, 2.6, C['cream'], 0, 1.7, 0, seg=28, bevel=0.05)
    s.cyl(3.05, 3.05, 0.25, C['orange'], 0, 3.05, 0, seg=28, bevel=0.04)
    s.sphere(2.9, '#e9edf3', 0, 3.1, 0, seg=32, rings=16, upper_only=True)
    s.box(0.9, 0.2, 3.0, C['dark'], 0, 5.0, 1.1, rx=-0.55, bevel=0.05)
    s.cyl(0.32, 0.4, 3.2, C['slate'], 0, 5.1, 1.6, rx=0.9, seg=14)
    s.box(1.0, 1.7, 0.2, C['woodDark'], 0, 1.25, -2.95, bevel=0.04)
    s.torus(3.9, 0.05, C['steel'], 0, 1.2, 0, rx=PI / 2, seg=40, rseg=6)
    for k in range(14):
        a = k / 14 * 2 * PI
        s.cyl(0.04, 0.04, 1.0, C['steel'], math.cos(a) * 3.9, 0.7, math.sin(a) * 3.9, seg=6, bevel=0.0)
    for k in range(5):
        a = k / 5 * 2 * PI + 0.6
        gl.box(0.5, 0.6, 0.12, '#ffd89a', math.cos(a) * 2.95, 2.0, math.sin(a) * 2.95, ry=-a + PI / 2, bevel=0.0)
    gl.ico(0.18, '#ff5a4a', 0, 6.05, 0, sub=2)
    gl.box(0.6, 0.05, 2.6, '#9fd0ff', 0, 4.98, 1.1, rx=-0.55, bevel=0.0)
    finish(s.build(roughness=0.55), gl.build(emissive=True), 1024, 48)


# ---- launch pad + rocket -------------------------------------------------------------------------------------

def launchpad():
    lib.reset()
    s = Part('launchpad')
    gl = Part('glow')
    s.cyl(5.2, 5.6, 0.5, '#bfb9ae', 0, 0.1, 0, seg=32, bevel=0.06)
    for k in range(24):
        a = k / 24 * 2 * PI
        s.box(0.9, 0.06, 0.4, C['gold'] if k % 2 else C['dark'], math.cos(a) * 4.7, 0.37, math.sin(a) * 4.7, ry=-a, bevel=0.0)
    s.cyl(1.5, 1.5, 0.5, C['dark'], 0, 0.55, 0, seg=20)
    tx, H = 3.0, 11
    for dx, dz in ((-0.5, -0.5), (0.5, -0.5), (-0.5, 0.5), (0.5, 0.5)):
        s.box(0.16, H, 0.16, C['red'], tx + dx, H / 2, dz, bevel=0.03)
    for k in range(10):
        s.box(0.08, 1.4, 0.08, C['red'], tx + 0.5, 0.8 + k * 1.05, 0, rx=0.75 if k % 2 else -0.75, bevel=0.02)
        s.box(0.08, 1.4, 0.08, C['red'], tx - 0.5, 0.8 + k * 1.05, 0, rx=-0.75 if k % 2 else 0.75, bevel=0.02)
        s.box(1.0, 0.06, 1.0, C['red'], tx, 0.8 + k * 1.05, 0, bevel=0.0) if k % 3 == 0 else None
    s.box(2.0, 0.2, 0.5, C['red'], tx - 1.2, 7.5, 0, bevel=0.04)
    gl.ico(0.16, '#ff5a4a', tx, H + 0.2, 0, sub=2)

    r = Part('rocket')
    r.cyl(0.85, 0.95, 6, C['white'], 0, 3.8, 0, seg=24, bevel=0.05)
    r.cone(0.85, 2.2, C['orange'], 0, 7.9, 0, seg=24)
    r.cyl(0.87, 0.87, 0.35, C['orange'], 0, 5.4, 0, seg=24, bevel=0.03)
    r.cyl(0.6, 0.85, 0.8, C['dark'], 0, 0.6, 0, seg=20, bevel=0.03)
    for k in range(4):
        a = k / 4 * 2 * PI
        r.taper(0.12, 1.6, 0.06, 0.7, 1.0, C['orange'], math.cos(a) * 0.95, 1.6, math.sin(a) * 0.95, ry=-a + PI / 2, dy1=-0.4, bevel=0.03)
    r.cyl(0.3, 0.3, 0.1, '#9fd0ff', 0, 5.9, 0.86, rx=PI / 2, seg=16, bevel=0.02)
    r.torus(0.3, 0.05, C['steel'], 0, 5.9, 0.9, seg=20, rseg=6)
    rocket = r.build(roughness=0.4)

    pad = s.build(roughness=0.7)
    g = lib.ground()
    lib.bake(pad, 512, 48)
    lib.bake(rocket, 512, 48)
    import bpy
    bpy.data.objects.remove(g)
    lib.export(out('launchpad'), [pad, gl.build(emissive=True), rocket])


# ---- vegetation + rocks (instanced in the browser) ------------------------------------------------------------

def pine(snowy):
    lib.reset()
    name = 'pine-snowy' if snowy else 'pine'
    s = Part(name)
    s.cyl(0.13, 0.18, 1.0, '#7a5236', 0, 0.45, 0, seg=7, bevel=0.0)
    greens = ['#3c7550', '#447d57', '#eef3f8'] if snowy else ['#3d7a48', '#47884f', '#529457']
    s.cone(1.05, 1.6, greens[0], 0, 1.45, 0, seg=9)
    s.cone(0.82, 1.35, greens[1], 0, 2.2, 0, ry=0.4, seg=9)
    s.cone(0.56, 1.15, greens[2], 0, 2.9, 0, ry=0.9, seg=9)
    if snowy:
        s.cone(0.86, 0.35, '#f3f6fa', 0, 2.05, 0, ry=0.4, seg=9)
    finish(s.build(roughness=0.9, smooth_angle=50), None, 256, 32)


def palm():
    lib.reset()
    s = Part('palm')
    x = y = lean = 0.0
    for i in range(6):
        h = 0.75
        lean += 0.07
        r = 0.2 - i * 0.017
        s.cyl(r * 0.9, r, h, '#a17b53' if i % 2 else '#8f6a46', x, y + h / 2, 0, rz=-lean, seg=8, bevel=0.03)
        x += math.sin(lean) * h
        y += math.cos(lean) * h
    for k in range(8):
        a = k / 8 * 2 * PI + 0.2
        pts = []
        L = 2.5 + (k % 3) * 0.25
        for j in range(7):
            t = j / 6
            d = t * L
            pts.append((x + math.cos(a) * d, y + 0.35 * math.sin(t * PI * 0.8) - t * t * 1.3, math.sin(a) * d))
        s.strip(pts, 0.75, 0.06, '#4fae5a' if k % 2 else '#3f9a4c')
    for k in range(3):
        a = k / 3 * 2 * PI
        s.ico(0.13, '#6b4a2b', x + math.cos(a) * 0.18, y - 0.15, math.sin(a) * 0.18, sub=1)
    finish(s.build(roughness=0.85, smooth_angle=60), None, 256, 32)


def rock():
    lib.reset()
    s = Part('rock')
    s.ico(0.8, '#ffffff', 0, 0, 0, sub=1, sy=0.7, jitter=0.22, seed=5)
    finish(s.build(roughness=0.95, smooth_angle=35), None, 128, 32)


def satellite():
    lib.reset()
    s = Part('satellite')
    s.box(0.9, 0.9, 1.3, '#e8c15a', bevel=0.08)
    for sx in (-1, 1):
        s.box(3.2, 0.05, 0.9, '#3a5fb8', sx * 2.1, 0, 0, bevel=0.01)
        s.box(0.6, 0.06, 0.06, C['steel'], sx * 0.75, 0, 0, bevel=0.0)
    s.cyl(0.05, 0.05, 0.8, '#d9d9d9', 0, 0.8, 0, seg=6, bevel=0.0)
    s.cyl(0.45, 0.05, 0.3, '#f2f2f2', 0, 1.25, 0, seg=16, bevel=0.0)
    obj = s.build(roughness=0.4)
    lib.bake(obj, 128, 24)
    lib.export(out('satellite'), [obj])


ASSETS = {
    'car': car,
    'gantry': gantry,
    'pitwall': pitwall,
    'screen': screen_unit,
    'garage': lambda: garage_bay(False),
    'garage-open': lambda: garage_bay(True),
    'garage-cap': garage_cap,
    'grandstand': grandstand,
    'lamp': lamp,
    'pier': pier,
    'pier-end': pier_end,
    'shack': shack,
    'observatory': observatory,
    'launchpad': launchpad,
    'pine': lambda: pine(False),
    'pine-snowy': lambda: pine(True),
    'palm': palm,
    'rock': rock,
    'satellite': satellite,
}

if __name__ == '__main__':
    names = sys.argv[1:] or list(ASSETS)
    for n in names:
        print(f'[{n}]')
        ASSETS[n]()
