"""ARCHIVED SMALL BLOCKOUT: predates the approved broad Seoul journey.
Run only with --legacy-draft for coordinate/export regression; not the current world plan.

Hand-designed foreground and real OSM background are kept separate in the source.
Coordinates authored here are metres, Blender X east/Y north/Z up; glTF is Y-up.
"""
import bpy
import json
import math
import random
import hashlib
import sys
from pathlib import Path
from mathutils import Vector
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets-src/blender/drafts'
SRC = ROOT / 'assets-src/blender/drafts'
TEX = ROOT / 'assets-src/textures'
for path in (OUT, SRC, TEX, ROOT / 'reports'):
    path.mkdir(parents=True, exist_ok=True)
RNG = random.Random(904)
MATS = {}
GEOS = {}
COLLIDERS = []
SHELTERS = []
INTERACTIONS = []
SOURCE_FEATURES = []

def material(name, color, roughness=.8, metal=0, texture=None, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*color, 1)
    bs.inputs['Roughness'].default_value = roughness
    bs.inputs['Metallic'].default_value = metal
    if emission:
        bs.inputs['Emission Color'].default_value = (*color, 1)
        bs.inputs['Emission Strength'].default_value = emission
    if texture:
        tex = m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(texture), check_existing=True)
        m.node_tree.links.new(tex.outputs['Color'], bs.inputs['Base Color'])
    MATS[name] = m
    return name

def tile(name, base, kind):
    n=256
    rng=np.random.default_rng(418)
    y,x=np.mgrid[0:n,0:n]
    v=rng.normal(0,.023,(n,n))
    if kind=='paving':
        gap=((y%64)<2)|(((x+(y//64%2)*64)%128)<2)
        v+=np.where(gap,-.16,0)
        v+=((x//128+y//64)%3-1)*.014
    elif kind=='brick':
        gap=(y%32<2)|((x+(y//32%2)*32)%64<2)
        v+=np.where(gap,.10,0)
    elif kind=='wood':
        v+=np.sin(x*.25+np.sin(y*.03))*0.035
    a=np.ones((n,n,4),dtype=np.float32)
    a[:,:,:3]=np.clip(np.array(base)[None,None,:]+v[:,:,None],0,1)
    im=bpy.data.images.new(name,width=n,height=n)
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw=str(TEX/f'{name}.png')
    im.file_format='PNG'; im.save()
    return TEX/f'{name}.png'

def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear(); GEOS.clear(); COLLIDERS.clear(); SHELTERS.clear(); INTERACTIONS.clear(); SOURCE_FEATURES.clear()
    RNG.seed(904)
    bpy.context.scene.unit_settings.system='METRIC'
    bpy.context.scene.unit_settings.scale_length=1
    material('stone',(.64,.67,.65),texture=tile('seoul-granite',(.64,.67,.65),'paving'))
    material('paving',(.73,.74,.69),texture=tile('walk-paving',(.73,.74,.69),'paving'))
    material('asphalt',(.30,.34,.34),texture=tile('street-asphalt',(.30,.34,.34),'noise'))
    material('brick',(.43,.29,.23),texture=tile('city-brick',(.43,.29,.23),'brick'))
    material('wood',(.36,.25,.16),texture=tile('shelter-timber',(.36,.25,.16),'wood'))
    for name,color in {
      'plaster':(.72,.72,.65),'ivory':(.86,.84,.76),'concrete':(.55,.59,.57),
      'dark':(.09,.16,.15),'glass':(.17,.31,.32),'glassLight':(.37,.49,.49),
      'metal':(.29,.34,.32),'white':(.91,.92,.87),'yellow':(.90,.67,.25),
      'teal':(.13,.35,.31),'grass':(.23,.36,.20),'soil':(.38,.32,.23),
      'leafDark':(.10,.27,.15),'leafMid':(.21,.38,.18),'leafLight':(.33,.47,.23),
      'tileRoof':(.16,.22,.21),'red':(.49,.23,.18),'tower':(.85,.85,.80),
      'towerGlass':(.32,.44,.44),'cloud':(.90,.92,.88)
    }.items(): material(name,color,.42 if 'glass' in name.lower() else .83,.18 if name in ('metal','glass') else 0)

def add_geo(name, verts, faces, mat, smooth=False):
    key=(name,mat,smooth)
    if key not in GEOS: GEOS[key]=[[],[]]
    vs,fs=GEOS[key]; start=len(vs)
    vs.extend(verts); fs.extend(tuple(start+i for i in f) for f in faces)

def box(name,x,y,z,w,d,h,mat,angle=0):
    ca,sa=math.cos(angle),math.sin(angle)
    vs=[]
    for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
        xx=a*w/2; yy=b*d/2
        vs.append((x+xx*ca-yy*sa,y+xx*sa+yy*ca,z+c*h/2))
    add_geo(name,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)

def cylinder(name,x,y,z,r,depth,mat,n=16,r2=None):
    r2=r if r2 is None else r2
    vs=[(x+rr*math.cos(i*math.tau/n),y+rr*math.sin(i*math.tau/n),zz) for zz,rr in [(z-depth/2,r),(z+depth/2,r2)] for i in range(n)]
    fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    fs += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    add_geo(name,vs,fs,mat,True)

def rod(name,a,b,r,mat,n=7):
    a=Vector(a); b=Vector(b); axis=(b-a).normalized()
    right=axis.cross(Vector((0,1,0)) if abs(axis.y)<.95 else Vector((1,0,0))).normalized()
    up=axis.cross(right)
    vs=[tuple(p+r*(math.cos(i*math.tau/n)*right+math.sin(i*math.tau/n)*up)) for p in [a,b] for i in range(n)]
    fs=[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    add_geo(name,vs,fs,mat,True)

def ellipsoid(name,x,y,z,scale,mat,n=10,rings=6):
    vs=[]
    for j in range(rings+1):
        phi=math.pi*j/rings
        for i in range(n):
            a=math.tau*i/n
            vs.append((x+scale[0]*math.sin(phi)*math.cos(a),y+scale[1]*math.sin(phi)*math.sin(a),z+scale[2]*math.cos(phi)))
    fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(rings) for i in range(n)]
    add_geo(name,vs,fs,mat,True)

def text_label(label,x,y,z,size=.45,mat='white',angle=0):
    curve=bpy.data.curves.new('Korean sign',type='FONT'); curve.body=label
    curve.size=size; curve.align_x='CENTER'; curve.align_y='CENTER'; curve.extrude=.002
    fontpath=Path('/System/Library/Fonts/Supplemental/AppleGothic.ttf')
    if fontpath.exists(): curve.font=bpy.data.fonts.load(str(fontpath),check_existing=True)
    ob=bpy.data.objects.new('ART_sign_'+label,curve); bpy.context.collection.objects.link(ob)
    ob.location=(x,y,z); ob.rotation_euler=(math.pi/2,0,angle)
    ob.data.materials.append(MATS[mat])
    bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); ob.select_set(False)

def obstacle(x,y,w,d): COLLIDERS.append({'x':x,'z':-y,'width':w,'depth':d})
def interaction(id,label,x,y,z=0,radius=4): INTERACTIONS.append({'id':id,'label':label,'position':[x,z,-y],'radius':radius})

def tree(x,y,z=0,scale=1):
    h=RNG.uniform(5.7,8)*scale
    cylinder('50_tree_trunks',x,y,z+h*.35,.17*scale,h*.7,'wood',9,r2=.10*scale)
    for i in range(5):
        a=i*math.tau/5+RNG.random()*.4
        end=(x+math.cos(a)*1.35*scale,y+math.sin(a)*1.35*scale,z+h*.8)
        rod('50_tree_branches',(x,y,z+h*.44),end,.065*scale,'wood')
    for i in range(7):
        a=i*2.39996
        cx=x+math.cos(a)*1.2*scale; cy=y+math.sin(a)*1.2*scale
        cz=z+h+(i%3-.6)*.60*scale
        ellipsoid('50_canopy',cx,cy,cz,(1.55*scale,1.4*scale,1.65*scale),['leafDark','leafMid','leafLight'][i%3])
    obstacle(x,y,.55*scale,.55*scale)

def bench(x,y,z=0,angle=0):
    for yy,zz in [(0,.48),(.31,.91)]:
        for k in range(4):
            xx=0; yoff=yy+(k-.5)*.095 if zz<.5 else yy
            zoff=zz if zz<.5 else zz+(k-1.5)*.11
            box('40_bench',x- yoff*math.sin(angle),y+yoff*math.cos(angle),z+zoff,2,.085,.08,'wood',angle)
    for xx in [-.76,.76]:
        rod('40_bench',(x+xx*math.cos(angle),y+xx*math.sin(angle)-.2,z),(x+xx*math.cos(angle),y+xx*math.sin(angle)+.2,z+.5),.055,'metal')

def lamp(x,y,z=0):
    cylinder('40_lamps',x,y,z+2.75,.09,5.5,'dark',10)
    box('40_lamps',x+.4,y,z+5.4,1.1,.18,.12,'dark')
    box('40_lamps',x+.55,y,z+5.32,.5,.15,.03,'ivory')

def building(x,y,w,d,h,idx,group='20_city'):
    color=['plaster','brick','ivory','concrete'][idx%4]
    box(group,x,y,h/2,w,d,h,color)
    box(group,x,y,h+.13,w+.4,d+.4,.26,'ivory')
    box(group,x,y,.45,w+.12,d+.12,.9,'stone')
    # Primary facade faces the street; side details still make the arrival readable.
    side=-1 if x>0 else 1
    face=x+side*(w/2+.018)
    for level in range(max(1,int((h-3)/3))):
        zz=4.5+level*3
        if zz+1>h:continue
        for k in range(max(2,int(d/2.8))):
            yy=y-d/2+1.5+k*2.8
            box(group+'_windows',face,yy,zz,.07,1.5,1.8,'glass' if (idx+k+level)%3 else 'glassLight')
            box(group+'_trim',face+side*.045,yy,zz-1,.16,1.8,.12,'ivory')
            box(group+'_trim',face+side*.045,yy,zz,.10,.07,1.8,'metal')
    for k in range(max(2,int(w/2.8))):
        xx=x-w/2+1.4+k*2.8
        for level in range(max(1,int((h-3)/3))):
            zz=4.5+level*3
            if zz+1>h:continue
            box(group+'_windows',xx,y-d/2-.015,zz,1.5,.07,1.8,'glassLight')
    box(group+'_storefront',face+side*.03,y,1.6,.08,d-1.4,2.2,'glass')
    for yy in [-d/2+.5,0,d/2-.5]: box(group+'_trim',face+side*.1,y+yy,1.7,.12,.13,2.8,'dark')
    box(group+'_awning',face+side*.65,y,3.05,1.8,d+.4,.18,'teal' if idx%2 else 'ivory')
    box(group+'_roof',x+w*.22,y, h+.6,1.4,1.2,.9,'metal')
    obstacle(x,y,w,d)

def tower(x,y,z=0,group='30_tower'):
    # Overall 236.7 m referenced from YTN operator PDF; subpart profile is artist interpretation.
    profile=[(0,10),(7,10),(9,7.8),(110,5.8),(124,5.0),(127,10),(132,17),(136,20),(142,20),(153,17),(157,11),(160,7),(168,5),(179,4),(183,3),(208,1.5),(227,.6),(236.7,.2)]
    for i,((za,ra),(zb,rb)) in enumerate(zip(profile,profile[1:])):
        mat='towerGlass' if i in [6,7,8] else 'tower'
        cylinder(group,x,y,z+(za+zb)/2,ra,zb-za,mat,48,rb)
    for zz,rr in [(132,17),(136,20.2),(142,20.2),(153,17.3),(158,11),(175,5),(183,3.2)]:
        cylinder(group,x,y,z+zz,rr,.65,'ivory',48)
    for i in range(40):
        a=i*math.tau/40
        rod(group,(x+20*math.cos(a),y+20*math.sin(a),z+136),(x+17.2*math.cos(a),y+17.2*math.sin(a),z+153),.12,'tower',5)
    for zz in range(190,231,7): cylinder(group,x,y,z+zz,1.4,.85,'red' if zz%2 else 'white',16)
    for a in [0,math.pi/2,math.pi,math.pi*1.5]:
        rod(group,(x+3*math.cos(a),y+3*math.sin(a),z+161),(x+1*math.cos(a),y+1*math.sin(a),z+225),.13,'metal')
    cylinder(group,x,y,z+3,24,6,'stone',48)
    cylinder(group,x,y,z+6.1,25,.3,'ivory',48)

def shelter(x,y,z,id,label,indoor=False):
    w=10 if indoor else 8; d=7
    box('60_shelter',x,y,z+.1,w,d,.2,'stone')
    for xx in [-w/2+.25,w/2-.25]:
        for yy in [-d/2+.25,d/2-.25]:
            cylinder('60_shelter',x+xx,y+yy,z+1.5,.14,3,'wood',10)
    box('60_shelter',x,y,z+3.1,w+1,d+1,.3,'tileRoof')
    box('60_shelter',x,y,z+3.31,w+.45,d+.4,.15,'metal')
    if indoor:
        box('60_shelter',x,y+d/2-.15,z+1.5,w,.3,3,'ivory'); obstacle(x,y+d/2-.15,w,.3)
        for xx in [-w/2+.15,w/2-.15]:
            box('60_shelter',x+xx,y,z+1.5,.3,d,3,'ivory'); obstacle(x+xx,y,.3,d)
        box('60_shelter',x-3,y-d/2,z+1.5,3.5,.2,3,'glass'); obstacle(x-3,y-d/2,3.5,.2)
        box('60_shelter',x+3,y-d/2,z+1.5,3.5,.2,3,'glass'); obstacle(x+3,y-d/2,3.5,.2)
    bench(x-2,y+1,z); bench(x+2,y+1,z)
    text_label(label,x,y-d/2-.05,z+2.65,.43)
    SHELTERS.append({'id':id,'label':label,'center':[x,z,-y],'width':w-.5,'depth':d-.5,'roofHeight':z+3.1,'rainBlock':1,'windBlock':.95 if indoor else .2,'shade':1,'indoors':indoor})
    interaction(id,label+'에서 쉬기',x,y,z,4)

def surface_strip(points,width,mat,name):
    for a,b in zip(points,points[1:]):
        dx,dy=b[0]-a[0],b[1]-a[1]; dist=math.hypot(dx,dy); ox,oy=-dy/dist*width/2,dx/dist*width/2
        vs=[(a[0]+ox,a[1]+oy,a[2]),(a[0]-ox,a[1]-oy,a[2]),(b[0]-ox,b[1]-oy,b[2]),(b[0]+ox,b[1]+oy,b[2])]
        add_geo(name,vs,[(0,1,2,3)],mat)
        cylinder(name,a[0],a[1],a[2]-.06,width/2,.12,mat,16)

def h(y):return max(0,min(300,y+140))*.06

def build_city():
    box('10_ground',0,20,-.35,220,270,.7,'stone')
    box('10_road',0,15,.013,14,230,.025,'asphalt')
    for side in [-1,1]:
        box('10_walk',side*10.2,15,.04,6.2,230,.08,'paving')
        box('10_curb',side*7.15,15,.13,.3,230,.26,'stone')
        for idx,y in enumerate(range(-95,110,23)):
            building(side*(23+RNG.random()*2),y,17,20,RNG.choice([12,15,18,21]),idx+(side+1)*2)
            tree(side*11.5,y+10,.08,.73)
            lamp(side*8,y+14)
        for y in range(-88,108,9):cylinder('40_bollards',side*7.6,y,.42,.11,.84,'metal',8)
    for y in range(-92,104,9):box('10_markings',0,y,.035,.13,3,.015,'yellow')
    for y in [-82,15,85]:
        for xx in range(-6,7,2):box('10_markings',xx,y,.036,1.2,3,.02,'white')
    # Arrival court breaks the long linear street with a legible first landmark.
    box('10_arrival',-3,-71,.065,23,22,.1,'paving')
    shelter(-15,-66,.08,'city-shelter','도심 쉼터')
    board=(-6,-67)
    box('40_weather_board',board[0],board[1],1.82,3.5,.3,2.6,'dark')
    for xx in [-1.2,1.2]:box('40_weather_board',board[0]+xx,board[1],.45,.16,.16,.9,'metal')
    box('40_weather_board',board[0],board[1]-.18,2.83,3.25,.03,.34,'teal')
    text_label('서울 · 기상 관측',board[0],board[1]-.205,2.84,.22)
    interaction('board','날씨 확인',-6,-68,0,5)
    interaction('to-namsan','남산으로 이동',0,105,0,8)
    box('40_wayfinding',0,106,1.4,3.4,.18,2.8,'teal')
    text_label('남산공원',0,105.88,1.9,.55)
    text_label('NAMSAN  ↑',0,105.86,1.2,.26)
    for x in [-9,9]:bench(x,-56,.09)
    for i,(label,y) in enumerate([('서울 책방',-83),('남산 사진관',-37),('초록 공방',32),('도시 산책',78)]):
        x=-13.5
        box('40_signboards',x,y,3.5,.15,4.8,.9,'teal')
        text_label(label,x+.09,y,3.5,.48,angle=-math.pi/2)
    # Mountain and recognizable distant tower guide the urban walk.
    ellipsoid('10_distant_hill',0,390,-45,(270,190,130),'leafDark',32,12)
    tower(0,400,65,'30_distant_tower')
    return {'id':'city','name':'서울 도심','spawn':[0,1.55,85],'lookAt':[0,2,0],
            'bounds':[-90,90,-118,108], 'walkHeight':{'kind':'flat','height':.08},
            'route':[[0,0,85],[-6,0,68],[0,0,-105]],
            'boardPosition':[-6,1.65,67.185], 'preview':{'position':[21,12,99],'target':[0,7,0]}}

def build_namsan():
    nx,ny=22,32
    verts=[]
    for j in range(ny+1):
        y=-170+j*340/ny
        for i in range(nx+1):
            x=-150+i*300/nx
            bump=max(0,abs(x)-60)*.09+max(0,math.sin(x*.04+y*.028))*max(0,abs(x)-50)*.035
            verts.append((x,y,h(y)-.11+bump))
    faces=[(j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    add_geo('10_hillside',verts,faces,'grass',True)
    main=[(0,-140),(0,-95),(24,-55),(24,0),(0,50),(0,100),(0,132)]
    shaded=[(0,-95),(-40,-65),(-55,-20),(-45,25),(0,50)]
    for pts,mat,name in [(main,'paving','10_main_path'),(shaded,'soil','10_shade_path')]:
        surface_strip([(x,y,h(y)+.02) for x,y in pts],7 if name=='10_main_path' else 5,mat,name)
    box('10_plaza',0,109,h(109)-.05,72,56,.14,'paving')
    # Plaza grades use the same slope as the walking surface.
    vs=[(-36,80,h(80)+.035),(36,80,h(80)+.035),(36,139,h(139)+.035),(-36,139,h(139)+.035)]
    add_geo('10_plaza_surface',vs,[(0,1,2,3)],'paving')
    tower(0,145,h(145))
    obstacle(0,145,44,44)
    shelter(-15,49,h(49),'pavilion','남산 쉼터')
    shelter(20,57,h(57),'rest-room','숲속 휴게실',True)
    # Hill trees: broad, natural clumps; clear primary and alternate walking corridors.
    for j in range(13):
        y=-142+j*24
        for i in range(11):
            x=-127+i*25+RNG.uniform(-6,6); yy=y+RNG.uniform(-7,7)
            if (abs(x)<42 and yy>75) or (abs(x)<38 and yy<65):continue
            if -68<x<-28 and -90<yy<35:continue
            if abs(x+15)<15 and abs(yy-49)<12:continue
            if abs(x-20)<15 and abs(yy-57)<12:continue
            tree(x,yy,h(yy)+max(0,abs(x)-60)*.09,RNG.uniform(.8,1.3))
    for x,y in [(-12,-122),(13,-95),(37,-58),(38,-5),(-64,-63),(-67,-22),(-54,23),(-16,75),(19,79)]:
        tree(x,y,h(y),1.02)
    for x,y in [(-5,-126),(29,-32),(-59,-14),(9,35),(-29,96),(29,96)]:
        bench(x,y,h(y)); lamp(x+2.5,y,h(y))
    for yy in range(83,137,4):
        for xx in [-35,35]:
            cylinder('40_railing',xx,yy,h(yy)+.55,.055,1.1,'metal',6)
            rod('40_railing',(xx,yy,h(yy)+1.05),(xx,yy+4,h(yy+4)+1.05),.045,'metal')
    box('40_wayfinding',-3,-95,h(-95)+1.1,.16,.16,2.2,'wood')
    box('40_wayfinding',-3,-95,h(-95)+2.1,3.7,.2,.5,'teal')
    text_label('그늘길  ←     타워  ↑',-3,-95.12,h(-95)+2.1,.24)
    interaction('to-city','도심으로 이동',0,-141,h(-141),7)
    interaction('photo-spot','타워 촬영',0,85,h(85),16)
    for xx in [-28,28]:
        box('40_planters',xx,106,h(106)+.45,4,15,.9,'stone')
        for yy in [100,105,110]:ellipsoid('50_shrubs',xx,yy,h(yy)+1,(2,2,1),'leafMid')
    for idx in range(45):
        x=RNG.uniform(-500,500); y=RNG.uniform(-680,-310); hh=RNG.uniform(12,45)
        box('20_distant_city',x,y,-12+hh/2,RNG.uniform(8,22),RNG.uniform(8,22),hh,'concrete')
    return {'id':'namsan','name':'남산공원','spawn':[0,1.55,137],'lookAt':[0,7,60],
            'bounds':[-125,125,-137,148], 'walkHeight':{'kind':'north-slope','slope':.06,'offset':140,'max':300},
            'paths':[{'points':[[x,h(y),-y] for x,y in main],'width':7},{'points':[[x,h(y),-y] for x,y in shaded],'width':5}],
            'route':[[x,h(y),-y] for x,y in main],
            'shadeBounds':[-70,-26,-35,98],
            'tower':{'position':[0,h(145),-145],'visitCenter':[0,h(101),-101],'visitRadius':35,
                     'anchors':[[0,h(145)+132,-145],[0,h(145)+153,-145],[0,h(145)+190,-145]]},
            'preview':{'position':[-65,27,30],'target':[0,60,-130]}}

def osm_background(zone):
    path=ROOT/'data/processed/geo/seoul-buildings.json'
    if not path.exists():return
    source=json.loads(path.read_text())
    zones=source.get('zones',[])
    selected=next((z for z in zones if z.get('id')==zone or (zone=='city' and z.get('id') in ('downtown','myeongdong'))),zones[0] if zones else {})
    for f in selected.get('buildings',[])[:240]:
        rings=f.get('ringsLocalXY',[])
        if not rings:continue
        ring=rings[0]
        if len(ring)>2 and ring[0]==ring[-1]:ring=ring[:-1]
        if len(ring)<3:continue
        cx=sum(p[0] for p in ring)/len(ring); cy=sum(p[1] for p in ring)/len(ring)
        if zone=='city':
            # Keep real-world outlines outside the deliberately remade foreground corridor.
            if abs(cx)<42 or abs(cx)>280 or abs(cy)>340:continue
            dx,dy=0,0; zz=-.2
        else:
            dx,dy=0,-480; zz=-25
        hh=min(70,max(4,f.get('heightM',12)))
        vs=[(p[0]+dx,p[1]+dy,zz+height) for height in (0,hh) for p in ring];n=len(ring)
        fs=[tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        add_geo('20_OSM_reference',vs,fs,'concrete')
        SOURCE_FEATURES.append({'osmId':f.get('id'),'translationBlender':[dx,dy,zz],'heightM':hh,'heightSource':f.get('heightSource')})

def flush():
    for (name,mat,smooth),(verts,faces) in GEOS.items():
        mesh=bpy.data.meshes.new(name+'_'+mat);mesh.from_pydata(verts,[],faces);mesh.update()
        ob=bpy.data.objects.new('GEN_'+name+'_'+mat,mesh);bpy.context.collection.objects.link(ob)
        mesh.materials.append(MATS[mat])
        uv=mesh.uv_layers.new(name='UVMap')
        for poly in mesh.polygons:
            poly.use_smooth=smooth
            norm=poly.normal; dominant=max(range(3),key=lambda k:abs(norm[k]))
            axes=[k for k in range(3) if k!=dominant]
            for loop in poly.loop_indices:
                co=mesh.vertices[mesh.loops[loop].vertex_index].co
                uv.data[loop].uv=(co[axes[0]]*.55,co[axes[1]]*.55)
    # Join signs by material for a small number of web draw calls.
    for matname in MATS:
        obs=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.name.startswith('ART_sign') and len(o.data.materials) and o.data.materials[0].name==matname]
        if not obs:continue
        bpy.ops.object.select_all(action='DESELECT')
        for ob in obs:ob.select_set(True)
        bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join()
        obs[0].name='ART_signs_'+matname
    bpy.ops.object.select_all(action='DESELECT')

def camera_preview(meta,zone):
    def from_web(p):return Vector((p[0],-p[2],p[1]))
    cam_data=bpy.data.cameras.new('Preview camera');cam=bpy.data.objects.new('Preview camera',cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location=from_web(meta['preview']['position'])
    target=from_web(meta['preview']['target'])
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam_data.lens=26
    bpy.context.scene.camera=cam
    sun_data=bpy.data.lights.new('Sun',type='SUN');sun_data.energy=2.6;sun_data.angle=.09
    sun=bpy.data.objects.new('Sun',sun_data);bpy.context.collection.objects.link(sun);sun.rotation_euler=(.45,-.5,-.65)
    scene=bpy.context.scene;scene.world=bpy.data.worlds.new('Seoul sky');scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.61,.73,.78,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.65
    scene.render.engine='CYCLES';scene.cycles.samples=20
    scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX'
    scene.render.filepath=str(OUT/f'seoul-{zone}-preview.jpg');scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=88

def build(zone,render=False):
    setup();meta=build_city() if zone=='city' else build_namsan();osm_background(zone);flush()
    meta.update({'schemaVersion':1,'coordinates':'glTF-right-handed-Y-up-metres','glb':f'/assets/seoul-{zone}.glb',
                 'colliders':COLLIDERS.copy(),'shelters':SHELTERS.copy(),'interactions':INTERACTIONS.copy()})
    (OUT/f'seoul-{zone}.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
    camera_preview(meta,zone)
    bpy.ops.wm.save_as_mainfile(filepath=str(SRC/f'seoul_{zone}.blend'))
    bpy.ops.export_scene.gltf(filepath=str(OUT/f'seoul-{zone}.glb'),export_format='GLB',export_yup=True,
        export_animations=False,export_cameras=False,export_lights=False,export_extras=True,export_apply=True)
    if render:bpy.ops.render.render(write_still=True)
    report={'zone':zone,'blenderVersion':bpy.app.version_string,'seed':904,'meshCount':len([o for o in bpy.context.scene.objects if o.type=='MESH']),
            'triangleCount':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH'),
            'glbBytes':(OUT/f'seoul-{zone}.glb').stat().st_size,
            'sha256':hashlib.sha256((OUT/f'seoul-{zone}.glb').read_bytes()).hexdigest(),'osmApplied':SOURCE_FEATURES.copy(),
            'artDirection':'Hand-designed foreground, metric tower profile, original generated surface textures. Terrain grade is designed, not a DEM.',
            'towerReference':'https://ytn.co.kr/etc/seoultower_introduction.pdf'}
    (ROOT/f'reports/ASSET_{zone.upper()}.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print('ASSET_REPORT '+json.dumps({k:v for k,v in report.items() if k!='osmApplied'}))

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if '--legacy-draft' not in args: raise SystemExit('Superseded by docs/SEOUL_WORLD_SCALE.md. Use --legacy-draft only to reproduce the small export prototype.')
    zones=[v for v in args if v in ('city','namsan')] or ['city','namsan']
    for zone in zones:build(zone,'--render' in args)
