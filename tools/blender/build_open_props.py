"""Builds the two small library props of the open edition (CC0 1.0): a bookcase and a hydrangea bush.
Run:  blender -b --factory-startup -P tools/blender/build_open_props.py"""
import math, random
from pathlib import Path
import bpy
OUT = Path(__file__).resolve().parents[2] / 'public/assets/travel/open-props'

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(7)
def mat(name, rgb, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; return m
def box(size, at, m, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=(0, tilt, 0)); o = bpy.context.object
    o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('edge', 'BEVEL'); b.width = min(size) * .12; b.segments = 1; bpy.ops.object.modifier_apply(modifier='edge')
    o.data.materials.append(m); return o
def export(name):
    bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join(); bpy.context.object.name = name
    bpy.ops.export_scene.gltf(filepath=str(OUT / f'{name}.glb'), export_format='GLB', export_yup=True, export_copyright='CC0 1.0')

reset()
wood, back = mat('oak', (.42, .25, .12)), mat('oak back', (.30, .17, .08))
covers = [mat(f'cover {i}', c, .7) for i, c in enumerate([(.48, .10, .08), (.07, .19, .30), (.12, .28, .15), (.62, .42, .12), (.30, .12, .26), (.72, .66, .55)])]
W, H, D, T = 1.0, 1.5, .32, .04
for x in (-W / 2 + T / 2, W / 2 - T / 2): box((T, D, H), (x, 0, H / 2), wood)
box((W, .02, H - .04), (0, D / 2 - .01, H / 2), back); box((W + .06, D + .04, T), (0, 0, H + T / 2), wood)
for s in range(4):
    z = .06 + s * .36; box((W - 2 * T, D - .02, T), (0, 0, z), wood); x = -W / 2 + T + .01
    while x < W / 2 - T - .06:
        w, h = random.uniform(.028, .058), random.uniform(.20, .28)
        if random.random() < .12: x += random.uniform(.04, .12); continue
        box((w, random.uniform(.17, .22), h), (x + w / 2, -.02, z + T / 2 + h / 2), random.choice(covers), .1 if random.random() < .08 else 0); x += w + .003
export('bookcase')

reset()
leaves = [mat('leaf dark', (.06, .17, .05)), mat('leaf light', (.12, .27, .08))]
petals = [mat('petal blue', (.32, .42, .78)), mat('petal violet', (.52, .40, .76)), mat('petal pink', (.80, .48, .62))]
def quad(verts, faces, at, normal, size, m, name):
    from mathutils import Vector
    mesh = bpy.data.meshes.new(name); r = Vector(normal).to_track_quat('Z', 'Y').to_matrix(); a = random.random() * math.tau
    spin = lambda v: (v[0] * math.cos(a) - v[1] * math.sin(a), v[0] * math.sin(a) + v[1] * math.cos(a), v[2])
    mesh.from_pydata([tuple(Vector(at) + r @ (Vector(spin(v)) * size)) for v in verts], [], faces); mesh.materials.append(m); mesh.materials[0].use_backface_culling = False
    o = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(o)
def dome(i, total, squash=.8):
    y = 1 - (i + .5) / total * 1.05; r = math.sqrt(max(0, 1 - y * y)); a = i * 2.39996; return (math.cos(a) * r, math.sin(a) * r, y * squash)
LEAF = [(0, -.5, 0), (.28, -.1, .06), (.2, .3, .04), (0, .6, -.06), (-.2, .3, .04), (-.28, -.1, .06), (0, 0, -.02)]
LF = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (5, 0, 6)]
FLOWER = [(0, 0, 0), (.5, .22, .1), (.22, .5, .1), (-.22, .5, .1), (-.5, .22, .1), (-.5, -.22, .1), (-.22, -.5, .1), (.22, -.5, .1), (.5, -.22, .1)]
FF = [(0, 1, 2), (0, 3, 4), (0, 5, 6), (0, 7, 8)]
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.36, location=(0, 0, .34)); core = bpy.context.object; core.scale.z = .85; core.data.materials.append(leaves[0])
for i in range(230):
    d = dome(i, 230); k = random.uniform(.36, .47); quad(LEAF, LF, (d[0] * k, d[1] * k, .34 + d[2] * k), (d[0], d[1], d[2] + .35), random.uniform(.13, .19), random.choice(leaves), 'leaf')
for i in range(17):
    d = dome(i, 19, .85); c = (d[0] * .47, d[1] * .47, .36 + d[2] * .47); m = petals[(i * 5) % 3]
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.07, location=c); bpy.context.object.data.materials.append(m)
    for j in range(42):
        e = dome(j, 30, 1); quad(FLOWER, FF, (c[0] + e[0] * .085, c[1] + e[1] * .085, c[2] + e[2] * .085), e, .05, m, 'flower')
export('hydrangea')
