"""Reference-led storefront upgrade, retaining OSM outlines. From immutable v1 source."""
import bpy,bmesh,json,math,random,importlib.util,sys
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-hero-v2';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-night.blend'))
D=json.loads((ROOT/'output/gangnam/hero-v2/footprints.json').read_text());R=random.Random(556)
def inside(x,y,ring):
 ok=False;j=len(ring)-1
 for i,a in enumerate(ring):
  b=ring[j]
  if (a[1]>y)!=(b[1]>y)and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:ok=not ok
  j=i
 return ok
# Remove prior generic facade geometry at selected footprints; street and other buildings remain.
for ob in list(bpy.data.objects):
 if ob.type!='MESH':continue
 if not any(v in ob.name for v in ['Building sector','Sign text','ART_sign','Station']):continue
 bm=bmesh.new();bm.from_mesh(ob.data);delete=[]
 for f in bm.faces:
  c=ob.matrix_world@f.calc_center_median()
  selected=any(inside(c.x,c.y,b['clearRing'])for b in D)
  station='Station'in ob.name and math.hypot(c.x+17.353,c.y-72.575)<4.5
  if selected or station:delete.append(f)
 bmesh.ops.delete(bm,geom=delete,context='FACES');bm.to_mesh(ob.data);bm.free()
 if not len(ob.data.polygons):bpy.data.objects.remove(ob,do_unlink=True)
# Background windows should support the low-level storefront composition.
for name in ['GN warm','GN office']:
 m=bpy.data.materials.get(name)
 if m:m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=.22 if name=='GN warm'else .10
spec=importlib.util.spec_from_file_location('g',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g);g.MATS.update({m.name:m for m in bpy.data.materials})
for name,c,rough,metal,e in [
 ('H stone',(.28,.255,.23),.78,0,0),('H concrete',(.20,.22,.23),.82,0,0),('H brass',(.38,.24,.085),.3,.75,0),('H metal',(.025,.032,.038),.34,.7,0),('H paint',(.035,.065,.055),.6,0,0),('H tile',(.42,.46,.40),.4,0,0),('H burgundy',(.23,.025,.035),.58,.05,0),('H wood',(.20,.10,.035),.8,0,0),('H glass',(.12,.19,.21),.12,.05,0),('H interior',(.30,.24,.17),.8,0,0),('H warm',(.95,.64,.30),.45,0,1.2),('H ivory',(.85,.78,.59),.4,0,1.0),('H neon',(.97,.13,.045),.3,0,3.0),('H cool',(.45,.67,.79),.3,0,.85),('H black',(.008,.012,.017),.8,0,0),('H white',(.76,.75,.69),.7,0,0)]:g.material(name,c,rough,metal,emission=e)
# Transparent face glass. Real shallow interiors sit behind it.
glass=g.MATS['H glass'];bs=glass.node_tree.nodes['Principled BSDF'];bs.inputs['Alpha'].default_value=.18;glass.surface_render_method='DITHERED';glass.diffuse_color=(.12,.19,.21,.18)
font=bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc');serif=bpy.data.fonts.load('/System/Library/Fonts/Times.ttc')
def box(n,p,dim,m,a=0):g.box('Hero '+n,*p,*dim,m,a)
def rod(n,a,b,r,m):g.rod('Hero '+n,a,b,r,m,10)
def text(body,p,width,m,a=0,depth=.025,ser=False):
 curve=bpy.data.curves.new('Hero letter','FONT');curve.body=body;curve.font=serif if ser else font;curve.align_x='CENTER';curve.align_y='CENTER';curve.size=1;curve.extrude=depth;curve.bevel_depth=.002;curve.bevel_resolution=0;curve.resolution_u=2
 ob=bpy.data.objects.new('ART_sign Hero '+body,curve);bpy.context.collection.objects.link(ob);ob.location=p;ob.rotation_euler=(math.pi/2,0,a);curve.materials.append(g.MATS[m]);bpy.context.view_layer.update();local_w=max(v[0]for v in ob.bound_box)-min(v[0]for v in ob.bound_box);local_h=max(v[1]for v in ob.bound_box)-min(v[1]for v in ob.bound_box);cap=.65 if depth>=.04 else .52 if len(body)==1 else .20;v=min(width/max(local_w,.1),cap/max(local_h,.1));ob.scale=(v,v,v)
 bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob.select_set(False)
 return ob
lights=[];samples=[]
def area(p,target,color=(1,.68,.38),energy=100):
 data=bpy.data.lights.new('Hero shop light','AREA');data.energy=energy;data.color=color;data.shape='RECTANGLE';data.size=3;data.size_y=2;ob=bpy.data.objects.new('Hero shop light',data);bpy.context.collection.objects.link(ob);ob.location=p;ob.rotation_euler=(Vector(target)-Vector(p)).to_track_quat('-Z','Y').to_euler()
 lights.append(dict(position=[p[0],p[2],-p[1]],target=[target[0],target[2],-target[1]],intensity=5,color=list(color),range=11))
def shell(b):
 ring=b['ring'][:-1];n=len(ring);verts=[(x,y,z)for z in [5.8,b['height']]for x,y in ring];faces=[(i,(i+1)%n,(i+1)%n+n,i+n)for i in range(n)];vv=[Vector((x,y,b['height']))for x,y in ring]
 faces.extend(tuple(v+n if isinstance(v,int)else vv.index(v)+n for v in t)for t in tessellate_polygon([vv]));g.add_geo('Hero upper '+b['id'],verts,faces,'H metal')
 # Larger curtain-wall modules with dark spandrel bands and a few occupied rooms.
 area2=sum(p[0]*q[1]-q[0]*p[1]for p,q in zip(ring,ring[1:]+ring[:1]))
 for a,z in zip(ring,ring[1:]+ring[:1]):
  dx,dy=z[0]-a[0],z[1]-a[1];L=math.hypot(dx,dy);ux,uy=dx/L,dy/L;nx,ny=(uy,-ux)if area2>0 else(-uy,ux);angle=math.atan2(uy,ux)
  for h in range(8,int(b['height']),4):
   for k in range(max(1,int(L/3))):
    t=(k+.5)*L/max(1,int(L/3));x=a[0]+ux*t+nx*.05;y=a[1]+uy*t+ny*.05
    box('upper glass',(x,y,h),(2.55,.08,2.8),'H cool'if R.random()<.06 else'H metal',angle)
   box('upper band',((a[0]+z[0])/2,(a[1]+z[1])/2,h-1.6),(L,.16,.20),'H concrete',angle)
  # Ground wall segments outside the hero entry are rebuilt as opaque back/side walls.
  box('side return',((a[0]+z[0])/2,(a[1]+z[1])/2,2.9),(L,.2,5.8),'H stone',angle)
for b in D:shell(b)
# Facade basis: local u follows frontage; v positive goes inside building.
def shop(origin,u,w,label,style,osm):
 ux,uy=u;nx,ny=uy,-ux;angle=math.atan2(uy,ux)
 def P(x,v,z):return(origin[0]+ux*x-nx*v,origin[1]+uy*x-ny*v,z)
 def B(n,x,v,z,ww,dd,hh,m):box(n,P(x,v,z),(ww,dd,hh),m,angle)
 def T(s,x,v,z,width,m,depth=.018,ser=False):return text(s,P(x,v,z),width,m,angle,depth,ser)
 # Face is proud of the old footprint by .3m; interior extends inward 3.2m.
 B('room back',0,3.15,1.9,w,.12,3.7,'H interior');B('room floor',0,1.5,.17,w,3.3,.15,'H wood'if style=='taco'else'H tile')
 B('room ceiling',0,1.5,3.65,w,3.4,.12,'H white')
 for side in [-1,1]:B('pier',side*(w/2-.16),1.5,2.65,.32,3.4,5.3,'H burgundy'if style=='taco'else'H stone')
 # Upper sign panel, projecting cornice and recessed dark backplate.
 B('fascia',0,-.13,4.2,w,.28,1.05,'H burgundy'if style=='taco'else'H paint'if style=='gimbap'else'H stone')
 B('cornice',0,-.23,4.82,w+.15,.5,.14,'H brass'if style=='beauty'else'H metal')
 B('upper fascia',0,.04,5.39,w,.25,1.04,'H stone')
 B('plinth',0,-.02,.35,w,.22,.34,'H stone')
 T(label,0,-.31,4.26,w*.83,'H ivory'if style!='gimbap'else'H white',.055,False)
 if style=='beauty':T('BEAUTY  STUDIO',0,-.33,3.83,w*.54,'H brass',.01,True)
 elif style=='taco':T('TACOS   ·   GRILL   ·   DINING',0,-.32,3.86,w*.60,'H warm',.007,True)
 else:T('김밥  ·  따뜻한 한 끼',0,-.33,3.88,w*.59,'H ivory',.008)
 # Two windows and a separate doorway. Give panes a proper frame and reveal.
 for x in [-w*.32,0,w*.32]:
  B('glazing',x,.03,1.96,w*.29,.018,2.9,'H glass')
  for edge in [-1,1]:B('window jamb',x+edge*w*.145,-.01,1.96,.065,.16,3.05,'H brass'if style=='beauty'else'H metal')
  B('window transom',x,-.04,3.46,w*.31,.18,.09,'H metal')
 B('door sill',w*.31,-.18,.22,w*.28,.52,.08,'H stone')
 for x in [w*.24,w*.26]:rod('door handle',P(x,-.12,1.22),P(x,-.12,1.89),.018,'H brass')
 # Interiors contain recognizable chairs, tables, reception and ceiling fixtures.
 for x in [-w*.32,0,w*.32]:
  B('pendant shade',x,1.3,3.17,.5,.5,.10,'H brass');B('pendant diffuser',x,1.3,3.11,.42,.42,.025,'H warm')
  rod('pendant cable',P(x,1.3,3.2),P(x,1.3,3.58),.007,'H metal')
  if style=='beauty':
   B('mirror',x,2.93,2.1,1.2,.045,1.65,'H metal');B('chair seat',x,2.0,.66,.55,.55,.16,'H burgundy');B('chair back',x,2.25,1.1,.55,.10,.74,'H burgundy')
  else:
   B('table',x,1.9,.87,1.15,.66,.08,'H wood');rod('table stem',P(x,1.9,.2),P(x,1.9,.83),.05,'H metal')
   for v in [1.28,2.5]:
    B('chair seat',x,v,.55,.48,.44,.10,'H paint');B('chair back',x,v+.17,.89,.48,.07,.66,'H wood')
    for dx in [-.18,.18]:rod('chair leg',P(x+dx,v,.14),P(x+dx,v,.51),.018,'H metal')
  area(P(x,1.1,3.2),P(x,-1.0,.25),energy=110 if style!='beauty'else 80)
 # A freestanding menu and glass lettering, independently sized from the main sign.
 B('menu backing',-w*.39,-.60,1.13,.70,.09,1.1,'H metal');T('MENU'if style!='beauty'else'LETTICIA',-w*.39,-.66,1.47,.58,'H ivory',.004,True)
 for n,word in enumerate(['TACOS','GRILL','DRINKS']if style=='taco'else['CUT','COLOR','CARE']if style=='beauty'else['김밥','비빔밥','국수']):T(word,-w*.39,-.66,1.20-n*.20,.48,'H white',.002)
 for x in [-w*.39-.23,-w*.39+.23]:rod('menu support',P(x,-.57,.16),P(x,-.57,1.7),.019,'H metal')
 T('OPEN',w*.32,-.03,2.15,.44,'H ivory',.002)
 # Round projecting sign with a visible bracket, rim and two non-flat faces.
 rod('round sign bracket',P(-w/2+.2,-.08,3.1),P(-w/2+.2,-.9,3.1),.024,'H metal')
 center=P(-w/2+.2,-.9,3.1)
 # Circle lies in a vertical plane along the outward direction.
 for j in range(48):
  aa=j*math.tau/48;bb=(j+1)*math.tau/48
  rod('round rim',(center[0]+nx*.38*math.cos(aa),center[1]+ny*.38*math.cos(aa),center[2]+.38*math.sin(aa)),(center[0]+nx*.38*math.cos(bb),center[1]+ny*.38*math.cos(bb),center[2]+.38*math.sin(bb)),.028,'H warm'if style=='taco'else'H brass')
 # Distinct vertical box sign with separate case, lit face and dark text.
 B('vertical case',w/2-.1,-.42,5.7,.86,.38,2.7,'H metal');B('vertical diffuser',w/2-.1,-.63,5.7,.74,.035,2.52,'H ivory')
 for j,word in enumerate('뷰티'if style=='beauty'else'타코'if style=='taco'else'김밥'):T(word,w/2-.1,-.67,6.35-j*.75,.55,'H black',.005)
 # Tube neon: curve strokes, spacers and backing, not an emissive text slab.
 if style=='taco':
  B('neon backing',-w*.27,.07,2.63,1.5,.06,.65,'H black')
  strokes=[[(0,0),(.35,0)],[(.175,0),(.175,-.45)],[(.48,-.45),(.65,0),(.82,-.45)],[(.55,-.27),(.75,-.27)],[(1.25,0),(1.03,0),(.94,-.12),(.94,-.35),(1.03,-.45),(1.25,-.45)],[(1.35,-.10),(1.42,0),(1.58,0),(1.65,-.10),(1.65,-.35),(1.58,-.45),(1.42,-.45),(1.35,-.35),(1.35,-.10)]]
  for stroke in strokes:
   for a,b in zip(stroke,stroke[1:]):rod('neon tube',P(-w*.27-.66+a[0],-.035,2.87+a[1]),P(-w*.27-.66+b[0],-.035,2.87+b[1]),.011,'H neon')
  for x in [-w*.27-.6,-w*.27+.6]:rod('neon spacer',P(x,.06,2.65),P(x,-.03,2.65),.015,'H metal')
  area(P(-w*.27,-.4,2.6),P(-w*.27,-1.7,1.0),(1,.25,.08),45)
 samples.append(dict(osm=osm,label=label,style=style,origin=origin,frontageWidth=w,reference=['night-walk-02','night-walk-06','night-walk-08','artmonster-03']))
# West edge of the mapped building: 22.9m, two differentiated storefronts.
a=(-11.813,102.664);b=(-3.892,80.119);L=math.dist(a,b);u=((b[0]-a[0])/L,(b[1]-a[1])/L)
for along,w,label,style in [(5.9,10.7,'레티시아','beauty'),(17.1,10.8,'감성타코','taco')]:shop((a[0]+u[0]*along,a[1]+u[1]*along),u,w,label,style,'way/555228273')
# Existing restaurant on the southwest segment of the second OSM footprint.
a=(32.847,53.095);b=(44.849,49.302);L=math.dist(a,b);u=((b[0]-a[0])/L,(b[1]-a[1])/L);shop(((a[0]+b[0])/2,(a[1]+b[1])/2),u,L-.5,'카페김밥천국','gimbap','way/555228277')
# Flush new opaque side walls, then remove only the ground-facing panels across the new shop openings.
g.flush()
for ob in list(bpy.data.objects):
 if ob.type!='MESH'or not ob.name.startswith('GEN_Hero side return'):continue
 bm=bmesh.new();bm.from_mesh(ob.data);delete=[]
 for f in bm.faces:
  c=f.calc_center_median()
  for shopdata in samples:
   ox,oy=shopdata['origin'];ux,uy= u if shopdata['style']=='gimbap'else((7.921/math.hypot(7.921,22.545)),(-22.545/math.hypot(7.921,22.545)))
   along=(c.x-ox)*ux+(c.y-oy)*uy;normal=(c.x-ox)*uy-(c.y-oy)*ux
   if abs(along)<shopdata['frontageWidth']/2+.8 and abs(normal)<.3:delete.append(f);break
 bmesh.ops.delete(bm,geom=delete,context='FACES');bm.to_mesh(ob.data);bm.free()
# Save candidate independently; no reference photo is embedded.
scene=bpy.context.scene;scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.cycles.samples=16
scene.camera.location=(-20,93,1.8);target=Vector((-2,87,2.55));scene.camera.rotation_euler=(target-scene.camera.location).to_track_quat('-Z','Y').to_euler();scene.camera.data.lens=24
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
(OUT/'hero.json').write_text(json.dumps(dict(shops=samples,lights=lights,spawn=[-19,1.59,-94],lookAt=[-1,2.5,-87]),ensure_ascii=False,indent=2))
if '--no-render'not in sys.argv:
 scene.render.filepath=str(ROOT/'output/gangnam/hero-v2/hero.png');bpy.ops.render.render(write_still=True)
print('HERO_READY',flush=True)
