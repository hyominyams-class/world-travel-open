"""Six lightweight project-authored adult NPCs. No Meshy or photographic faces.
Game forward +Z, metre scale, articulated limb pivots; flat PBR colors shared.
"""
import bpy,json,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/egypt/visitors';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/egypt/scenery-v3';SRC.mkdir(parents=True,exist_ok=True)
def material(name,color):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.88;return m
def node(name,loc,parent=None):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=(loc[0],-loc[2],loc[1]);o.parent=parent;return o
def box(name,loc,size,m,parent,bevel=.02):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],-loc[2],loc[1]));o=bpy.context.object;o.name=name;o.dimensions=(size[0],size[2],size[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
 if bevel:
  mod=o.modifiers.new('Simple rounded silhouette','BEVEL');mod.width=bevel;mod.segments=1;bpy.ops.object.modifier_apply(modifier=mod.name)
 o.parent=parent;return o
def ellipsoid(name,loc,size,m,parent):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,location=(loc[0],-loc[2],loc[1]));o=bpy.context.object;o.name=name;o.scale=(size[0],size[2],size[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);o.parent=parent;return o
variants=[
 ('visitor-man-blue',False,(.12,.27,.38),(.40,.36,.28),(.58,.39,.26),False),
 ('visitor-woman-sage',True,(.34,.43,.32),(.44,.35,.26),(.66,.46,.32),False),
 ('visitor-woman-scarf',True,(.53,.32,.30),(.29,.27,.24),(.52,.34,.22),True),
 ('resident-man-linen',False,(.68,.62,.49),(.34,.31,.27),(.48,.30,.18),False),
 ('resident-woman-indigo',True,(.19,.27,.34),(.25,.23,.22),(.60,.39,.24),True),
 ('resident-man-olive',False,(.34,.39,.28),(.23,.25,.25),(.68,.48,.32),False),
]
report=[]
for slug,woman,shirt,pants,skin,scarf in variants:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 cloth=material('EG NPC cloth '+slug,shirt);trouser=material('EG NPC trousers '+slug,pants);face=material('EG NPC skin '+slug,skin);hair=material('EG NPC hair',(.065,.049,.036));shoe=material('EG NPC shoes',(.14,.13,.11));trim=material('EG NPC trim',(.26,.21,.16))
 root=node('VisitorRoot',(0,0,0));hips=node('Hips',(0,.91,0),root)
 box('Torso',(0,.24,0),(.42 if not woman else .38,.52,.25),cloth,hips,.045)
 if woman:box('Tunic hem',(0,-.03,0),(.43,.20,.28),cloth,hips,.025)
 neck=node('Head',(0,.60,0),hips);ellipsoid('Simple adult head',(0,.14,.015),(.105,.135,.100),face,neck)
 ellipsoid('Hair cap',(0,.225,0),(.11,.072,.105),hair,neck)
 if woman and not scarf:ellipsoid('Tied hair',(0,.15,-.09),(.078,.085,.070),hair,neck)
 if scarf:
  ellipsoid('Headscarf',(0,.245,-.018),(.119,.083,.118),trim,neck);box('Scarf drape',(0,-.055,-.025),(.30,.20,.25),trim,neck,.035)
 # Readable at game distance; no high-resolution facial maps or identifying faces.
 for x in [-.034,.034]:box('Eye',(x,.17,.108),(.014,.009,.005),hair,neck,0)
 box('Nose',(0,.135,.112),(.023,.034,.018),face,neck,.007)
 for sign,label in [(-1,'Left'),(1,'Right')]:
  arm=node('Arm'+label,(sign*.25,.47,0),hips);box('Upper sleeve',(0,-.15,0),(.13,.29,.15),cloth,arm,.025)
  fore=node('Forearm'+label,(0,-.29,0),arm);box('Lower arm',(0,-.115,0),(.105,.23,.125),face,fore,.018);box('Hand',(0,-.255,.018),(.10,.08,.10),face,fore,.018)
  thigh=node('Leg'+label,(sign*.108,0,0),hips);box('Trouser thigh',(0,-.20,0),(.165,.40,.19),trouser,thigh,.018)
  shin=node('Shin'+label,(0,-.40,0),thigh);box('Trouser lower',(0,-.20,0),(.145,.40,.17),trouser,shin,.015);box('Shoe',(0,-.455,.052),(.16,.10,.26),shoe,shin,.015)
 # Join rigid geometry by joint, retaining joint pivots and a small material set.
 for pivot in [o for o in bpy.context.scene.objects if o.type=='EMPTY']:
  children=[o for o in pivot.children if o.type=='MESH']
  if len(children)>1:
   bpy.ops.object.select_all(action='DESELECT')
   for o in children:o.select_set(True)
   bpy.context.view_layer.objects.active=children[0];bpy.ops.object.join();bpy.context.object.name=pivot.name+' geometry'
 for o in list(bpy.context.scene.objects):
  if o.type=='MESH':
   bpy.context.view_layer.objects.active=o;mod=o.modifiers.new('Triangles','TRIANGULATE');bpy.ops.object.modifier_apply(modifier=mod.name)
 triangles=sum(len(o.data.polygons)for o in bpy.context.scene.objects if o.type=='MESH');assert triangles<=3000,(slug,triangles)
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(slug+'.blend')))
 bpy.ops.export_scene.gltf(filepath=str(OUT/(slug+'.glb')),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False)
 report.append({'id':slug,'url':'/assets/egypt/visitors/'+slug+'.glb','triangles':triangles,'bytes':(OUT/(slug+'.glb')).stat().st_size,'textureSize':0,'joints':'Rigid articulated transform pivots, not a new avatar skin','source':'Project authored Blender','gender':'woman'if woman else'man'})
(OUT/'manifest.json').write_text(json.dumps({'version':3,'models':report,'newMeshyRequests':0,'sourceBuilder':'tools/blender/build_egypt_visitors.py'},indent=2)+'\n')
print('EGYPT_VISITORS',[(r['id'],r['triangles'])for r in report],flush=True)
