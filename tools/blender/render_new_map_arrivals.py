"""Render arrival artwork from the same authored geometry used in the game.

blender --background --python tools/blender/render_new_map_arrivals.py
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'output' / 'new-map-arrivals'
OUTPUT.mkdir(parents=True, exist_ok=True)

# Coordinates are in the game's X/Y/Z convention.
VIEWS = {
    'kigali': ('rwanda', (21, 13, 18), (-253, 26, -320), 42, 'highland'),
    'musanze': ('rwanda', (-27, 3.8, 38), (-49, 3, -17), 38, 'highland'),
    'kinigi': ('rwanda', (22, 8, -20), (-36, 35, -250), 40, 'highland'),
    'tiksi_town': ('russia', (0, 3.3, 84), (-9, 2, 8), 34, 'twilight'),
    'tiksi_station': ('russia', (22, 5.5, -15), (50, 6, -49), 43, 'twilight'),
    'tiksi_tundra': ('russia', (19, 1.1, 9), (90, 1.5, -53), 35, 'summer'),
}


def to_blender(position):
    x, y, z = position
    return Vector((x, -z, y))


def light(name, kind, energy, color, position=None, target=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    if position is not None:
        obj.location = to_blender(position)
    if target is not None:
        obj.rotation_euler = (to_blender(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    return data


def render(zone):
    country, position, target, lens, lighting = VIEWS[zone]
    bpy.ops.wm.open_mainfile(filepath=str(ROOT / 'assets-src' / 'blender' / country / (zone + '-scenery-v2.blend')))
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1536
    scene.render.resolution_y = 864
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = -.55
    if scene.world is None:
        scene.world = bpy.data.worlds.new('Arrival sky')
    scene.world.use_nodes = True
    nodes = scene.world.node_tree.nodes
    nodes.clear()
    sky = nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation = math.radians({'highland': 34, 'twilight': -4, 'summer': 8}[lighting])
    sky.sun_rotation = math.radians(117)
    # Exclude the disc in both twilight shots. Their sun remains below the horizon.
    sky.sun_disc = lighting != 'twilight'
    fill = nodes.new('ShaderNodeBackground')
    fill.inputs['Strength'].default_value = {'highland': .43, 'twilight': .27, 'summer': .52}[lighting]
    output = nodes.new('ShaderNodeOutputWorld')
    if lighting == 'twilight':
        scatter = nodes.new('ShaderNodeMixRGB')
        scatter.blend_type = 'ADD'
        scatter.inputs[0].default_value = 1
        scatter.inputs[2].default_value = (.13, .21, .36, 1)
        scene.world.node_tree.links.new(sky.outputs[0], scatter.inputs[1])
        scene.world.node_tree.links.new(scatter.outputs[0], fill.inputs[0])
    else:
        scene.world.node_tree.links.new(sky.outputs[0], fill.inputs[0])
    scene.world.node_tree.links.new(fill.outputs[0], output.inputs[0])
    if lighting == 'twilight':
        light('Overcast twilight fill', 'SUN', .28, (.60, .74, 1), (-50, 70, 40), (0, 0, 0)).angle = .45
        if zone == 'tiksi_town':
            light('Shelter light', 'POINT', 140, (1, .72, .44), (-10, 2.55, -4)).shadow_soft_size = .7
    camera = bpy.data.cameras.new('Arrival camera')
    camera.lens = lens
    camera.clip_end = 4000
    rig = bpy.data.objects.new('Arrival camera', camera)
    scene.collection.objects.link(rig)
    rig.location = to_blender(position)
    rig.rotation_euler = (to_blender(target) - rig.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = rig
    scene.render.filepath = str(OUTPUT / (zone + '.png'))
    bpy.ops.render.render(write_still=True)


arguments = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else VIEWS
for zone_id in arguments:
    render(zone_id)
