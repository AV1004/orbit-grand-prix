"""
Tiny modelling + baking toolkit on top of Blender's Python API (bpy).

Everything is AUTHORED IN THREE.JS COORDINATES (+Y up, cars face -Z) and
exported without axis conversion, so the numbers here match the numbers in
src/. Primitives mirror three.js ones (cylinders and cones along +Y).

Pipeline per asset:
  1. build pieces into one bmesh, a material per colour, bevel the edges;
  2. smooth shading with sharp edges above ~40 deg;
  3. Smart-UV unwrap, then bake DIFFUSE (colour x direct x indirect) under a
     plain white sky: soft ambient occlusion + bounce light, baked into one
     texture (the "baked" look). The live sun is added in the browser;
  4. swap in a single material with that texture and export GLB (WebP).
Glow parts (bulbs, windows) are kept as separate objects named "glow*"
with an emissive colour; the site drives their brightness for night mode.
"""
import math
import os

import bpy  # must come first: it provides bmesh and mathutils
import bmesh
from mathutils import Euler, Matrix, Vector

Z_TO_Y = Matrix.Rotation(-math.pi / 2, 4, 'X')  # blender primitives are along Z; three's along Y


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 6
    world = bpy.data.worlds.new('white-sky')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (1, 1, 1, 1)
    bg.inputs[1].default_value = 1.0
    scene.world = world


def hex_rgb(h):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    # sRGB -> linear (Blender colours are linear)
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


class Part:
    """Collects pieces for one object. Colour per piece; bevel per piece."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.colors = []  # hex per material index

    def _mat_index(self, color):
        if color not in self.colors:
            self.colors.append(color)
        return self.colors.index(color)

    def _add(self, tmp, color, x, y, z, rx, ry, rz, sx, sy, sz, bevel, segments):
        if bevel > 0:
            edges = [e for e in tmp.edges if not e.is_boundary]
            if edges:
                bmesh.ops.bevel(tmp, geom=edges, offset=bevel, segments=segments, profile=0.5,
                                affect='EDGES', clamp_overlap=True)
        m = Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZYX').to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1))
        bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
        idx = self._mat_index(color)
        for f in tmp.faces:
            f.material_index = idx
        me = bpy.data.meshes.new('tmp')
        tmp.to_mesh(me)
        tmp.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        return self

    # --- primitives (three.js-like signatures) -------------------------------------------------
    def box(self, w, h, d, color, x=0, y=0, z=0, rx=0, ry=0, rz=0, bevel=0.04, seg=2):
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        bmesh.ops.scale(tmp, vec=(w, h, d), verts=tmp.verts)
        bevel = min(bevel, min(w, h, d) * 0.45)
        return self._add(tmp, color, x, y, z, rx, ry, rz, 1, 1, 1, bevel, seg)

    def taper(self, w0, h0, w1, h1, length, color, x=0, y=0, z=0, rx=0, ry=0, rz=0, dy1=0.0, bevel=0.05, seg=2):
        """Box from z=+length/2 (w0 x h0) to z=-length/2 (w1 x h1, raised by dy1)."""
        tmp = bmesh.new()
        v = []
        for (ww, hh, zz, oy) in ((w0, h0, length / 2, 0.0), (w1, h1, -length / 2, dy1)):
            for sx_, sy_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v.append(tmp.verts.new((sx_ * ww / 2, sy_ * hh / 2 + oy, zz)))
        faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        for f in faces:
            tmp.faces.new([v[i] for i in f])
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        bevel = min(bevel, min(w1, h1) * 0.4)
        return self._add(tmp, color, x, y, z, rx, ry, rz, 1, 1, 1, bevel, seg)

    def cyl(self, r_top, r_bot, h, color, x=0, y=0, z=0, rx=0, ry=0, rz=0, seg=16, bevel=0.03, bseg=2):
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=seg, radius1=r_bot, radius2=r_top, depth=h)
        bmesh.ops.transform(tmp, matrix=Z_TO_Y, verts=tmp.verts)
        if bevel > 0:
            # bevel only the rim edges (between cap and side), not the side seams
            rim = [e for e in tmp.edges if len(e.link_faces) == 2 and
                   abs(e.link_faces[0].normal.angle(e.link_faces[1].normal)) > 0.6]
            bmesh.ops.bevel(tmp, geom=rim, offset=min(bevel, h * 0.3, min(r_top, r_bot) * 0.4 + 1e-4),
                            segments=bseg, profile=0.5, affect='EDGES', clamp_overlap=True)
        return self._add(tmp, color, x, y, z, rx, ry, rz, 1, 1, 1, 0, 0)

    def cone(self, r, h, color, x=0, y=0, z=0, rx=0, ry=0, rz=0, seg=12, sx=1, sz=1):
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=0.0, depth=h)
        bmesh.ops.transform(tmp, matrix=Z_TO_Y, verts=tmp.verts)
        return self._add(tmp, color, x, y, z, rx, ry, rz, sx, 1, sz, 0, 0)

    def sphere(self, r, color, x=0, y=0, z=0, sx=1, sy=1, sz=1, seg=16, rings=10, upper_only=False, rx=0, ry=0, rz=0):
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=seg, v_segments=rings, radius=r)
        bmesh.ops.transform(tmp, matrix=Z_TO_Y, verts=tmp.verts)
        if upper_only:
            bmesh.ops.delete(tmp, geom=[v for v in tmp.verts if v.co.y < -1e-4], context='VERTS')
        return self._add(tmp, color, x, y, z, rx, ry, rz, sx, sy, sz, 0, 0)

    def ico(self, r, color, x=0, y=0, z=0, sub=1, sx=1, sy=1, sz=1, jitter=0.0, seed=1):
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=sub, radius=r)
        if jitter:
            import random
            rnd = random.Random(seed)
            for v in tmp.verts:
                v.co *= 1 + (rnd.random() - 0.5) * 2 * jitter
        return self._add(tmp, color, x, y, z, 0, 0, 0, sx, sy, sz, 0, 0)

    def torus(self, R, r, color, x=0, y=0, z=0, rx=0, ry=0, rz=0, seg=24, rseg=8, arc=math.tau):
        tmp = bmesh.new()
        verts = []
        for i in range(seg + (0 if arc >= math.tau - 1e-6 else 1)):
            a = arc * i / seg
            ring = []
            for j in range(rseg):
                b = math.tau * j / rseg
                ring.append(tmp.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
            verts.append(ring)
        n = len(verts)
        closed = arc >= math.tau - 1e-6
        for i in range(n if closed else n - 1):
            a, b = verts[i], verts[(i + 1) % n]
            for j in range(rseg):
                tmp.faces.new((a[j], b[j], b[(j + 1) % rseg], a[(j + 1) % rseg]))
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        return self._add(tmp, color, x, y, z, rx, ry, rz, 1, 1, 1, 0, 0)

    def strip(self, points, width, thick, color, normal=(0, 1, 0)):
        """A ribbon (leaf/frond) through `points` (list of (x,y,z)), tapering to a tip."""
        tmp = bmesh.new()
        nrm = Vector(normal)
        left, right = [], []
        for i, p in enumerate(points):
            p = Vector(p)
            nxt = Vector(points[min(i + 1, len(points) - 1)])
            prv = Vector(points[max(i - 1, 0)])
            t = (nxt - prv).normalized()
            side = t.cross(nrm).normalized()
            w = width * math.sin(math.pi * (0.15 + 0.85 * i / (len(points) - 1))) if i < len(points) - 1 else 0.0
            sag = Vector((0, -abs(w) * 0.35, 0))
            left.append(tmp.verts.new(p + side * w / 2 + sag))
            right.append(tmp.verts.new(p - side * w / 2 + sag))
        mid = [tmp.verts.new(Vector(p) + Vector((0, thick, 0))) for p in points]
        for i in range(len(points) - 1):
            tmp.faces.new((left[i], left[i + 1], mid[i + 1], mid[i]))
            tmp.faces.new((mid[i], mid[i + 1], right[i + 1], right[i]))
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        return self._add(tmp, color, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0)

    # --- finish ----------------------------------------------------------------------------------------
    def build(self, roughness=0.75, emissive=False, smooth_angle=40):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        self.bm.to_mesh(me)
        self.bm.free()
        for c in self.colors:
            mat = bpy.data.materials.new(f'{self.name}-{c}')
            mat.use_nodes = True
            p = mat.node_tree.nodes['Principled BSDF']
            p.inputs['Base Color'].default_value = (*hex_rgb(c), 1)
            p.inputs['Roughness'].default_value = roughness
            if emissive:
                p.inputs['Emission Color'].default_value = (*hex_rgb(c), 1)
                p.inputs['Emission Strength'].default_value = 1.0
            me.materials.append(mat)
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth_angle))
        obj = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def ground(y=0.0, size=40, color='#d9d2c3'):
    p = Part('bake-ground')
    p.box(size, 0.1, size, color, 0, y - 0.05, 0, bevel=0)
    return p.build()


def _select_only(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def bake(obj, size=1024, samples=48):
    """Unwrap `obj` and bake colour x (direct + indirect) light under the white sky into one texture."""
    scene = bpy.context.scene
    scene.cycles.samples = samples
    _select_only([obj])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=0.012, area_weight=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')

    import numpy as np
    albedo = bpy.data.images.new(f'{obj.name}-albedo', size, size, alpha=False, float_buffer=True)
    light = bpy.data.images.new(f'{obj.name}-light', size, size, alpha=False, float_buffer=True)
    nodes = []
    for mat in obj.data.materials:
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        mat.node_tree.nodes.active = node
        nodes.append(node)

    def bake_into(image, passes, n):
        scene.cycles.samples = n
        for node in nodes:
            node.image = image
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=8)

    bake_into(albedo, {'COLOR'}, 1)
    bake_into(light, {'DIRECT', 'INDIRECT'}, samples)

    def px(image):
        return np.array(image.pixels[:], dtype=np.float32).reshape(size, size, 4)[..., :3]

    a, l = px(albedo), px(light)
    # Denoise the lighting (it is smooth by nature): a few passes of a 3x3 box blur.
    for _ in range(3):
        p = np.pad(l, ((1, 1), (1, 1), (0, 0)), mode='edge')
        l = sum(p[1 + dy:1 + dy + size, 1 + dx:1 + dx + size] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9
    # Grey light level -> soft occlusion factor. Open faces ~1, creases darker,
    # never black: the live sun and sky in the browser do the rest.
    lum = l.mean(axis=2, keepdims=True)
    ref = np.percentile(lum, 92) + 1e-4
    occ = np.clip(lum / ref, 0, 1) ** 0.8
    out = a * (0.42 + 0.58 * occ)
    img = bpy.data.images.new(f'{obj.name}-bake', size, size, alpha=False)
    img.colorspace_settings.name = 'sRGB'  # set BEFORE writing: changing it reloads the buffer
    rgba = np.concatenate([out, np.ones((size, size, 1), np.float32)], axis=2)
    # Albedo/light come out linear; the 8-bit image stores sRGB.
    lin = rgba[..., :3]
    rgba[..., :3] = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.clip(lin, 0, None), 1 / 2.4) - 0.055)
    img.pixels.foreach_set(rgba.ravel())
    img.update()

    # Replace all colour materials with one baked material.
    baked = bpy.data.materials.new(f'{obj.name}-baked')
    baked.use_nodes = True
    nt = baked.node_tree
    p = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    nt.links.new(tex.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = obj.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value
    obj.data.materials.clear()
    obj.data.materials.append(baked)
    for poly in obj.data.polygons:
        poly.material_index = 0
    return img


def export(path, objs):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    _select_only(objs)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_yup=False,  # authored in three.js axes already
        export_apply=True,
        export_image_format='WEBP',
        export_image_quality=82,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=True,
        export_tangents=False,
        export_extras=False,
    )
    print(f'  wrote {path} ({os.path.getsize(path) / 1024:.0f} KB)')
