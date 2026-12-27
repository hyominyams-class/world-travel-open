"""Detailed, editable interior upgrades. Preserve gameplay book IDs and metre coordinates."""
import bpy, json, math, random, sys, importlib.util, hashlib
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('parts',Path(__file__).with_name('build_life_places.py'))
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
OUT=ROOT/'assets-src/blender/interior-upgrade-v1';OUT.mkdir(parents=True,exist_ok=True)
R=random.Random(91526)

def remove(prefixes):
 for o in list(bpy.context.scene.objects):
  if o.name.startswith(tuple(prefixes)):bpy.data.objects.remove(o,do_unlink=True)

def library():
 p.init();meta=p.library()
 remove(['Shelf backing','Shelf upright','Shelf ledge','Shelf volume','Low shelf','Display_book','Reading bench','Reading cushion','Ceiling light'])
 p.material('Library oak dark',(.25,.15,.075),.6)
 p.material('Library linen',(.49,.55,.43),.95)
 p.material('Library pin',(.35,.30,.20),.4,.7)
 p.material('Page edges',(.72,.67,.55),.98)
 colors=[(.12,.23,.26),(.31,.39,.32),(.48,.29,.18),(.18,.25,.37),(.45,.36,.28),(.55,.47,.33),(.32,.20,.23),(.62,.59,.49),(.21,.31,.30),(.42,.43,.36),(.27,.24,.21),(.54,.39,.32)]
 for i,c in enumerate(colors):p.material('Cloth binding %02d'%i,c,.83)
 batches={};count=0
 def cube(center,size,mat,angle=0,pivot=None):
  vs,fs=batches.setdefault(mat,([],[]));k=len(vs);cx,cy,cz=center
  for x,y,z in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
   xx=cx+x*size[0]/2;yy=cy+y*size[1]/2;zz=cz+z*size[2]/2
   if angle and pivot:
    dx=xx-pivot[0];dz=zz-pivot[2];xx=pivot[0]+dx*math.cos(angle)+dz*math.sin(angle);zz=pivot[2]-dx*math.sin(angle)+dz*math.cos(angle)
   vs.append((xx,yy,zz))
  fs.extend(tuple(k+i for i in f) for f in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
 def volume(x,y,z,w,h,d,tilt=0):
  nonlocal count
  count+=1;mat='Cloth binding %02d'%R.randrange(len(colors));pivot=(x,y,z)
  def b(c,s,m):cube(c,s,m,tilt,pivot)
  b((x,y,z+h/2),(w-.006,d-.012,h-.013),'paper')
  for side in [-1,1]:b((x+side*(w/2-.0017),y,z+h/2),(.0034,d+.007,h),mat)
  b((x,y-d/2-.003,z+h/2),(w,.009,h),mat)
  for zz in [.025,h-.023]:b((x,y-d/2-.008,z+zz),(w*.78,.0018,.004),'Library pin')
  if count%3==0:b((x,y-d/2-.009,z+h*.63),(w*.66,.002,h*.16),'paper')
  for zz in [h*.2,h*.45,h*.7]:b((x,y+d/2-.005,z+zz),(w-.008,.0015,.0008),'Page edges')
  # Small separate headband at the top of the spine, without baked lettering.
  b((x,y-d/2+.006,z+h-.005),(w-.008,.016,.003),'Page edges')
 # Full-width five-bay cabinetry. Deep carcass, plinth, face edges, shelf pins.
 width=5.7;left=-width/2;bay=width/5
 p.box('Library continuous plinth',(0,2.64,.10),(5.85,.58,.20),'Library oak dark',.006)
 p.box('Library inset back',(0,2.87,1.23),(5.77,.045,2.20),'Library oak dark',.003)
 for i in range(6):
  x=left+i*bay;p.box('Library cabinet stile',(x,2.61,1.24),(.055,.51,2.30),'oak',.008)
 for j,z in enumerate([.22,.62,1.02,1.42,1.82,2.24]):
  p.box('Library shelf board',(0,2.61,z),(5.75,.52,.033),'oak',.006)
  p.box('Library shelf front lipping',(0,2.344,z-.008),(5.78,.024,.043),'oak',.004)
  if j==5:continue
  for bayidx in range(5):
   # Face-out selection remains in the original accessible central area.
   if j in [1,2] and bayidx in [1,2,3]:continue
   x=left+bayidx*bay+.07;end=left+(bayidx+1)*bay-.07
   while x<end-.075:
    w=R.uniform(.029,.066);h=R.uniform(.24,.355);d=R.uniform(.185,.24)
    tilt=R.uniform(-.055,.055) if R.random()<.10 else 0
    volume(x+w/2,2.49+R.uniform(-.015,.018),z+.018,w,h,d,tilt);x+=w+R.uniform(.002,.008)
   for xx in [left+bayidx*bay+.034,left+(bayidx+1)*bay-.034]:
    for yy in [2.44,2.76]:p.cyl('Shelf support pin',(xx,yy,z-.019),.005,.014,'Library pin',8)
 p.box('Library cornice',(0,2.61,2.43),(5.95,.65,.08),'oak',.012)
 # Preserve all eight interactive IDs and their forward-facing cover geometry.
 for i in range(8):
  x=-.91+(i%4)*.60;z=.643+(i//4)*.4
  p.book('Display_book'+str(i),x,2.23,z,i)
  p.box('Face-out cradle',(x,2.31,z-.007),(.24,.22,.018),'oak',.005)
 # Short side shelf: additional readable depth without blocking the main aisle.
 for o in [p.box('Side bookcase back',(3.20,-1.15,1.13),(.065,1.6,2.02),'Library oak dark',.005)]:pass
 for y in [-1.96,-.34]:p.box('Side bookcase stile',(3.03,y,1.13),(.43,.055,2.16),'oak',.007)
 for z in [.18,.58,.98,1.38,1.78,2.20]:p.box('Side bookcase ledge',(3.03,-1.15,z),(.45,1.67,.035),'oak',.005)
 # Side-facing book rows are generated in a separate batch and rotated around the bookcase.
 before_counts={k:len(v[0]) for k,v in batches.items()}
 for z in [.20,.60,1.0,1.40,1.80]:
  x=-.72
  while x<.70:
   w=R.uniform(.032,.066);volume(x,0,z,w,R.uniform(.25,.34),.20);x+=w+.006
 for k,(vs,_) in batches.items():
  for i in range(before_counts.get(k,0),len(vs)):
   x,y,z=vs[i];vs[i]=(3.0+y,-1.15-x,z)
 for mat,(vs,fs) in batches.items():
  o=p.mesh('Library bound volumes '+mat,vs,fs,mat);p.uv(o)
 # Window alcove: individual oak boards, upholstery seams and a clear reading perch.
 p.box('Window bench base',(-2.80,.05,.22),(.82,3.50,.40),'oak',.025)
 for y in [-1.08,.02,1.12]:
  p.box('Window bench cushion',(-2.77,y,.455),(.78,1.06,.105),'Library linen',.035)
  p.box('Window bench cushion seam',(-2.375,y,.453),(.008,1.0,.010),'linen',.003)
 p.box('Window deep sill',(-3.19,0,.74),(.46,4.45,.075),'stone',.013)
 for y in [-2.0,0,2.0]:
  p.box('Window inner reveal',(-3.28,y,1.73),(.30,.10,2.0),'stone',.012)
 for y in [-.92,1.18]:
  p.box('Reading table',(-1.94,y,.745),(.64,.58,.055),'oak',.015)
  for x in [-2.18,-1.70]:
   for yy in [y-.20,y+.20]:p.box('Reading table leg',(x,yy,.365),(.036,.036,.72),'oak',.006)
 # Acoustic ceiling grid and well-defined fixtures.
 for x in [-2,-.65,.70,2.05]:
  for y in [-1.8,-.55,.7,1.95]:p.box('Acoustic ceiling panel',(x,y,2.956),(1.27,1.17,.025),'wall',.003)
 for y in [-1.55,.25,1.85]:
  p.box('Reading pendant rail',(0,y,2.79),(2.2,.105,.09),'Library oak dark',.008)
  p.box('Reading pendant diffuser',(0,y,2.739),(2.08,.076,.012),'lamp',.002)
  for x in [-.85,.85]:p.cyl('Pendant cable',(x,y,2.9),.003,.20,'dark',8)
 meta['colliders']=[{'x':0,'z':-2.62,'width':5.86,'depth':.57},{'x':3.02,'z':1.15,'width':.50,'depth':1.72},{'x':-2.77,'z':-.05,'width':.90,'depth':3.6},{'x':1.86,'z':-.6,'width':1.75,'depth':.94}]+[{'x':-1.94,'z':-y,'width':.70,'depth':.64} for y in [-.92,1.18]]
 meta['lights']=[{'position':[0,2.77,z],'intensity':5,'color':[1,.91,.79]} for z in [1.55,-.25,-1.85]]
 meta['interiorRevision']='library-detailed-v1';meta['detailStats']={'shelvedVolumes':count,'selectableBooks':8,'bindingVariants':12}
 return meta

def existing(id):
 source=ROOT/f'assets-src/blender/life/{id}-lit.blend'
 bpy.ops.wm.open_mainfile(filepath=str(source));p.M={m.name:m for m in bpy.data.materials}
 for name,c,r in [('Remodel oak',(.48,.32,.17),.58),('Remodel dark metal',(.12,.135,.13),.38),('Remodel soft stone',(.58,.58,.53),.65),('Remodel linen',(.39,.46,.30),.9)]:p.material(name,c,r,.35 if 'metal' in name else 0)
 meta=json.loads((ROOT/f'public/assets/life/{id}.json').read_text())
 if id=='cafe':
  # Articulated entrance and warm wood ceiling slats, retaining cafe-v2's real furniture plan.
  for y in [-4.25,-2.5,-.75,1,2.75,4.5]:
   p.box('Cafe acoustic batten',(0,y,3.08),(7.6,.07,.075),'Remodel oak',.004)
  for y in [-4.85,-2.5,0,2.5,4.85]:p.box('Cafe deep window return',(-3.79,y,1.72),(.20,.12,2.69),'Remodel oak',.008)
  p.box('Cafe return divider',(2.9,3.9,1.23),(.07,.53,.50),'Remodel oak',.008)
  for z in [.12,.32,.52]:p.box('Cafe clean-cup shelf',(3.55,2.85,z),(.50,.75,.045),'Remodel oak',.008)
  meta['interiorRevision']='cafe-refined-v1'
 else:
  # Curved core joinery and panelled soffit in the actual viewing ring.
  for i in range(-18,19):
   a=math.radians(i*1.8);x=math.sin(a)*7.15;y=math.cos(a)*7.15
   o=p.box('Observation core oak slat',(x,y,1.32),(.065,.07,2.55),'Remodel oak',.004);o.rotation_euler.z=-a
  for i in range(-6,7):
   a=math.radians(i*5);x=math.sin(a)*9.6;y=math.cos(a)*9.6
   o=p.box('Observation radial soffit',(x,y,2.78),(.035,4.5,.05),'Remodel dark metal',.003);o.rotation_euler.z=-a
  for i in range(-14,15):
   a=math.radians(i*2);x=math.sin(a)*7.55;y=math.cos(a)*7.55
   o=p.box('Observation curved bench segment',(x,y,.44),(.275,.58,.085),'Remodel oak',.01);o.rotation_euler.z=-a
  meta['interiorRevision']='observatory-refined-v1'
 return meta

def save(id,meta):
 # Bound image costs: shared 1K PBR is enough for these metre-scale modules.
 for img in bpy.data.images:
  if img.size[0]>1024 or img.size[1]>1024:
   scale=1024/max(img.size);img.scale(max(1,round(img.size[0]*scale)),max(1,round(img.size[1]*scale)))
  if img.size[0]>1:
    # Persist resized pixels in a new file. Never overwrite CC0 source textures.
   tex=OUT/'textures';tex.mkdir(exist_ok=True)
   name=hashlib.sha256((id+img.name).encode()).hexdigest()[:12]+'.png'
   if img.packed_file:img.unpack(method='REMOVE')
   img.filepath_raw=str(tex/name);img.file_format='PNG';img.save();img.pack()
 # Remove only cameras/lights; retain source materials and their editable UVs.
 for o in list(bpy.context.scene.objects):
  if o.type in ('LIGHT','CAMERA','FONT'):bpy.data.objects.remove(o,do_unlink=True)
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(OUT/f'{id}.blend'))
 meta['glb']=f'/assets/life/{OUT.name}/{id}.glb'
 (OUT/f'{id}.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
 print('REMODEL_SOURCE_READY',id,meta.get('detailStats',{}),flush=True)

if __name__=='__main__':
 for id in sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['library','cafe','observatory']:
  save(id,library() if id=='library' else existing(id))
