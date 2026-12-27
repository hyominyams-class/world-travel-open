"""Fictional Kinigi observation room, in metres. Follow with pack_interiors.mjs --clinic."""
import bpy, sys, json, random
from pathlib import Path
from math import cos, sin, pi, exp
sys.path.insert(0,str(Path(__file__).resolve().parent))
import build_interior_pass as b
from build_interior_pass import (box,rod,oval,drum,lathe,green,basket,flowers,cushion,ground,
                                shade,arch,chair,book,finish,teal,walnut,oak,cream,steel,white,honey)
bpy.ops.wm.read_factory_settings(use_empty=True)
b.out=b.root/'output/clinic/source'
b.out.mkdir(parents=True,exist_ok=True)
b.verts,b.polygons,b.paint,b.solids,b.shadows,b.lights,b.lighting=[],[],[],[],[],[],{}
random.seed(74)
mint,plaster,linen='92b6a1','ffebcc','ebede0'
# Window wall and complete returning walls.
for y,h,c in [(0,1.05,mint),(1.05,1.97,plaster)]:
    for x in [-3.35,3.35]:box(x,y,0,.16,h,6.36,c)
    box(0,y,3.14,6.72,h,.16,c)
    for x,w in [(-2.89,.94),(2.2,2.32)]:box(x,y,-3.14,w,h,.16,c)
box(-.69,0,-3.14,3.5,.94,.16,mint)
box(-.69,2.598,-3.14,3.5,.42,.16,plaster)
box(0,0,-3.04,6.68,.114,.098,oak)
for x in [-3.25,3.25]:box(x,0,0,.08,.114,6.3,oak)
for i in range(21):box(-3.2+.32*i,3.012,0,.315,.11,6.5,honey)
for i in range(7):box(-3.23+i*1.074,2.906,0,.138,.16,6.4,walnut)
for x in [-2.41,-1.483,-.113,1.05]:box(x,.929,-3.046,.078,1.728,.2,oak)
for y in [.91,2.246,2.58]:box(-.68,y,-3.007,3.581,.071,.189,oak)
box(-.68,.872,-2.969,3.816,.076,.34,honey)
# Overlapping volcanic ridges, planted fields, and trees outside, with real parallax.
box(0,-7,-38,120,62,.2,finish('bce5f4',5))
for j,c in enumerate(['728492','849b9c','749270','64874a','81a950']):
    pts=[]
    for i in range(101):
        x=i*.6-30
        z=-31+j*5
        height=1.04-j*.22+(.56-.066*j)*sin(x*.6+j)+.14*sin(1.4*x+j)
        if j==0:height+=3.31*exp(-((x+4.3)/4.8)**2)
        pts.extend([(x,-5,z),(x,height,z)])
    b.surface(pts,[(i,i+1,i+3,i+2)for i in range(0,200,2)],c)
# Clouds beyond the ridge and terraced fields.
for x,z,y in [(-10,-27,3.5),(3,-26,2.65),(-3,-25,2.3)]:
    for j in range(6):
        oval(x+j*.71,y+.19*sin(j),z,1.61,.72+.165*cos(j),.81,finish('e0edec',5))
for i in range(20):
    x=random.uniform(-8,7);z=random.uniform(-10,-5)
    h=random.uniform(1.1,2.6) if abs(x+.8)>1.68 else .75
    box(x,-.12,z,.064,h,.064,walnut)
    for j in range(4):oval(x+.27*sin(j*3),h-.2+.14*j,z+.29*cos(j),.668,.921,.624,random.choice(['5c8639','87a743','417344']),9,5)
for i in range(13):box(-5+i*.748,.12,-8,.736,.034,8,'659346' if i%2 else '97ae54')
# Cot and rounded blankets.
box(-.52,.218,.144,1.286,.33,2.186,oak)
cushion(-.52,.674,.144,1.398,.247,2.396,linen)
for j in range(2):
    cushion(-.52,.868+j*.131,-.719,1.36,.162,.519,['44817f','96caba'][j])
for s in [-1,1]:
    for z in [-.968,1.247]:box(-.52+.581*s,0,z,.079,.482,.079,walnut)
shade(-.52,.154,1.379,2.38)
# Privacy screen with a pleated hem and metal rings.
rod((-2.128,2.674,-2.771),(-2.128,2.674,2.963),.027,steel)
for z in [-2.76,2.93]:rod((-2.128,.02,z),(-2.128,3.01,z),.03,steel)
for i in range(54):
    u=-2.74+i*.079
    v=-2.661+i*.079
    x=lambda t:-2.14+.068*sin(t*16.)
    for y,h,c in [(.133,.082,teal),(.215,2.267,'a1d3b7' if i%3 else '84b79f'),(2.482,.107,'609e84')]:
        b.surface([(x(u),y,u),(x(v),y,v),(x(v),y+h,v),(x(u),y+h,u)],[(0,1,2,3)],finish(c,4))
    if not i%4:arch(-2.128,2.63,u,.065,.008,steel)
# Bedside table, flask, flowers, folded cloth.
x,z=-1.634,-1.656
for y in [.222,.822]:box(x,y,z,.779,.065,.606,honey)
for dx in [-.332,.332]:
    for dz in [-.238,.238]:box(x+dx,0,z+dz,.079,.883,.082,oak)
box(x,.642,z,.671,.189,.506,oak)
oval(x,.735,z+.278,.063,.063,.067,cream)
for j in range(2):cushion(x,.349+j*.086,z,.448,.098,.353,linen)
flowers(x-.204,.889,z,cream)
lathe(x+.091,.889,z,[(0,.112),(.064,.125),(.245,.091),(.327,.103)],'78aeca',18)
drum(x+.091,1.216,z,.117,.031,teal)
arch(x+.195,1.066,z,.083,.012,teal,'xy',-pi*.5,pi*.5)
drum(x+.269,.89,z+.145,.053,.143,cream)
shade(x,z,.68,.59)
# Clock and joinery.
rod((1.461,2.291,-3.04),(1.461,2.291,-2.944),.238,walnut,32)
rod((1.461,2.291,-2.943),(1.461,2.291,-2.927),.212,white,32)
for i in range(12):
    a=i*pi/6
    box(1.461+.179*sin(a),2.278+.179*cos(a),-2.919,.012,.027,.01,walnut)
for a in [.92,-1.13]:rod((1.461,2.291,-2.904),(1.461+.161*sin(a),2.291+.144*cos(a),-2.904),.011,walnut)
for x in [1.91,2.492,3.067]:box(x,1.38,-2.804,.052,1.346,.484,oak)
box(2.492,1.38,-3,1.193,1.33,.051,walnut)
for i in range(4):
    y=1.38+i*.439
    box(2.492,y,-2.804,1.236,.055,.48,honey)
    if i==3:break
    for j in range(3):cushion(2.77,y+.108+.095*j,-2.776,.477,.098,.313,mint if i==1 else white)
    for dx in [-.12,.12]:
        u=2.197+dx
        if i==1:
            for j in range(2):
                rod((u,y+.155+.183*j,-2.93),(u,y+.155+.183*j,-2.609),.088,white,20)
                rod((u,y+.155+.183*j,-2.61),(u,y+.155+.183*j,-2.603),.037,'b69371',16)
        else:
            drum(u,y+.056,-2.764,.098,.266,'b5c8c6',16)
            drum(u,y+.317,-2.764,.104,.043,steel)
            box(u,y+.132,-2.663,.127,.103,.012,cream)
green(2.73,2.75,-2.669,.636,cream,True)
box(2.562,.021,-2.689,1.298,.912,.714,mint)
box(2.562,.934,-2.689,1.377,.071,.755,white)
for x in [2.259,2.89]:
    box(x,.132,-2.31,.568,.735,.043,linen)
    box(x,.61,-2.277,.026,.162,.04,oak)
basket(2.59,1.009,-2.697,.253,honey)
for j in range(3):
    for i in range(5):box(1.165+i*.159,.992+j*.166,-3.027,.155,.161,.044,linen)
box(1.49,.825,-2.696,.786,.152,.594,white)
box(1.49,.966,-2.67,.611,.018,.408,'c1d2ce')
rod((1.49,.947,-2.917),(1.49,1.269,-2.917),.022,steel)
rod((1.49,1.269,-2.917),(1.49,1.269,-2.719),.022,steel)
drum(1.49,1.202,-2.719,.026,.084,steel)
drum(1.49,.587,-2.69,.044,.24,steel)
rod((1.49,.587,-2.69),(1.49,.587,-3.081),.044,steel)
basket(1.49,.016,-2.614,.196,honey)
chair(2.26,-1.62,-1,teal)
shade(2.26,-1.62,.65,.65)
shade(2.49,-2.65,1.398,.777)
b.lights.extend([(-1,-2.2,1.55,.312),(.583,-.819,1.17,.267)])
ground(0,0,6.665,6.278,.016,'c1a78b',6,.075)
b.export('kinigi')
(b.out/'manifest.json').write_text(json.dumps(b.manifest,indent=2)+'\n')
