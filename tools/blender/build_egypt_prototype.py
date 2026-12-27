"""P1 outdoor riding test space. Replaced by source-grounded production maps after rig QA."""
import bpy,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/egypt';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,color):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.92;return m
sand=mat('EG prototype sand',(.56,.40,.23));stone=mat('EG prototype limestone',(.72,.61,.43));wood=mat('EG prototype timber',(.31,.22,.11));cloth=mat('EG prototype canvas',(.83,.76,.62))
def cube(name,x,y,z,w,d,h,m):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,y+h/2));o=bpy.context.object;o.name=name;o.dimensions=(w,d,h);o.data.materials.append(m);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
cube('EG Ground',-30,-.12,20,460,450,.12,sand)
cube('EG prepare counter',31,0,59.0,2.1,.6,.9,wood)
for x,z in [(17,65),(24,65),(17,72),(24,72)]:cube('EG shade post',x,0,z,.15,.15,3.1,wood)
cube('EG shade roof',20.5,3.1,68.5,8,8,.08,cloth)
cube('EG shelter back',-20,0,-68,16,.24,3.4,stone)
cube('EG shelter side left',-28,0,-62,.25,12,3.4,stone);cube('EG shelter side right',-12,0,-62,.25,12,3.4,stone)
cube('EG shelter front left',-25,0,-56,6,.24,3.4,stone);cube('EG shelter front right',-15,0,-56,6,.24,3.4,stone);cube('EG shelter roof',-20,3.4,-62,16,12,.10,stone)
cube('EG water station',-23,0,-62,1.5,.7,.87,wood)
cube('EG riding landmark A',-65,0,14,2,2,1,stone);cube('EG riding landmark B',-146,0,-46,2,2,1,stone)
bpy.ops.export_scene.gltf(filepath=str(OUT/'giza-prototype.glb'),export_format='GLB',export_yup=True,export_animations=False,export_tangents=True,export_lights=False,export_cameras=False)
meta={'id':'eg_giza','revision':'p1-riding-prototype','glb':'/assets/egypt/giza-prototype.glb','spawn':[0,0,115],'lookAt':[-80,1,-50],'floorY':0,'walkBounds':{'minX':-220,'maxX':150,'minZ':-95,'maxZ':140},'colliders':[
 {'x':31,'z':59,'width':2.1,'depth':.6},
 {'x':-20,'z':-68,'width':16,'depth':.3},{'x':-28,'z':-62,'width':.3,'depth':12},{'x':-12,'z':-62,'width':.3,'depth':12},{'x':-25,'z':-56,'width':6,'depth':.3},{'x':-15,'z':-56,'width':6,'depth':.3},
 {'x':-23,'z':-62,'width':1.5,'depth':.7},
 ],'collisionPolygons':[],'signs':[],'meterPosition':[0,1.65,102],'views':[{'id':'start','position':[0,1.45,115],'target':[-80,1,-50]}]}
(OUT/'giza.json').write_text(json.dumps(meta,indent=2)+'\n')
