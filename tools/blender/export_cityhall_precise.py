"""Preserve millimetre turf detail in Meshopt output without editing installed Blender files."""
import bpy,json,hashlib,os
from pathlib import Path
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/cityhall'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cityhall/seoul_plaza.blend'))
previous_bits=meshopt.EXP_FILTER_BITS
try:
    # The bundled exporter uses a shared-vector exponential filter. 12 bits rounds
    # centimetre grass coordinates against ~100m world coordinates into visible steps.
    meshopt.EXP_FILTER_BITS=20
    temp=OUT/'cityhall-precise-stage.glb'
    bpy.ops.export_scene.gltf(filepath=str(temp),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_gpu_instances=True,export_vertex_color='MATERIAL',export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
    os.replace(temp,OUT/'cityhall.glb')
finally:meshopt.EXP_FILTER_BITS=previous_bits
report=json.loads((ROOT/'reports/GRASS_UPGRADE.json').read_text());report.update({'glbBytes':(OUT/'cityhall.glb').stat().st_size,'glbSha256':hashlib.sha256((OUT/'cityhall.glb').read_bytes()).hexdigest(),'meshoptExponentialBits':20,'precisionNote':'process-local override; installed Blender source was not edited'})
(ROOT/'reports/GRASS_UPGRADE.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(json.dumps({k:report[k] for k in ['glbBytes','glbSha256','meshoptExponentialBits']}))
