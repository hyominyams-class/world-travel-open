"""Preserve complete v1 crowd meshes and remove the unsupported loose ad plane."""
import bpy
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];target=ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend';bpy.ops.wm.open_mainfile(filepath=str(target))
for ob in list(bpy.data.objects):
 if ob.name.startswith('GEN_Pedestrian')or ob.name=='Hero menu advertisement':bpy.data.objects.remove(ob,do_unlink=True)
with bpy.data.libraries.load(str(ROOT/'assets-src/blender/gangnam/gangnam-night.blend'),link=False)as(src,dst):dst.objects=[n for n in src.objects if n.startswith('GEN_Pedestrian')]
for ob in dst.objects:
 if ob:bpy.context.scene.collection.objects.link(ob)
bpy.ops.wm.save_as_mainfile(filepath=str(target))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/life/gangnam-hero-v2/gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
