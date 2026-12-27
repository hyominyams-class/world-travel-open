"""Small authored street kit; OSM paths remain frozen and separate from art."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/life/gangnam-street-v4';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/gangnam';SRC.mkdir(parents=True,exist_ok=True)
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,color,rough=.6,metal=0,emission=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=emission;return m
coat=material('Street winter navy',(.07,.10,.15));pants=material('Street charcoal',(.028,.033,.045));skin=material('Street skin',(.55,.34,.23));hair=material('Street hair',(.016,.012,.01));trim=material('Street trim',(.10,.12,.15),.35,.6);glass=material('Street vehicle glass',(.07,.13,.19),.18,.45)
headlight=material('Street headlight',(.9,.94,1),.25,0,3);tail=material('Street tail light',(.9,.025,.015),.3,0,2)
def box(name,loc,size,mat,parent=None,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat)
 if bevel:
  m=o.modifiers.new('Soft edges','BEVEL');m.width=bevel;m.segments=2;bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=m.name)
 if parent:o.parent=parent
 return o
def empty(name,loc=(0,0,0),parent=None):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=loc;o.parent=parent;return o
def export(name,root):
 bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
 for o in root.children_recursive:o.select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_lights=False)

# Same low-poly winter proportions as the existing Blender crowd, now articulated.
# Blender forward -Y becomes game forward +Z. Limb pivots become rotation.x in game.
person=empty('Winter walker')
box('Coat torso',(0,0,1.16),(.43,.27,.60),coat,person,.055)
box('Coat collar',(0,0,1.46),(.27,.28,.09),coat,person,.025)
box('Head',(0,-.015,1.62),(.20,.21,.25),skin,person,.055)
box('Hair',(0,0,1.74),(.21,.22,.085),hair,person,.035)
for side in [-1,1]:
 arm=empty('ArmLeft' if side<0 else 'ArmRight',(side*.27,0,1.40),person)
 box('Sleeve',(0,0,-.25),(.13,.18,.48),coat,arm,.045);box('Hand',(0,-.01,-.53),(.105,.12,.13),skin,arm,.035)
 leg=empty('LegLeft' if side<0 else 'LegRight',(side*.115,0,.90),person)
 box('Trouser',(0,0,-.40),(.17,.19,.78),pants,leg,.035);box('Shoe',(0,-.06,-.83),(.19,.32,.13),hair,leg,.025)
export('walker',person)

for kind in ['car','bus']:
 root=empty(kind);bus=kind=='bus';length=9.4 if bus else 4.4;width=2.35 if bus else 1.78
 paint=material('Street '+kind+' paint',(.025,.16,.36) if bus else (.30,.36,.40),.28,.35)
 box('Body',(0,0,1.35 if bus else .65),(width,length,2.1 if bus else .64),paint,root,.12)
 box('Cabin',(0,-.15,2.25 if bus else 1.15),(width-.15,length-.35 if bus else 2.25,.80 if bus else .66),glass,root,.09)
 box('Roof',(0,0,2.72 if bus else 1.52),(width-.10,length-.25 if bus else 2.14,.10),paint,root,.025)
 if bus:
  for y in [-3,-1.5,0,1.5,3]:
   for x in [-width/2,width/2]:box('Window pillar',(x,y,2.3),(.04,.08,.86),trim,root)
 for x in [-width*.34,width*.34]:
  box('Head lamp',(x,-length/2-.025,.75),(.43,.06,.17),headlight,root,.025)
  box('Rear lamp',(x,length/2+.025,.80),(.22,.06,.22),tail,root,.025)
 for x in [-width/2,width/2]:
  for y in [-length*.32,length*.32]:
   bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=.43 if bus else .31,depth=.18,location=(x,y,.43 if bus else .33),rotation=(0,math.pi/2,0));o=bpy.context.object;o.name='Wheel';o.data.materials.append(hair);o.parent=root
 export(kind,root)

# Supplemental middle-storey signs on existing footprints; no base geometry edit.
facade=empty('Street commercial facades');font=bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc')
colors=[(.84,.60,.26),(.20,.62,.64),(.74,.25,.37),(.72,.74,.66)]
inks=[material('Street sign ink '+str(i),c,.5,0,1.4)for i,c in enumerate(colors)]
back=material('Street sign backing',(.025,.03,.04),.6)
labels=['온빛 치과','서울안경','하루 스튜디오','모아 헤어','밤빛 서점','담소 식당','봄날 의원','다온 음악']
ids={'way/504507948','way/504508984','way/555228273','way/555228275','way/555228277','way/557469360','way/557469361'}
signs=[]
for bi,b in enumerate([b for b in D['buildings']if b['id']in ids]):
 pts=b['ring'][:-1] if b['ring'][0]==b['ring'][-1] else b['ring'];area=sum(a[0]*bb[1]-bb[0]*a[1]for a,bb in zip(pts,pts[1:]+pts[:1]));edges=[]
 for a,c in zip(pts,pts[1:]+pts[:1]):
  dx,dy=c[0]-a[0],c[1]-a[1];l=math.hypot(dx,dy)
  if l<7:continue
  ux,uy=dx/l,dy/l;nx,ny=(uy,-ux)if area>0 else(-uy,ux);mx,my=(a[0]+c[0])/2,(a[1]+c[1])/2
  # Rank outward-facing frontage by the nearest mapped primary carriageway.
  nearest=None
  for road in D['roads']:
   if road['tags'].get('highway')!='primary':continue
   for p,q in zip(road['points'],road['points'][1:]):
    vx,vy=q[0]-p[0],q[1]-p[1];t=max(0,min(1,((mx-p[0])*vx+(my-p[1])*vy)/max(.001,vx*vx+vy*vy)));rx,ry=p[0]+t*vx-mx,p[1]+t*vy-my;dist=math.hypot(rx,ry)
    if nearest is None or dist<nearest[0]:nearest=(dist,rx,ry)
  dist,rx,ry=nearest;edges.append(((nx*rx+ny*ry)/max(1,dist*dist),a,l,ux,uy,nx,ny))
 for _,a,l,ux,uy,nx,ny in sorted(edges,reverse=True)[:1]:
  angle=math.atan2(uy,ux)+(0 if area>0 else math.pi);n=min(3,max(1,int(l/9)))
  for row,z in enumerate([8.0,11.8,15.6]):
   for col in range(n):
    if (row+col+bi)%5==0:continue
    w=min(7.5,l/n-.8);along=(col+.5)*l/n;x=a[0]+ux*along+nx*.42;y=a[1]+uy*along+ny*.42;label=labels[(bi*3+row+col)%len(labels)]
    o=box('Commercial sign '+b['id'],(x,y,z),(w,.25,.84 if row!=1 else 1.05),back,facade,.04);o.rotation_euler.z=math.atan2(uy,ux)
    curve=bpy.data.curves.new('Commercial lettering','FONT');curve.body=label;curve.font=font;curve.align_x='CENTER';curve.align_y='CENTER';curve.size=.56;curve.extrude=.008;curve.resolution_u=2
    o=bpy.data.objects.new('Commercial '+label,curve);bpy.context.collection.objects.link(o);o.parent=facade;o.location=(x+nx*.16,y+ny*.16,z);o.rotation_euler=(math.pi/2,0,angle);o.data.materials.append(inks[(bi+row+col)%4]);bpy.context.view_layer.update();s=min(1,(w-.5)/max(.1,o.dimensions.x));o.scale=(s,s,s)
    signs.append({'building':b['id'],'name':label,'nameSource':'fictional','position':[x,z,-y]})
export('facades',facade)
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'gangnam-street-v4.blend'))

roads={r['id']:r for r in D['roads']}
chains=[['way/494824662','way/521766182','way/990628459','way/472042763','way/218864485','way/520307304','way/521770119'],['way/521770116','way/218877837','way/523141074','way/472042765','way/521766174','way/1229817205','way/218873820']]
traffic=[]
for chain in chains:
 pts=[]
 for rid in chain:
  part=roads[rid]['points'];assert not pts or math.dist(pts[-1],part[0])<.05
  pts.extend(part if not pts else part[1:])
 traffic.append({'sourceWays':chain,'points':[[x,.08,-y]for x,y in pts]})
walk=[]
for rid in ['way/239954011','way/305662439','way/1302325286','way/1056882899']:
 r=roads[rid];assert r['tags'].get('tunnel')!='yes' and int(r['tags'].get('layer','0'))>=0
 walk.append({'sourceWays':[rid],'points':[[x,.14,-y]for x,y in r['points']]})
(OUT/'routes.json').write_text(json.dumps({'traffic':traffic,'walk':walk,'signs':signs,'notes':['Authored fictional signs on frozen OSM footprints','Vehicle lane placement is authored on mapped one-way centerlines','Walker art follows existing Blender winter crowd proportions; not final character art']},ensure_ascii=False,indent=2))
print('STREET_KIT_READY',len(signs),flush=True)
