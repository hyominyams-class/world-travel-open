"""OSM-based Gangnam night exterior. Authored facade detail, signs and street life.
Blender --background --python-exit-code 1 --python tools/blender/build_gangnam.py
"""
import bpy,math,json,random,importlib.util
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-osm-v1';OUT.mkdir(parents=True,exist_ok=True);SRC=ROOT/'assets-src/blender/gangnam';SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('primitives',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g);g.setup();R=random.Random(2716)
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());ledger=[];lights=[]
for name,c,r,m,e in [
 ('asphalt',(.022,.029,.040),.27,.22,0),('paving',(.16,.18,.19),.57,.05,0),('snow',(.61,.68,.74),.85,0,0),('frame',(.028,.035,.044),.28,.75,0),('stone',(.27,.28,.29),.61,.10,0),('glass',(.016,.028,.045),.17,.67,0),('glass2',(.035,.046,.067),.23,.55,0),('white',(.57,.60,.60),.49,0,0),('yellow',(.63,.44,.045),.5,0,0),('shopInside',(.26,.16,.08),.6,0,.3),
 ('warm',(.95,.55,.23),.35,0,1.7),('office',(.49,.66,.85),.4,0,.7),('pink',(.8,.055,.21),.35,0,2.4),('cyan',(.03,.62,.82),.3,0,2.2),('ledwhite',(.78,.85,1),.35,0,2),('green',(.035,.55,.24),.4,0,1.6),('red',(.72,.025,.035),.4,0,1.8),('skin',(.48,.29,.19),.8,0,0),('hair',(.016,.012,.014),.9,0,0),('coat0',(.035,.044,.057),.85,0,0),('coat1',(.18,.13,.09),.85,0,0),('coat2',(.24,.27,.28),.85,0,0),('coat3',(.085,.12,.095),.85,0,0),('trousers',(.02,.026,.035),.85,0,0)]:g.material('GN '+name,c,r,m,emission=e)
# Frozen local grain texture; no procedural shader dependency in GLB.
tex=g.tile('gangnam-asphalt-grain',(.07,.085,.10),'stone');mat=g.MATS['GN asphalt'];node=mat.node_tree.nodes.new('ShaderNodeTexImage');node.image=bpy.data.images.load(str(tex));mat.node_tree.links.new(node.outputs['Color'],mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
def box(name,x,y,z,w,d,h,mat,a=0):g.box(name,x,y,z,w,d,h,'GN '+mat,a)
def rod(name,a,b,r,mat):g.rod(name,a,b,r,'GN '+mat,8)
def extrude(name,ring,h,mat,base=.12):
 pts=ring[:-1] if ring[0]==ring[-1] else ring;n=len(pts);verts=[(x,y,z)for z in [base,h]for x,y in pts];faces=[(i,(i+1)%n,(i+1)%n+n,i+n)for i in range(n)]
 vv=[Vector((x,y,h))for x,y in pts];lookup={tuple(v):i+n for i,v in enumerate(vv)}
 faces.extend(tuple(v+n if isinstance(v,int)else lookup[tuple(v)]for v in t)for t in tessellate_polygon([vv]));g.add_geo(name,verts,faces,'GN '+mat)
def ribbon(name,pts,width,mat,z=.035):
 for a,b in zip(pts,pts[1:]):
  dx,dy=b[0]-a[0],b[1]-a[1];l=math.hypot(dx,dy)
  if l<.1:continue
  nx,ny=-dy/l*width/2,dx/l*width/2
  g.add_geo(name,[(a[0]-nx,a[1]-ny,z),(b[0]-nx,b[1]-ny,z),(b[0]+nx,b[1]+ny,z),(a[0]+nx,a[1]+ny,z)],[(0,1,2,3)],'GN '+mat)
font=bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc')
def text(body,x,y,z,width,a,mat='ledwhite'):
 curve=bpy.data.curves.new('Sign lettering','FONT');curve.body=body[:28];curve.font=font;curve.align_x='CENTER';curve.align_y='CENTER';curve.size=1;curve.extrude=.003;curve.resolution_u=2
 ob=bpy.data.objects.new('ART_sign_'+body,curve);bpy.context.collection.objects.link(ob);ob.rotation_euler=(math.pi/2,0,a);ob.location=(x,y,z);ob.data.materials.append(g.MATS['GN '+mat]);bpy.context.view_layer.update();scale=min(.8,width/max(ob.dimensions.x,.1));ob.scale=(scale,scale,scale)
 bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob.select_set(False)
def lamp(x,y,z,color=(1,.68,.37),power=350):
 data=bpy.data.lights.new('Street spill','AREA');data.energy=power;data.color=color;data.shape='DISK';data.size=5;ob=bpy.data.objects.new('Street spill',data);bpy.context.collection.objects.link(ob);ob.location=(x,y,z)
 lights.append(dict(position=[x,z,-y],intensity=18,color=list(color)))
box('Site',0,0,-.24,1100,1100,.4,'paving')
for tri in D['roadTriangles']:g.add_geo('Road',[(x,y,.015)for x,y in tri],[(0,1,2)],'GN asphalt')
for tri in D['sidewalkTriangles']:g.add_geo('Sidewalk',[(x,y,.13)for x,y in tri],[(0,1,2)],'GN paving')
for road in D['roads']:
 pts=road['points'];typ=road['tags']['highway'];cx,cy=pts[0]
 if math.hypot(cx,cy)>370:continue
 if typ in ['primary','secondary','tertiary']:
  # Dashed markings follow actual centerline geometry; lane count is estimated where absent.
  for a,b in zip(pts,pts[1:]):
   dx,dy=b[0]-a[0],b[1]-a[1];ll=math.hypot(dx,dy)
   if ll<3:continue
   for t in range(2,int(ll),9):
    p=[a[0]+dx*t/ll,a[1]+dy*t/ll];q=[a[0]+dx*min(ll,t+4)/ll,a[1]+dy*min(ll,t+4)/ll];ribbon('Lane paint',[p,q],.13,'white')
 if road['tags'].get('footway')=='crossing':
  for a,b in zip(pts,pts[1:]):
   dx,dy=b[0]-a[0],b[1]-a[1];ll=math.hypot(dx,dy)
   for t in range(1,int(ll),2):box('Crosswalk',a[0]+dx*t/ll,a[1]+dy*t/ll,.04,1.0,4.3,.025,'white',math.atan2(dy,dx))
# Exact OSM outline extrusion; window bays and storefront treatments are authored.
for index,b in enumerate(D['buildings']):
 ring=b['ring'];pts=ring[:-1]if ring[0]==ring[-1]else ring;cx=sum(p[0]for p in pts)/len(pts);cy=sum(p[1]for p in pts)/len(pts);dist=math.hypot(cx,cy);h=b['height'];group=f'Building sector {int(cx//90)} {int(cy//90)}'
 extrude(group,ring,h,'glass2'if index%3==0 else 'stone'if index%3==1 else 'frame');extrude(group+' snow roof',ring,h+.16,'snow',h)
 if dist>265:continue
 area=sum(a[0]*bb[1]-bb[0]*a[1] for a,bb in zip(pts,pts[1:]+pts[:1]));edges=[]
 for a,bb in zip(pts,pts[1:]+pts[:1]):
  dx,dy=bb[0]-a[0],bb[1]-a[1];ll=math.hypot(dx,dy)
  if ll<4:continue
  ux,uy=dx/ll,dy/ll;nx,ny=(uy,-ux)if area>0 else(-uy,ux);angle=math.atan2(uy,ux)
  mid=((a[0]+bb[0])/2,(a[1]+bb[1])/2);edges.append((a,ll,ux,uy,nx,ny,angle,mid))
  detailed=dist<160;bay=2.8 if detailed else 4.4
  for level in range(1,int(h/3.4)):
   zz=level*3.4+1.2
   for col in range(int(ll/bay)):
    along=(col+.5)*ll/max(1,int(ll/bay));x=a[0]+ux*along+nx*.07;y=a[1]+uy*along+ny*.07
    chance=R.random();mat='warm'if chance<.18 else 'office'if chance<.33 else 'glass'
    box(group+' windows',x,y,zz,bay*.74,.12,2.02,mat,angle)
    if detailed and mat!='glass':
     box(group+' window blind',x,y,zz+.53,bay*.74,.15,.10,'frame',angle)
     box(group+' window divider',x,y,zz,.035,.16,2.02,'frame',angle)
    if detailed:box(group+' mullions',x+ux*bay*.43,y+uy*bay*.43,zz,.07,.22,3.25,'frame',angle)
   if detailed:box(group+' floor bands',mid[0]+nx*.11,mid[1]+ny*.11,level*3.4,ll,.24,.16,'frame',angle)
 if dist>190 or not edges:continue
 # Favor the facade facing the intersection. Shop category comes from an assigned OSM POI.
 edges.sort(key=lambda e: e[4]*(-e[7][0])+e[5]*(-e[7][1]),reverse=True)
 for edgeidx,(a,ll,ux,uy,nx,ny,angle,mid)in enumerate(edges[:2]):
  count=max(1,min(5,int(ll/5.5)))
  for col in range(count):
   at=(col+.5)*ll/count;x=a[0]+ux*at+nx*.25;y=a[1]+uy*at+ny*.25;w=ll/count-.35
   box(group+' shop recess',x,y,2,w,.22,3.5,'glass2',angle)
   for shelf in [.7,1.25,1.8]:
    box(group+' store shelves',x+nx*.13,y+ny*.13,shelf,w*.8,.12,.07,'warm',angle)
   for display in range(3):
    xx=x+ux*(display-1)*w*.22;yy=y+uy*(display-1)*w*.22
    box(group+' store display',xx+nx*.16,yy+ny*.16,1.04,.30,.18,.50,'stone',angle)
   box(group+' shop sill',x,y,.28,w,.36,.28,'stone',angle)
   box(group+' shop frame',x+ux*w*.47,y+uy*w*.47,2,.08,.33,3.5,'frame',angle)
   box(group+' interior light',x,y,3.5,w*.9,.2,.12,'warm',angle)
   business=b['businesses'][(col+edgeidx)%len(b['businesses'])]if b['businesses']else None
   tags=business['tags']if business else{};category=tags.get('amenity',tags.get('shop','building'));known=tags.get('name:ko',tags.get('name'))
   fallback={'restaurant':'서울밥상','cafe':'밤빛 커피','fast_food':'한입 버거','bar':'달빛 라운지','pharmacy':'온누리 약국','convenience':'하루 마켓','hairdresser':'온 헤어','clothes':'모던웨어','office':'강남 비즈니스'}.get(category,'강남 스토어')
   label=known or (b['tags'].get('name','강남빌딩') if category=='building' else fallback);signmat=['warm','cyan','pink','ledwhite'][index%4]
   box(group+' sign box',x+nx*.1,y+ny*.1,4.2,w,.25,.85,'frame',angle)
   text(label,x+nx*.27,y+ny*.27,4.2,w*.86,angle if area>0 else angle+math.pi,signmat)
   ledger.append(dict(building=b['id'],poi=business['id']if business else None,label=label,category=category,nameSource='OSM'if known else'fictional authored name',facadePlacement='authored facade, not verified shop entrance'))
  if dist<125:
   # Vertical blade sign and medium-scale LED panel, restrained rather than every facade.
   x=a[0]+ux*1.4+nx*.5;y=a[1]+uy*1.4+ny*.5
   box(group+' blade',x,y,9,1.15,.32,6.2,'frame',angle)
   blade={'restaurant':'식당','cafe':'커피','fast_food':'버거','hairdresser':'헤어','bar':'라운지','convenience':'마켓'}.get(category,'오피스')
   for j,word in enumerate(blade):text(word,x+nx*.2,y+ny*.2,11.2-j*1.35,.85,angle if area>0 else angle+math.pi,'cyan'if index%2 else'warm')
   if edgeidx==0 and ll>18:
    x,y=mid[0]+nx*.34,mid[1]+ny*.34
    box(group+' LED border',x,y,14,12,.4,6,'frame',angle)
    box(group+' LED panel',x+nx*.24,y+ny*.24,14,11.6,.08,5.6,'cyan'if index%3 else'pink',angle)
    text('SEOUL  ·  NIGHT',x+nx*.32,y+ny*.32,14,10,angle if area>0 else angle+math.pi,'ledwhite')
   if edgeidx==0:lamp(mid[0]+nx*3,mid[1]+ny*3,5,power=420)
# Real transport point positions; shelter dimensions and content are authored.
for p in D['pois']:
 x,y=p['position'];t=p['tags']
 if math.hypot(x,y)>245:continue
 if t.get('highway')=='bus_stop':
  box('Bus shelter roof',x,y,2.8,5.6,1.7,.16,'frame');box('Bus shelter snow',x,y,2.9,5.7,1.8,.12,'snow')
  for dx in [-2.5,2.5]:box('Bus shelter column',x+dx,y+.65,1.45,.09,.09,2.7,'frame')
  box('Bus shelter glass',x,y+.7,1.55,5,.03,2.3,'glass');box('Bus shelter bench',x,y,.52,3.8,.45,.12,'stone')
  box('Bus shelter LED',x,y,2.65,4.7,.1,.08,'ledwhite');text('BUS  '+t.get('ref',''),x,y-.86,2.65,4,0,'ledwhite');lamp(x,y,2.5,power=90)
 if t.get('railway')=='subway_entrance':
  box('Station entrance curb',x,y,.45,2.4,3.6,.7,'frame');box('Station stair opening',x,y,.81,1.8,3,.035,'glass')
  for side in [-1,1]:rod('Station railing',[x+side*1.1,y-1.6,.5],[x+side*1.1,y+1.6,1.2],.05,'frame')
  box('Station sign mast',x+1.5,y,1.6,.14,.14,3.2,'frame');box('Station sign',x+1.5,y,3.15,1.6,.2,.55,'green');text('강남 '+t.get('ref',''),x+1.5,y-.14,3.15,1.35,0)
# Life-size Blender people: 1.70–1.83m, winter coats, human limb lengths.
# Static walking/conversation poses keep the first dense crowd inexpensive.
walkers=D['walkers'];R.shuffle(walkers);people=[]
for i,p in enumerate(walkers[:110]):
 x,y=p['position'];a=p['angle'];scale=.97+(i%5)*.025;name=f'Pedestrian outfit {i%4}';coat='coat'+str(i%4)
 def pt(dx,dy,z):return(x+(dx*math.cos(a)-dy*math.sin(a))*scale,y+(dx*math.sin(a)+dy*math.cos(a))*scale,.14+z*scale)
 def limb(v,w,r,mat):rod(name,pt(*v),pt(*w),r*scale,mat)
 # Forward axis local +X; slightly alternating stride and arms.
 stride=.15 if i%3 else-.14
 limb((0,-.10,.87),(stride,-.10,.47),.085,'trousers');limb((stride,-.10,.47),(stride*1.6,-.10,.08),.065,'trousers')
 limb((0,.10,.87),(-stride,.10,.47),.085,'trousers');limb((-stride,.10,.47),(-stride*1.6,.10,.08),.065,'trousers')
 for side in [-1,1]:
  foot=pt(stride*1.6*(-side)+.04,side*.1,.08);box(name,*foot,.28*scale,.12*scale,.12*scale,'frame',a)
 torso=pt(0,0,1.12);box(name,*torso,.25*scale,.42*scale,.58*scale,coat,a)
 limb((0,-.24,1.36),(-stride,-.26,1.10),.067,coat);limb((-stride,-.26,1.1),(-stride*1.3,-.23,.9),.052,coat)
 limb((0,.24,1.36),(stride,.26,1.10),.067,coat);limb((stride,.26,1.1),(stride*1.3,.23,.9),.052,coat)
 head=pt(0,0,1.59);g.cylinder(name,*head,.105*scale,.24*scale,'GN skin',12);hair=pt(-.012,0,1.70);g.cylinder(name,*hair,.11*scale,.065*scale,'GN hair',12)
 people.append(dict(position=[x,.14,-y],height=1.7325*scale))
# Street poles from regular samples on mapped footways, not across the carriageways.
for i,p in enumerate(walkers[::12]):
 x,y=p['position'];box('Street light pole',x,y,3.5,.10,.10,7,'frame');box('Street light head',x,y,7,1.2,.35,.09,'ledwhite');lamp(x,y,6.8,(.68,.79,1),220)
g.flush()
# Join text by material after generating letter meshes; batched architecture stays spatially grouped.
for mat in list(g.MATS.values()):
 obs=[o for o in bpy.context.scene.objects if o.type=='MESH'and o.name.startswith('ART_sign')and o.data.materials and o.data.materials[0]==mat]
 if obs:
  bpy.ops.object.select_all(action='DESELECT')
  for o in obs:o.select_set(True)
  bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();obs[0].name='Sign text '+mat.name
scene=bpy.context.scene;scene.world=bpy.data.worlds.new('Winter midnight');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.012,.024,.045,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.25
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True;scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='AgX';scene.view_settings.exposure=0
camera_data=bpy.data.cameras.new('Gangnam street camera');camera=bpy.data.objects.new('Gangnam street camera',camera_data);scene.collection.objects.link(camera);scene.camera=camera;camera.location=(-52,55,1.9);target=Vector((40,36,8));camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler();camera_data.lens=25
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'gangnam-night.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
meta=dict(id='gangnam',glb='/assets/life/gangnam-osm-v1/gangnam.glb',floorY=.14,walkBounds=dict(minX=-180,maxX=180,minZ=-190,maxZ=190),colliders=[],collisionPolygons=[dict(id=b['id'],ring=[[x,-y]for x,y in b['ring']])for b in D['buildings']],spawn=[-52,1.59,-55],lookAt=[40,6,-36],views=[dict(id='street',position=[-52,1.59,-55],target=[40,6,-36])],lights=sorted(lights,key=lambda l:math.hypot(l['position'][0]+42,l['position'][2]+56))[:18],projection=D['projection'],source='© OpenStreetMap contributors, ODbL 1.0',crowdCount=len(people),destination=[-40,.14,-30])
(ROOT/'public/assets/life/gangnam.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));(OUT/'production.json').write_text(json.dumps(dict(buildings=len(D['buildings']),people=people,signs=ledger,notes=['OSM footprints and road centerlines; facade bays/lighting authored','OSM point names are snapshots; frontage placement approximate','Heights without tags are estimates','Vehicles deferred; no Meshy generation used']),ensure_ascii=False,indent=2))
scene.render.filepath=str(ROOT/'output/gangnam/blender-night.png');bpy.ops.render.render(write_still=True)
print('GANGNAM_READY',len(D['buildings']),len(people),(OUT/'gangnam.glb').stat().st_size,flush=True)
