"""Compact walkable park, continuous forest slopes and shared background trees.
Run after render_namsan_backdrop.py. Existing close tree meshes are untouched.
"""
import bpy, math, json, random, importlib.util
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/namsan-backdrop-v1';SRC=ROOT/'assets-src/blender/namsan-backdrop-v1';OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('places',Path(__file__).with_name('build_life_places.py'));p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
R=random.Random(1001)
def base(z):return .17+max(0,min(60,(z+280)*.095))
def outside(x,z):return math.hypot(max(0,abs(x)-38),max(0,112-z,z-220))
def height(x,z):
 d=outside(x,z);t=max(0,min(1,(d-35)/110));t=t*t*(3-2*t)
 side=18*math.exp(-((abs(x)-140)/80)**2);north=25*math.exp(-((z-335)/100)**2)
 # The downhill centre stays open toward the existing city silhouette.
 valley=(.25+.75*min(1,abs(x)/90)) if z<95 else 1
 noise=3*math.sin(x*.035+z*.023)+2*math.cos(z*.041-x*.026)
 return base(z)+t*(valley*(side+north)+noise)+min(1,d/20)*.5*math.sin(x*.075)*math.cos(z*.04)

bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/namsan-autumn-v1/namsan.blend'))
instances=[o for o in bpy.context.scene.objects if o.instance_type=='COLLECTION']
for o in list(bpy.context.scene.objects):
 if o.name.startswith(('GEN_10_NamsanGround','GEN_10_ShadeTrail','GEN_10_TowerPlaza')) or o.type in ('CAMERA','LIGHT','FONT'):bpy.data.objects.remove(o,do_unlink=True)
 # Discard the unused old forest-route props but retain park furniture.
 elif o.type=='MESH' and ('40_bench' in o.name or '40_lamps' in o.name or 'Shelter' in o.name):
  verts=[tuple(v.co) for v in o.data.vertices];faces=[tuple(f.vertices) for f in o.data.polygons if 108<=-(o.matrix_world@f.center).y<=230]
  if not faces:bpy.data.objects.remove(o,do_unlink=True)
  else:
   m=bpy.data.meshes.new(o.name+' compact');m.from_pydata(verts,[],faces);m.update()
   for mat in o.data.materials:m.materials.append(mat)
   o.data=m;p.uv(o,.65)
p.M={m.name:m for m in bpy.data.materials}
def mat(name,c):return p.material(name,c,.95)
mat('Forest floor',(.20,.235,.105));mat('Boundary stone',(.38,.36,.30));mat('Low planting',(.29,.33,.095));mat('Backdrop earth',(.24,.29,.15))
def grid(name,x0,x1,z0,z1,step,material):
 xs=[x0+i*(x1-x0)/math.ceil((x1-x0)/step) for i in range(math.ceil((x1-x0)/step)+1)];zs=[z0+i*(z1-z0)/math.ceil((z1-z0)/step) for i in range(math.ceil((z1-z0)/step)+1)];vs=[(x,-z,height(x,z)-.015) for z in zs for x in xs];nx=len(xs)
 fs=[(j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i) for j in range(len(zs)-1) for i in range(nx-1)]
 o=p.mesh(name,vs,fs,material,True);p.uv(o,.45);return o
grid('NamsanGround compact',-47,47,104,237,3,'Forest floor')
# Eight-sided plaza, with room for the pavilion and current quest positions.
ring=[(-34,148),(24,148),(32,164),(32,205),(18,219),(-22,219),(-36,201),(-36,170)]
def inside(x,z):
 hit=False
 for a,b in zip(ring,ring[1:]+ring[:1]):
  if (a[1]>z)!=(b[1]>z) and x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]:hit=not hit
 return hit
vs=[];fs=[]
for z in range(146,220,2):
 for x in range(-38,34,2):
  if not inside(x+1,z+1):continue
  at=len(vs)
  for dx,dz in [(0,0),(1.987,0),(1.987,1.987),(0,1.987)]:vs.append((x+dx,-z-dz,base(z+dz)-.005))
  fs.append((at,at+1,at+2,at+3))
o=p.mesh('Compact summit paving',vs,fs,'SummitStone');p.uv(o,.65)
# A small apron to the tower base replaces the unused broad empty platform.
vs=[(x,-z,base(z)-.005) for x,z in [(-3,215),(3,215),(6,249),(-6,249)]];p.mesh('Tower access apron',vs,[(0,1,2,3)],'SummitStone')
near_colliders=[]
for side in [-1,1]:
 for z in [150,164,179,194,210]:
  x=side*37.2;h=height(x,z);o=p.sphere('Boundary natural stone',(x,-z,h+.25),(R.uniform(.48,.72),R.uniform(.42,.65),R.uniform(.28,.43)),'Boundary stone');near_colliders.append({'x':x,'z':z,'width':.9,'depth':.9})
# Low, leaf-shaped planting follows the playable perimeter instead of a fence.
vs=[];fs=[]
for side in [-1,1]:
 for j in range(100):
  z=R.uniform(146,222);x=side*R.uniform(35.8,43.5);h=height(x,z)
  for k in range(7):
   a=k*2.399;size=R.uniform(.18,.34);at=len(vs);tip=(x+math.cos(a)*size,-z+math.sin(a)*size,h+R.uniform(.24,.55))
   vs.extend([(x-.05,-z,h+.12),(x+.05,-z,h+.12),tip,(tip[0]-.07,tip[1],tip[2]-.05)]);fs.extend([(at,at+1,at+2),(at,at+2,at+3)])
p.mesh('Boundary low planting',vs,fs,'Low planting',True)

meta=json.loads((ROOT/'public/assets/life/namsan.json').read_text());old_size=(ROOT/'public/assets/life/namsan-autumn-v1/namsan.glb').stat().st_size
meta['glb']='/assets/life/namsan-backdrop-v1/namsan.glb';meta['walkBounds']={'minX':-38,'maxX':38,'minZ':112,'maxZ':220}
meta['surfaceLevels']=[{'id':'pavilion-floor','minX':-35.6,'maxX':-22.4,'minZ':175.4,'maxZ':188.6,'height':44.495}];meta['sceneryRevision']='namsan-backdrop-v1';meta['source']['background']='Authored compressed park and forest ridge, not measured terrain. Existing downhill city direction preserved.'
meta['colliders']=[c for c in meta['colliders'] if not ((abs(c['x'])>38 and 112<=c['z']<=220) or (abs(abs(c['x'])-37.2)<.01 and abs(c['width']-.9)<.01 and c['z'] in [150,164,179,194,210]))]+near_colliders
meta['backdrop']={'glb':'/assets/life/namsan-backdrop-v1/landscape.glb','forest':'/assets/life/namsan-backdrop-v1/forest.json','leavesAtlas':'/assets/life/namsan-backdrop-v1/forest-leaves.webp','woodAtlas':'/assets/life/namsan-backdrop-v1/forest-wood.webp','groundTexture':'/assets/cityhall/seoul-turf-basecolor.jpg'}
meta['sceneryAssets']={'fan-leaf-tree':'/assets/scenery-kit-v1/namsan-golden-ginkgo.glb','multi-stem-tree':'/assets/scenery-kit-v1/namsan-copper-maple.glb'}
meta['sceneryLods']={'fan-leaf-tree':'/assets/scenery-kit-v1/namsan-golden-ginkgo-lod.glb','multi-stem-tree':'/assets/scenery-kit-v1/namsan-copper-maple-lod.glb'}
near=json.loads((ROOT/'src/life/namsanTrees.generated.json').read_text())
for tree in near:tree['y']=round(height(tree['x'],tree['z']),4)
(ROOT/'src/life/namsanTrees.generated.json').write_text(json.dumps(near,indent=2)+'\n')
mid=[]
for side in [-1,1]:
 for z in [98,122,148,174,201,229,255,275]:mid.append({'asset':'fan-leaf-tree' if (z+side)%3 else 'multi-stem-tree','x':side*R.uniform(51,66),'z':z,'y':0,'scale':R.uniform(1.65,2.15),'yaw':R.random()*math.tau,'radius':350,'distantOnly':True,'castShadow':False})
for x,z in [(-29,251),(-10,258),(12,254),(33,246),(-25,92),(-6,82),(15,87),(33,94),(-78,150),(78,170),(-80,214),(78,238)]:mid.append({'asset':'fan-leaf-tree' if x>0 else 'multi-stem-tree','x':x,'z':z,'y':0,'scale':R.uniform(1.7,2.15),'yaw':R.random()*math.tau,'radius':350,'distantOnly':True,'castShadow':False})
for tree in mid:tree['y']=round(height(tree['x'],tree['z']),4)
(ROOT/'src/life/namsanMidTrees.generated.json').write_text(json.dumps(mid,indent=2)+'\n')
p.OUT=OUT;p.SRC=SRC
for instance in instances:instance.location.z=height(instance.location.x,-instance.location.y)
p.export('namsan',meta,lambda:[bpy.data.objects.remove(o,do_unlink=True) for o in instances])
(ROOT/'public/assets/life/namsan.json').write_text(json.dumps(meta,indent=2)+'\n')

# Separate background assets receive no walking collision or realtime shadows.
bpy.ops.wm.read_factory_settings(use_empty=True);p.M={};mat('Backdrop earth',(.24,.29,.15));mat('Backdrop forest floor',(.16,.22,.095))
for x0,x1,z0,z1 in [(-230,-47,-280,400),(47,230,-280,400),(-47,47,-280,104),(-47,47,237,400)]:grid('Backdrop forest slopes',x0,x1,z0,z1,8,'Backdrop earth')
forest=[]
for z in range(-205,391,15):
 for x in range(-208,209,15):
  xx=x+R.uniform(-6,6);zz=z+R.uniform(-6,6)
  if outside(xx,zz)<32:continue
  if zz<35 and abs(xx)<25:continue
  scale=R.uniform(1.45,min(2.6,1.4+outside(xx,zz)*.008));forest.append([round(xx,3),round(height(xx,zz),3),round(zz,3),round(scale,3),round(R.random()*math.tau,3),R.randrange(2)])
(OUT/'forest.json').write_text(json.dumps({'trees':forest,'frameWidth':7.2,'bottom':-.5,'views':8},separators=(',',':'))+'\n')
p.export('landscape',{'id':'namsan-background','source':'authored forest slopes'})
files=[OUT/'namsan.glb',OUT/'landscape.glb',OUT/'forest.json',OUT/'forest-leaves.webp',OUT/'forest-wood.webp']
report={'closeTrees':len(near),'midTrees':len(mid),'farTrees':len(forest),'oldMainBytes':old_size,'files':{v.name:v.stat().st_size for v in files},'addedBytes':sum(v.stat().st_size for v in files)-old_size,'walkBounds':meta['walkBounds'],'paidGeneration':False}
(ROOT/'reports/NAMSAN_BACKDROP_V1.json').write_text(json.dumps(report,indent=2)+'\n');assert report['addedBytes']<=5_000_000,report
print('BACKGROUND_READY',json.dumps(report),flush=True)
