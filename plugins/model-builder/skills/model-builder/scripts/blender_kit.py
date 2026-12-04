"""Blender workshop kit for model-builder: static parts as real sections with baked ambient occlusion, exported as GLB.

Used by a per-model workshop script (see assets/examples/viertakter/werkstatt.py), run headless:
    blender -b --factory-startup --python werkstatt.py -- --out <folder>
The GLB then goes into the page with  node build.mjs model.js --glb <folder>/<name>.glb

Coordinates: all helpers take three.js coordinates (y up, the viewer looks along -z, the section plane is z = 0
and the back half z < 0 stays). Blender is z up; T() converts, the glTF exporter turns it back to y up.
Materials are named <role>__<Object>; role is a key of K.M in the kit (body, cut, heat, steel, dark, ...).
Faces lying in the section plane get the role 'cut' automatically.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

sc = None


def T(x, y, z):
    """three.js -> Blender coordinates."""
    return Vector((x, -z, y))


def args():
    """Arguments after '--' on the blender command line: --out <folder>."""
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = a[a.index("--out") + 1] if "--out" in a else os.getcwd()
    os.makedirs(out, exist_ok=True)
    return {"out": os.path.abspath(out)}


def setup(ao_distance=0.35, samples=96):
    """Empty scene, Cycles on the GPU (Metal) if there is one; ao_distance = AO reach in model units."""
    global sc
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:
        print("GPU not available, CPU bake:", e)
    world = bpy.data.worlds.new("W"); sc.world = world
    world.light_settings.distance = ao_distance
    return sc


def _select(o):
    for x in sc.objects:
        x.select_set(x == o)
    bpy.context.view_layer.objects.active = o


# ---------- primitives (three.js centre and size) ----------
def box(name, centre3, size3):
    bpy.ops.mesh.primitive_cube_add(location=T(*centre3))
    o = bpy.context.active_object; o.name = name
    o.scale = (size3[0] / 2, size3[2] / 2, size3[1] / 2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)   # location=False: keep it in place
    return o


def cyl(name, centre3, r, depth, axis="y", verts=48):
    rot = {"y": (0, 0, 0), "z": (math.pi / 2, 0, 0), "x": (0, math.pi / 2, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=T(*centre3), rotation=rot)
    o = bpy.context.active_object; o.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return o


def cone(name, centre3, r1, r2, depth, verts=48):
    """Cone along three.js y (r1 at the bottom)."""
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=T(*centre3))
    o = bpy.context.active_object; o.name = name
    return o


def tube(name, pts3, r):
    """Solid tube along a smooth curve through three.js points (pipe, or boolean tool for a channel)."""
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    sp = cu.splines.new("NURBS"); sp.points.add(len(pts3) - 1)
    for p, q in zip(sp.points, pts3):
        v = T(*q); p.co = (v.x, v.y, v.z, 1)
    sp.use_endpoint_u = True; sp.order_u = 3
    cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True; cu.resolution_u = 24
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o)
    _select(o)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.active_object


def hollow_tube(name, pts3, r_out, r_in, extend=0.03):
    """Pipe with a bore; the bore runs a little past both ends so the mouths are open."""
    o = tube(name, pts3, r_out)
    a, b = Vector(pts3[0]), Vector(pts3[-1])
    a2 = a + (a - Vector(pts3[1])).normalized() * extend
    b2 = b + (b - Vector(pts3[-2])).normalized() * extend
    cut(o, tube("t", [tuple(a2)] + list(pts3[1:-1]) + [tuple(b2)], r_in))
    return o


def lathe_half(name, prof, steps=96):
    """Turned part from an [(r, y)] profile, spun through the back half (z < 0) only: a ready-made section."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new(T(r, y, 0)) for r, y in prof]
    f = bm.faces.new(vs)
    bmesh.ops.spin(bm, geom=[f] + vs + list(f.edges), cent=(0, 0, 0), axis=(0, 0, 1), angle=math.pi, steps=steps, use_duplicate=False)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    return o


# ---------- operations ----------
def cut(target, tool, op="DIFFERENCE"):
    """Boolean (EXACT solver), applied; the tool is deleted."""
    m = target.modifiers.new("bool", "BOOLEAN"); m.operation = op; m.object = tool; m.solver = "EXACT"
    _select(target)
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(tool, do_unlink=True)
    return target


def section(o, keep_back=True):
    """Cut a full part at z = 0 (three.js) and keep the back half."""
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    size = max((max(v[i] for v in bb) - min(v[i] for v in bb)) for i in range(3)) * 2 + 1
    tool = box("t", (0, 0, size / 2 if keep_back else -size / 2), (size, size, size))
    return cut(o, tool)


def join(target, others):
    for x in sc.objects:
        x.select_set(x == target or x in others)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def finish(o, bevel=0.012, segs=3, angle=35):
    """Bevel hard edges (no harden normals: it gives AO streaks on boolean faces), triangulate, smooth by angle, unwrap."""
    _select(o)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL"); b.width = bevel; b.segments = segs
        b.limit_method = "ANGLE"; b.angle_limit = math.radians(angle); b.use_clamp_overlap = True
        bpy.ops.object.modifier_apply(modifier=b.name)
    tri = o.modifiers.new("tri", "TRIANGULATE"); tri.quad_method = "BEAUTY"; tri.ngon_method = "BEAUTY"
    bpy.ops.object.modifier_apply(modifier=tri.name)
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(30))
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")


# ---------- materials, AO bake, export ----------
_grp = None


def _material(name, img):
    global _grp
    if _grp is None:                                     # the glTF exporter reads occlusion from this group
        _grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        _grp.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
    sep = nt.nodes.new("ShaderNodeSeparateColor"); g = nt.nodes.new("ShaderNodeGroup"); g.node_tree = _grp
    nt.links.new(tex.outputs["Color"], sep.inputs["Color"]); nt.links.new(sep.outputs["Red"], g.inputs["Occlusion"])
    nt.nodes.active = tex                                # bake target
    return m


def bake_and_export(parts, out, name, jpeg_quality=88):
    """parts = [(object, role, ao_size), ...]. Bakes AO with all parts present (they shade each other),
    writes <out>/<name>.glb, <name>.blend and ao_*.png. Returns the GLB path."""
    for o, role, size in parts:
        img = bpy.data.images.new(f"ao_{o.name}", size, size)
        img.colorspace_settings.name = "Non-Color"
        o.data.materials.clear()
        o.data.materials.append(_material(f"{role}__{o.name}", img))
        o.data.materials.append(_material(f"cut__{o.name}", img))
        for p in o.data.polygons:                        # faces in the section plane, facing the viewer
            c = o.matrix_world @ p.center
            if abs(c.y) < 1e-4 and p.normal.y < -0.9:
                p.material_index = 1
    for o, role, size in parts:
        _select(o)
        bpy.ops.object.bake(type="AO", margin=8, use_clear=True)
        img = bpy.data.images[f"ao_{o.name}"]
        img.filepath_raw = os.path.join(out, f"ao_{o.name}.png"); img.file_format = "PNG"; img.save()
        print("baked", o.name, flush=True)
    glb = os.path.join(out, name + ".glb")
    for x in sc.objects:
        x.select_set(True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=True, export_yup=True,
                              export_image_format="JPEG", export_image_quality=jpeg_quality)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, name + ".blend"))
    print("GLB", glb, os.path.getsize(glb) // 1024, "KB", flush=True)
    return glb
