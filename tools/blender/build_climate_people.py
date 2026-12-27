"""Project-authored dressed adult NPCs, ~4-6k triangles, no Meshy/HD face maps.
Rigid joint transforms match the lightweight runtime controller. Climate wardrobes
are individual contemporary choices, not national uniforms or climate claims.
"""
import bpy,json,math,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/blender/climate-crowd-v1';SRC.mkdir(parents=True,exist_ok=True)
BASE=ROOT/'public/assets/characters/climate-crowd-v1';BASE.mkdir(parents=True,exist_ok=True)
def material(name,color):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.86;return m
def node(name,loc,parent=None):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=(loc[0],-loc[2],loc[1]);o.parent=parent;return o
def box(name,loc,size,m,parent,bevel=.02,segments=2):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],-loc[2],loc[1]));o=bpy.context.object;o.name=name;o.dimensions=(size[0],size[2],size[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
 if bevel:
  mod=o.modifiers.new('Clothing softened edge','BEVEL');mod.width=bevel;mod.segments=segments;bpy.ops.object.modifier_apply(modifier=mod.name)
 o.parent=parent;return o
def ellipsoid(name,loc,size,m,parent,segments=24,rings=12):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,location=(loc[0],-loc[2],loc[1]));o=bpy.context.object;o.name=name;o.scale=(size[0],size[2],size[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);o.parent=parent
 for p in o.data.polygons:p.use_smooth=True
 return o
def garment(name,rings,m,parent,n=24,offset=(0,0,0),wave=.002,sector=None):
 vs=[];faces=[];angles=[i*math.tau/n for i in range(n)]if sector is None else[sector[0]+(sector[1]-sector[0])*i/(n-1)for i in range(n)]
 for j,(y,rx,rz)in enumerate(rings):
  for a in angles:
   fold=wave*math.sin(a*3+j*.5);vs.append((offset[0]+math.cos(a)*(rx+fold),-(offset[2]+math.sin(a)*(rz+fold)),offset[1]+y))
 count=len(angles)
 for j in range(len(rings)-1):
  for k in range(count if sector is None else count-1):a=j*count+k;b=j*count+(k+1)%count;faces.append((a,b,b+count,a+count))
 caps=sector is None and not any(k in name.lower()for k in ['trouser','sleeve','tailored garment'])
 if caps:faces.extend([tuple(range(count-1,-1,-1)),tuple(range((len(rings)-1)*count,len(rings)*count))])
 if rings[-1][0]>rings[0][0]:faces=[tuple(reversed(f))for f in faces]
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],faces);mesh.update();o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.data.materials.append(m);o.parent=parent
 for p in mesh.polygons:p.use_smooth=len(p.vertices)==4
 return o
styles=[('egypt','Dry-weather linen, loose cotton trousers, rolled sleeves; modest tunics and mixed tourist dress'),('tropical','Light cotton short sleeves, polos, summer trousers/bermudas and breathable modest options'),('seoul-summer','Light summer shirts, short sleeves, relaxed trousers and summer sneakers'),('seoul-autumn','Light jackets and layered knit/shirt outfits, long trousers'),('seoul-winter','Padded jackets or wool coats, scarves, gloves, warm trousers and winter shoes')]
slugs=['visitor-man-blue','visitor-woman-sage','visitor-woman-scarf','resident-man-linen','resident-woman-indigo','resident-man-olive']
colors=[(.12,.27,.38),(.34,.43,.32),(.53,.32,.30),(.68,.62,.49),(.19,.27,.34),(.34,.39,.28)]
skins=[(.58,.39,.26),(.66,.46,.32),(.52,.34,.22),(.48,.30,.18),(.60,.39,.24),(.68,.48,.32)]
all_rows=[]
for climate,notes in styles:
 rows=[]
 if '--' in sys.argv and climate not in sys.argv[sys.argv.index('--')+1:]:continue
 for i,slug in enumerate(slugs):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  woman=i in [1,2,4];winter=climate=='seoul-winter';autumn=climate=='seoul-autumn';warm=climate in ['tropical','seoul-summer'];scarf=woman and i in [2,4]and climate in ['egypt','tropical']
  tone=colors[i]if climate!='seoul-summer'else[(.35,.52,.60),(.65,.56,.46),(.56,.38,.38),(.66,.65,.59),(.28,.37,.44),(.41,.45,.36)][i]
  cloth=material('Crowd '+climate+' fabric '+str(i),tone);pants=material('Crowd '+climate+' trousers '+str(i),(.25+i*.023,.26+i*.017,.25+i*.012));skin=material('Crowd skin '+str(i),skins[i]);hair=material('Crowd dark hair',(.045,.031,.022));shoe=material('Crowd shoes',(.18,.16,.13)if winter else(.42,.42,.38));seam=material('Crowd fabric seam',(tone[0]*.72,tone[1]*.72,tone[2]*.72));button=material('Crowd small buttons',(.45,.43,.37));under=material('Crowd shirt lining',(.65,.61,.51));trim=material('Crowd scarf',(tone[0]*.65,tone[1]*.61,tone[2]*.60))
  root=node('VisitorRoot',(0,0,0));hips=node('Hips',(0,.91,0),root)
  width=.215 if not woman else .202
  torso=[(-.06,width+.016,.137),(-.01,width+.006,.134),(.08,width-.010,.123),(.18,width-.025,.117),(.28,width-.013,.131),(.37,width+.005,.139),(.43,width+.024,.137),(.47,width+.021,.127),(.50,width-.018,.116),(.53,.106,.095)]
  torso=[(y,rx+(.012 if y<.18 else 0),rz+(.022 if y<.18 else 0))for y,rx,rz in torso]
  garment('Tailored garment torso',torso,cloth,hips,wave=.002 if not winter else .003)
  # Neck, shoulder seams, cuffs, pockets and placket are true geometry, not a
  # subdivision of the old boxes. Collars remain readable without HD textures.
  garment('Visible neck',[(.515,.066,.062),(.58,.064,.06),(.67,.066,.065)],skin,hips,n=16,wave=0)
  head=node('Head',(0,.60,0),hips);ellipsoid('Rounded adult face',(0,.145,.013),(.100,.137,.095),skin,head,28,12)
  ellipsoid('Hair cap',(0,.226,-.004),(.104,.07,.097),hair,head,24,12)
  if woman and not scarf:ellipsoid('Tied hair',(0,.176,-.096),(.072,.093,.055),hair,head,20,10)
  for x in [-.033,.033]:
   box('Eye',(x,.165,.104),(.019,.010,.004),hair,head,.002,1);box('Eyebrow',(x,.186,.096),(.028,.005,.006),hair,head,.001,1)
  ellipsoid('Nose',(0,.135,.108),(.017,.025,.025),skin,head,12,6);box('Mouth',(0,.104,.100),(.031,.004,.003),trim,head,.001,1)
  if scarf:
   garment('Light headscarf crown',[(.14,.108,.105),(.20,.113,.106),(.27,.096,.093),(.30,.07,.07)],trim,head,n=24,offset=(0,0,-.025),sector=(.35,math.tau-.35),wave=.002)
   garment('Scarf shoulder drape',[(.51,.105,.091),(.47,.137,.105),(.42,.193,.120),(.34,.197,.112)],trim,hips,n=24,sector=(0,math.pi*2-.7),wave=.003)
  if warm:
   garment('T shirt neck binding',[(.517,.106,.092),(.538,.109,.094),(.548,.106,.092)],seam,hips,n=24,wave=0)
  else:
   garment('Shirt stand collar',[(.518,.105,.094),(.551,.102,.092),(.565,.099,.088)],seam,hips,n=24,wave=0)
   for side in [-1,1]:
    o=box('Folded collar tip',(side*.064,.487,.120),(.075,.072,.018),under if autumn else cloth,hips,.008,1);o.rotation_euler[1]=side*.35
   box('Shirt button placket',(0,.242,.154),(.031,.45,.012),seam,hips,.004,1)
   for j in range(5):ellipsoid('Shirt button',(0,.065+j*.083,.175),(.007,.008,.006),button,hips,8,4)
  for sign,label in [(-1,'Left'),(1,'Right')]:
   arm=node('Arm'+label,(sign*.246,.457,0),hips)
   sleeve_end=-.18 if warm else-.28
   garment('Shaped sleeve '+label,[(.025,.085,.088),(-.025,.082,.084),(-.08,.077,.080),(-.14,.073,.077),(sleeve_end,.067,.074)],cloth,arm,n=16,wave=.002)
   if warm:garment('Bare upper arm '+label,[(-.17,.066,.074),(-.21,.064,.072),(-.29,.062,.070)],skin,arm,n=16,wave=0)
   ellipsoid('Elbow joint',(0,-.275,0),(.062,.058,.072),skin if warm else cloth,arm,12,6)
   fore=node('Forearm'+label,(0,-.28,0),arm)
   garment('Lower sleeve '+label,[(0,.065,.070),(-.06,.063,.068),(-.14,.057,.065),(-.21,.051,.060),(-.245,.051,.06)],skin if warm else cloth,fore,n=16,wave=.002)
   garment('Sleeve cuff '+label,[(-.206,.055,.064),(-.216,.058,.068),(-.24,.058,.068),(-.25,.055,.063)],seam if not warm else skin,fore,n=16,wave=0)
   ellipsoid('Rounded hand',(0,-.275,.020),(.049,.057,.050),trim if winter else skin,fore,12,8)
   thigh=node('Leg'+label,(sign*.110,0,0),hips)
   garment('Trouser thigh '+label,[(.035,.092,.105),(-.05,.087,.105),(-.14,.084,.10),(-.26,.079,.096),(-.38,.075,.090),(-.41,.073,.090)],pants,thigh,n=20,wave=.002)
   ellipsoid('Clothed knee joint',(0,-.397,0),(.068,.058,.078),skin if warm and i in [0,5]else pants,thigh,12,6)
   shin=node('Shin'+label,(0,-.40,0),thigh)
   garment('Trouser shin '+label,[(.015,.074,.091),(-.055,.077,.092),(-.14,.072,.088),(-.25,.066,.083),(-.34,.063,.078),(-.40,.060,.076)],skin if warm and i in [0,5]else pants,shin,n=20,wave=.002)
   if not(warm and i in [0,5]):garment('Trouser cuff '+label,[(-.36,.063,.078),(-.38,.064,.080),(-.405,.060,.077)],seam,shin,n=16,wave=0)
   box('Detailed shoe',(0,-.455,.065),(.165,.105,.27),shoe,shin,.028,2);box('Shoe sole',(0,-.505,.065),(.170,.025,.275),under,shin,.009,1)
   for k in range(3):box('Shoe laces',(0,-.395,.06+k*.027),(.092,.006,.008),under,shin,.002,1)
   if winter or (woman and not warm):
    garment('Moving coat tunic panel '+label,[(.015,.107,.112),(-.10,.118,.123),(-.22,.122,.128),(-.30,.125,.13)],cloth,thigh,n=20,wave=.003)
   box('Garment side pocket',(sign*.157,.155,.132),(.072,.10,.013),seam,hips,.006,1)
  if winter:
   garment('Winter padded collar',[(.465,.110,.10),(.49,.118,.109),(.56,.112,.098),(.58,.095,.087)],cloth,hips,n=24,wave=.005)
   garment('Wool scarf wrap',[(.50,.115,.11),(.54,.122,.113),(.57,.115,.105)],trim,hips,n=24,wave=.003)
   box('Scarf hanging tail',(.095,.29,.153),(.10,.33,.024),trim,hips,.008,1)
   ellipsoid('Winter beanie',(0,.251,-.002),(.112,.071,.105),trim,head,24,10)
  elif i in [0,5]and climate in ['egypt','tropical']:
   garment('Visitor cotton bucket hat',[(.24,.117,.114),(.27,.113,.111),(.31,.098,.096)],under,head,n=24,wave=0)
   garment('Visitor hat brim',[(.238,.160,.155),(.242,.160,.155)],under,head,n=24,wave=0)
  if i in [0,1]and not winter:
   box('Small daypack',(0,.29,-.19),(.26,.33,.12),trim,hips,.035,2)
   for x in [-.14,.14]:garment('Daypack shoulder strap',[(.10,.013,.012),(.23,.014,.013),(.38,.014,.013),(.49,.013,.012)],trim,hips,n=8,offset=(x,0,.127),wave=0)
  # Rigid parts share geometry by joint. No baked skin animations, textures or
  # extra high-resolution face material are required for these background adults.
  for pivot in [o for o in bpy.context.scene.objects if o.type=='EMPTY']:
   children=[o for o in pivot.children if o.type=='MESH']
   if len(children)>1:
    bpy.ops.object.select_all(action='DESELECT')
    for o in children:o.select_set(True)
    bpy.context.view_layer.objects.active=children[0];bpy.ops.object.join();bpy.context.object.name=pivot.name+' geometry'
  for o in list(bpy.context.scene.objects):
   if o.type=='MESH':
    bpy.context.view_layer.objects.active=o;mod=o.modifiers.new('Triangles','TRIANGULATE');bpy.ops.object.modifier_apply(modifier=mod.name)
  triangles=sum(len(o.data.polygons)for o in bpy.context.scene.objects if o.type=='MESH')
  assert 3500<=triangles<=7500,(climate,slug,triangles)
  dest=ROOT/'public/assets/egypt/visitors'if climate=='egypt'else BASE/climate;dest.mkdir(parents=True,exist_ok=True)
  bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(climate+'-'+slug+'.blend')))
  bpy.ops.export_scene.gltf(filepath=str(dest/(slug+'.glb')),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False)
  row={'id':slug,'climate':climate,'url':'/'+str((dest/(slug+'.glb')).relative_to(ROOT/'public')),'triangles':triangles,'bytes':(dest/(slug+'.glb')).stat().st_size,'textureSize':0,'source':'Project authored Blender, tailored geometric wardrobe','gender':'woman'if woman else'man','outfit':notes,'construction':'Shaped garment rings, collars, cuffs, buttons, pockets, shoelaces and articulated hem panels; rounded head/neck'};rows.append(row);all_rows.append(row)
  print('CLIMATE_PERSON',climate,slug,triangles,flush=True)
  if i==1:
   scene=bpy.context.scene;scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=640;scene.render.resolution_y=960;scene.render.resolution_percentage=100
   world=bpy.data.worlds.new('Wardrobe preview');world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.6,.6,.6,1);world.node_tree.nodes['Background'].inputs[1].default_value=.4;scene.world=world
   from mathutils import Vector
   sun=bpy.data.lights.new('Wardrobe soft sun','AREA');sun.energy=180;sun.shape='DISK';sun.size=4;o=bpy.data.objects.new('Wardrobe soft sun',sun);bpy.context.collection.objects.link(o);o.location=(2,-3,4);o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
   cam=bpy.data.objects.new('Wardrobe camera',bpy.data.cameras.new('Wardrobe camera'));bpy.context.collection.objects.link(cam);cam.location=(2.2,-3.1,1.7);cam.rotation_euler=(Vector((0,0,.91))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=48;scene.camera=cam
   preview=ROOT/'output/egypt/scenery-v3'/('wardrobe-'+climate+'.png');scene.render.filepath=str(preview);bpy.ops.render.render(write_still=True)
 (dest/'manifest.json').write_text(json.dumps({'version':4,'models':rows,'newMeshyRequests':0,'sourceBuilder':'tools/blender/build_climate_people.py'},indent=2)+'\n')
all_rows=[]
for climate,_ in styles:
 folder=ROOT/'public/assets/egypt/visitors'if climate=='egypt'else BASE/climate
 all_rows.extend(json.loads((folder/'manifest.json').read_text())['models'])
(BASE/'manifest.json').write_text(json.dumps({'version':1,'models':all_rows,'sourceBuilder':'tools/blender/build_climate_people.py','newMeshyRequests':0,'maxTextureSize':0},indent=2)+'\n')
print('CLIMATE_WARDROBES_COMPLETE',len(all_rows),flush=True)
