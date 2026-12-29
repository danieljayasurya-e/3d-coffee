"""Modelling helpers, trimmed from wedding-invitation/blender/kit.py plus clay blobs. Z is up, faces look toward -Y."""
import math

import bmesh
import bpy
from mathutils import Euler, Vector

TAU = math.tau
_MATS = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _MATS.clear()


def rgb(hex_code):
    h = hex_code.lstrip("#")
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (*(lin(int(h[i:i + 2], 16)) for i in (0, 2, 4)), 1.0)


def material(name, color, rough=0.6, metal=0.0):
    if name not in _MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = rgb(color)
        p.inputs["Roughness"].default_value = rough
        p.inputs["Metallic"].default_value = metal
        _MATS[name] = m
    return _MATS[name]


def add(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    me.shade_smooth()
    return add(bpy.data.objects.new(name, me))


def grid(name, rows, mat, closed=True):
    n = len(rows[0])
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
             for j in range(len(rows) - 1) for i in range(n if closed else n - 1)]
    return mesh(name, [p for r in rows for p in r], faces, mat)


def ball(name, centre, radii, mat, rot=(0, 0, 0), n=20, rows=12):
    r = (radii,) * 3 if isinstance(radii, (int, float)) else radii
    m, c = Euler(rot).to_matrix(), Vector(centre)
    return grid(name, [[c + m @ Vector((r[0] * math.sin(math.pi * j / rows) * math.cos(TAU * i / n),
                                        r[1] * math.sin(math.pi * j / rows) * math.sin(TAU * i / n),
                                        r[2] * math.cos(math.pi * j / rows))) for i in range(n)] for j in range(rows + 1)], mat)


def tube(name, points, radius, mat, n=10, closed=False):
    pts, rows, u = [Vector(p) for p in points], [], None
    count = len(pts)
    for i, p in enumerate(pts):
        ahead = pts[(i + 1) % count] if closed else pts[min(i + 1, count - 1)]
        behind = pts[i - 1] if closed else pts[max(i - 1, 0)]
        t = (ahead - behind).normalized()
        u = (t.orthogonal() if u is None else u - t * t.dot(u)).normalized()
        v = t.cross(u)
        rows.append([p + (u * math.cos(TAU * k / n) + v * math.sin(TAU * k / n)) * radius for k in range(n)])
    if closed:
        return grid(name, [*rows, rows[0]], mat)
    parts = [grid(name, [[pts[0]] * n, *rows, [pts[-1]] * n], mat)]
    parts += [ball(name, p, radius, mat, n=n, rows=6) for p in (pts[0], pts[-1])]
    return join(name, parts)


def join(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]


def apply(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    return obj


def clay(name, objs, voxel=0.012, smooth=6, faces=2500):
    """Fuse overlapping shapes into one soft lump, the way thumbs would."""
    obj = join(name, objs)
    r = obj.modifiers.new("Remesh", "REMESH")
    r.mode, r.voxel_size, r.use_smooth_shade = "VOXEL", voxel, True
    s = obj.modifiers.new("Smooth", "SMOOTH")
    s.factor, s.iterations = 0.5, smooth
    apply(obj)
    if len(obj.data.polygons) > faces:
        d = obj.modifiers.new("Decimate", "DECIMATE")
        d.ratio = faces / len(obj.data.polygons)
        apply(obj)
    obj.data.shade_smooth()
    return obj


def subsurf(obj, levels=1):
    obj.modifiers.new("Subsurf", "SUBSURF").levels = levels
    return apply(obj)


def pivot(name, loc, parent=None):
    """Empty used as a joint. The page moves joints, never meshes, because compression rewrites mesh transforms."""
    e = add(bpy.data.objects.new(name, None))
    e.location = loc
    e.parent = parent
    return e


def hang(obj, joint):
    """Attach a mesh modelled in the joint's own space."""
    obj.parent = joint
    return obj


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_animations=False, export_apply=True)
