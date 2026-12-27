"""Seoul journey: source-backed Myeongdong shell, enterable fictional cafe, Namsan trail.
blender --background --python-exit-code 1 --python tools/blender/build_journey.py -- [zone] --render
"""
import bpy,json,math,random,sys,hashlib,importlib.util
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
from io_scene_gltf2.io.exp import meshopt

ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/journey';SRC=ROOT/'assets-src/blender/journey'
OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('primitives',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
GEO=json.loads((ROOT/'data/processed/geo/seoul-buildings.json').read_text())
R=random.Random(90926);META={};OBS=[];PROVENANCE=[];TREE_COUNT=0

def box(name,x,y,z,w,d,h,mat,angle=0):g.box(name,x,y,z,w,d,h,mat,angle)
def cyl(name,x,y,z,r,h,mat,n=24,r2=None):g.cylinder(name,x,y,z,r,h,mat,n,r2)
def rod(name,a,b,r,mat):g.rod(name,a,b,r,mat,7)
def obstacle(x,y,w,d):OBS.append({'x':x,'z':-y,'width':w,'depth':d})
def web(x,y,z=0):return [x,z,-y]
def action(id,label,x,y,z,kind=None,target=None,spawn=None,radius=4):
    p={'id':id,'label':label,'position':web(x,y,z),'radius':radius}
    if kind:p['action']=kind
    if target:p['targetZone']=target
    if spawn:p['targetSpawn']=spawn
    META['interactions'].append(p)
def sign(text,x,y,z,size=.45,angle=0):g.text_label(text,x,y,z,size,'white',angle)
def route_sign(text,x,y,z=0,angle=0):
    box('40_RoutePosts',x,y,z+1.4,.12,.12,2.8,'wood')
    box('40_RouteSigns',x,y,z+2.55,3.4,.18,.6,'teal',angle)
    sign(text,x+math.sin(angle)*.11,y-math.cos(angle)*.11,z+2.55,.3,angle)
def inside(x,y,ring):
    hit=False;j=len(ring)-1
    for i,a in enumerate(ring):
        b=ring[j]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
        j=i
    return hit
def extrusion(name,ring,h,mat,z=0):
    if ring[0]==ring[-1]:ring=ring[:-1]
    n=len(ring);vs=[(x,y,zz) for zz in (z,z+h) for x,y in ring];faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    pts=[Vector((x,y,z+h)) for x,y in ring];lookup={tuple(v):i+n for i,v in enumerate(pts)}
    faces.extend(tuple(v+n if isinstance(v,int) else lookup[tuple(v)] for v in tri) for tri in tessellate_polygon([pts]));g.add_geo(name,vs,faces,mat)
def strip(name,points,width,mat,height=lambda y:0):
    for a,b in zip(points,points[1:]):
        dx,dy=b[0]-a[0],b[1]-a[1];length=math.hypot(dx,dy);nx,ny=-dy/length*width/2,dx/length*width/2
        vs=[(a[0]-nx,a[1]-ny,height(a[1])+.14),(b[0]-nx,b[1]-ny,height(b[1])+.14),(b[0]+nx,b[1]+ny,height(b[1])+.14),(a[0]+nx,a[1]+ny,height(a[1])+.14)]
        g.add_geo(name,vs,[(0,1,2,3)],mat)
    for x,y in points:cyl(name,x,y,height(y)+.09,width/2,.1,mat,24)

def load_tree_meshes():
    with bpy.data.libraries.load(str(ROOT/'assets-src/blender/cityhall/versions/seoul_plaza-before-grass.blend'),link=False) as (source,dest):
        dest.meshes=[n for n in source.meshes if n.startswith('Tree_')]
    return {i:[m for m in dest.meshes if m and m.name.startswith(f'Tree_{i}_')] for i in range(3)}
TREES={}
def tree(x,y,z=0,scale=1,pine=False):
    global TREE_COUNT
    TREE_COUNT+=1
    if pine:
        rod('EVERGREEN_TRUNKS',(x,y,z),(x+.4*scale,y,z+8*scale),.19*scale,'wood')
        for i in range(5):
            a=i*2.399;zz=z+(6+i*.55)*scale;px=x+math.cos(a)*2.1*scale;py=y+math.sin(a)*2.1*scale
            rod('EVERGREEN_BRANCHES',(x,y,zz-2*scale),(px,py,zz),.085*scale,'wood')
            g.ellipsoid('EVERGREEN_CANOPY',px,py,zz,(2.5*scale,1.75*scale,.85*scale),'leafDark',12,6)
    else:
        for mesh in TREES[TREE_COUNT%3]:
            role='DECIDUOUS_LEAVES' if 'leaf' in mesh.name else 'DECIDUOUS_BRANCHES'
            ob=bpy.data.objects.new(f'{role}_{TREE_COUNT:03}_{mesh.name}',mesh);bpy.context.collection.objects.link(ob);ob.location=(x,y,z);ob.rotation_euler.z=R.random()*math.tau;ob.scale=(scale,scale,scale)
    obstacle(x,y,.65*scale,.65*scale)

def shelter(x,y,z,id,indoor=False):
    w,d=9,7
    box('40_ShelterFloor',x,y,z+.1,w,d,.2,'stone')
    for xx in [-4,4]:
        for yy in [-3,3]:cyl('40_ShelterPosts',x+xx,y+yy,z+1.5,.14,3,'wood',10)
    box('40_ShelterRoof',x,y,z+3.25,10,8,.35,'tileRoof')
    g.bench(x-2,y+1,z+.2);g.bench(x+2,y+1,z+.2)
    META['shelters'].append({'id':id,'center':web(x,y,z),'width':w,'depth':d,'rainBlock':1,'windBlock':.2,'shade':1,'indoors':indoor})

def context_city(y_shift=-180):
    zone=next(z for z in GEO['zones'] if z['id']=='city')
    for b in zone['buildings']:
        ring=[[p[0],p[1]+y_shift] for p in b['ringsLocalXY'][0]];xs=[p[0] for p in ring];ys=[p[1] for p in ring];x=(min(xs)+max(xs))/2;y=(min(ys)+max(ys))/2
        if abs(x)<57 or abs(x)>320 or abs(y)>370:continue
        if (max(xs)-min(xs))*(max(ys)-min(ys))<45:continue
        extrusion('30_OSM_Background',ring,b['heightM'],'concrete' if len(PROVENANCE)%2 else 'plaster')
        PROVENANCE.append({'id':b['id'],'heightSource':b['heightSource'],'translation':[0,y_shift,0]})
        if abs(x)<185 and abs(y)<225:obstacle(x,y,max(xs)-min(xs),max(ys)-min(ys))

def myeongdong():
    box('10_Ground',0,0,-.35,760,820,.4,'stone')
    box('10_PedestrianStreet',0,0,.06,25,360,.12,'paving')
    for y in [-92,36,135]:box('10_SideStreets',0,y,.065,270,12,.13,'paving')
    # Different buildings, horizontal and vertical Hangul signs, awnings and side lanes.
    labels=['서울 책방','골목 사진관','생활 상점','명동 공방','도시 산책','여행 문구','빛 사진실','작은 서점']
    for side in [-1,1]:
        for i,y in enumerate(range(-157,163,27)):
            if any(abs(y-cross)<14 for cross in [-92,36,135]):continue
            if side==1 and 40<y<90:continue
            x=side*27;hh=R.choice([14,17,21,25,29]);g.building(x,y,24,22,hh,i+(side+1)*2,'20_Foreground')
            obstacle(x,y,24,22)
            face=x-side*12.15
            box('40_ShopSigns',face,y,3.95,.18,7.4,1.1,'teal' if i%3 else 'red')
            # Front faces the street; title always reads on the outside face.
            sign(labels[i%len(labels)],face-side*.11,y,3.95,.53,-math.pi/2 if side>0 else math.pi/2)
            box('40_VerticalSigns',face-side*.2,y+7,7.6,.25,1.6,5,'ivory')
            for k,ch in enumerate(('명동공방' if i%2 else '사진책방')):
                g.text_label(ch,face-side*.34,y+7,9.1-k*.75,.62,'teal',-math.pi/2 if side>0 else math.pi/2)
    context_city()
    # Accepted source footprint is selected before modeling, with a recorded layout translation.
    b=next(b for b in next(z for z in GEO['zones'] if z['id']=='city')['buildings'] if b['id']=='osm-way-358304735')
    ring=[[p[0]+7.123,p[1]-193.358] for p in b['ringsLocalXY'][0]]
    extrusion('20_CafeCandidateShell',ring,b['heightM'],'brick')
    xs=[p[0] for p in ring];ys=[p[1] for p in ring]
    obstacle((min(xs)+max(xs))/2,(min(ys)+max(ys))/2,max(xs)-min(xs),max(ys)-min(ys))
    for yy in [58,63,68,73]:
        box('20_CafeWindows',14.5,yy,1.8,.08,3.5,2.7,'glassLight')
        for zz in [5.2,8.5,11.2]:box('20_CafeUpperWindows',14.5,yy,zz,.08,2.3,1.8,'glass')
    box('20_CafeAwning',13.4,65,3.3,3.2,19,.22,'teal')
    box('20_CafeSign',14.25,65,4.05,.22,10,.9,'teal');sign('산책 카페',14.1,65,4.05,.58,-math.pi/2)
    for yy in [59,70]:g.bench(11.9,yy,.13,-math.pi/2)
    action('cafe-door','산책 카페 들어가기',11.7,64,.2,target='cafe',spawn='entrance',radius=4)
    PROVENANCE.append({'id':b['id'],'role':'fictional cafe shell','translation':[7.123,-193.358,0],'heightSource':b['heightSource'],'interior':'authored 12x14m ground-floor room, no tenant claim'})
    for i,y in enumerate(range(-145,161,38)):
        tree(-10.5,y,.14,.8);g.lamp(10.5,y-7,.14)
    for y in range(-168,170,12):
        for x in [-12,12]:cyl('40_Bollards',x,y,.52,.10,.8,'metal',8)
    shelter(-33,-38,.15,'myeongdong-awning')
    route_sign('명동 가로  ·  남산 ↓',-7,108,.15,math.pi)
    route_sign('남산으로',0,-171,.15,math.pi)
    route_sign('서울광장으로',0,174,.15)
    action('street-sign','명동 길 표지 살펴보기',-7,107,.2,kind='myeongdong-sign',radius=5)
    box('40_WeatherBoard',7,153,1.7,2.5,.25,2.5,'dark');sign('명동 · 탐험 날씨',7,153.15,2.5,.23,math.pi)
    action('to-cityhall','서울광장으로 이동',0,173,.2,target='cityhall',spawn='from-myeongdong',radius=7)
    action('to-namsan','남산으로 이동',0,-173,.2,target='namsan',spawn='from-myeongdong',radius=7)
    META.update({'walkBounds':{'minX':-170,'maxX':170,'minZ':-185,'maxZ':185},'floorY':.15,'spawn':web(0,161,1.8),'lookAt':web(0,100,3),'orbit':{'target':web(0,30,9),'alpha':1.0,'beta':1.05,'radius':185},
        'spawns':{'from-cityhall':{'position':web(0,162,1.8),'lookAt':web(0,110,3)},'from-namsan':{'position':web(0,-158,1.8),'lookAt':web(0,-100,3)},'from-cafe':{'position':web(11.5,64,1.8),'lookAt':web(0,64,1.8)}},
        'viewpoints':[{'id':'street','label':'명동 가로','position':web(0,146,1.8),'target':web(0,45,4)},{'id':'cafe','label':'카페 앞','position':web(4,70,1.8),'target':web(14,65,2.4)}]})
    return ((0,156,6),(0,45,7),25)

def hill(y):return max(0,min(60,(280-y)*.095))
def namsan_tower(x,y,z):
    profile=[(0,8.5),(24,8),(28,11),(33,11),(37,6.5),(46,6.5),(49,10),(52,10),(57,4.9),(128,4),(132,9),(138,13.5),(150,13.5),(155,10),(158,6),(176,3.4),(181,2.4),(213,1),(236.7,.18)]
    for i,((a,r1),(b,r2)) in enumerate(zip(profile,profile[1:])):cyl('30_NamsanTower',x,y,z+(a+b)/2,r1,b-a,'towerGlass' if i in (11,12,13) else 'tower',48,r2)
    for zz,rr in [(28,11.2),(33,11.2),(49,10.3),(52,10.3),(138,13.7),(144,13.7),(150,13.7),(176,3.6)]:cyl('30_TowerRings',x,y,z+zz,rr,.5,'ivory',48)
    for i in range(36):
        a=i*math.tau/36;rod('30_ObservationFrames',(x+13.6*math.cos(a),y+13.6*math.sin(a),z+138),(x+13.6*math.cos(a),y+13.6*math.sin(a),z+150),.09,'metal')
    for zz in range(187,232,7):cyl('30_Antenna',x,y,z+zz,1.0,.7,'red' if zz%2 else 'white',16)
    cyl('30_TowerBase',x,y,z+2.5,19,5,'stone',48);cyl('30_TowerBase',x,y,z+5.1,20,.3,'ivory',48)
    obstacle(x,y,37,37)

def pavilion(x,y,z):
    # Octagonal floor and curved tiled eaves, deliberately separate from generic shelters.
    cyl('30_PavilionBase',x,y,z+.2,7,.4,'stone',8)
    cyl('30_PavilionFloor',x,y,z+.48,6.6,.25,'paving',8)
    for i in range(8):
        a=i*math.tau/8+math.pi/8;px=x+5.2*math.cos(a);py=y+5.2*math.sin(a)
        cyl('30_PavilionColumns',px,py,z+2.3,.19,3.6,'red',12)
        b=(i+1)*math.tau/8+math.pi/8;rod('30_PavilionDancheong',(px,py,z+3.8),(x+5.2*math.cos(b),y+5.2*math.sin(b),z+3.8),.17,'teal')
    radii=[(7.8,4.15),(6.0,4.1),(4.0,4.65),(1.4,6.0),(.25,6.35)]
    vs=[(x+r*math.cos(i*math.tau/8+math.pi/8),y+r*math.sin(i*math.tau/8+math.pi/8),z+zz) for r,zz in radii for i in range(8)]
    faces=[(j*8+i,j*8+(i+1)%8,(j+1)*8+(i+1)%8,(j+1)*8+i) for j in range(len(radii)-1) for i in range(8)]
    g.add_geo('30_PavilionRoof',vs,faces,'tileRoof',True)
    for i in range(8):
        a=i*math.tau/8+math.pi/8
        for (r1,z1),(r2,z2) in zip(radii,radii[1:]):rod('30_RoofRidges',(x+r1*math.cos(a),y+r1*math.sin(a),z+z1),(x+r2*math.cos(a),y+r2*math.sin(a),z+z2),.09,'metal')
    cyl('30_PavilionFinial',x,y,z+6.6,.28,.7,'metal',16)
    g.bench(x-2,y+2,z+.6);g.bench(x+2,y+2,z+.6)
    META['shelters'].append({'id':'palgakjeong','center':web(x,y,z),'width':10,'depth':10,'rainBlock':1,'windBlock':.2,'shade':1,'indoors':False})
    action('pavilion-rest','팔각정에서 쉬기',x,y,z+.5,kind='pavilion-rest',radius=6)

def namsan():
    nx,ny=44,64;vs=[]
    for j in range(ny+1):
        y=-350+j*700/ny
        for i in range(nx+1):
            x=-280+i*560/nx;outside=max(0,abs(x)-215)*.14
            vs.append((x,y,hill(y)-.08+outside))
    faces=[(j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    g.add_geo('10_NamsanGround',vs,faces,'grass',True)
    main=[(0,280),(0,225),(-35,180),(-40,100),(20,50),(35,-20),(0,-90),(0,-165),(0,-211)]
    alternate=[(-35,180),(-85,137),(-102,62),(-81,-10),(0,-90)]
    strip('10_MainTrail',main,8,'paving',hill);strip('10_ShadeTrail',alternate,5,'soil',hill)
    plaza=[(-56,-142),(63,-142),(63,-228),(-56,-228)]
    verts=[(x,y,hill(y)+.17) for x,y in plaza];g.add_geo('10_TowerPlaza',verts,[(0,3,2,1)],'paving')
    namsan_tower(0,-245,hill(-245));pavilion(-29,-182,hill(-182))
    shelter(28,48,hill(48),'trail-shelter')
    META['shadeAreas']=[{'x':-83,'z':-75,'width':52,'depth':175}]
    action('shade-observe','그늘과 열린 길 비교하기',-86,73,hill(73),kind='namsan-shade',radius=11)
    route_sign('그늘길 ←  ·  타워 ↓',-31,180,hill(180),math.pi)
    route_sign('그늘 관찰',-85,70,hill(70),math.pi)
    route_sign('팔각정 · 타워',0,-130,hill(-130),math.pi)
    # Forest canopies leave the two trails visibly legible and maintain a clear tower view.
    for j in range(39):
        y=-306+j*16
        for i in range(27):
            x=-215+i*16.5+R.uniform(-4,4);yy=y+R.uniform(-7,7)
            if abs(x)<72 and yy<-130:continue
            if abs(x)<53:continue
            if -119<x<-63 and -36<yy<165:continue
            if R.random()<.22:continue
            tree(x,yy,hill(yy),R.uniform(.92,1.42),pine=(i+j)%3==0)
    for x,y in [(-15,240),(-52,160),(-57,109),(37,81),(51,12),(15,-72),(-64,137),(-105,120),(-116,62),(-98,10),(-64,-41)]:tree(x,y,hill(y),1.12,pine=x<-70)
    for x,y in [(-5,234),(-44,124),(27,52),(-94,70),(41,-25),(10,-112),(43,-178)]:g.bench(x,y,hill(y)+.1);g.lamp(x+2,y,hill(y))
    for y in range(-221,-145,5):
        for x in [-55,62]:
            cyl('40_PlazaRail',x,y,hill(y)+.7,.06,1.15,'metal',8)
            rod('40_PlazaRail',(x,y,hill(y)+1.2),(x,y+5,hill(y+5)+1.2),.045,'metal')
    # Season-only assets: litter and small blossom accents, never forced winter snow.
    for i in range(800):
        x=R.uniform(-45,45);y=R.uniform(-120,225);z=hill(y)+.19;a=R.random()*math.tau
        g.add_geo('AUTUMN_LITTER',[(x,y,z),(x+.16*math.cos(a),y+.16*math.sin(a),z),(x+.11*math.cos(a+.9),y+.11*math.sin(a+.9),z)],[(0,1,2)],'yellow' if i%2 else 'red')
    for x,y in [(-15,240),(37,81),(15,-72)]:
        for _ in range(20):g.ellipsoid('SPRING_BLOSSOMS',x+R.uniform(-2.4,2.4),y+R.uniform(-2.4,2.4),hill(y)+R.uniform(6.4,9),(.36,.32,.28),'blossom',8,4)
    for i in range(55):
        x=R.uniform(-650,650);y=R.uniform(400,680);hh=R.uniform(15,65);box('30_DistantSeoul',x,y,-20+hh/2,R.uniform(12,26),R.uniform(12,24),hh,'concrete')
    action('to-myeongdong','명동으로 이동',0,290,hill(290),target='myeongdong',spawn='from-namsan',radius=8)
    action('tower-visit','타워 광장 둘러보기',0,-181,hill(-181),kind='tower-visit',radius=25)
    action('tower-photo','남산타워 사진 남기기',17,-169,hill(-169),kind='tower-photo',radius=23)
    META.update({'walkBounds':{'minX':-215,'maxX':215,'minZ':-302,'maxZ':285},'floorY':.17,'terrain':{'kind':'slope','northOffset':-280,'slope':-.095,'maxHeight':60},
        'spawn':web(0,276,hill(276)+1.82),'lookAt':web(-10,205,hill(205)+4),'orbit':{'target':web(0,-70,70),'alpha':-1.0,'beta':1.0,'radius':430},
        'spawns':{'from-myeongdong':{'position':web(0,276,hill(276)+1.82),'lookAt':web(-10,205,hill(205)+4)}},
        'viewpoints':[{'id':'entrance','label':'숲길 입구','position':web(0,270,hill(270)+1.82),'target':web(-10,205,hill(205)+4)}, {'id':'shade','label':'그늘길','position':web(-86,82,hill(82)+1.82),'target':web(-86,60,hill(60)+2)}, {'id':'tower','label':'타워 광장','position':web(16,-164,hill(-164)+1.82),'target':web(0,-245,hill(-245)+135)}],
        'tower':{'position':web(0,-245,hill(-245)),'anchors':[web(0,-245,hill(-245)+132),web(0,-245,hill(-245)+150),web(0,-245,hill(-245)+190)]},
        'source':{'terrain':'authored 9.5% accessible grade, not measured DEM','towerOverallHeightM':236.7,'towerParts':'photo-based authored profile','pathLengthM':sum(math.dist(a,b) for a,b in zip(main,main[1:]))}})
    return ((90,60,95),(0,-200,142),23)

def cafe():
    box('10_CafeFloor',0,0,0,12,14,.16,'wood')
    box('20_CafeWall',0,7,1.9,12,.25,3.8,'ivory');box('20_CafeWall',6,0,1.9,.25,14,3.8,'plaster')
    for x in [-3.5,3.5]:box('20_EntranceWall',x,-7,1.9,5,.25,3.8,'ivory')
    box('20_EntranceLintel',0,-7,3.4,2,.25,.8,'wood')
    box('20_WindowSill',-6,0,.48,.25,14,.96,'ivory');box('20_WindowLintel',-6,0,3.5,.25,14,.6,'ivory')
    for yy in [-6.8,-3.5,0,3.5,6.8]:box('20_WindowFrames',-6,yy,2.05,.26,.12,2.2,'wood')
    box('20_CafeCeiling',0,0,3.92,12.3,14.3,.24,'ivory')
    for xx in [-3.8,0,3.8]:box('40_CeilingLamps',xx,0,3.76,1.2,.55,.08,'lampWarm')
    box('40_Counter',3.4,3.4,.55,4,1.4,1.1,'wood');box('40_Countertop',3.4,3.4,1.14,4.2,1.6,.12,'stone')
    box('40_CoffeeMachine',4.2,3.5,1.54,1,.6,.65,'metal');cyl('40_WaterDispenser',2.2,3.3,1.58,.2,.75,'glassLight',16)
    obstacle(3.4,3.4,4,1.4)
    for x,y in [(-3.5,-3),(-3.5,1.5),(2,-3.5),(1.1,.1)]:
        cyl('40_CafeTables',x,y,.8,.68,.10,'wood',24);cyl('40_TableLegs',x,y,.4,.08,.8,'metal',12)
        for yy in [-.95,.95]:
            box('40_ChairSeat',x,y+yy,.46,.55,.55,.09,'wood')
            box('40_ChairBack',x,y+yy+(.24 if yy>0 else -.24),.77,.55,.07,.58,'wood')
            for xx in [-.21,.21]:
                for dy in [-.21,.21]:cyl('40_ChairLegs',x+xx,y+yy+dy,.22,.024,.44,'metal',6)
        obstacle(x,y,1.4,2.8)
        cyl('40_Cups',x+.18,y,.89,.065,.14,'white',12)
    box('40_NoticeBoard',5.82,-.2,2.0,.06,3.4,1.4,'teal')
    sign('산책 카페',0,6.82,2.75,.58)
    sign('쉬어 가요',0,6.81,1.95,.32)
    # Open windows show a small exterior slice; the full Myeongdong map is unloaded.
    box('10_OutsideStreet',-20,0,-.07,28,45,.12,'paving')
    for y in [-15,10]:
        g.building(-33,y,12,18,17,1,'30_WindowStreet');tree(-13,y,0,.8)
    META['shelters']=[{'id':'cafe-interior','center':[0,0,0],'width':12,'depth':14,'rainBlock':1,'windBlock':1,'shade':1,'indoors':True}]
    action('cafe-weather','창밖 날씨와 실내 비교하기',-4.8,4.5,.2,kind='cafe-weather',radius=3)
    action('cafe-rest','쉬고 물 보충하기',2.2,2.3,.2,kind='cafe-rest',radius=3)
    action('cafe-exit','명동 가로로 나가기',0,-6.3,.15,target='myeongdong',spawn='from-cafe',radius=2)
    META.update({'walkBounds':{'minX':-5.7,'maxX':5.7,'minZ':-6.7,'maxZ':6.7},'floorY':.08,'spawn':[0,1.73,5.4],'lookAt':[-2,1.5,0],
        'spawns':{'entrance':{'position':[0,1.73,5.4],'lookAt':[-2,1.5,0]}},'orbit':{'target':[0,1,0],'alpha':1.0,'beta':1.25,'radius':10},
        'viewpoints':[{'id':'window','label':'창가','position':[-4.7,1.73,-4.2],'target':[-9,1.5,-3]}],
        'source':{'shellOsmId':'osm-way-358304735','interior':'authored fictional 12x14m cafe; no verified real tenant or floor plan'}})
    return ((4.9,-5.8,2.4),(-2,2,1.25),20)

def lights_and_camera(pose):
    s=bpy.context.scene;s.world=bpy.data.worlds.new('Journey daylight');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.55,.70,.85,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.55
    light=bpy.data.lights.new('Sun','SUN');light.energy=2.5;light.angle=.075;ob=bpy.data.objects.new('Sun',light);s.collection.objects.link(ob);ob.rotation_euler=Vector((.35,.65,-1)).to_track_quat('-Z','Y').to_euler()
    if META['id']=='cafe':
        for x in [-3.5,2.5]:
            l=bpy.data.lights.new('Warm cafe light','AREA');l.energy=180;l.color=(1,.78,.52);l.size=3;o=bpy.data.objects.new('Warm cafe light',l);s.collection.objects.link(o);o.location=(x,0,3.65)
    cd=bpy.data.cameras.new('Preview');c=bpy.data.objects.new('Preview',cd);s.collection.objects.link(c);s.camera=c;c.location=pose[0];c.rotation_euler=(Vector(pose[1])-c.location).to_track_quat('-Z','Y').to_euler();cd.lens=pose[2]
    s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True;s.cycles.max_bounces=5
    s.render.resolution_x=1440;s.render.resolution_y=900;s.render.resolution_percentage=100;s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=90;s.view_settings.view_transform='AgX';s.view_settings.exposure=.25

def build(zone,render):
    global META,TREES,TREE_COUNT
    g.setup();R.seed(90926);OBS.clear();PROVENANCE.clear();TREE_COUNT=0
    g.material('blossom',(.77,.49,.52));g.material('lampWarm',(1,.72,.40),emission=1.3)
    META={'schemaVersion':1,'id':zone,'name':{'myeongdong':'명동 가로','namsan':'남산공원','cafe':'산책 카페'}[zone],'glb':f'/assets/journey/{zone}.glb','colliders':OBS,'collisionPolygons':[],'interactions':[],'shelters':[]}
    TREES=load_tree_meshes();pose={'myeongdong':myeongdong,'namsan':namsan,'cafe':cafe}[zone]()
    g.flush();META['colliders']=OBS.copy()
    (OUT/f'{zone}.json').write_text(json.dumps(META,ensure_ascii=False,indent=2))
    lights_and_camera(pose);bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/f'{zone}.blend'))
    bits=meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS=20
        bpy.ops.export_scene.gltf(filepath=str(OUT/f'{zone}.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_gpu_instances=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
    finally:meshopt.EXP_FILTER_BITS=bits
    if render:
        for ob in bpy.context.scene.objects:
            if 'SPRING_BLOSSOMS'in ob.name or 'AUTUMN_LITTER'in ob.name:ob.hide_render=True
        bpy.context.scene.render.filepath=str(OUT/f'{zone}-summer.jpg');bpy.ops.render.render(write_still=True)
    s=bpy.context.scene;report={'zone':zone,'meshObjects':sum(o.type=='MESH' for o in s.objects),'trianglesWithInstances':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in s.objects if o.type=='MESH'),'glbBytes':(OUT/f'{zone}.glb').stat().st_size,'sha256':hashlib.sha256((OUT/f'{zone}.glb').read_bytes()).hexdigest(),'treeCount':TREE_COUNT,'source':PROVENANCE,'status':'first authored journey scene, not a surveyed reconstruction','blenderVersion':bpy.app.version_string,'precisionBits':20}
    (ROOT/f'reports/JOURNEY_MODEL_{zone}.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print('JOURNEY_ASSET '+json.dumps({k:v for k,v in report.items() if k!='source'}))

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--'in sys.argv else [];zones=[x for x in args if x in ('myeongdong','namsan','cafe')] or ['myeongdong','namsan','cafe']
    for z in zones:build(z,'--render'in args)
