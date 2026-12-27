"""Three compact Singapore places: authored foreground + traceable OSM context.
blender -b --python-exit-code 1 --python tools/blender/build_singapore.py
"""
import bpy, bmesh, json, math, random, importlib.util, sys
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/singapore';SRC=ROOT/'assets-src/blender/singapore';OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('primitives',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
sys.path.insert(0,str(Path(__file__).parent))
import singapore_detail as detail
R=random.Random(926);meta={};ledger=[]
def box(n,x,y,z,w,d,h,m,angle=0):g.box(n,x,-z,y,w,d,h,m,-angle)
def rod(n,a,b,r,m,nv=8):g.rod(n,(a[0],-a[2],a[1]),(b[0],-b[2],b[1]),r,m,nv)
def cyl(n,x,y,z,r,h,m,nv=16,r2=None):g.cylinder(n,x,-z,y,r,h,m,nv,r2)
def ell(n,x,y,z,sc,m):g.ellipsoid(n,x,-z,y,(sc[0],sc[2],sc[1]),m,8 if 'foliage masses' in n else 12,4 if 'foliage masses' in n else 8)
def mat(n,c,rough=.75,metal=0):g.material(n,c,rough,metal)
def start(zone):
 bpy.ops.wm.read_factory_settings(use_empty=True);g.GEOS.clear();g.MATS.clear();R.seed(926);bpy.context.scene.unit_settings.system='METRIC'
 for n,c,r,m in [('SG warm limestone',(.63,.60,.52),.82,0),('SG white plaster',(.83,.79,.67),.8,0),('SG coral plaster',(.63,.30,.21),.81,0),('SG jade plaster',(.24,.43,.38),.8,0),('SG ochre plaster',(.74,.53,.27),.8,0),('SG indigo plaster',(.27,.35,.47),.8,0),('SG shutter',(.08,.22,.19),.7,0),('SG roof clay',(.33,.12,.07),.85,0),('SG bronze',(.13,.16,.15),.38,.65),('SG glazing',(.15,.28,.32),.19,.25),('SG white trim',(.91,.86,.73),.65,0),('SG paving',(.52,.53,.47),.9,0),('SG asphalt',(.12,.14,.14),.93,0),('SG wood',(.24,.14,.07),.82,0),('SG bark',(.20,.145,.085),.95,0),('SG leaf deep',(.035,.16,.065),.75,0),('SG leaf green',(.085,.28,.10),.7,0),('SG leaf sun',(.19,.36,.12),.65,0),('SG soil',(.11,.105,.06),.98,0),('SG water',(.04,.24,.29),.17,.18),('SG sand',(.48,.44,.32),1,0),('SG gold',(.54,.37,.10),.35,.45)]:mat(n,c,r,m)
 # Local, repeatable material source. Exported texture is only 256px; geometry owns the joints.
 for n,kind in [('SG paving','paving'),('SG wood','wood'),('SG bark','wood'),('SG white plaster','noise'),('SG warm limestone','noise')]:
  material=g.MATS[n];tex=g.tile('singapore-'+n.replace('SG ','').replace(' ','-'),tuple(material.diffuse_color[:3]),kind);node=material.node_tree.nodes.new('ShaderNodeTexImage');node.image=bpy.data.images.load(str(tex),check_existing=True);material.node_tree.links.new(node.outputs['Color'],material.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
 detail.materials(g,ROOT)
 global meta
 meta={'id':'sg_'+zone,'glb':'/assets/singapore/'+zone+'.glb','floorY':.08,'walkBounds':{'minX':-48,'maxX':48,'minZ':-65,'maxZ':72},'colliders':[],'collisionPolygons':[],'sceneryAssets':{},'weather':{'roofs':[],'puddles':[],'runoff':[]},'authored':True,'timezone':'Asia/Singapore','climate':'Af','source':'© OpenStreetMap contributors; authored compressed foreground','sourceProjection':'EPSG:32648','cameraBlockers':[]}

def collider(x,z,w,d):meta['colliders'].append({'x':x,'z':z,'width':w,'depth':d})
def leaf(n,pos,length,angle,tilt,material):
 x,y,z=pos;dx=math.cos(angle)*length;dz=math.sin(angle)*length;width=length*.28;nx=-math.sin(angle)*width;nz=math.cos(angle)*width
 pts=[(x,-z,y),(x+dx*.5+nx,-(z+dz*.5+nz),y+tilt*.5),(x+dx,-(z+dz),y+tilt),(x+dx*.5-nx,-(z+dz*.5-nz),y+tilt*.5),(x+dx*.5,-(z+dz*.5),y+tilt*.5+.045)]
 g.add_geo(n,pts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],material,True)
def tree(x,z,height=10,kind='rain',group=None):
 group=group or f'SG planting cell {int(x//40)} {int(z//40)}';cyl(group+' bark',x,height*.31,z,.24,height*.62,'SG bark',12,.13)
 for k in range(6):
  a=k*math.tau/6+.2;rad=height*(.24 if kind=='rain' else .14);by=height*(.6+.07*(k%3));bx=x+math.cos(a)*rad;bz=z+math.sin(a)*rad
  rod(group+' bark',[x,height*.4,z],[bx,by,bz],.09,'SG bark')
  for crown in range(10 if meta.get('id')=='sg_rainforest' else 16):
   ca=crown*2.39;rr=rad*R.uniform(.15,1.1);detail.canopy(g,group,bx+math.cos(ca)*rr,by+R.uniform(-1.3,1.5),bz+math.sin(ca)*rr,R.uniform(1.5,2.8),ca,R.uniform(.25,1.3))
 for k in range(5):
  a=k*math.tau/5;rod(group+' bark',[x,1.5,z],[x+math.cos(a)*1.2,.08,z+math.sin(a)*1.2],.17,'SG bark')
 if kind=='buttress':
  for k in range(6):
   a=k*math.tau/6;nx=math.cos(a);nz=math.sin(a);g.add_geo(group+' bark',[(x,-z,2.5),(x+nx*.15,-z-nz*.15,.05),(x+nx*2.3,-z-nz*2.3,.05),(x+nx*.28+nz*.18,-z-nz*.28+nx*.18,.1)],[(0,1,2),(0,2,3)],'SG bark',True)
def shrub(x,z,size=1,group='SG understory'):
 for i in range(14):
  a=i*2.4;h=R.uniform(.4,.9)*size;rod(group+' stems',[x,.08,z],[x+math.cos(a)*.25,h,z+math.sin(a)*.25],.012,'SG bark',5)
  leaf(group+' leaves',[x+math.cos(a)*.25,h,z+math.sin(a)*.25],R.uniform(.4,.8)*size,a,-.2,'SG leaf green' if i%3 else 'SG leaf sun')
def bench(x,z,angle=0):
 for y in [.42,.63,.82]:box('SG bench wood',x,y,z+(0 if y==.42 else .25),2.6,.45 if y==.42 else .08,.10,'SG wood',angle)
 for dx in [-.95,.95]:box('SG bench supports',x+dx,.23,z,.08,.45,.46,'SG bronze')
 collider(x,z,2.7,.55)
def context(zone):
 file=ROOT/f'data/processed/geo/singapore/{zone}.json'
 if not file.exists():meta['contextStatus']='awaiting-OSM';return
 data=json.loads(file.read_text());meta['contextStatus']='OSM-loaded';meta['projection']=data['projection'];meta['sourceFeatureCount']=len(data['features'])
 for feature in data['features']:
  if feature['kind']!='building':continue
  for ring in feature['outer']:
   pts=ring[:-1] if ring[0]==ring[-1] else ring;cx=sum(p[0] for p in pts)/len(pts);cz=sum(p[1] for p in pts)/len(pts)
   if math.hypot(cx,cz)<110 or math.hypot(cx,cz)>800:continue
   if zone=='rainforest':continue
   h=min(220,feature['heightM']);material='SG glazing' if h>25 else 'SG warm limestone';verts=[(x,-z,y) for y in [0,h] for x,z in pts];n=len(pts);faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
   # Courtyards are preserved in data; only hole-free roofs are triangulated here.
   if not feature['holes']:
    top=[Vector((x,-z,h)) for x,z in pts];indices={tuple(v):i+n for i,v in enumerate(top)};faces.extend(tuple((v+n if isinstance(v,int) else indices[tuple(v)]) for v in t) for t in tessellate_polygon([top]))
   g.add_geo('SG OSM context '+str(int(cx//100))+' '+str(int(cz//100)),verts,faces,material)
   if zone=='marina' and math.hypot(cx,cz)<350 and h>13:
    group='SG Marina context facade '+str(int(cx//120))+' '+str(int(cz//120))
    for a,b in zip(pts,pts[1:]+pts[:1]):
     dx,dz=b[0]-a[0],b[1]-a[1];length=math.hypot(dx,dz)
     if length<4:continue
     nx,nz=dz/length,-dx/length
     if nx*((a[0]+b[0])/2-cx)+nz*((a[1]+b[1])/2-cz)<0:nx=-nx;nz=-nz
     angle=math.atan2(dz,dx);bays=max(1,int(length/3.1))
     for level in range(1,int(h/3.5)):
      y=level*3.5+1
      for bay in range(bays):
       t=(bay+.5)/bays;x=a[0]+dx*t+nx*.09;z=a[1]+dz*t+nz*.09
       box(group+' windows',x,y,z,length/bays*.72,.12,2.1,'SG glazing' if h<40 else 'SG shutter',angle)
       if h<40:box(group+' sills',x,y-1.15,z,length/bays*.84,.24,.16,'SG white trim',angle)
      box(group+' floor bands',(a[0]+b[0])/2+nx*.14,level*3.5-.15,(a[1]+b[1])/2+nz*.14,length,.24,.20,'SG white trim' if h<40 else 'SG bronze',angle)
   ledger.append({'id':feature['id'],'heightSource':feature['heightSource'],'zone':zone})

def marina():
 start('marina');meta['walkBounds']={'minX':-52,'maxX':48,'minZ':4,'maxZ':34};meta['spawn']=[-44,1.53,22];meta['lookAt']=[0,2,0]
 box('SG water bay',0,-.35,-350,1500,1000,.2,'SG water');box('SG waterfront promenade',0,-.06,18,125,38,.24,'SG paving')
 for x in range(-58,61,3):box('SG promenade inlay',x,.075,18,.035,36,.006,'SG warm limestone')
 for z in range(2,35,3):box('SG promenade inlay',0,.076,z,120,.035,.006,'SG warm limestone')
 box('SG stone waterfront edge',0,.40,-.8,125,.75,.8,'SG white trim');collider(0,-.8,125,1)
 for x in range(-55,60,3):rod('SG rail posts',[x,.5,-.5],[x,1.3,-.5],.035,'SG bronze')
 rod('SG waterfront rail',[-60,1.3,-.5],[60,1.3,-.5],.04,'SG bronze')
 for x in [-44,-25,-4,18,40]:
  box('SG planter',x,.4,30,5,4,.8,'SG warm limestone');tree(x,30,9,group='SG Marina tree '+str(x));collider(x,30,4.9,3.9)
 bench(18,25);bench(-24,25)
 cyl('SG Merlion plinth',20,.55,-4,3.5,1.2,'SG white trim',48)
 # Temporary identifiable massing. Replaced with reviewed Meshy candidate by the scenery loader.
 cyl('SG Merlion blockout tail',20,2.8,-4,1.5,4,'SG white trim',32,.85);ell('SG Merlion blockout head',20,6.2,-4,(1.2,1.3,1.15),'SG white trim')
 meta['heroAssets']=[{'slug':'merlion','position':[20,1.2,-4],'height':8.6,'yaw':math.pi/2,'replace':'SG Merlion blockout'}]
 # Marina Bay Sands recognizable three towers and elevated roof; authored silhouette dimensions.
 for x in [170,212,254]:
  box('SG Marina Sands tower',x,92,-350,25,58,184,'SG glazing')
  for level in range(3,181,4):box('SG Marina Sands bands',x,level,-319,26,.3,.22,'SG white trim')
 box('SG Marina Sands skypark',212,188,-350,143,62,8,'SG warm limestone')
 for x in range(150,276,13):tree(x,-350,5,group='SG rooftop foliage')
 context('marina');detail.marina_details(g,box,rod,cyl,ell);meta['weather']['puddles']=[[-17,9,2],[9,14,2],[32,20,2]]
 meta['views']=[{'id':'start','position':meta['spawn'],'target':meta['lookAt']},{'id':'target','position':[30,1.7,16],'target':[20,5,-4]}];finish('marina')

def shophouse(x,z,color,index):
 side=-1 if x<0 else 1;front=x-side*4;group='SG Shophouses '+str(index//3)
 box(group+' walls',x,4.4,z,8,10,8.8,color);collider(x,z,8,10)
 box(group+' cornice',x,8.8,z,8.5,10.4,.35,'SG white trim');box(group+' plinth',x,.4,z,8.1,10.1,.6,'SG warm limestone')
 box(group+' arcade roof',front-side*1.9,3.2,z,4.6,10.2,.32,'SG white trim')
 for zz in [-4.5,4.5]:
  box(group+' columns',front-side*3.8,1.6,z+zz,.3,.3,3.2,'SG white trim');box(group+' capitals',front-side*3.8,2.9,z+zz,.55,.55,.18,'SG white trim');collider(front-side*3.8,z+zz,.32,.32)
 for zz in [-3,0,3]:
  box(group+' recessed windows',front-side*.02,5.8,z+zz,.06,1.8,2.6,'SG bronze')
  for shutter in [-.5,.5]:
   box(group+' green shutters',front-side*.08,5.8,z+zz+shutter*.95,.09,.8,2.5,'SG shutter')
   for y in range(10):box(group+' louvres',front-side*.16,4.7+y*.23,z+zz+shutter*.95,.055,.75,.07,'SG white trim')
  box(group+' window crown',front-side*.1,7.2,z+zz,.15,2.1,.2,'SG white trim')
 for zz in [-4.8,4.8]:box(group+' pilasters',front-side*.14,5.8,z+zz,.22,.3,5.1,'SG white trim')
 for zz in [-2.5,2.5]:
  box(group+' ground glazing',front-side*.035,1.65,z+zz,.08,3.8,2.5,'SG glazing')
  for dz in [-1.9,0,1.9]:box(group+' shop mullions',front-side*.15,1.65,z+zz+dz,.16,.06,2.65,'SG bronze')
  for y in [.32,2.95]:box(group+' shop sills',front-side*.14,y,z+zz,.28,3.95,.13,'SG white trim')
  box(group+' stall transom',front-side*.20,2.45,z+zz,.10,3.78,.08,'SG wood')
  box(group+' shallow display',front-side*.22,.85,z+zz,.30,2.8,.10,'SG wood')
  for product in range(5):cyl(group+' display jars',front-side*.26,1.05,z+zz+(product-2)*.4,.10,.28,'SG gold' if product%2 else 'SG white trim')
 box(group+' canvas canopy',front-side*1.3,2.85,z,2.5,9.1,.13,'SG jade plaster' if index%2 else 'SG coral plaster')
 for zz in [-4.3,4.3]:rod(group+' canopy brace',[front-side*.2,2.25,z+zz],[front-side*2.5,2.8,z+zz],.025,'SG bronze')
 box(group+' tiled roof',x,9.15,z,8.3,10.7,.35,'SG roof clay')
 for zz in range(-5,6):box(group+' roof courses',x,9.34,z+zz,8.5,.1,.08,'SG coral plaster')

def kampong():
 start('kampong');meta['walkBounds']={'minX':-13,'maxX':7,'minZ':-62,'maxZ':65};meta['spawn']=[0,1.53,58];meta['lookAt']=[0,2,10]
 box('SG street base',0,-.08,0,48,145,.22,'SG paving');box('SG street central paving',0,.045,0,11,145,.06,'SG warm limestone')
 for z in range(-68,70,2):box('SG paving joints',0,.081,z,11,.025,.008,'SG paving')
 for x in [-5.5,5.5]:
  box('SG drain channel',x,.07,0,.32,140,.04,'SG bronze')
  for z in range(-67,69):box('SG drain grille',x,.092,z,.35,.04,.008,'SG white trim')
 colors=['SG jade plaster','SG coral plaster','SG ochre plaster','SG indigo plaster','SG white plaster']
 for i,z in enumerate(range(-55,66,11)):
  for side in [-1,1]:
   if side==-1 and -12<=z<=22:continue
   shophouse(side*14,z,colors[(i+(side==1))%5],i+(12 if side==1 else 0))
 # Open-front fictional food stall inserted into the mapped shophouse district.
 box('SG stall rear wall',-13,1.7,5,.3,36,3.4,'SG jade plaster');collider(-13,5,.3,36)
 box('SG stall roof',-9.4,3.35,5,7.4,37,.28,'SG roof clay')
 box('SG stall entablature',-6,3.05,5,.25,37,.48,'SG white trim')
 for z in [-13,24]:box('SG stall end wall',-10,1.7,z,6,.22,3.4,'SG white plaster');collider(-10,z,6,.22)
 for z in [-11,0,11,22]:box('SG stall arcade post',-5.85,1.52,z,.24,.24,3.1,'SG white trim');collider(-5.85,z,.28,.28)
 box('SG service counter',-11.1,.5,11,1.2,7,1,'SG wood');box('SG counter stone top',-11.1,1.03,11,1.35,7.1,.08,'SG white trim');collider(-11.1,11,1.3,7.1)
 box('SG customer table',-9.5,.79,1,1.1,1.1,.10,'SG warm limestone');cyl('SG table pedestal',-9.5,.4,1,.09,.75,'SG bronze');collider(-9.5,1,1.15,1.15)
 box('SG stool seat',-8.8,.43,1,.42,.42,.08,'SG wood');cyl('SG stool leg',-8.8,.22,1,.06,.4,'SG bronze')
 for z in [-5,-8]:
  box('SG kitchen shelf',-12.7,1.8,z,.3,2,.08,'SG wood')
  for q in range(6):cyl('SG ceramic cups',-12.6,1.95,z+(q-3)*.26,.08,.24,'SG white trim')
 box('SG umbrella stand',-8.65,.27,-9,.45,.5,.54,'SG wood');collider(-8.65,-9,.45,.5)
 for x,z in [(5,43),(5,-35),(-6.7,38),(5,3)]:shrub(x,z,1.4);collider(x,z,.7,.7)
 # Repeated heritage lamps share geometry and an emissive bulb material; no per-lamp light.
 for z in [-47,-25,-3,31,53]:
  for x in [-4.9,4.9]:
   cyl('SG heritage lamp base',x,.18,z,.20,.36,'SG bronze');cyl('SG heritage lamp mast',x,1.55,z,.055,2.9,'SG bronze');box('SG heritage lantern',x,3.07,z,.28,.28,.5,'SG gold');box('SG lantern top',x,3.37,z,.40,.4,.12,'SG bronze')
   for dx in [-.15,.15]:box('SG lantern frame',x+dx,3.07,z,.025,.32,.55,'SG bronze')
   collider(x,z,.23,.23)
 # Sultan Mosque silhouette at end of street: no fictional interior or worship interaction.
 box('SG Sultan backdrop',0,8,-90,28,22,16,'SG white plaster');
 for x in range(-10,11,4):
  box('SG Sultan entry recess',x,3,-78.9,2.6,.22,5.8,'SG shutter');ell('SG Sultan pointed arch',x,6,-78.9,(1.3,1.7,.16),'SG shutter');box('SG Sultan arch sill',x,.3,-78.5,3,.8,.45,'SG warm limestone')
 for y in [7.8,11.5,15.5]:box('SG Sultan facade cornice',0,y,-78.65,29,.6,.3,'SG white trim')
 for x in [-13,-8,-4,0,4,8,13]:box('SG Sultan pilaster',x,10.5,-78.6,.55,.55,10,'SG white trim')
 ell('SG Sultan dome',0,20,-90,(7,7,7),'SG gold');cyl('SG Sultan finial',0,28,-90,.13,5,'SG gold')
 for x in [-13,13]:cyl('SG Sultan minaret',x,14,-87,1.2,28,'SG white trim');ell('SG Sultan small dome',x,28.5,-87,(1.5,2,1.5),'SG gold')
 meta['weather']={'roofs':[{'minX':-14,'maxX':-5.55,'minZ':-62,'maxZ':68,'height':3.4},{'minX':5.7,'maxX':12,'minZ':-62,'maxZ':68,'height':3.4}], 'puddles':[[1,28,2],[-2,12,1.6],[2,-10,2.3],[-1,-32,1.7],[1,-45,2.5]],'runoff':[[-5.6,-8],[-5.6,15],[5.6,-20]]}
 meta['heroAssets']=[{'slug':'palm','position':[5.8,.08,z],'height':7} for z in [-41,-18,26,48]]+[{'slug':'broadleaf-shrub','position':[x,.08,z],'height':1.2} for x,z in [(5.4,-26),(-6.6,34),(5.4,8),(-6.6,-39)]]+[{'slug':'fern','position':[-6.6,.08,23],'height':1.1},{'slug':'rain-tree','position':[9,.08,59],'height':10}];
 detail.street_details(g,box,rod,cyl,ell,meta)
 context('kampong');meta['views']=[{'id':'start','position':meta['spawn'],'target':meta['lookAt']},{'id':'target','position':[0,1.7,28],'target':[0,3,-35]},{'id':'stall','position':[-6.8,1.7,18],'target':[-11,1.2,6]}];finish('kampong')

def rainforest():
 start('rainforest');meta['walkBounds']={'minX':-12,'maxX':12,'minZ':-63,'maxZ':72};meta['spawn']=[0,1.55,68];meta['lookAt']=[0,2,35]
 box('SG forest earth',0,-.16,0,220,220,.3,'SG soil')
 # Broad accessible authored trail, with leaf-lined shoulders and no inaccessible mandatory stairs.
 for z in range(-70,78,2):
  center=1.5*math.sin(z*.085)
  box('SG forest trail',center,.05,z,4.6,2.05,.06,'SG wood')
  for dz in range(9):box('SG boardwalk planks',center,.084,z-1+dz*.225,4.55,.21,.025,'SG wood')
  for side in [-1,1]:
   rod('SG trail railing',[center+side*2.4,.95,z-1],[center+side*2.4,.95,z+1],.045,'SG wood');cyl('SG trail rail post',center+side*2.4,.51,z,.065,1,'SG wood');collider(center+side*2.4,z,.12,2.05)
  for x in [-2.35,2.35]:box('SG trail timber border',center+x,.14,z,.12,2.05,.22,'SG wood')
 # Close the canopy over the trail with several overlapping height bands. Keep
 # trunks outside the boardwalk; the middle and far bands mask the empty horizon.
 for i in range(75):
  x=R.choice([-1,1])*R.uniform(8,52);z=R.uniform(-93,91)
  tree(x,z,R.uniform(16,30),'buttress' if i%4==0 else 'rain')
 for x,z,h in [(-6,12,16),(7,-21,14),(-4,-55,19)]:
  tree(x,z,h,'buttress','SG Forest Hero '+str(z))
  for crown in range(60):
   a=crown*2.39;rr=R.uniform(.5,7.2)
   detail.canopy(g,'SG hero crown '+str(z),x+math.cos(a)*rr,h*R.uniform(.61,1.05),z+math.sin(a)*rr,R.uniform(3.3,4.8),a,R.uniform(.3,1.3))
  collider(x,z,1.3,1.3)
 for i in range(340):
  x=R.choice([-1,1])*R.uniform(3.9,35);z=R.uniform(-79,82)
  shrub(x,z,R.uniform(.8,2.2),'SG understory cell '+str(int(z//20)))
 for z in range(-70,78,10):
  for side in [-1,1]:
   tree(side*(6.2+R.random()*4),z+R.uniform(-1.6,1.6),R.uniform(10,17),'rain','SG midstory '+str(int(z//24)))
 for z in range(-74,78,13):
  for side in [-1,1]:
   tree(side*(4.7+R.random()*2.4),z+R.uniform(-2,2),R.uniform(5.5,8.5),'rain','SG low canopy '+str(int(z//21)))
 for i in range(240):
  x=R.uniform(-12,12);z=R.uniform(-65,75)
  if abs(x)<3.8:continue
  leaf('SG fallen leaves',[x,.085,z],R.uniform(.08,.24),R.random()*6.3,0,'SG wood')
 bench(8,52)
 meta['weather']['puddles']=[[1,33,1.2],[1,2,1.6],[-1,-35,1.3]]
 meta['heroAssets']=[{'slug':'broadleaf-shrub','position':[side*(4.8+1.2*math.sin(z*.21)),.08,z],'height':1.8+((z+75)%3)*.25,'yaw':z*.3} for z in range(-65,73,7) for side in [-1,1]]+[{'slug':'fern','position':[side*3.8,.08,z],'height':1.1,'yaw':z*.2} for z in range(-55,70,17) for side in [-1,1]]+[{'slug':'buttress-tree','position':[-6,.08,12],'height':16,'replace':'SG Forest Hero 12'}, {'slug':'buttress-tree','position':[-4,.08,-55],'height':19,'replace':'SG Forest Hero -55'}, {'slug':'palm','position':[17,.08,30],'height':10},{'slug':'broadleaf-shrub','position':[5,.08,-20],'height':1.5},{'slug':'fern','position':[-10,.08,-32],'height':1.2}]
 context('rainforest');meta['views']=[{'id':'start','position':meta['spawn'],'target':meta['lookAt']},{'id':'target','position':[0,1.7,-42],'target':[-4,6,-55]}];finish('rainforest')

def finish(zone):
 for (name,material,smooth),(verts,faces) in g.GEOS.items():
  mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.materials.append(g.MATS[material]);mesh.update();ob=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(ob)
  for p in mesh.polygons:p.use_smooth=smooth
  uv=mesh.uv_layers.new(name='UVMap')
  for poly in mesh.polygons:
   axis=max(range(3),key=lambda a:abs(poly.normal[a]));axes=[a for a in range(3) if a!=axis]
   for li in poly.loop_indices:
    v=mesh.vertices[mesh.loops[li].vertex_index].co;uv.data[li].uv=([(0,0),(1,0),(1,1),(0,1)][list(poly.loop_indices).index(li)] if 'canopy cards' in name else (v[axes[0]]*.45,v[axes[1]]*.45))
  bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free();mesh.update()
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/f'{zone}.blend'))
 bpy.ops.export_scene.gltf(filepath=str(OUT/f'{zone}.glb'),export_format='GLB',export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_extras=True,export_apply=True,export_tangents=True)
 (OUT/f'{zone}.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
 print('SINGAPORE',zone,len(g.GEOS),'meshes',sum(len(faces)*2 for _,faces in g.GEOS.values()),'approx triangles',flush=True)

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for zone,fn in [('marina',marina),('kampong',kampong),('rainforest',rainforest)]:
 if not args or zone in args:fn()
ledger_file=ROOT/'data/processed/geo/singapore/model-source-ledger.json'
previous=json.loads(ledger_file.read_text()).get('features',[]) if ledger_file.exists() else []
built=set(args or ['marina','kampong','rainforest'])
ledger_file.write_text(json.dumps({'features':[f for f in previous if f.get('zone') not in built]+ledger,'foreground':'authored compressed interpretation; not a measured copy','sources':'OSM cached raw data plus photo ledger'},indent=2))
