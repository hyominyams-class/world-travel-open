"""Frozen simple-grass City Hall derivative for the connected journey."""
import bpy,json,sys,importlib.util
from pathlib import Path
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cityhall/versions/seoul_plaza-before-grass.blend'))
bits=meshopt.EXP_FILTER_BITS
try:
    meshopt.EXP_FILTER_BITS=20
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/journey/cityhall.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_gpu_instances=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=bits
m=json.loads((ROOT/'public/assets/cityhall/cityhall.json').read_text())
m={k:m[k] for k in ['schemaVersion','name','walkBounds','floorY','spawn','orbit','colliders','collisionPolygons','viewpoints']}
m.update(id='cityhall',glb='/assets/journey/cityhall.glb',lookAt=[10,15,0],spawns={'from-myeongdong':{'position':[45,1.87,152],'lookAt':[10,15,0]}},interactions=[{'id':'weather-board','label':'오늘의 날씨 확인하기','position':[62,.22,117],'radius':4,'action':'weather-board'},{'id':'to-myeongdong','label':'명동으로 이동','position':[45,.22,160],'radius':6,'targetZone':'myeongdong','targetSpawn':'from-cityhall'}],shelters=[{'id':'cityhall-canopy','center':[90,0,-12],'width':19,'depth':13,'rainBlock':1,'windBlock':.2,'shade':1,'indoors':False}],source={'origin':'existing City Hall source, before dense-grass experiment','grass':'frozen simple grass','attribution':'OpenStreetMap contributors, ODbL 1.0; authored architecture'})
(ROOT/'public/assets/journey/cityhall.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))
print('Journey City Hall exported')
