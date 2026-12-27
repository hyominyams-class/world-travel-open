"""Research-led cafe rebuild. All furniture/props modeled here; photographs remain references.
blender --background --python-exit-code 1 --python tools/blender/build_cafe_v2.py -- --render
"""
import bpy,math,json,random,sys,hashlib
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/blender/cafe-v2';OUT=ROOT/'public/assets/cafe-v2'
SRC.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
R=random.Random(909);M={};COLL=[]
bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.unit_settings.system='METRIC'
def mat(name,color,rough=.65,metal=0,trans=0,emission=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*color,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;b.inputs['Transmission Weight'].default_value=trans;b.inputs['IOR'].default_value=1.45 if trans else 1.5
 if emission:b.inputs['Emission Color'].default_value=(*color,1);b.inputs['Emission Strength'].default_value=emission
 M[name]=m;return m
for name,c,r,me,tr in [('plaster',(.82,.79,.72),.88,0,0),('cement',(.57,.57,.53),.85,0,0),('oak',(.43,.28,.15),.52,0,0),('oakLight',(.59,.43,.27),.5,0,0),('olive',(.15,.18,.095),.88,0,0),('black',(.035,.044,.042),.44,.25,0),('steel',(.62,.65,.63),.26,.87,0),('steelSoft',(.53,.57,.55),.43,.85,0),('glass',(.98,.995,.995),.018,0,1),('water',(.83,.94,.94),.05,0,1),('ceramic',(.87,.84,.75),.3,0,0),('coffee',(.07,.028,.009),.18,0,.24),('milk',(.8,.72,.57),.36,0,0),('bean',(.09,.04,.014),.58,0,0),('bread',(.62,.29,.055),.64,0,0),('crumb',(.84,.62,.32),.83,0,0),('salt',(.92,.93,.89),.5,0,0),('linen',(.63,.57,.44),.93,0,0),('leaf',(.13,.23,.08),.65,0,0),('leafBright',(.23,.32,.12),.61,0,0),('soil',(.12,.08,.045),.94,0,0),('terrazzo',(.75,.72,.64),.4,0,0),('grout',(.48,.5,.43),.93,0,0)]:mat(name,c,r,me,tr)
mat('lamp',(1,.81,.53),.3,emission=5)
for i in range(7):mat(f'tile{i}',(.135+i*.008,.18+i*.009,.105+i*.006),.25+i*.025)

def assign(o,name,material):o.name=name;o.data.materials.append(M[material]);return o
def uv_world(o,scale=1):
 if o.type!='MESH':return
 uv=o.data.uv_layers.active or o.data.uv_layers.new(name='UVMap')
 for face in o.data.polygons:
  axis=max(range(3),key=lambda a:abs(face.normal[a]));axes=([1,2] if axis==0 else [0,2] if axis==1 else [0,1])
  for li in face.loop_indices:
   co=o.location+o.data.vertices[o.data.loops[li].vertex_index].co;uv.data[li].uv=(co[axes[0]]*scale,co[axes[1]]*scale)
def bevel(o,w=.015,segments=3):
 if not w:return o
 m=o.modifiers.new('True rounded edges','BEVEL');m.width=w;m.segments=segments
 m=o.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL');m.keep_sharp=True
 return o
def box(name,loc,size,material,bev=.008):
 vs=[(x*size[0]/2,y*size[1]/2,z*size[2]/2) for x,y,z in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
 o=mesh(name,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],material);o.location=loc;uv_world(o);bevel(o,bev);return o

def mesh(name,vs,faces,material,smooth=False):
 me=bpy.data.meshes.new(name);me.from_pydata(vs,[],faces);me.update();o=bpy.data.objects.new(name,me);s.collection.objects.link(o);assign(o,name,material)
 for f in me.polygons:f.use_smooth=smooth
 uv_world(o);return o
def lathe(name,loc,profile,material,n=40):
 vs=[(loc[0]+r*math.cos(i*math.tau/n),loc[1]+r*math.sin(i*math.tau/n),loc[2]+z) for r,z in profile for i in range(n)]
 fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(profile)-1) for i in range(n)]
 return mesh(name,vs,fs,material,True)
def cylinder(name,loc,r,h,material,n=24):return lathe(name,loc,[(0,-h/2),(r,-h/2),(r,h/2),(0,h/2)],material,n)
def sphere(name,loc,scale,material):
 n=16;rings=8;vs=[(loc[0]+scale[0]*math.sin(j*math.pi/rings)*math.cos(i*math.tau/n),loc[1]+scale[1]*math.sin(j*math.pi/rings)*math.sin(i*math.tau/n),loc[2]+scale[2]*math.cos(j*math.pi/rings)) for j in range(rings+1) for i in range(n)]
 fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(rings) for i in range(n)]
 return mesh(name,vs,fs,material,True)

def curve(name,points,r,material):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=3;sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
 for bp,p in zip(sp.bezier_points,points):bp.co=p;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
 ob=bpy.data.objects.new(name,cu);s.collection.objects.link(ob);ob.data.materials.append(M[material]);return ob
def text(label,loc,size=.09,material='black',angle=0):
 cu=bpy.data.curves.new('Lettering','FONT');cu.body=label;cu.size=size;cu.align_x='CENTER';cu.align_y='CENTER';cu.extrude=.0008
 fp=Path('/System/Library/Fonts/Supplemental/AppleGothic.ttf')
 if fp.exists():cu.font=bpy.data.fonts.load(str(fp),check_existing=True)
 ob=bpy.data.objects.new('Lettering '+label,cu);s.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(math.pi/2,0,angle);cu.materials.append(M[material]);return ob

def coll(x,y,w,d):COLL.append({'x':x,'z':-y,'width':w,'depth':d})
print('CAFE_STAGE structure',flush=True)
# Scale-controlled wall, flooring and joinery.
box('Floor', (0,0,-.07),(7.9,10.2,.14),'cement',.002)
for x in [-2.6,-1.3,0,1.3,2.6]:box('Floor joint',(x,0,.001),(.006,10,.0015),'grout',0)
for y in [-3.75,-2.5,-1.25,0,1.25,2.5,3.75]:box('Floor joint',(0,y,.001),(7.8,.006,.0015),'grout',0)
box('Rear wall',(0,5.07,1.57),(8.0,.2,3.14),'plaster');box('Service wall',(3.99,0,1.57),(.2,10.2,3.14),'plaster')
box('Ceiling',(0,0,3.21),(8.1,10.4,.2),'plaster')
box('Window plinth',(-3.96,0,.23),(.2,10.2,.46),'plaster');box('Window header',(-3.96,0,3.0),(.2,10.2,.36),'plaster')
for y in [-4.9,-2.5,0,2.5,4.9]:
 box('Oak mullion',(-3.85,y,1.7),(.15,.11,2.8),'oakLight',.007)
 box('Window gasket',(-3.93,y+.07,1.7),(.025,.024,2.65),'black',.002)
for y in [-3.7,-1.25,1.25,3.7]:box('Window glass',(-3.95,y,1.68),(.009,2.36,2.43),'glass',0)
box('Window oak sill',(-3.77,0,.48),(.39,9.9,.065),'oakLight',.01)
# Entrance opening at x=0; door is kept open along the wall.
for x,w in [(-2.25,3.1),(2.25,3.1)]:box('Front lower wall',(x,-5.05,.25),(w,.18,.5),'plaster');box('Front window',(x,-5.02,1.78),(w,.01,2.55),'glass',0)
for x in [-3.85,-.67,.67,3.85]:box('Front frame',(x,-5.03,1.55),(.07,.13,3.1),'black')
box('Front lintel',(0,-5.05,3.04),(7.85,.18,.18),'black')
box('Door leaf parked open',(.72,-4.43,1.47),(.04,1.12,2.94),'glass',.004)
curve('Door pull',[(.66,-4.12,1.05),(.62,-4.12,1.07),(.62,-4.12,1.42),(.66,-4.12,1.44)],.015,'steel')
box('Door mat',(0,-4.46,.012),(1.25,.72,.022),'linen',.03)
# Window bar and stools.
box('Window bar',(-3.52,.1,.99),(.52,6.75,.055),'oakLight',.018);coll(-3.52,.1,.58,6.75)
for y in [-2.7,-.55,1.7]:
 cylinder('Stool seat',(-3.1,y,.69),.19,.06,'oakLight',32)
 for xx in [-.12,.12]:
  for yy in [-.12,.12]:curve('Stool leg',[(-3.1+xx*1.2,y+yy*1.2,.03),(-3.1+xx,y+yy,.665)],.012,'black')
 curve('Stool footrest',[(-3.26,y-.14,.23),(-3.26,y+.14,.23),(-2.94,y+.14,.23),(-2.94,y-.14,.23),(-3.26,y-.14,.23)],.012,'black');coll(-3.1,y,.42,.42)
# Banquette panels and carefully spaced cafe chairs.
box('Banquette base',(-1.1,4.53,.19),(4.9,.77,.36),'oak',.045)
box('Banquette cushion',(-1.1,4.47,.46),(4.85,.70,.16),'olive',.07)
for i in range(17):box('Banquette upholstered back',(-3.40+i*.286,4.82,.87),(.28,.18,.73),'olive',.036)
coll(-1.1,4.52,4.95,.9)
def chair(x,y,angle=0):
 before=set(s.objects)
 box('Chair seat',(0,0,.46),(.44,.44,.065),'olive',.043)
 for xx in [-.19,.19]:
  for yy in [-.17,.17]:curve('Chair leg',[(xx*1.13,yy*1.14,.02),(xx,yy,.445)],.013,'black')
 for xx in [-.195,.195]:curve('Chair back upright',[(xx,.175,.20),(xx,.205,.77)],.012,'black')
 vs=[]
 for z in [.58,.82]:
  for i in range(13):
   a=-.64+i*1.28/12;vs.append((math.sin(a)*.38,.17+(1-math.cos(a))*.30,z))
 ob=mesh('Curved oak chair back',vs,[(i,i+1,14+i,13+i) for i in range(12)],'oakLight',True);mod=ob.modifiers.new('Back thickness','SOLIDIFY');mod.thickness=.018;bevel(ob,.009,3)
 for ob in set(s.objects)-before:
  px,py=ob.location.x,ob.location.y;ob.location.x=x+math.cos(angle)*px-math.sin(angle)*py;ob.location.y=y+math.sin(angle)*px+math.cos(angle)*py;ob.rotation_euler.z+=angle
 coll(x,y,.49,.52)
def table(x,y):
 box('Oak table top',(x,y,.743),(.67,.64,.035),'oakLight',.017);box('Table steel foot',(x,y,.027),(.4,.4,.035),'black',.018);cylinder('Table column',(x,y,.36),.027,.67,'black');coll(x,y,.7,.67)
for x in [-2.3,.25]:table(x,3.46);chair(x,2.65,0)
for y in [-1.35,.7]:table(-.95,y);chair(-.95,y-.67,0);chair(-.95,y+.67,math.pi)
print('CAFE_STAGE service counter',flush=True)
# Service counter has distinct ordering/pickup, full-height storage and ceramic tile frontage.
box('Counter body',(2.25,.70,.485),(1.02,5.6,.97),'grout',.015);box('Terrazzo top',(2.25,.70,1.005),(1.11,5.73,.075),'terrazzo',.021);coll(2.25,.70,1.16,5.75)
for j in range(6):
 for i in range(107):
  y=-2.055+i*.052;z=.025+j*.15+.072
  box('Glazed ceramic tile',(1.726,y,z),(.015,.049,.143),f'tile{R.randrange(7)}',.002)
# Random stone chips are visible only at the top, not a giant procedural wood pattern.
for i in range(1150):
 x=R.uniform(1.72,2.78);y=R.uniform(-2.15,3.56);r=R.uniform(.0015,.007)
 sphere('Terrazzo aggregate',(x,y,1.044),(r,r*.7,.0007),'cement' if i%3 else 'oakLight')
# Back worktop and cabinets leave a 0.75m service lane.
box('Back base cabinetry',(3.64,.8,.48),(.47,5.8,.96),'oakLight',.012);box('Back steel worktop',(3.62,.8,.99),(.55,5.9,.045),'steelSoft',.009)
for y in [-1.72,-.93,-.14,.65,1.44,2.23,3.02]:
 box('Cabinet door',(3.387,y,.50),(.016,.75,.83),'oak',.007);curve('Cabinet pull',[(3.36,y+.25,.65),(3.335,y+.25,.65),(3.335,y+.25,.83),(3.36,y+.25,.83)],.007,'steel')
for z in [1.84,2.30]:
 box('Oak service shelf',(3.72,.95,z),(.37,5.9,.055),'oakLight',.008)
 for y in [-1.8,.3,2.5]:curve('Shelf bracket',[(3.91,y,z-.26),(3.55,y,z-.03),(3.91,y,z-.03)],.012,'steelSoft')
 box('Shelf task light',(3.60,.95,z-.035),(.025,5.7,.012),'lamp',0)
# Espresso machine, unbranded, true 0.71 x .59 x .533 m envelope, faces left towards barista.
def espresso(x,y,z):
 # Local machine faces -Y, rotate completed group to face -X.
 before=set(s.objects)
 box('Machine chassis',(0,0,z+.25),(.71,.48,.36),'steel',.035)
 box('Machine brew face',(0,-.246,z+.29),(.67,.012,.24),'black',.007)
 box('Drip tray',(0,-.33,z+.07),(.68,.23,.055),'steel',.012)
 for i in range(24):box('Drip tray slots',(-.31+i*.027,-.33,z+.10),(.010,.20,.003),'black',.002)
 for xx in [-.17,.17]:
  cylinder('Group head',(xx,-.295,z+.29),.061,.058,'steel',32)
  curve('Portafilter handle',[(xx,-.30,z+.27),(xx,-.47,z+.23)],.016,'black')
  for offset in [-.055,0,.055]:sphere('Brew controls',(xx+offset,-.255,z+.41),(.012,.006,.011),'steel')
 for xx in [-.31,.31]:
  curve('Steam wand',[(xx,-.23,z+.34),(xx,-.34,z+.29),(xx,-.41,z+.12)],.0055,'steel');cylinder('Machine foot',(xx,-.1,z+.02),.025,.04,'black')
 box('Cup warmer',(0,0,z+.448),(.67,.44,.025),'steel',.015)
 curve('Cup rail',[(-.32,-.22,z+.49),(-.32,.2,z+.49),(.32,.2,z+.49),(.32,-.22,z+.49)],.006,'steel')
 for ob in set(s.objects)-before:
  px,py=ob.location.x,ob.location.y;ob.location.x=x+py;ob.location.y=y-px;ob.rotation_euler.z-=math.pi/2
espresso(3.52,.38,1.015)
# Grinder with real hollow hopper rim, beans and spill tray.
def grinder(x,y,z):
 box('Grinder base',(x,y,z+.045),(.20,.27,.09),'black',.025);cylinder('Grinder motor',(x,y+.04,z+.21),.083,.29,'black',32)
 lathe('Clear bean hopper',(x,y+.04,z),[(.052,.36),(.11,.43),(.105,.61),(.1,.615),(.098,.435),(.046,.365)],'glass',32)
 cylinder('Hopper lid',(x,y+.04,z+.618),.113,.018,'black',32)
 for _ in range(26):sphere('Coffee beans',(x+R.uniform(-.07,.07),y+.04+R.uniform(-.06,.06),z+R.uniform(.43,.52)),(.007,.01,.005),'bean')
 box('Grinder spout',(x-.075,y,z+.27),(.09,.05,.045),'steel',.007)
for y in [1.03,1.37]:grinder(3.53,y,1.014)
print('CAFE_STAGE tableware',flush=True)
# Tableware all has physical wall thickness. Flat painted cylinders are avoided.
def mug(x,y,z,scale=1):
 profile=[(0,0),(.036,0),(.042,.008),(.044,.081),(.041,.086),(.037,.082),(.035,.012),(0,.012)]
 o=lathe('Ceramic mug',(x,y,z),[(r*scale,h*scale) for r,h in profile],'ceramic',36)
 curve('Mug handle',[(x+.037*scale,y,z+.065*scale),(x+.071*scale,y,z+.065*scale),(x+.073*scale,y,z+.027*scale),(x+.039*scale,y,z+.022*scale)],.0055*scale,'ceramic');return o
def plate(x,y,z,r=.105):return lathe('Ceramic plate',(x,y,z),[(0,0),(r*.7,0),(r,.009),(r,.016),(r*.75,.007),(0,.007)],'ceramic',40)
def tumbler(x,y,z):return lathe('Drinking glass',(x,y,z),[(0,0),(.032,0),(.035,.005),(.039,.14),(.036,.143),(.032,.008),(0,.008)],'glass',32)
def drink(x,y,z,latte=False):
 tumbler(x,y,z);cylinder('Iced drink',(x,y,z+.065),.032,.116,'milk' if latte else 'coffee',32)
 if latte:cylinder('Espresso layer',(x,y,z+.12),.033,.023,'coffee',32)
 for i in range(5):o=box('Ice cube',(x+R.uniform(-.019,.019),y+R.uniform(-.019,.019),z+.126+R.uniform(-.02,.01)),(.024,.024,.026),'water',.004);o.rotation_euler=(R.random(),R.random(),R.random())
def tray(x,y,z):
 box('Return tray base',(x,y,z+.01),(.36,.26,.018),'steelSoft',.025)
 # Continuous rolled rectangular rim.
 pts=[(x-.17,y-.12,z+.025),(x+.17,y-.12,z+.025),(x+.17,y+.12,z+.025),(x-.17,y+.12,z+.025),(x-.17,y-.12,z+.025)];curve('Rolled tray lip',pts,.008,'steel')
for y in [-1.5,-.8,1.9,2.4,3.0]:
 for xx in [3.65,3.80]:mug(xx,y,1.87)
for y in [-1.6,-1.1,-.6]:
 for i in range(5):plate(3.7,y,2.33+i*.011,.084)
for y in [.85,1.3,1.8,2.3,2.8]:box('Plain bean bag',(3.71,y,2.55),(.13,.18,.38),'linen',.025)
for y in [-2.65,-.53,1.69]:drink(-3.5,y,.99,latte=y>0)
plate(-.93,-1.35,.763);mug(-1.1,-1.32,.78);tray(-.95,.72,.767);drink(-.99,.72,.80)
# Refrigerated dessert case with a thin steel frame and transparent panes.
box('Display case base',(2.20,-1.08,1.075),(.83,1.45,.06),'steelSoft',.015)
box('Display glass front',(1.80,-1.08,1.325),(.008,1.42,.45),'glass',0);box('Display glass top',(2.20,-1.08,1.555),(.83,1.45,.008),'glass',0)
for y in [-1.8,-.36]:box('Display glass end',(2.20,y,1.325),(.83,.008,.46),'glass',0)
for x in [1.795,2.605]:
 for y in [-1.8,-.36]:curve('Display frame',[(x,y,1.10),(x,y,1.55)],.008,'steel')
for z in [1.115,1.335]:box('Display glass shelf',(2.20,-1.08,z),(.75,1.34,.008),'glass',0)
def roll(x,y,z):
 sphere('Salt bread body',(x,y,z+.036),(.089,.048,.034),'bread')
 for i in range(5):
  xx=x-.06+i*.025;curve('Laminated roll seam',[(xx,y-.043,z+.038),(xx+.006,y,z+.070),(xx,y+.043,z+.038)],.0028,'crumb')
 for i in range(9):sphere('Sea salt',(x+R.uniform(-.05,.05),y+R.uniform(-.02,.02),z+.07),(.002,.003,.001),'salt')
for y in [-1.55,-1.25,-.95]:
 plate(2.14,y,1.12,.115);roll(2.14,y,1.14)
for y in [-1.50,-1.15,-.78]:
 plate(2.20,y,1.34,.09)
 cake=lathe('Small soybean cake',(2.20,y,1.365),[(0,0),(.063,0),(.064,.081),(.058,.088),(0,.088)],'crumb',32)
 for i in range(2):box('Rice cake topping',(2.19+i*.025,y,1.46),(.022,.025,.02),'ceramic',.004)
# POS and a compact, readable menu use real text, not generated gibberish.
box('POS base',(2.21,2.65,1.085),(.18,.2,.05),'black',.015);curve('POS neck',[(2.21,2.65,1.10),(2.21,2.65,1.25)],.025,'black')
pos=box('POS screen',(2.17,2.65,1.32),(.035,.27,.19),'black',.012);pos.rotation_euler.y=-.22
text('주문  ORDER',(1.70,2.65,.82),.066,'ceramic',-math.pi/2);text('픽업  PICK UP',(1.70,-.05,.82),.066,'ceramic',-math.pi/2)
text('산책 카페',(-1.25,4.955,2.14),.26,'black');text('천천히, 서울을 걷다',(-1.25,4.95,1.88),.079,'black')
box('Menu backing',(3.88,3.28,1.58),(.035,.69,.88),'oakLight')
text('산책 카페\nCOFFEE & TEA\n아메리카노\n카페라테\n유자차\n오늘의 구움과자',(3.847,3.28,1.58),.064,'black',-math.pi/2)
# Separate clean water station and used-tray return, both near the entrance.
for name,x,y in [('Clean water station',-2.95,-3.95),('Tray return station',2.9,-3.89)]:
 box(name,(x,y,.46),(.72,.46,.92),'oakLight',.016);coll(x,y,.76,.49)
 for z in [.24,.48,.7]:box(name+' shelf',(x,y-.245,z),(.63,.22,.026),'oak',.006)
 if x<0:
  lathe('Free water carafe',(x,y,.94),[(0,0),(.068,0),(.073,.035),(.061,.19),(.034,.25),(.05,.29),(.046,.293),(.03,.25),(.057,.19),(.067,.03),(0,.014)],'glass',40)
  cylinder('Carafe water',(x,y,1.02),.057,.15,'water',32)
  for yy in [-.10,.10]:tumbler(x+.22,y+yy,.94)
  text('마실 물  WATER',(x,y-.239,.79),.057)
 else:
  for z in [.25,.49,.715]:tray(x,y-.13,z)
  text('반납  RETURN',(x,y-.239,.83),.061)
# Wall outlet detail, switches, HVAC and restrained pendant/task lighting.
for y in [-2.5,0,2.5]:box('Outlet plate',(-3.59,y,.73),(.025,.085,.07),'ceramic',.006)
for x in [-1.8,1.8]:
 box('Lighting track',(x,0,3.077),(.025,8.4,.036),'ceramic',.005)
 for y in [-3.3,-1,1.3,3.6]:
  cylinder('Track lamp',(x,y,2.96),.061,.16,'ceramic',24);cylinder('Track light lens',(x,y,2.877),.053,.008,'lamp',24)
for y in [-.7,1.75]:
 curve('Pendant cable',[(2.20,y,3.1),(2.20,y,2.34)],.004,'black');lathe('Pendant shade',(2.20,y,2.18),[(.22,0),(.22,.025),(.17,.18),(.07,.26),(0,.27)],'olive',36);cylinder('Pendant warm lens',(2.2,y,2.19),.193,.006,'lamp',32)
box('Ceiling AC',(0,.25,3.087),(.92,.92,.095),'ceramic',.018)
for i in range(17):box('AC louver',(-.31+i*.038,.25,3.033),(.016,.64,.012),'grout',.003)
# Plants: stems and individual leaves instead of intersecting green balls.
def plant(x,y,z,h):
 lathe('Ceramic planter',(x,y,z),[(0,0),(.16*h,0),(.19*h,.27*h),(.17*h,.29*h),(.155*h,.265*h),(.15*h,.02),(0,.02)],'ceramic',32)
 cylinder('Pot soil',(x,y,z+.25*h),.16*h,.025*h,'soil',24)
 for stem in range(5):
  angle=stem*2.399;dx=math.cos(angle)*.23*h;dy=math.sin(angle)*.23*h;top=z+R.uniform(.8,1.25)*h
  curve('Plant stem',[(x,y,z+.26*h),(x+dx*.4,y+dy*.4,top*.65+z*.35),(x+dx,y+dy,top)],.008*h,'oak')
  for j in range(7):
   t=.3+j*.1;cx=x+dx*t;cy=y+dy*t;zz=z+.25*h+(top-z-.25*h)*t;a=angle+j*2.2;length=R.uniform(.14,.24)*h;wid=length*.39
   ex=cx+math.cos(a)*length;ey=cy+math.sin(a)*length;ez=zz+.07*h
   vs=[(cx,cy,zz),(cx+math.cos(a)*length*.45-math.sin(a)*wid,cy+math.sin(a)*length*.45+math.cos(a)*wid,zz+.05*h),(ex,ey,ez),(cx+math.cos(a)*length*.45+math.sin(a)*wid,cy+math.sin(a)*length*.45-math.cos(a)*wid,zz+.04*h),(cx+math.cos(a)*length*.48,cy+math.sin(a)*length*.48,zz+.075*h)]
   mesh('Plant leaf',vs,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'leaf' if j%2 else 'leafBright',True)
for x,y,h in [(-3.13,4.24,1.7),(-3.5,-2,.3),(-3.5,2.85,.45),(3.72,-1.87,.31),(3.72,2.75,.38)]:plant(x,y,0 if h>1 else .995 if x<0 else 2.33,h)
for x,y in [(-.95,-1.35),(.25,3.46)]:plant(x+.18,y+.12,.765,.16)
lathe('Umbrella stand',(-1.04,-4.40,0),[(0,0),(.15,0),(.15,.5),(.14,.505),(.137,.025),(0,.025)],'black',32)
for i in range(3):
 x=-1.1+i*.065;curve('Umbrella handle',[(x,-4.4,.09),(x,-4.4,.83),(x+.03,-4.4,.91),(x+.09,-4.4,.87),(x+.09,-4.4,.81)],.009,'oak')
 lathe('Folded umbrella',(x,-4.4,.10),[(.012,0),(.035,.15),(.023,.57),(.008,.66)],'black',16)
# Small exterior set: authored shopfront modules, layered signs and leafy street window view.
box('Outside paving',(-10,0,-.1),(12,34,.14),'cement',.003)
for y in [-12,-5,2,9,16]:
 box('Opposite masonry',(-13,y,5.1),(5.5,6.7,10.2),'plaster',.03)
 for yy in [-2.1,0,2.1]:
  for zz in [2.0,5.0,7.8]:box('Opposite glass',(-10.23,y+yy,zz),(.012,1.6,1.9),'glass',.004)
 box('Opposite shop fascia',(-10.15,y,3.2),(.12,6.3,.6),'olive',.012)
 text('서울 책방' if y%2 else '골목 사진관',(-10.07,y,3.2),.24,'ceramic',math.pi/2)
 # Tall exterior trees are visible through the glazing, kept entirely outside the room.
 plant(-6.8,y,0,3.1)
print('CAFE_STAGE materials and lights',flush=True)
# Light and cameras; no generated scene image is used as a backdrop.
s.world=bpy.data.worlds.new('Daylight');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.69,.79,.91,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.42
sun=bpy.data.lights.new('Sun through windows','SUN');sun.energy=2.0;sun.angle=.065;ob=bpy.data.objects.new('Sun through windows',sun);s.collection.objects.link(ob);ob.rotation_euler=Vector((.75,.3,-.6)).to_track_quat('-Z','Y').to_euler()
def area(name,loc,power,size,color,target):
 l=bpy.data.lights.new(name,'AREA');l.energy=power;l.shape='DISK';l.size=size;l.color=color;o=bpy.data.objects.new(name,l);s.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Soft window bounce',(-3.65,.1,2.1),220,4,(.82,.9,1),(0,.1,1.2))
for y in [-.7,1.75]:area('Warm pendant pool',(2.2,y,2.18),38,.38,(1,.77,.46),(2.2,y,.95))
for x,y in [(-1.8,-1),(-1.8,3),(1.8,3)]:area('Ceiling spot',(x,y,2.88),30,.24,(1,.83,.62),(x,y,.6))
cd=bpy.data.cameras.new('Cafe eye level');camera=bpy.data.objects.new('Cafe eye level',cd);s.collection.objects.link(camera);s.camera=camera;cd.lens=22
poses={'interior':((.25,-3.7,1.65),(-.25,1.3,1.42),22),'counter':((-.05,-2.7,1.65),(2.5,1.25,1.18),29),'window':((1.0,2.15,1.65),(-3.2,-1.0,1.25),24)}
s.render.engine='CYCLES';s.cycles.samples=48;s.cycles.use_denoising=True;s.cycles.max_bounces=9;s.cycles.transmission_bounces=8;s.render.resolution_x=1600;s.render.resolution_y=1000;s.render.resolution_percentage=100;s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=94;s.view_settings.view_transform='AgX';s.view_settings.exposure=.3
# Texture hookup follows asset acquisition, with normal maps at restrained strength.
texroot=ROOT/'assets-src/textures/cc0/cafe-v2'
def link_pbr(material,prefix):
 candidates=list(texroot.rglob(prefix+'*Color*')) if texroot.exists() else []
 if not candidates:return
 m=M[material];bs=m.node_tree.nodes.get('Principled BSDF')
 for suffix,target in [('Color','Base Color'),('Roughness','Roughness'),('NormalGL','Normal')]:
  if suffix=='Color' and material in ('plaster','cement'):continue
  paths=list(texroot.rglob(prefix+'*'+suffix+'*'))
  if not paths:continue
  tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(paths[0]),check_existing=True)
  if suffix!='Color':tex.image.colorspace_settings.name='Non-Color'
  if suffix=='NormalGL':
   nm=m.node_tree.nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.10 if material in ('plaster','cement') else .25;m.node_tree.links.new(tex.outputs['Color'],nm.inputs['Color']);m.node_tree.links.new(nm.outputs[0],bs.inputs[target])
  else:m.node_tree.links.new(tex.outputs['Color'],bs.inputs[target])
# Asset ids may be overridden once the data agent's verified ledger is available.
link_pbr('oakLight','Wood049');link_pbr('oak','Wood049');link_pbr('plaster','Plaster004');link_pbr('cement','Concrete048')
# Source texture scales: Wood049 is declared as 0.8m square; other scales are authored.
for ob in s.objects:
 if ob.type=='MESH' and ob.data.materials and ob.data.materials[0].name in ('oak','oakLight'):uv_world(ob,1.25)
# Save the genuine editable scene; export after consolidating only repeated static meshes.
pose=poses['interior'];camera.location=pose[0];camera.rotation_euler=(Vector(pose[1])-camera.location).to_track_quat('-Z','Y').to_euler();cd.lens=pose[2]
print('CAFE_STAGE save and render',flush=True)
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'sanchaek-cafe-v2.blend'))
meta={'schemaVersion':1,'id':'cafe','name':'산책 카페','glb':'/assets/cafe-v2/cafe-v2.glb','floorY':.005,'walkBounds':{'minX':-3.65,'maxX':3.15,'minZ':-4.65,'maxZ':4.9},'spawn':[0,1.655,4.1],'lookAt':[-.4,1.3,-1.5],'spawns':{'entrance':{'position':[0,1.655,4.1],'lookAt':[-.4,1.3,-1.5]}},'orbit':{'target':[0,1.3,0],'alpha':1.0,'beta':1.25,'radius':7},'colliders':COLL,'collisionPolygons':[],'interactions':[{'id':'cafe-weather','label':'창밖 날씨와 실내 비교하기','position':[-2.55,0,-1.65],'radius':1.9,'action':'cafe-weather'},{'id':'cafe-rest','label':'쉬고 물 보충하기','position':[-2.45,0,3.4],'radius':1.6,'action':'cafe-rest'},{'id':'cafe-exit','label':'명동 가로로 나가기','position':[0,0,4.3],'radius':1.2,'targetZone':'myeongdong','targetSpawn':'from-cafe'}],'shelters':[{'id':'cafe-interior','center':[0,0,0],'width':8,'depth':10.2,'rainBlock':1,'windBlock':1,'shade':1,'indoors':True}],'viewpoints':[{'id':k,'label':{'interior':'입구에서','counter':'주문대 앞','window':'창가에서'}[k],'position':[p[0][0],p[0][2],-p[0][1]],'target':[p[1][0],p[1][2],-p[1][1]]} for k,p in poses.items()],'source':{'type':'research-led fictional cafe','referenceLedger':'data/processed/korean-cafe-reference-ledger.json','dimensions':'authored room 7.8x10m; equipment sized against manufacturer data','visualReview':'v2 first proof, not user approved'}}
(OUT/'cafe-v2.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
if '--render' in sys.argv:
 for name,p in (poses if '--all-views' in sys.argv else {'interior':poses['interior']}).items():
  camera.location=p[0];camera.rotation_euler=(Vector(p[1])-camera.location).to_track_quat('-Z','Y').to_euler();cd.lens=p[2];s.render.filepath=str(OUT/(name+'-v2.jpg'));bpy.ops.render.render(write_still=True)
# Apply modifiers and convert curves before joining by material; avoids thousands of draw calls.
bpy.ops.object.select_all(action='DESELECT')
convertibles=[ob for ob in s.objects if ob.type in ('MESH','CURVE','FONT')]
for ob in convertibles:ob.select_set(True)
bpy.context.view_layer.objects.active=convertibles[0];bpy.ops.object.convert(target='MESH')

groups={}
for ob in list(s.objects):
 if ob.type=='MESH' and ob.data.materials:groups.setdefault(ob.data.materials[0].name,[]).append(ob)
for name,objects in groups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for ob in objects:ob.select_set(True)
 bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name='CafeV2_'+name
bits=meshopt.EXP_FILTER_BITS
try:
 meshopt.EXP_FILTER_BITS=20;bpy.ops.export_scene.gltf(filepath=str(OUT/'cafe-v2.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=bits
report={'sourceBlend':str(SRC/'sanchaek-cafe-v2.blend'),'meshObjectsWeb':len(groups),'glbBytes':(OUT/'cafe-v2.glb').stat().st_size,'sha256':hashlib.sha256((OUT/'cafe-v2.glb').read_bytes()).hexdigest(),'renderViews':list(poses),'status':'research-led v2 proof; requires visual review'}
(ROOT/'reports/CAFE_V2_BUILD.json').write_text(json.dumps(report,indent=2));print('CAFE_V2_COMPLETE '+json.dumps(report))
