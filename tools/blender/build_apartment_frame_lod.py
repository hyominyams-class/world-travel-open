"""Build isolated control and low-segment exterior facade frames for QA."""

import importlib.util
import json
import sys
from pathlib import Path

import bpy


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


meshes = load('build_life_places')
scenery = load('life_scenery')
small_frames = (
    'Scenery recessed window mullion',
    'Scenery window transom',
    'Scenery balcony top rail',
    'Scenery balcony picket',
)


def build(output, name, segments):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    meshes.M = {}
    meshes.material('ResidenceFrame', (.19, .23, .23), .35, .55)

    class FrameBuilder:
        def box(self, label, pos, size, material, bevel):
            if material != 'ResidenceFrame':
                return
            obj = meshes.box(label, pos, size, material, bevel)
            if label in small_frames:
                bevel_modifier = obj.modifiers.get('Soft manufactured edges')
                assert bevel_modifier and bevel_modifier.segments == 3 and bevel <= .006
                bevel_modifier.segments = segments

        def cyl(self, label, pos, radius, height, material, sides):
            if material == 'ResidenceFrame':
                meshes.cyl(label, pos, radius, height, material, sides)

        def sphere(self, *_):
            pass

    scenery.apartment_exterior(FrameBuilder())
    frames = list(bpy.context.scene.objects)
    assert frames and all(obj.type == 'MESH' for obj in frames)
    for obj in frames:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = frames[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    combined = bpy.context.object
    combined.name = 'Exterior_ResidenceFrame'
    combined.modifiers.new('Portable tangent triangulation', 'TRIANGULATE')
    combined.data.calc_loop_triangles()
    path = output / (name + '.glb')
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
        export_yup=True, export_apply=True, export_animations=False, export_lights=False, export_cameras=False)
    return {'asset':str(path), 'pieces':len(frames), 'triangles':len(combined.data.loop_triangles), 'bevelSegments':segments}


if __name__ == '__main__':
    output = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
    output.mkdir(parents=True, exist_ok=True)
    rows = [build(output, name, segments) for name, segments in [('control', 3), ('candidate', 1)]]
    print(json.dumps(rows), flush=True)
