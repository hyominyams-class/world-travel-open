"""Replace shallow storefronts with authored rooms and articulated upper facades.
Retains the existing fictional street's footprint, heights and navigation bounds.
"""
import bpy,math,json,random,importlib.util
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/myeongdong-frontage-v2';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/myeongdong-frontage-v2';SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('parts',Path(__file__).with_name('build_life_places.py'));p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/life/myeongdong-quality.blend'));p.M={m.name:m for m in bpy.data.materials};R=random.Random(921)
buildings=[(o.name,1 if o.location.x>0 else -1,abs(o.location.x)-3.52,o.location.y,o.dimensions.y+.10,o.location.z*2)for o in bpy.context.scene.objects if o.name.startswith('Street masonry')]
remove=('Street masonry','Upper window','Shop ','Door inset','Canvas awning','Projecting sign','Quality shop','Quality display','Rain downpipe','AC housing','AC fins')
for o in list(bpy.context.scene.objects):
 if o.name.startswith(remove):bpy.data.objects.remove(o,do_unlink=True)
def mat(name,c,r=.7,metal=0,e=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=metal;b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=e;p.M[name]=m;return name
mat('MD charcoal',(.025,.032,.037),.38,.35);mat('MD brass',(.36,.25,.11),.35,.7)
mat('MD sage',(.075,.16,.14));mat('MD cream',(.64,.59,.47));mat('MD wine',(.19,.048,.055));mat('MD blue',(.046,.09,.15));mat('MD ivory',(.79,.76,.66));mat('MD dark room',(.055,.068,.072));mat('MD warm room',(.34,.25,.16),.8,0,.12)
mat('MD warm lamp',(1,.71,.35),.35,0,3);mat('MD cool lamp',(.62,.84,.95),.35,0,1.8)
mat('MD bread',(.55,.26,.065),.83);mat('MD cloth',(.39,.48,.41),.95);mat('MD label',(.79,.75,.64))
mat('MD glass',(.8,.9,.92),.15,.05);m=p.M['MD glass'];m.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.13;m.surface_render_method='DITHERED'
for i,c in enumerate([(.34,.18,.12),(.14,.25,.28),(.39,.29,.16),(.33,.18,.24),(.19,.28,.18),(.47,.46,.36)]):mat('MD book'+str(i),c,.85)
# Preserve physical grain from existing licensed source materials, with six distinct finishes.
for name,source,color in [('MD limestone','stone',(.51,.48,.42)),('MD plaster','wall',(.62,.58,.48)),('MD timber','oak',(.42,.30,.19)),('MD terracotta','stone',(.40,.19,.12))]:
 m=p.M[source].copy();m.name=name;m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*color,1);p.M[name]=m

signs=[];rooms=[];lights=[];glass_count=0
types=['cafe','bakery','books','beauty','fashion','flower']
keys={'cafe':'life.place.cafe','bakery':'life.street.bakery','books':'life.shop.books','beauty':'life.shop.beauty','fashion':'life.shop.fashion','flower':'life.shop.flower'}
colors=['MD sage','MD wine','MD timber','MD ivory','MD blue','MD cream']
for index,(name,side,front,y,w,h)in enumerate(buildings):
 z=-y;kind=types[index%6]
 if side==1 and 12<=z<=17:kind='cafe'
 if side==-1 and 18<=z<=23:kind='books'
 slot=types.index(kind);palette=colors[slot];wall=['MD limestone','MD terracotta','MD plaster','MD plaster','MD limestone','MD timber'][slot]
 prefix=f'MD {index:02d} {kind}'
 def box(label,d,u,height,dx,du,dh,material,bevel=.009):
  return p.box(prefix+' '+label,(side*(front+d),y+u,height),(dx,du,dh),material,bevel)
 def cyl(label,d,u,height,r,dh,material):return p.cyl(prefix+' '+label,(side*(front+d),y+u,height),r,dh,material,12)
 # Open display volume: 2.6m from glazing to back wall. No solid slab behind glass.
 box('room back',2.64,0,1.54,.14,w-.18,3.05,'MD cream')
 box('room floor',1.25,0,.075,2.65,w-.15,.15,'oak')
 box('room ceiling',1.25,0,3.04,2.65,w-.15,.10,'MD ivory')
 for u in [-w/2+.11,w/2-.11]:box('room return',1.27,u,1.55,2.8,.18,3.1,wall)
 box('street plinth',-.075,0,.12,.34,w-.05,.24,wall)
 for u in [-w/2+.18,w/2-.18]:box('stone jamb',-.07,u,1.63,.32,.22,3.18,wall)
 # Real door, adjacent glazing, visible inner floor, handrail/handle at human height.
 door_u=(w*.27 if not(side==1 and kind=='cafe')else min(w/2-.60,max(-w/2+.6,z-12)))
 door_u=max(-w/2+.7,min(w/2-.7,door_u));door_w=1.05
 for u in [door_u-door_w/2,door_u+door_w/2]:box('door frame',-.13,u,1.44,.09,.045,2.85,'MD charcoal')
 box('door lintel',-.13,door_u,2.86,.09,door_w+.08,.06,'MD charcoal')
 box('door glazing',-.10,door_u,1.43,.016,door_w-.07,2.76,'MD glass',0)
 box('door pull',-.23,door_u-door_w*.28,1.10,.045,.025,.56,'MD brass')
 # Glass panes on either side; their matching opaque back/ceiling are metres away.
 for lo,hi in [(-w/2+.28,door_u-door_w/2-.05),(door_u+door_w/2+.05,w/2-.28)]:
  if hi-lo<.1:continue
  mid=(lo+hi)/2
  box('shop glass',-.13,mid,1.48,.015,hi-lo,2.69,'MD glass',0);glass_count+=1
  box('glass transom',-.19,mid,2.84,.075,hi-lo,.055,'MD charcoal')
  if hi-lo>2.2:box('glass mullion',-.19,mid,1.49,.075,.04,2.72,'MD charcoal')
 # Make each trade legible through actual furniture, not matching coloured cylinders.
 display_u=-w*.20
 if kind=='cafe':
  box('counter',2.12,0,.54,.76,w*.66,1.06,'MD sage');box('counter top',2.10,0,1.10,.85,w*.70,.07,'MD ivory')
  box('espresso machine',2.09,.30,1.34,.46,.66,.45,'MD charcoal')
  for u in [-w*.28,w*.05]:
   cyl('cafe table',.92,u,.75,.36,.06,'oak');cyl('table pedestal',.92,u,.38,.035,.71,'MD charcoal')
   for uu in [-.42,.42]:box('chair seat',1.18,u+uu,.45,.35,.35,.08,'MD cloth');box('chair back',1.34,u+uu,.70,.07,.37,.49,'MD cloth');cyl('chair leg',1.2,u+uu,.22,.03,.42,'MD charcoal')
   cyl('cup',.92,u,.82,.043,.10,'MD ivory')
 elif kind=='bakery':
  box('bakery case',.87,display_u,.47,.82,w*.50,.88,'MD timber');box('case glazing',.40,display_u,1.12,.015,w*.51,.55,'MD glass',0)
  for level in [.95,1.18]:
   box('bakery tray',.86,display_u,level,.78,w*.48,.03,'MD brass')
   for j in range(6):p.sphere(prefix+' bread',(side*(front+.83),y-w*.4+j*w*.07,level+.06),(.12,.09,.065),'MD bread')
  box('bakery rear oven',2.15,.25,1.0,.75,w*.44,1.7,'MD charcoal')
  for u in [-w*.12,w*.12]:box('oven window',1.75,u,.95,.02,.52,.35,'MD dark room')
 elif kind=='books':
  for d in [.72,2.36]:
   box('bookcase backing',d+.12,-.20,1.23,.08,w*.74,2.26,'MD timber')
   for row in range(5):
    height=.25+row*.39;box('book ledge',d,-.2,height,.33,w*.77,.04,'oak')
    for j in range(int(w*6)):
     u=-w*.38+j*.13;box('bound volume',d-.05,u,height+.14,.18,.09+(j%3)*.008,.22+(j%4)*.025,'MD book'+str((row+j)%6),.002)
 elif kind=='beauty':
  box('cosmetic island',.93,-.32,.50,.75,w*.50,.92,'MD ivory')
  for row in [0,1,2]:
   box('cosmetic ledge',2.34,0,.45+row*.52,.32,w*.75,.035,'MD brass')
   for j in range(11):cyl('bottle',2.28,-w*.32+j*w*.063,.58+row*.52,.035,.18,'MD book'+str(j%6))
  box('mirror backing',2.5,0,1.61,.035,w*.65,.72,'MD charcoal')
 elif kind=='fashion':
  for u in [-w*.24,w*.20]:
   cyl('clothing rail post',1.70,u,1.10,.025,2.12,'MD brass')
  box('clothing rail',1.7,0,2.14,.03,w*.64,.035,'MD brass')
  for j in range(7):
   u=-w*.26+j*w*.08
   box('coat torso',1.66,u,1.48,.19,.27,.73,'MD book'+str(j%6),.035)
   for k in [-1,1]:box('coat sleeve',1.66,u+k*.19,1.48,.14,.10,.63,'MD book'+str(j%6),.025)
  box('folded clothing table',.8,-.4,.72,.68,w*.42,.07,'oak')
 else:
  for d,u,hh in [(.65,-w*.28,.7),(1.15,w*.05,1.1),(2.2,-w*.22,1.5),(2.3,w*.24,.9)]:p.plant(side*(front+d),y+u,.10,hh)
  box('florist bench',1.1,-w*.10,.55,.65,w*.6,.10,'oak')
 # Three physically different sign structures. Text is a localized runtime surface.
 box('fascia case',-.14,0,3.37,.30,w-.18,.68,palette,.018)
 box('fascia edge',-.31,0,3.72,.07,w-.14,.04,'MD brass')
 signs.append(dict(position=[side*(front-.315),3.38,z],key=keys[kind],side=side,width=w-.46,height=.51,color='#f3e7cf'if slot!=3 else'#293d3d',background={'MD sage':'#24483d','MD wine':'#63272b','MD timber':'#51402f','MD ivory':'#ddd7c3','MD blue':'#1f344a','MD cream':'#6b604d'}[palette]))
 if index%2==0:
  box('awning',-.55,0,2.94,1.10,w-.10,.085,palette)
  for u in [-w*.43,w*.43]:box('awning bracket',-.34,u,2.72,.55,.04,.04,'MD charcoal')
 if index%3!=1:
  # A two-faced blade sign perpendicular to the facade, on a metal bracket.
  box('blade bracket',-.44,-w*.40,4.52,.9,.045,.045,'MD charcoal')
  box('blade case',-.90,-w*.40,4.06,.62,.15,.90,palette)
  signs.append(dict(position=[side*(front-.90),4.06,-(y-w*.40)-.081],key=keys[kind],side=0,width=.56,height=.76,color='#efe3c8',background='#253e3d'))
 # Warm sources illuminate the room in the bake, with a few runtime spill lights.
 box('ceiling diffuser',1.0,0,2.91,1.85,.12,.035,'MD warm lamp')
 d=bpy.data.lights.new(prefix+' ceiling light','AREA');d.energy=100;d.color=(1,.78,.52);d.shape='RECTANGLE';d.size=1.7;d.size_y=w*.62;o=bpy.data.objects.new(d.name,d);bpy.context.collection.objects.link(o);o.location=(side*(front+1.15),y,2.85)
 if 10<z<27:lights.append(dict(position=[side*(front+.55),2.65,z],target=[side*(front-.8),.4,z],intensity=8,color=[1,.8,.56],range=9))
 rooms.append(dict(id=index,side=side,z=z,front=front,width=w,height=h,depth=2.6,kind=kind))
 # Articulated facade shell, opaque piers around actual window recesses.
 box('upper rear mass',4.2,0,(h+3.78)/2,5.6,w-.10,h-3.78,wall)
 box('storey cornice',.06,0,3.85,.36,w-.04,.20,wall)
 opening=w*.32;centers=[-w*.245,w*.245];cursor=-w/2+.04
 for u in centers:
  lo,hi=u-opening/2,u+opening/2
  box('upper pier',.32,(cursor+lo)/2,(h+3.85)/2,.7,lo-cursor,h-3.85,wall);cursor=hi
  last=3.85
  for row,cy in enumerate([4.95+i*2.85 for i in range(int((h-4.3)/2.85))]):
   bottom,top=cy-.82,cy+.82
   if top>h-.35:continue
   box('upper spandrel',.32,u,(last+bottom)/2,.7,opening,bottom-last,wall);last=top
   box('window inner back',1.25,u,cy,.045,opening,1.64,'MD warm room'if(row+index)%4==0 else'MD dark room')
   box('window inner floor',.66,u,bottom,1.20,opening,.045,'oak')
   box('upper clear pane',-.04,u,cy,.015,opening-.12,1.53,'MD glass',0)
   for du in [-opening/2+.02,opening/2-.02]:box('window reveal',-.09,u+du,cy,.20,.055,1.68,'MD charcoal')
   for yy in [bottom,top]:box('window sill',-.12,u,yy,.26,opening+.06,.07,'MD limestone')
   box('window mullion',-.12,u,cy,.10,.034,1.58,'MD charcoal')
   if(row+index)%3==0:box('curtain',.65,u+.15,cy,.03,opening*.44,1.56,'MD cloth')
   elif(row+index)%3==1:box('upper desk',.65,u,cy-.38,.63,opening*.72,.055,'oak')
  if h-last>.01:box('upper head',.32,u,(last+h)/2,.7,opening,h-last,wall)
 box('upper end pier',.32,(cursor+w/2-.04)/2,(h+3.85)/2,.7,w/2-.04-cursor,h-3.85,wall)
 box('roof trim',-.08,0,h,.25,w+.04,.16,'MD charcoal')
 # Vertical joints break broad walls without a painted grid texture.
 for u in [-w*.49,w*.49]:box('facade seam',-.065,u,(h+3.8)/2,.035,.025,h-3.8,'MD charcoal',0)

bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'myeongdong-frontages.blend'))
# Export grouped by building and material, preserving spatial culling.
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.context.scene.objects:
 if o.type in ('MESH','CURVE'):o.select_set(True)
bpy.context.view_layer.objects.active=next(o for o in bpy.context.selected_objects if o.type=='MESH');bpy.ops.object.convert(target='MESH')
groups={}
for o in list(bpy.context.scene.objects):
 if o.type=='MESH'and o.data.materials:groups.setdefault((o.name[:5]if o.name.startswith('MD ')else'context',o.data.materials[0].name),[]).append(o)
for (zone,material),obs in groups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for o in obs:o.select_set(True)
 bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();obs[0].name=zone+' '+material
bpy.ops.export_scene.gltf(filepath=str(OUT/'myeongdong.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False)
meta=json.loads((ROOT/'public/assets/life/myeongdong.json').read_text());meta.update(glb='/assets/life/myeongdong-frontage-v2/myeongdong.glb',architectureAssets=[],signs=signs,lights=sorted(lights,key=lambda l:abs(l['position'][2]-18))[:4],frontageRevision='myeongdong-v2')
(ROOT/'public/assets/life/myeongdong.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));(OUT/'production.json').write_text(json.dumps(dict(rooms=rooms,signs=len(signs),glassPanes=glass_count,scope='Authored existing street, not surveyed real shop fronts',source='assets-src/blender/life/myeongdong-quality.blend'),indent=2))
print('MYEONGDONG_FRONTAGES_READY',len(rooms),len(signs),flush=True)
