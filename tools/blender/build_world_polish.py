"""Supplemental, reproducible scene geometry. Coordinates are authored, not surveys.
Original landmark GLBs are retained. No external service or paid model is used.
Run: blender -b --python tools/blender/build_world_polish.py
"""
import bpy,math,random,json,sys
from pathlib import Path
from collections import defaultdict
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/world-polish-v1';SRC=ROOT/'assets-src/blender/world-polish-v1'
OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
PLACES=['namsan','sg_marina','sg_kampong','sg_rainforest','eg_giza','eg_siwa','eg_cairo']
def material(name,color,texture=None,rough=.86,metal=0):
 m=bpy.data.materials.new('WP '+name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 if texture:
  image=bpy.data.images.load(str(ROOT/'assets-src/textures'/texture),check_existing=True);node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=image;m.node_tree.links.new(node.outputs['Color'],p.inputs['Base Color'])
 m['tile']=2
 return m
def mesh(name,verts,faces,mat):
 # Accumulate vertices directly: thousands of tiny Blender objects make
 # dependency-graph updates quadratic without changing the delivered geometry.
 sector=math.floor(sum(v[2]for v in verts)/max(1,len(verts))/32)
 key=(mat.name,sector);item=batches.setdefault(key,{'verts':[],'faces':[],'mat':mat});start=len(item['verts'])
 item['verts'].extend((x,-z,y)for x,y,z in verts);item['faces'].extend(tuple(start+i for i in f)for f in faces)
def box(name,x,y,z,w,h,d,mat):
 v=[(x+a*w/2,y+b*h/2,z+c*d/2)for a,b,c in [(-1,-1,-1),(-1,-1,1),(-1,1,-1),(-1,1,1),(1,-1,-1),(1,-1,1),(1,1,-1),(1,1,1)]]
 return mesh(name,v,[tuple(reversed(f))for f in [(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5),(0,2,3,1),(4,5,7,6)]],mat)
def rod(name,a,b,r,mat,n=8):
 from mathutils import Vector
 aa=Vector((a[0],-a[2],a[1]));bb=Vector((b[0],-b[2],b[1]));axis=(bb-aa).normalized();u=axis.cross(Vector((0,0,1)))
 if u.length<.01:u=axis.cross(Vector((0,1,0)))
 u.normalize();v=axis.cross(u);verts=[]
 for p in [aa,bb]:
  for i in range(n):q=p+r*(u*math.cos(i*math.tau/n)+v*math.sin(i*math.tau/n));verts.append((q.x,q.z,-q.y))
 return mesh(name,verts,[(i,(i+1)%n,(i+1)%n+n,i+n)for i in range(n)]+[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))],mat)
def ground(z):return .17+(z+280)*.095 if place=='namsan'else .08 if place.startswith('sg_')else .0
def patch(name,x,z,rx,rz,mat,height=.016):
 verts=[(x,ground(z)+height,z)];n=16
 for i in range(n):
  a=i*math.tau/n;r=rng.uniform(.86,1.08);xx=x+math.cos(a)*rx*r;zz=z+math.sin(a)*rz*r;verts.append((xx,ground(zz)+height,zz))
 return mesh(name,verts,[(0,(i+1)%n+1,i+1)for i in range(n)],mat)
def leaves(x,z,size=1,y=None,mat=None):
 yy=ground(z)+.03 if y is None else y
 for k in range(9):
  a=rng.random()*math.tau;l=size*rng.uniform(.45,1.05);h=size*rng.uniform(.4,.8);w=l*.20;dx,dz=math.cos(a),math.sin(a)
  pts=[]
  for j in range(7):
   t=j/6;cx=x+dx*l*t;cz=z+dz*l*t;cy=yy+math.sin(t*math.pi*.82)*h;half=math.sin(t*math.pi)**.75*w
   pts.extend([(cx-dz*half,cy-half*.18,cz+dx*half),(cx,cy+.025*math.sin(t*math.pi),cz),(cx+dz*half,cy-half*.18,cz-dx*half)])
  faces=[]
  for j in range(6):
   a0=j*3;faces.extend([(a0,a0+3,a0+4,a0+1),(a0+1,a0+4,a0+5,a0+2)])
  mesh('understory leaf',pts,faces,mat or greens[k%len(greens)])
def fern(x,z,size=1):
 for k in range(7):
  a=k*math.tau/7+rng.random()*.2
  for j in range(1,8):
   t=j/8;cx=x+math.cos(a)*size*t;cz=z+math.sin(a)*size*t;cy=ground(z)+.05+math.sin(t*math.pi)*size*.6
   for side in [-1,1]:
    w=size*(1-t)*.23;pts=[(cx,cy,cz),(cx-math.sin(a)*w*side,cy+.018,cz+math.cos(a)*w*side),(cx+math.cos(a)*.13,cy-.015,cz+math.sin(a)*.13)]
    mesh('fern leaflet',pts,[(0,1,2)],greens[(k+j)%3])
def rock(x,z,size=.6):
 n=7;yy=ground(z);verts=[]
 for y,r in [(yy+.005,1),(yy+size*.45,.74),(yy+size*.7,.36)]:
  for i in range(n):a=i*math.tau/n;rr=size*r*rng.uniform(.8,1.2);verts.append((x+math.cos(a)*rr,y,z+math.sin(a)*rr*.72))
 mesh('natural stone',verts,[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i)for j in range(2)for i in range(n)]+[tuple(range(14,21))],stone)
def bench(x,z):
 y=ground(z)
 for dx in [-.72,.72]:
  for dz in [-.20,.20]:rod('bench cast leg',(x+dx,y,z+dz),(x+dx,y+.45,z+dz),.035,iron)
  rod('bench back support',(x+dx,y+.4,z+.22),(x+dx,y+1.02,z+.30),.032,iron)
  rod('bench arm',(x+dx,y+.67,z-.24),(x+dx,y+.67,z+.25),.035,iron)
  rod('bench arm post',(x+dx,y+.45,z-.24),(x+dx,y+.67,z-.24),.028,iron)
 for k in range(5):box('bench seat slat',x,y+.45,z-.22+k*.11,1.9,.06,.095,wood)
 for k in range(4):box('bench back slat',x,y+.65+k*.105,z+.27,1.9,.082,.055,wood)
def cloth(name,x,y,z,side,depth,mat):
 pts=[]
 for i in range(13):
  zz=z-depth/2+i*depth/12;xx=x+math.sin(i*math.pi)*.01+.05*math.cos(i*2.7)
  pts.extend([(xx,y,zz),(xx+side*.05,y-1.65+rng.uniform(-.04,.04),zz)])
 mesh(name,pts,[(i*2,i*2+1,i*2+3,i*2+2)for i in range(12)],mat)
def export():
 groups=batches
 for (name,sector),item in batches.items():
  data=bpy.data.meshes.new(name);data.from_pydata(item['verts'],[],item['faces']);data.update();o=bpy.data.objects.new(f'{name} sector {sector}',data);bpy.context.collection.objects.link(o);o.data.materials.append(item['mat'])
  uv=data.uv_layers.new(name='UVMap')
  for p in data.polygons:
   axis=max(range(3),key=lambda i:abs(p.normal[i]));axes=[i for i in range(3)if i!=axis]
   for li in p.loop_indices:
    point=data.vertices[data.loops[li].vertex_index].co;uv.data[li].uv=(point[axes[0]]/2,point[axes[1]]/2)
 for o in bpy.context.scene.objects:
  if o.type=='MESH':
   bpy.context.view_layer.objects.active=o;mod=o.modifiers.new('Triangles','TRIANGULATE');bpy.ops.object.modifier_apply(modifier=mod.name)
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(place+'.blend')))
 bpy.ops.export_scene.gltf(filepath=str(OUT/(place+'.glb')),export_format='GLB',export_yup=True,export_tangents=True,export_animations=False,export_cameras=False,export_lights=False)
 return {'place':place,'file':str(OUT/(place+'.glb')),'meshes':len(groups),'triangles':sum(len(o.data.polygons)for o in bpy.context.scene.objects if o.type=='MESH'),'bytes':(OUT/(place+'.glb')).stat().st_size}
rows=[]
for place in sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else PLACES:
 bpy.ops.wm.read_factory_settings(use_empty=True);batches={};rng=random.Random(20261002+sum(map(ord,place)))
 stone=material('warm stone',(.53,.49,.40),'egypt-v3/limestone-base.png'if place.startswith('eg')else'seoul-granite.png')
 wood=material('timber',(.30,.21,.12),'singapore-wood.png');iron=material('dark metal',(.055,.075,.073),rough=.48,metal=.5)
 soil=material('earth',(.18,.15,.09),'higgsfield/seoul-turf-basecolor-v1.png'if place=='namsan'else'egypt-v3/soil-base.png');pale=material('limewash',(.77,.72,.60));dark=material('deep recess',(.055,.064,.058));glass=material('window glass',(.13,.22,.22),rough=.30)
 greens=[material('leaf '+str(i),c)for i,c in enumerate([(.11,.23,.075),(.17,.29,.09),(.26,.35,.12),(.31,.16,.095)])]
 fabrics=[material('woven fabric '+str(i),c)for i,c in enumerate([(.39,.16,.12),(.13,.28,.25),(.62,.47,.24),(.23,.24,.35)])]
 if place=='namsan':
  # Continuous planted verges define a readable 4.8m promenade. Small separate
  # circular patches previously made the path look like disconnected paving.
  def path_center(z):
   knots=[(112,16),(146,16),(162,12),(184,4),(214,0)]
   for (za,xa),(zb,xb)in zip(knots,knots[1:]):
    if za<=z<=zb:return xa+(xb-xa)*(z-za)/(zb-za)
   return 0 if z>214 else 16
  for za in range(112,218,2):
   zb=za+2
   for side in [-1,1]:
    ea=path_center(za)+side*2.4;eb=path_center(zb)+side*2.4;outer=side*37
    pts=[(ea,ground(za)+.018,za),(eb,ground(zb)+.018,zb),(outer,ground(zb)+.018,zb),(outer,ground(za)+.018,za)]
    face=(0,1,2,3)if side>0 else(3,2,1,0);mesh('continuous autumn lawn',pts,[face],soil)
    if za%6==0:
     for z in [za,za+1,za+2,za+3,za+4,za+5]:
      x=path_center(z)+side*2.46;box('trail granite kerb',x,ground(z)+.055,z,.17,.10,.96,stone)
  for z in range(116,210,7):
   c=path_center(z)
   for side in [-1,1]:
    if side==1 and 148<z<162:continue
    rock(c+side*(4.2+rng.random()*1.4),z,.4+rng.random()*.3)
  # A short spur connects the main walk to the rest terrace.
  mesh('rest terrace approach',[(14.5,ground(154)+.04,154),(23.5,ground(154)+.04,154),(23.5,ground(156)+.04,156),(14.5,ground(156)+.04,156)],[(3,2,1,0)],stone)
  for x,z in [(18,159),(21,159),(24,158),(25,155),(25,151)]:
   pass
   # Bench backdrop uses the same detailed shared shrub species.
  for x in [19,20,21,22,23]:
   for z in [154,155,156,157]:box('rest terrace paving',x,ground(z)+.012,z,.97,.024,.97,stone)
  bench(21,156)
  for x,z in [(18.3,157.8),(24,157.5),(25,152)]:rock(x,z,.65)
  for i in range(450):
   z=rng.uniform(114,213);c=16 if z<156 else 16*(210-z)/54;x=c+rng.choice([-1,1])*rng.uniform(3.3,6.2);r=rng.uniform(.06,.13);y=ground(z)+.034
   mesh('autumn fallen leaf',[(x-r,y,z),(x,y+.025,z-r),(x+r,y,z),(x,y,z+r)],[(0,1,2),(0,2,3)],fabrics[2]if i%2 else fabrics[0])
 elif place=='sg_marina':
  for x in [-36,-16,5,33]:
   box('waterfront planted bed',x,.32,6.1,8,.48,1.4,stone);box('planted bed earth',x,.565,6.1,7.7,.02,1.1,soil)
   for j in range(13):leaves(x-3.5+j*.56,6.1,.7+(j%3)*.13,y=.58)
   for j in range(5):box('integrated sitting edge',x,.59,6.65+j*.10,3,.045,.09,wood)
  # Landward slatted shade pockets, with entrance positions kept unobstructed.
  for x in [-24,39]:
   for dx in [-3,3]:
    for z in [32,35]:rod('pergola post',(x+dx,.08,z),(x+dx,3.15,z),.065,iron)
   for k in range(18):box('shade roof louver',x-3+k*.36,3.17,33.5,.16,.14,3.4,wood)
  for x,z in [(-44,34),(0,34),(27,34)]:
   patch('landward garden',x,z,5,2,soil)
   for j in range(14):leaves(x+rng.uniform(-4,4),z+rng.uniform(-1.5,1.5),.7+rng.random()*.8)
  # Existing Marina Sands silhouette: add vertical fins on its recorded facade,
  # never invent tower lots in open water.
  for x in [170,212,254]:
   for dx in [-10,-5,0,5,10]:box('Sands vertical facade fin',x+dx,92,-318.7,.22,178,.45,pale)
  for x in range(148,278,4):box('skypark parapet rhythm',x,191,-318.5,.12,1.2,.20,iron)
 elif place=='sg_kampong':
  for side in [-1,1]:
   for i,z in enumerate(range(-44,56,11)):
    if side<0 and -4<z<26:continue
    x=side*9.45
    for dz in [-3.2,3.2]:box('shop reveal jamb',x,1.55,z+dz,.26,3.1,.18,wood)
    box('shop reveal lintel',x,3.1,z,.30,.22,6.6,wood)
    box('shop shadowed interior',side*9.66,1.50,z,.025,2.8,6.2,dark)
    for y in [.62,1.35,2.08]:
     box('shop display shelf',side*9.30,y,z,.60,.075,5.5,wood)
     if i%3==0:
      for j in range(9):box('household goods display',side*9.22,y+.18,z-2.3+j*.58,.25,.28,.33,pale if j%2 else fabrics[i%4])
    if i%3==1:
     for j in range(5):cloth('textile hanging',side*9.1,2.5,z-2+j,side,.72,fabrics[(i+j)%4])
    if i%3==2:
     for dz in [-2,2]:
      box('cafe shelf countertop',side*8.7,.8,z+dz,.85,.08,1.45,wood)
      for j in range(3):rod('cup display',(side*8.65,.85,z+dz+(j-1)*.35),(side*8.65,1.02,z+dz+(j-1)*.35),.07,pale,12)
    for dz in [-3.5,3.5]:
     box('frontage planter',side*8.6,.28,z+dz,.65,.5,.65,stone);leaves(side*8.6,z+dz,.6,y=.54)
    for dz in [-3,0,3]:
     box('window sill relief',side*9.52,4.55,z+dz,.4,.14,1.8,pale)
     for zz in [-.88,.88]:box('window jamb relief',side*9.55,5.6,z+dz+zz,.22,2.1,.12,pale)
 elif place=='sg_rainforest':
  for z in range(-75,76,4):
   for side in [-1,1]:
    x=side*(5.7+rng.random()*3.5);patch('forest leaf floor',x,z,4.5,3.7,soil)
    for j in range(4):fern(x+rng.uniform(-2,2),z+rng.uniform(-1.6,1.6),.6+rng.random()*.9)
    for j in range(3):leaves(x+rng.uniform(-3,3),z+rng.uniform(-2,2),.65+rng.random()*1.2)
    if z%12==1:rod('fallen forest branch',(x,ground(z)+.2,z),(x+side*3,ground(z)+.25,z+1),.15,wood)
  for i in range(700):
   x=rng.choice([-1,1])*rng.uniform(4.6,15);z=rng.uniform(-76,76);r=rng.uniform(.04,.18);y=ground(z)+.03
   mesh('forest leaf litter',[(x-r,y,z),(x,y+.05,z-r),(x+r,y,z),(x,y,z+r)],[(0,1,2),(0,2,3)],wood)
 elif place=='eg_siwa':
  for x,z,w,d in [(-29,36,15,20),(13,34,15,18),(-29,-35,14,18),(36,-60,10,21),(14,-90,15,18)]:
   patch('cultivated soil plot',x,z,w/2,d/2,soil)
   for side in [-1,1]:
    box('low earth plot boundary',x+side*w/2,.13,z,.35,.26,d,soil)
   for j in range(26):leaves(x+rng.uniform(-w*.43,w*.43),z+rng.uniform(-d*.43,d*.43),.32+rng.random()*.4)
  for side in [-1,1]:
   for z in [103,66,4,-53,-98]:
    x=side*43
    for k in range(12):rod('palm rib garden fence',(x,0,z+k*.45),(x,.85+rng.random()*.2,z+k*.45),.025,wood)
    for y in [.25,.65]:rod('garden fence rail',(x,y,z),(x,y,z+5),.04,wood)
  for x,z in [(-27,61),(33,99),(-31,-75),(37,-89)]:
   box('house shaded doorway',x,1.1,z+4.05,1.2,2.2,.04,dark)
   for k in range(8):box('palm roof shade slat',x-2+k*.58,2.8,z+5,.18,.12,3.4,wood)
   for dx in [-2,2]:rod('porch post',(x+dx,0,z+6),(x+dx,2.8,z+6),.06,wood)
  for z in range(-48,42,2):
   for x in [-16.1,-13.9]:patch('moist irrigation edge',x,z,.23,1.0,soil,.022)
 elif place=='eg_cairo':
  meta=json.loads((ROOT/'public/assets/egypt/cairo.json').read_text())
  for i,f in enumerate(meta['frontages']):
   side=f['side'];x=f['x']-side*.18;z=f['z'];h=f['height'];tone=fabrics[i%4]
   for yy in [.20,3.15]:box('shop framed band',x,yy,z,.30,.22,6.0,stone)
   for dz in [-3,3]:box('deep shop timber jamb',x,1.6,z+dz,.35,3.2,.18,wood)
   if not(side<0 and -35<z<60):
    box('shop interior shade',x+side*.08,1.5,z,.03,2.75,5.6,dark)
    for level in [.45,1.2,1.95]:
     box('inset shop shelf',x-side*.15,level,z,.6,.075,4.8,wood)
     if i%3==0:
      for j in range(7):rod('kitchen ceramic display',(x-side*.2,level+.05,z-2+j*.65),(x-side*.2,level+.29,z-2+j*.65),.12,pale,12)
    if i%3==1:
     for j in range(6):cloth('layered cloth merchandise',x-side*.40,2.6,z-2.25+j*.9,side,.72,fabrics[(i+j)%4])
   # Continuous human-scale lintels and projecting shaded windows replace flat rhythm.
   for yy in [4.0,7.1,10.2]:
    if yy+2>h:continue
    for dz in [-4.4,0,4.4]:
     if (i+int(yy)+int(dz))%3==0:continue
     box('window shaded recess',x-side*.05,yy+.85,z+dz,.08,1.6,1.45,dark)
     for delta in [-.79,.79]:box('window timber frame',x-side*.15,yy+.85,z+dz+delta,.19,1.85,.12,wood)
     box('window stone hood',x-side*.35,yy+1.85,z+dz,.7,.16,1.95,stone)
     box('window sill',x-side*.28,yy-.08,z+dz,.56,.18,1.85,stone)
     if i%3==0:
      for j in range(9):box('mashrabiya fine upright',x-side*.48,yy+.85,z+dz-.68+j*.17,.065,1.60,.055,wood)
      for j in range(7):box('mashrabiya fine crossbar',x-side*.49,yy+.12+j*.24,z+dz,.07,.05,1.45,wood)
     else:cloth('window curtain',x-side*.07,yy+1.65,z+dz,side,1.3,tone)
   if i%3==0:
    for j in range(11):box('projecting timber shade',x-side*.65,3.35,z-3+j*.60,1.4,.12,.12,wood)
   # Roof silhouettes and interrupted cornices, entirely behind original front.
   box('roof stair volume',x+side*3.8,h+1,z-3,3,2,3,pale)
   if i%2:box('terracotta upper panel',x-side*.04,h-1,z+4,.08,1.0,3,tone)
  # A small off-route shaded dining bay, adjacent to the existing meal experience.
  for z in [-21,-12,2,16]:
   box('dining bay wall panel',-13.15,1.2,z,.08,2.4,3,fabrics[1])
   for yy in [.9,1.55]:box('dining bay shelf',-12.8,yy,z,.55,.08,2.6,wood)
  for z in [100,64,-52,-88]:
   for side in [-1,1]:
    box('stone gutter edge',side*6.9,.025,z,.15,.05,10,stone)
  for side in [-1,1]:
   for z in [-144,148]:
    box('lane termination side wall',side*9,2.3,z,4,4.6,3,pale)
 elif place=='eg_giza':
  # Low eroded bedding outside mission/ride corridors. Preserve the open plateau.
  for x,z in [(-185,-125),(-210,-86),(-175,-92),(-95,-120),(98,34),(115,58),(80,-85)]:
   patch('limestone bedding',x,z,9,4,stone)
   for j in range(9):rock(x+rng.uniform(-8,8),z+rng.uniform(-3,3),.35+rng.random()*.7)
  for x,z in [(17,65),(24,65),(17,72),(24,72)]:
   box('shade floor joint',x,.018,z,.10,.036,1.5,stone)
 rows.append(export());print('POLISH_DONE',rows[-1],flush=True)
report=ROOT/'reports/WORLD_POLISH_GEOMETRY.json'
previous=json.loads(report.read_text())if report.exists()else []
merged={r['place']:r for r in previous};merged.update({r['place']:r for r in rows})
report.write_text(json.dumps(list(merged.values()),indent=2)+'\n')
