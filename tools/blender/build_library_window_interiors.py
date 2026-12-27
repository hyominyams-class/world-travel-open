"""Deeper window-view interiors for the existing library apertures, preserving facade geometry."""
import bpy,json,hashlib,math
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'output/architecture-quality-v1/candidates';SRC=ROOT/'assets-src/blender/architecture-quality-v1'
specs=json.loads((OUT/'library-window-specs.json').read_text())['windows']
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.scene.unit_settings.system='METRIC'
materials={};batches={};patterns=[]
for state,emission in [('off',0),('dim',.12),('bright',.45)]:
 m=bpy.data.materials.new('ARCH library room '+state);m.use_nodes=True;m.diffuse_color=(1,1,1,1)
 bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.93
 attr=m.node_tree.nodes.new('ShaderNodeVertexColor');attr.layer_name='Interior colour';m.node_tree.links.new(attr.outputs['Color'],bs.inputs['Base Color'])
 bs.inputs['Emission Color'].default_value=(1,.76,.46,1);bs.inputs['Emission Strength'].default_value=emission;materials[state]=m
m=bpy.data.materials.new('ARCH library furnishing');m.use_nodes=True;m.diffuse_color=(1,1,1,1)
bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.87
attr=m.node_tree.nodes.new('ShaderNodeVertexColor');attr.layer_name='Interior colour';m.node_tree.links.new(attr.outputs['Color'],bs.inputs['Base Color']);materials['furnishing']=m
for spec in specs:
 a=spec['along'];n=spec['out'];point=spec['point'];w=spec['width'];h=spec['height'];cy=spec['y']
 u=int(spec['id'].split(':u')[1].split(':')[0])/1000
 seed=int(hashlib.sha256(f"{spec['edge']}:{round(cy*10)}:{int(u/6)}".encode()).hexdigest()[:8],16)
 state='off' if seed%10<7 else 'dim' if seed%10<9 else 'bright';style=(seed//10)%4
 patterns.append({'id':spec['id'],'style':style,'night':state})
 def p(x,y,d):return Vector((point[0]+a[0]*x+n[0]*d,-point[1]-a[1]*x-n[1]*d,y))
 def quad(points,normal,color,state=state):
  vs,faces,cols=batches.setdefault(state,([],[],[]));start=len(vs);v=[p(*q) for q in points]
  axis=Vector((a[0],-a[1],0))*normal[0]+Vector((0,0,1))*normal[1]+Vector((n[0],-n[1],0))*normal[2]
  indices=(0,1,2,3) if (v[1]-v[0]).cross(v[2]-v[0]).dot(axis)>0 else (3,2,1,0)
  vs.extend(v);faces.append(tuple(start+i for i in indices));cols.extend([(*color,1)]*4)
 lo=cy-h/2;hi=cy+h/2;depth=-.95
 tint=[(.075,.09,.085),(.14,.14,.12),(.12,.14,.15),(.15,.13,.10)][style]
 quad([(-w/2,lo,depth),(w/2,lo,depth),(w/2,hi,depth),(-w/2,hi,depth)],(0,0,1),tint)
 for side in [-1,1]:quad([(side*w/2,lo,depth),(side*w/2,lo,-.50),(side*w/2,hi,-.50),(side*w/2,hi,depth)],(-side,0,0),(.12,.13,.12))
 for y,sign in [(lo,1),(hi,-1)]:quad([(-w/2,y,depth),(w/2,y,depth),(w/2,y,-.50),(-w/2,y,-.50)],(0,sign,0),(.18,.18,.155))
 if style==3:
  for shelf in range(2):
   y=lo+.50+shelf*.53
   quad([(-w*.43,y,-.92),(w*.43,y,-.92),(w*.43,y,-.68),(-w*.43,y,-.68)],(0,1,0),(.23,.16,.10),'furnishing')
   for book in range(8):
    x=-w*.40+book*w*.1;bw=w*.075;bh=.22+(book%3)*.035
    color=[(.22,.15,.12),(.14,.18,.21),(.24,.23,.15)][(book+shelf)%3]
    quad([(x,y,-.73),(x+bw,y,-.73),(x+bw,y+bh,-.73),(x,y+bh,-.73)],(0,0,1),color,'furnishing')
for state,(verts,faces,colors) in batches.items():
 mesh=bpy.data.meshes.new('Library window interiors '+state);mesh.from_pydata(verts,[],faces);mesh.update()
 ob=bpy.data.objects.new(mesh.name,mesh);bpy.context.collection.objects.link(ob);mesh.materials.append(materials[state]);ob['entityId']='old-hall';ob['role']='exterior_window_interior'
 attr=mesh.color_attributes.new(name='Interior colour',type='FLOAT_COLOR',domain='POINT')
 for value,color in zip(attr.data,colors):value.color=color
SRC.mkdir(parents=True,exist_ok=True);bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'library-window-interiors.blend'))
old=meshopt.EXP_FILTER_BITS
try:
 meshopt.EXP_FILTER_BITS=20;bpy.ops.export_scene.gltf(filepath=str(OUT/'library-window-interiors.next.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=old
(OUT/'library-window-interiors.next.glb').replace(OUT/'library-window-interiors.glb')
(OUT/'library-window-patterns.json').write_text(json.dumps({'windows':patterns,'count':len(patterns),'depthFromFacadeM':.95,'source':'Authored window-view representation; original library openings and frames are retained.'},indent=2)+'\n')
print('LIBRARY_WINDOW_INTERIORS',len(patterns),flush=True)
