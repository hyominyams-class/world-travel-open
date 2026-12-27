"""blender -b -t 2 -P tools/blender/build_interior_pass.py
Follow with node tools/assets/pack_interiors.mjs. One vertex-painted batch per place. World axes: X, up, Z. Units: metres.
"""
import bpy, json, math, sys, random
import numpy as np
from pathlib import Path
from math import cos, sin, pi
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
out = root / 'output/interiors-v2/source'
out.mkdir(parents=True, exist_ok=True)
manifest = {}
oak, honey, walnut, iron, cream, teal, clay, gold = (
    'aa6940','d7a568','633d2b','273840','f8eacc','326360','ad4e30','e8b85d')
steel, white = '9baeb0','fff5df'


def surface(points, faces, color):
    offset = len(verts)
    verts.extend((x,-z,y) for x,y,z in points)
    polygons.extend(tuple(offset+i for i in face) for face in faces)
    paint.extend([color]*len(faces))


def box(x,y,z,w,h,d,c,angle=0):
    """The vertical coordinate is the lower surface."""
    points = [(x+a*w*cos(angle)/2-b*d*sin(angle)/2, y+t*h,
               z+a*w*sin(angle)/2+b*d*cos(angle)/2)
              for t in [0,1] for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    surface(points,[(0,1,2,3),(7,6,5,4),(4,5,1,0),(5,6,2,1),(6,7,3,2),(7,4,0,3)],c)


def lathe(x,y,z,profile,c,n=10,wall=False):
    points=[]
    for h,r in profile:
        for i in range(n):
            u,v=r*cos(2*pi*i/n),r*sin(2*pi*i/n)
            points.append((x+h,y+u,z+v) if wall else (x+u,y+h,z+v))
    faces=[tuple(range(n)),tuple(reversed(range(len(points)-n,len(points))))]
    for k in range(0,len(points)-n,n):
        for i in range(n):
            a,b=k+i,k+(i+1)%n
            faces.append((a,a+n,b+n,b))
    surface(points,faces,c)


def drum(x,y,z,r,h,c,n=10):
    lathe(x,y,z,[(0,r),(h,r)],c,n)


def pot(x,y,z,c,r=.15):
    lathe(x,y,z,[(0,r*.64),(r,r),(r*1.5,r*.7),(r*1.65,r*.82)],c,8)
    drum(x,y+r*1.65,z,r*.85,r*.13,honey if c==clay else cream,8)
    drum(x,y+r*1.78,z,.037,.042,walnut,6)


def obstacle(x,z,w,d):
    solids.append(dict(x=round(x,4),z=round(z,4),width=w,depth=d))


def street(cafe):
    # Complete the short return face only. Keep the original side street.
    z=12.4 if cafe else 16.1
    box(0,-.145,8,30,.105,6,'928f86')
    box(0,-.195,13,34,.105,5.9,'53595c')
    box(0,-.12,z-1,34,.11,2,'aaa496')
    for i,c in enumerate([teal,clay,'424857','866544',teal,'71413a']):
        x=(i-2.5)*4.6
        box(x,-.03,z+.44,4.59,8+i%3,.88,['cab9a0','b6856a','c9c2b1'][i%3])
        box(x,.1,z-.035,4.28,2.72,.12,iron)
        for dx in [-1.54,-.51,.51,1.54]:
            box(x+dx,.32,z-.105,.96,2.31,.04,'587078')
            for y in [4,6.5]:
                box(x+dx,y,z-.07,.89,1.45,.12,'506068')
                box(x+dx,y,z-.14,.93,.08,.19,cream)
        box(x,2.64,z-.39,4.51,.28,.91,c)
        for j in range(7 if cafe else 0):
            box(x-1.93+j*.64,2.61,z-.78,.21,.28,.14,cream)
        box(x-1.94,.0,z-.52,.48,.55,.47,walnut)
        for dx in [-.11,.08]:
            lathe(x-1.94+dx,.51,z-.52,[(0,.11),(.49,.22),(.82+dx,.06)],'466044',6)
        # Distinct entrances, illuminated shop windows and shallow display shelves.
        dx=1.54 if i%2 else -.51
        box(x+dx,.012,z-.135,.97,2.43,.043,iron)
        box(x+dx,.16,z-.167,.86,2.20,.032,'42565b')
        box(x+dx-.32,.86,z-.21,.039,.41,.061,gold)
        if cafe:
            box(x,2.98,z-.106,4.34,.72,.22,[walnut,teal,'723d31',iron][i%4])
            for k in range(3):
                box(x-.53+k*.53,3.19,z-.225,.24,.26,.04,cream)
            for k in [-1.54,-.51,.51,1.54]:
                if k==dx: continue
                box(x+k,2.15,z-.147,.77,.05,.052,'ffe8ae')
                for y in [.62,1.11,1.60]:
                    box(x+k,y,z-.151,.865,.055,.047,walnut)
                    for j in [-1,0,1]:
                        box(x+k+j*.225,y+.055,z-.133,.13,.15+.045*j,.042,
                            [honey,cream,'9eb39a',clay][(j+i+int(y*3))%4])
        else:
            box(x,3.04,z-.1,3.9,.39,.18,c)
    if cafe:
        for side in [-1,1]:
            box(14*side,-.22,10,1,7,13,'988674')
    else:
        street_corners()


def street_corners():
    # Set back the far shopfronts to reveal an alley. Continue paving all
    # the way around each corner, including oblique views from the till.
    box(0,-.293,11.181,108,.188,12.394,'49545c')
    for side in [-1,1]:
        box(side*28,-.118,7.972,51,.081,5.877,'a7a299')
        box(side*28,-.121,15.536,51,.087,3.064,'a9a08c')
        for i in range(10):
            x=side*(15.88+i*3.94)
            z=16.392+min(i,4)*.46
            box(x,-.1,z+1.64,4.11,10+.91*(i%3),3.45,['936d5c','b5ac95','757977'][i%3])
            box(x,.124,z-.166,3.904,2.743,.202,iron)
            box(x,2.793,z-.46,3.956,.431,.884,[teal,clay,walnut][i%3])
            for k in range(3):
                u=x+(k-1)*1.23
                box(u,.265,z-.304,1.176,2.321,.082,'587074')
                box(u,2.41,z-.417,.78,.06,.214,finish('ffdb92',5))
                for y in [.416,1.07,1.728]:
                    box(u,y,z-.411,1.104,.062,.144,walnut)
                    for j in range(4):
                        box(u-.39+.26*j,y+.062,z-.41,.198,.264,.11,book_colors[(i+k+j)%10])
                for y in [4.09,6.56,8.38]:
                    box(u,y,z-.173,.943,1.352,.224,'465a63')
                    box(u,y,z-.289,.982,.074,.194,cream)
            for y in [3.44,5.743,7.952]:box(x,y,z-.172,4.041,.098,.407,cream)
            box(x,-.17,18.75,4.14,.116,6.7,'a79485')
            box(x,-.109,10.816,3.954,.113,.187,steel)
            box(x,-.102,11.33,2.472,.017,.098,cream)
            lampx=x-1.61*side
            drum(lampx,-.061,14.48,.063,3.78,iron)
            box(lampx,3.658,14.086,.099,.074,.91,iron)
            box(lampx,3.538,13.684,.251,.128,.477,cream)
            if i<6:
                green(x,-.021,z-.993,1.61,clay)
        # Return a side facade along the sidewalk instead of a blank end wall.
        for i in range(10):
            x=side*(7.281+i*4.052)
            box(x,-.151,3.434,4.1,9.67,4.84,'a48a77')
            box(x,.143,5.896,3.88,2.569,.235,iron)
            for k in range(3):
                box(x+(k-1)*1.25,.231,6.022,1.163,2.196,.124,'587074')
            box(x,2.68,6.19,4.055,.315,1.07,teal if i%2 else clay)
            for j in range(6):box(x-1.621+j*.632,2.68,6.733,.282,.31,.051,cream)
            for y in [4.15,6.336]:
                for k in [-1,0,1]:box(x+k*1.213,y,5.948,.985,1.48,.24,'455d63')
            box(x,-.057,6.624,3.842,.196,.583,walnut)
            for j in [-1,0,1]:green(x+j*.814,.135,6.624,.949,clay)


def store():
    street(False)
    for z in [-1.9,-.95]:
        box(3.537,1.07,z+.15,.055,.29,.032,steel)
        box(3.57,1.27,z-.269,.018,.09,.078,teal)
        for j in range(3):
            box(3.57,1.09+.05*j,z-.269,.024,.024,.061,iron)
    box(3.62,1.37,.32,.14,.045,.05,steel)
    box(3.63,1.03,.32,.18,.023,.25,iron)
    for y in [1.99,2.42]:
        box(4.24,y,-.65,.47,.055,4.7,oak)
        for j in range(14):
            z=-2.79+j*.30
            if y>2.3 and j%3!=0:continue
            c=[teal,clay,gold,cream,'88a582'][j//4]
            lathe(4.15,y+.055,z,[(0,.076),(.203,.099)],c,8)
            drum(4.15,y+.258,z,.102,.021,cream,8)
    for i in range(4):
        box(3.89,1.058,2.85+.19*i,.22,.185,.16,[gold,teal,clay,cream][i])
    for i in range(5):
        box(2.17+.37*i,.13,2.662,.335,.73,.02,teal)
        box(2.17+.37*i,.79,2.645,.28,.045,.026,honey)


def coffee():
    street(True)
    for i,z in enumerate([-1.55,-1.15,-.75,-.35,.05,.45,1.14,1.86]):
        drum(3.68,1.868,z,.101,.238,[clay,teal,walnut,cream][i%4])
        drum(3.68,2.106,z,.105,.035,honey)
        box(3.58,1.94,z,.01,.08,.113,cream)
    for z in [-3.36,-.34,.06]:
        for i in range(4):
            lathe(3.69,2.328+i*.049,z,[(0,.075),(.076,.11)],cream)


def room():
    drum(1.15,.655,-2.18,.105,.033,walnut)
    drum(1.15,.688,-2.18,.023,.25,gold)
    lathe(1.15,.93,-2.18,[(0,.177),(.113,.155),(.17,.076)],'ffa949',16)
    drum(1.15,.915,-2.18,.16,.018,'fff1b9')
    # Original abstract print on the right wall, clear of the clock.
    box(3.568,1.36,-1.57,.043,1.08,1.42,oak)
    box(3.556,1.403,-1.57,.014,.995,1.337,white)
    box(3.544,1.49,-1.57,.015,.82,1.16,'e4cfad')
    lathe(3.527,2.04,-1.31,[(0,.158),(.012,.158)],clay,24,True)
    for k,c in enumerate(['92a489',teal]):
        x=3.52-.006*k
        points=[(x,1.5,-2.14),(x,1.5,-1)]+[(x,1.76+.12*sin(i*.47+k*2)-k*.13,-1-1.14*i/25) for i in range(26)]
        surface(points,[tuple(range(len(points)))],c)


def shelter():
    floor=lambda x,z:(90-z)*.05+.3*sin(x/25)
    for x in [-17.6,-6.4]:
        for z in [4.4,15.6]:
            y=floor(x,z)
            box(x,y-.06,z,.43,.54,.43,'787668')
            s=1 if x<-12 else -1
            box(x+.52*s,6.8,z,1.28,.12,.17,honey)
            for dz in [-.075,.075]:
                surface([(x,5.93,z+dz),(x+.94*s,6.83,z+dz),(x+.66*s,6.83,z+dz),(x,6.19,z+dz)],
                        [(0,1,2,3)],oak)
        box(x,6.81,10,.17,.18,11.48,walnut)
        for z in [7.2,12.6]:
            bx=x+(.58 if x<-12 else -.58)
            obstacle(bx,z,.58,2.6)
            y=floor(bx,z)+.622
            for dz in [-1,1]:
                leg=floor(bx,z+dz)-.1
                box(bx,leg,z+dz,.39,y-leg,.12,iron)
            for i in range(4):
                box(bx-.21+i*.14,y,z,.126,.07,2.6,honey if i%2 else oak)
            side=1 if bx>-12 else -1
            for dz in [-1,1]:
                box(bx+.255*side,y,z+dz,.06,.57,.09,iron)
            for i in range(3):
                box(bx+.23*side,y+.2+i*.132,z,.068,.112,2.6,oak)


def cairo_counter():
    for z in [11.37,12.63]:
        lathe(-10.92,.95,z,[(0,.16),(.1,.105),(.16,.22),(.54,.22),(.68,.13),(.73,.16)],gold,14)
        drum(-10.92,1.68,z,.17,.049,walnut)
        drum(-10.92,1.729,z,.053,.07,gold)
        for i in range(5):
            lathe(-10.25,.95+i*.045,z,[(0,.097),(.072,.14)],cream)
    box(-9.888,.06,12,.03,.83,1.91,walnut)
    for i in range(7):
        box(-9.86,.12,11.19+i*.27,.03,.68,.228,oak)
        box(-9.84,.24,11.19+i*.27,.021,.42,.152,gold)
    drum(-10.8,1.475,12,.084,.075,iron)
    for side in [-1,1]:
        box(-10.8,1.26,12+.386*side,.19,.052,.11,walnut)
    for i in range(11):
        box(-10.84,2.74,11+i*.2,1.83,.127,.198,clay if i%2 else honey)
    for z in [11.07,12.93]:
        box(-11.60,.95,z,.072,1.8,.078,walnut)
        box(-10.76,2.68,z,1.8,.08,.069,walnut)


def library():
    for z in [-1.5,1.5]:
        x=-4.12
        drum(x,.778,z,.101,.029,teal)
        drum(x,.807,z,.016,.334,gold)
        lathe(x,1.141,z,[(0,.156),(.062,.151),(.117,.08)],teal,16)
        drum(x,1.132,z,.145,.014,'ffecaf')
        for j,c in enumerate([clay,teal,honey]):
            box(-3.77,.779+j*.045,z+.135,.24,.044,.17,c,j*.11)
            box(-3.766,.787+j*.045,z+.135,.239,.028,.165,white,j*.11)


# Material tags survive the Blender round trip in TEXCOORD_0.x.
def finish(c, tag):
    return (c, tag)


def rod(a,b,r,c,n=8):
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    u=axis.orthogonal().normalized()
    v=axis.cross(u)
    ring=[r*(u*cos(i*2*pi/n)+v*sin(i*2*pi/n)) for i in range(n)]
    points=[tuple(p+t) for p in (a,b) for t in ring]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[
        (i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    surface(points,faces,c)


def oval(x,y,z,w,h,d,c,n=12,steps=7):
    points=[]
    for j in range(steps+1):
        t=(j/steps-.5)*3.115
        for i in range(n):
            a=i*2*pi/n
            points.append((x+.5*w*cos(t)*cos(a),y+.5*h*sin(t),z+.5*d*cos(t)*sin(a)))
    surface(points,[(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n)
                    for j in range(steps) for i in range(n)],c)


def arch(x,y,z,r,wire,c,plane='xy',start=0,end=2*pi):
    prev=None
    for i in range(15):
        a=start+(end-start)*i/14
        u,v=r*cos(a),r*sin(a)
        p=(x+u,y+v,z) if plane=='xy' else (x,y+v,z+u) if plane=='zy' else (x+u,y,z+v)
        if prev:rod(prev,p,wire,c,6)
        prev=p


def lamp(x,y,z,kind='basket',r=.32):
    h=r*1.22
    cord=.48 if kind=='brass' else .69
    top=y-cord
    drum(x,y-.065,z,.11,.065,iron)
    rod((x,y,z),(x,top,z),.013,iron)
    drum(x,top-.047,z,.062,.09,walnut)
    shell=[(0,r),(.12*h,r*.995),(.6*h,.81*r),(.89*h,.53*r),(h,.2*r)]
    lathe(x,top-h,z,shell,finish('dfa65e',4) if kind=='basket' else teal if kind=='enamel' else gold,24)
    for i in ([0,1,2,3] if kind=='basket' else [0,3]):
        dy,radius=shell[i]
        drum(x,top-h+dy,z,radius+.009,.016,walnut if kind=='basket' else gold,24)
    drum(x,top-h-.009,z,r*.93,.019,finish('ffefbc',5),24)
    oval(x,top-h-.026,z,.13,.125,.13,finish('fff6ca',5))
    lights.append((x,z,r*5,.23))


def green(x,y,z,size=1,base=clay,trail=False):
    r=.19*size
    lathe(x,y,z,[(0,r*.68),(.25*size,r),(.285*size,r*1.07)],base,14)
    drum(x,y+.284*size,z,r*.94,.008,walnut)
    drum(x,y+.242*size,z,r*1.07,.021*size,honey,14)
    origin=Vector((x,y+.28*size,z))
    for i in range(16):
        t=i/16
        a=2.4*i+random.random()*.28
        u=Vector((cos(a),0,sin(a)))
        v=Vector((-sin(a),0,cos(a)))
        end=origin+u*size*(.1+.27*t)+Vector((0,(.84-.61*t)*size,0))
        foot=origin.lerp(end,.56)
        rod(origin,foot,.006*size,'47552c',5)
        mid=foot.lerp(end,.5)+Vector((0,.066*size,0))
        span=v*size*(.06+.039*t)
        tip=end+u*.075*size-Vector((0,.092*t*size,0))
        c=random.choice(['648643','415d38','8ca54f','326747','537936'])
        surface([foot,mid-span,mid,mid+span,tip],[(0,1,2),(2,1,4),(0,2,3),(2,4,3)],c)
    if trail:
        for i in range(4):
            p=origin
            for j in range(9-i):
                q=Vector((x-.235+sin(j*.9+i)*.04,y+.245-.132*j,z+i*.078-.12))
                rod(p,q,.006,'405427',5)
                oval(q.x,q.y,q.z+(-1)**j*.038,.044,.15,.105,random.choice(['7c9b36','527737','3a6538']),7,4)
                p=q


def flowers(x,y,z,c):
    lathe(x,y,z,[(0,.073),(.11,.093),(.187,.036),(.224,.036)],c,12)
    for i in range(6):
        a=i*2.4
        p=(x+.105*cos(a),y+.28+random.random()*.13,z+.105*sin(a))
        rod((x,y+.21,z),p,.005,'49623a',5)
        oval(*p,.085,.064,.085,[cream,'e9684c',gold][i%3],7,4)


def mug(x,y,z,c=cream):
    lathe(x,y,z,[(0,.041),(.104,.053),(.109,.047),(.092,.045)],c,12)
    drum(x,y+.093,z,.046,.002,'50271b',12)
    arch(x+.052,y+.056,z,.033,.008,c,'xy',-pi*.54,pi*.54)


def bowls(x,y,z,n=4,c=cream,r=.13):
    for i in range(n):
        h=y+i*r*.31
        lathe(x,h,z,[(0,r*.48),(r*.19,r*.65),(r*.58,r),(r*.59,r*.92),(r*.12,r*.44)],c,12)
        drum(x,h+r*.456,z,r*.925,.012,teal if c==cream else gold,12)


def kettle(x,y,z,r,c,tap=False):
    lathe(x,y,z,[(0,r*.86),(.08*r,r),(.9*r,r),(1.4*r,.86*r)],c,20)
    for dy in [.08,1.28,1.44]:
        drum(x,y+dy*r,z,r*(1.04 if dy<1 else .96),.019,iron if dy==.08 else steel,20)
    lathe(x,y+1.44*r,z,[(0,r),(.2*r,r*.65),(.22*r,r*.19)],c,20)
    drum(x,y+1.65*r,z,.043,.054,walnut)
    for s in [-1,1]:
        box(x,y+.83*r,z+s*r,.22,.052,.13,iron)
    if tap:
        rod((x+r*.94,y+.45*r,z),(x+r+.096,y+.45*r,z),.022,gold)
        drum(x+r+.09,y+.45*r-.08,z,.022,.095,gold)
        drum(x+r+.05,y+.45*r,z,.014,.078,iron)
        box(x+r+.05,y+.45*r+.078,z,.033,.02,.12,clay)
    else:
        arch(x,y+1.36*r,z,r*.79,.018,iron,'xy',0,pi)
        rod((x+r*.7,y+r*.67,z),(x+r*1.42,y+r*1.44,z),r*.15,c)


def shade(x,z,w,d,strength=.42):
    shadows.append((x,z,w,d,strength))


def ground(x,z,w,d,y,color,kind,step=.14,wall=True):
    """Sample ambient occlusion, lamp pools and daylight at the floor vertices."""
    nx,nz=math.ceil(w/step),math.ceil(d/step)
    X,Z=np.meshgrid(np.linspace(x-w/2,x+w/2,nx+1),np.linspace(z-d/2,z+d/2,nz+1))
    Y=y(X,Z) if callable(y) else X*0+y
    ambient=np.ones_like(X)
    glow=np.zeros_like(X)
    for xx,zz,ww,dd,s in shadows:
        dx=np.maximum(abs(X-xx)-ww/2,0)
        dz=np.maximum(abs(Z-zz)-dd/2,0)
        dist=dx*dx+dz*dz
        ambient*=1-s*(.65*np.exp(-dist/.042)+.35*np.exp(-dist/.31))
    if wall:
        edge=np.minimum(w/2-abs(X-x),d/2-abs(Z-z))
        ambient*=1-.39*np.exp(-edge*3.5)
    for xx,zz,r,amount in lights:
        glow+=amount*np.exp(-((X-xx)**2+(Z-zz)**2)/r**2)
    rgb=np.array([int(color[i:i+2],16)/255 for i in (0,2,4)])
    values=ambient[:,:,None]*(rgb+glow[:,:,None]*np.array([1,.71,.38]))
    start=len(verts)
    surface(np.stack((X,Y,Z),-1).reshape(-1,3).tolist(),
            [(i,i+nx+1,i+nx+2,i+1) for j in range(nz)
             for i in range(j*(nx+1),j*(nx+1)+nx)],finish(color,kind))
    lighting.update(enumerate(values.reshape(-1,3).tolist(),start))


def rug(x,y,z,w,d,c,rw=False):
    # Woven border, binding and alternating diamond motif.
    box(x,y,z,w,.008,d,finish(c,4))
    for j in [-1,1]:
        for i,col in enumerate([cream,honey,walnut,cream]):
            box(x,y+.009,z+j*(d/2-.04-i*.038),w-.044,.003,.022,col)
            box(x+j*(w/2-.04-i*.038),y+.01,z,.022,.003,d-.06,col)
        for i in range(int(w/.056)):
            box(x-w/2+.026+i*.056,y+.001,z+j*(d/2+.043),.025,.006,.096,honey)
    if rw:
        count=max(2,int(d/.58))
        for i in range(count):
            for j in [-1,0,1]:
                zz=z+(i-(count-1)*.5)*(d-.74)/max(1,count-1)
                for k,col in enumerate([cream,iron,honey]):
                    ww=.326-k*.107
                    box(x+j*.47,y+.012+k*.003,zz,ww,.003,ww,col,pi/4)


def place_setting(x,y,z,s,rw):
    box(x,y,z,.53,.007,.34,finish('c79156' if rw else '647e77',4))
    lathe(x,y+.008,z,[(0,.08),(.027,.138),(.035,.137),(.017,.088)],cream,16)
    drum(x,y+.027,z,.095,.004,'e6d9be',16)
    mug(x+.21,y+.008,z-.095*s,clay if rw else cream)
    box(x-.184,y+.008,z,.066,.009,.22,cream)
    rod((x-.185,y+.022,z-.096),(x-.185,y+.022,z+.1),.006,steel)
    oval(x-.185,y+.022,z-.078,.032,.016,.055,steel,7,4)


def chair(x,z,s,c):
    for dx in [-.196,.196]:
        for dz in [-.176,.176]:
            rod((x+dx*1.21,.045,z+dz*1.23),(x+dx,.47,z+dz),.029,walnut)
        rod((x+dx,.45,z+s*.17),(x+dx,.99,z+s*.263),.03,oak)
    box(x,.433,z,.49,.07,.46,oak)
    box(x,.5,z,.45,.042,.412,finish(c,4))
    for j in range(3):
        box(x,.72+j*.093,z+s*(.213+j*.017),.46,.076,.05,oak)


def dining(x,z,rw,num):
    w=2.16 if num%3 else 2.68
    obstacle(x,z,w+.04,2.18)
    shade(x,z,w,1.82,.53)
    box(x,.74,z,w,.095,1.03,honey if rw else oak)
    for side in [-1,1]:
        box(x,.65,z+side*.39,w-.17,.112,.058,walnut)
        for dx in [-w*.406,w*.406]:
            box(x+dx,.039,z+side*.39,.077,.715,.077,walnut)
        for dx in ([-.86,0,.86] if num%3==0 else [-.48,.48]):
            if rw or num%2:
                chair(x+dx,z+side*.827,side,['937644','456152','973f31'][num%3])
            if dx<0 or num%3==0:
                place_setting(x+dx,.837,z+side*.292,side,rw)
        if not rw and num%2==0:
            for dx in [-.76,.76]:
                box(x+dx,.038,z+side*.84,.085,.397,.36,walnut)
            box(x,.435,z+side*.84,1.93,.076,.422,oak)
            box(x,.511,z+side*.84,1.88,.055,.39,finish('405856',4))
    if rw:
        flowers(x,.838,z,clay if num%2 else teal)
    else:
        drum(x,.838,z,.085,.3,steel)
        drum(x,1.138,z,.086,.074,teal)
        mug(x+.188,.837,z)
    lamp(x,3.8 if rw else 3.2,z,'basket' if rw else 'enamel',.37 if rw else .304)


def cabinet(x,z,w,d,c,high=.96):
    obstacle(x,z,w,d)
    shade(x,z,w,d,.62)
    box(x,.035,z,w-.105,.14,d-.08,walnut)
    box(x,.143,z,w,high-.207,d,c)
    box(x,high-.064,z,w+.062,.064,d+.054,honey)
    n=round(w/.67)
    for i in range(n):
        xx=x-w*.5+(i+.5)*w/n
        box(xx,.177,z+d*.5,w/n-.03,high-.31,.027,oak)
        box(xx,.219,z+d*.5+.016,w/n-.112,high-.404,.018,c)
        box(xx,high-.23,z+d*.5+.036,.175,.032,.04,gold)


def supply(x,z,w,rw):
    cabinet(x,z,w,.79,walnut if rw else teal)
    box(x,.93,z-.302,w,1.68,.14,walnut)
    for j in range(3):
        y=1.41+.52*j
        box(x,y,z-.05,w,.065,.54,honey)
        box(x,y+.058,z+.207,w,.052,.04,oak)
    for i in range(5):
        box(x+(w-.078)*(i/4-.5),.95,z-.05,.084,1.61,.54,oak)
    for i in range(4):
        xx=x+w*(i/4-.375)
        for k in [-1,0,1]:
            u=xx+k*w*.069
            pot(u,1.475,z,clay if rw else (teal if i%2 else cream),.142)
            if i%2:bowls(u,1.995,z,5,cream)
            else:
                drum(u,1.995,z,.124,.31,[teal,clay,'9a6a41'][k],14)
                drum(u,2.29,z,.127,.035,gold,14)
                box(u,2.068,z+.124,.126,.109,.009,cream)
        if i==0 or i==3:
            green(xx,2.515,z,.64,cream)
        if i%2==1:
            kettle(xx,.96,z,.206,steel)
        else:
            for k in range(5):mug(xx+(k-2)*.18,.96,z,cream)


def coat(x,z,c):
    # Padded sections, zipper, hood, boots and hook.
    rod((x-.08,1.965,z),(x+.14,1.965,z),.02,gold)
    rod((x+.14,1.965,z),(x+.14,2.07,z),.02,gold)
    for i in range(7):
        oval(x,.838+i*.134,z,.343,.254,.55+.052*sin(i*.64),finish(c,4))
    for side in [-1,1]:
        for j in range(5):
            oval(x+.009*j,1.59-j*.129,z+side*(.269+.03*j),.256,.258,.2,finish(c,4))
        box(x+.164,1.02,z+side*.18,.02,.025,.125,iron)
        if c not in ['ab7535','314158']:
            shoe=z+side*.117+.21
            heel=Vector((x+.12,.142,shoe))
            toe=heel+Vector((.156,0,.057 if c==teal else -.043))
            oval(*(heel.lerp(toe,.57)),.38,.146,.182,walnut)
            oval(*toe,.241,.121,.162,iron)
            drum(heel.x,.126,heel.z,.084,.193,walnut)
            drum(heel.x,.315,heel.z,.089,.038,cream)
            drum(heel.x,.353,heel.z,.072,.003,iron)
    box(x+.179,.755,z,.022,1,.017,iron)
    oval(x+.016,1.798,z,.395,.36,.53,finish('cfb697',4))
    oval(x+.103,1.79,z,.31,.243,.42,iron)


def basket(x,y,z,r,c):
    lathe(x,y,z,[(0,r*.74),(.66*r,r),(.69*r,.925*r),(.14*r,.63*r)],finish(c,4),20)
    for i in [1,3,5]:
        drum(x,y+i*.116*r,z,r*(.8+i*.043),.025,walnut,20)


def wallbasket(x,y,z,r):
    for j,c in enumerate([walnut,honey,clay,cream,iron,honey,clay,walnut]):
        radius=r*(1-j*.12)
        lathe(x+j*.012,y,z,[(0,radius),(.027,radius)],finish(c,4),32,True)
    for i in range(18):
        a=2*pi*i/18
        surface([(x+.079,y+r*cos(a+t)*s,z+r*sin(a+t)*s)
                 for t,s in [(-.132,.81),(0,.48),(.132,.81)]],[(0,1,2)],walnut)


def stockpot(x,y,z,r,c,open_top=False):
    lathe(x,y,z,[(0,r*.83),(.055,r),(.265,r),(.29,r*1.04),(.29,r*.946),(.225,r*.946)],c,24)
    if open_top:
        arch(x,y+.281,z,r*1.023,.012,honey if c==clay else steel,'xz')
    else:
        drum(x,y+.269,z,r*1.04,.014,honey if c==clay else steel,24)
    for side in [-1,1]:
        box(x+side*r,y+.182,z,.143,.033,.135,iron)
    if open_top:
        drum(x,y+.23,z,r*.945,.005,'ae5227',20)
        for _ in range(20):
            a=random.random()*6.28
            k=random.random()*r*.85
            oval(x+cos(a)*k,y+.238,z+sin(a)*k,.048,.027,.037,random.choice([gold,'68814d',cream]),6,4)
        rod((x,y+.231,z),(x-.16,y+.565,z+.22),.013,steel)
        rod((x-.12,y+.48,z+.162),(x-.19,y+.617,z+.26),.023,walnut)
    else:
        lathe(x,y+.29,z,[(0,r*1.055),(.031,r),(.085,r*.285)],c,24)
        box(x,y+.39,z,.157,.036,.042,walnut)
        for s in [-1,1]:box(x+s*.053,y+.37,z,.025,.04,.032,iron)


def produce(x,y,z,r):
    basket(x,y,z,r,honey)
    for j in range(11):
        a=j*2.4
        k=r*(.64 if j<7 else .31)
        u=x+k*cos(a)
        v=z+k*sin(a)
        h=y+r*(.62 if j<7 else .89)
        oval(u,h,v,r*.442,r*.42,r*.44,random.choice(['d96727','db9d24','b73b1e','7c9844']),9,5)
        rod((u,h+r*.2,v),(u+.01,h+r*.29,v),.007,'386136',5)


def service_seat(x,z,rw):
    # The placed tray and hand path use the central 62 cm. Dress its flanks.
    box(x,.742,z,1.64,.091,.823,oak)
    box(x,.833,z,1.64,.002,.823,honey)
    for side in [-1,1]:
        box(x,.658,z+.358*side,1.43,.092,.043,walnut)
        for dx in [-.65,.65]:
            box(x+dx,.046,z+.33*side,.093,.702,.093,walnut)
        box(x+.546*side,.835,z,.414,.002,.715,finish('b8703b' if rw else '3d6463',4))
    box(x-.545,.838,z+.129,.224,.008,.226,cream)
    for i in [-1,1]:
        u=x-.545+i*.042
        rod((u,.856,z+.03),(u,.856,z+.218),.008,steel)
        oval(u,.855,z+.053,.039,.012,.057,steel)
    mug(x+.551,.838,z+.147,cream)
    bowls(x-.56,.838,z-.183,2,cream,.111)
    flowers(x+.56,.838,z-.22,clay)
    zz=z+.8
    for side in [-1,1]:
        for dx in [-.2,.2]:
            box(x+dx,.041,zz+side*.2,.069,.433,.069,walnut)
        box(x+side*.248,.457,zz+.245,.047,.625,.094,oak)
    box(x,.416,zz,.546,.118,.529,oak)
    box(x,.534,zz,.51,.039,.458,finish('925331' if rw else teal,4))
    box(x,.517,zz+.245,.528,.542,.081,walnut)
    for j in range(5):
        box(x,.571+j*.094,zz+.248,.531,.079,.102,oak)
    box(x,1.04,zz+.242,.563,.052,.123,honey)


def hall(rw):
    left,right,back,front,door,h=(-24,0,-37,-11,-12,3.8) if rw else (-23,-3,-24,-3,-10,3.2)
    trim=walnut if rw else teal
    mid=(back+front)/2
    w,d=right-left,front-back
    center=(left+right)*.5
    # Wrap the room in sill mouldings. Maintain the existing window openings.
    for y,size,depth,c in [(.036,.685,.046,oak),(.042,.092,.09,trim),(.719,.076,.232,trim),
                            (.797,.024,.262,honey),(2.47,.12,.094,trim),(h-.18,.15,.151,walnut)]:
        box(center,y,back+.124+depth/2,w-.27,size,depth,c)
        box(right-.124-depth/2,y,mid,depth,size,d-.27,c)
    for x in [door-1.58,door+1.58]:
        box(x,0,front-.14,.18,h,.14,trim)
    box(door,2.59,front-.14,3,h-2.59,.124,trim)
    for i in range(1,round(w/.27)):
        box(left+i*.27,.11,back+.178,.022,.61,.021,walnut)
    for i in range(1,round(d/.27)):
        box(right-.178,.11,back+i*.27,.021,.61,.022,walnut)
    for i in range(1,8):
        x=left+w*i/8
        box(x,.801,back+.19,.109,1.68,.101,trim)
        z=back+d*i/8
        box(right-.19,.801,z,.101,1.68,.109,trim)
        if i%2:
            green(x,.821,back+.255,.64,cream)
            green(right-.25,.821,z,.6,clay)
        else:
            # Valance and folded curtains.
            for step in range(7):
                box(x+(step-3)*.085,1.01,back+.27+sin(step*1.6)*.054,.09,1.62,.1,
                    finish(('c59149' if step%2 else 'b0723b') if rw else ('456861' if step%2 else '67887e'),4))
    # Framed ceiling panels, timber ties and cross battens.
    for i in range(8):
        for j in range(8):
            x=left+w*(i+.5)/8
            z=back+d*(j+.5)/8
            box(x,h-.064,z,w/8-.041,.061,d/8-.04,finish('ad7c45' if rw else 'e4d4b3',4 if rw else 1))
    for j in range(1,16):
        z=back+d*j/16
        box(center,h-(.265 if j%4==0 else .13),z,w-.24,.246 if j%4==0 else .104,
            .2 if j%4==0 else .085,walnut if rw else oak)
    for i in range(1,8):
        box(left+w*i/8+.045,h-.177,mid,.125,.164,d-.2,walnut)
    for i in range(6):
        z=back+.8+(d-1.6)*i/5
        box(left+.19,0,z,.24,h,.22,trim)
        rod((left+.17,h-1,z),(left+1.15,h-.083,z),.092,oak)
    # Kitchen island. Keep both interactive trays accessible.
    cx,cz=(-17,-16.9) if rw else (-18,-10.9)
    for z in ([cz,-20.9] if rw else [cz]):
        shade(cx,z,2.66,.87,.62)
        box(cx,.965,z,2.66,.047,.86,honey)
        box(cx,.12,z+.408,2.48,.76,.024,trim)
        for i in range(-4,5):
            box(cx+.27*i,.15,z+.43,.22,.7,.028,oak)
        for side in [-1,1]:
            box(cx+side*1.312,.09,z,.038,.86,.83,trim)
    if rw:produce(cx+.86,1.012,cz,.26)
    else:kettle(cx-.86,1.012,cz,.185,steel)
    ex=(left+.26+cx-1.32)/2
    span=cx-1.32-left-.26
    cabinet(ex,cz,span,.81,trim,1.012)
    for i in range(6):
        x=ex-span/2+.367+i*(span-.74)/5
        if rw:
            if i in [0,4]:produce(x,1.012,cz,.315 if i==4 else .246)
            elif i in [1,2]:stockpot(x,1.012,cz,.276,clay if i==2 else steel,i==2)
            elif i==3:
                box(x,1.012,cz,.37,.026,.53,oak)
                for j in [-1,1]:
                    rod((x+.087*j,1.048,cz-.244),(x+.087*j,1.048,cz+.21),.017,walnut)
                    oval(x+.087*j,1.065,cz-.163,.113,.079,.125,steel)
            else:bowls(x,1.012,cz,6,cream,.177)
        elif i==1:stockpot(x,1.012,cz,.263,steel,True)
        elif i==2:stockpot(x,1.012,cz,.28,teal)
        elif i==3:
            for j in range(3):mug(x,1.012,cz-.2+j*.2)
        elif i==4:bowls(x,1.012,cz,6,cream,.154)
        else:kettle(x,1.012,cz,.22,steel)
    supply(ex,cz-2.82,span-.12,rw)
    if rw:
        cabinet(left+.72,cz-1.41,.75,1.97,walnut,1.012)
        for i in range(3):basket(left+.72,1.012,cz-.81-.59*i,.245,honey)
        for x in [-17.94,-16.14]:bowls(x,1.012,-20.9,5)
    for i in range(4):lamp(cx+.4-i*1.78,h,cz,'basket' if rw else 'enamel',.322)
    if rw:
        for i,z in enumerate([-13.6,-15.24,-18,-23,-25,-27,-29.8,-32.5,-34.5]):
            wallbasket(left+.138,2.171+.387*sin(i*2),z,.54+.135*(i%3))
        positions=[(-4,-15),(-8,-15),(-4,-19),(-8,-19),(-4,-23),(-8,-23),
                   (-4,-27),(-4,-31),(-4,-35),(-9,-35),(-14,-34),(-19,-34),
                   (-13.6,-29),(-18,-29),(-19,-24)]
        for z in [-25,-29,-33]:
            cabinet(-22.8,z,1.42,2.81,walnut,.71)
            for j in range(4):basket(-22.8,.71,z-.88+.58*j,.25,honey if j%2 else clay)
        for z in [-17,-21,-25,-29,-33]:
            green(-1.12,.05,z,1.9,clay)
            obstacle(-1.12,z,.72,.72)
        rug(-12,.052,-18,2.16,12.73,'a54c32',True)
        rug(-8,.052,-30.86,2.76,2.55,'9d3e25',True)
        sx,sz=-8,-30.8
    else:
        for x in [-19,-13,-7]:
            box(x,.18,back+.26,2.28,.44,.12,'9a886f')
            for i in range(-5,6):box(x+i*.2,.12,back+.318,.15,.55,.095,white)
        box(-13,.16,back+.23,16,.058,.08,steel)
        box(left+.18,1.88,-7.43,.14,.16,5.53,oak)
        box(left+.42,.035,-7.43,.65,.044,5.61,oak)
        for j in range(5):box(left+.42,.061,-10.18+j*1.38,.621,.33,.046,walnut)
        box(left+.42,.378,-7.43,.64,.067,5.65,honey)
        obstacle(left+.42,-7.43,.64,5.65)
        for i,c in enumerate([clay,teal,'354869','ab7535','314158']):
            coat(left+.343,-5.33-i*1.04,c)
        positions=[(-6,-6.66),(-6,-10.6),(-6,-14.6),(-6,-18.6),(-7,-22),
                   (-11.5,-22),(-16,-22),(-20,-22),(-17,-18.45),(-20.7,-18.45),
                   (-20.8,-15.3),(-10.2,-14.5),(-16.8,-6.4)]
        rug(-10,.052,-8.36,2.37,9.56,'3b6763')
        rug(-12,.052,-18.87,2.82,2.74,'43666e')
        for x in [-15,-9,-4.4]:
            green(x,.045,back+.78,1.44,teal)
            obstacle(x,back+.78,.58,.58)
        sx,sz=-12,-18.8
    for i,(x,z) in enumerate(positions):
        dining(x,z,rw,i)
    # Dress the existing quest table at its far edge only.
    service_seat(sx,sz,rw)
    lamp(sx,h,sz,'basket' if rw else 'enamel')
    shade(sx,sz,1.61,1.43)
    for x in [door-2.12,door+2.12]:
        green(x,.045,front-.79,1.715,clay if rw else teal)
        obstacle(x,front-.79,.71,.71)
    for i in [-1,1]:
        x=door+i*2.54
        for j in range(2):
            z=front-3.07-j*3.42
            box(x,.06,z,.246,h-.19,.246,walnut)
            box(x,.04,z,.38,.32,.38,oak)
            box(x,h-.52,z,.372,.34,.372,oak)
            obstacle(x,z,.38,.38)
            shade(x,z,.52,.52)
            green(x+.45*i,.05,z,1.35,clay)
            obstacle(x+.45*i,z,.51,.51)
    ground(center,mid,w-.215,d-.215,.047,'a97b55' if rw else '977153',2)


def rain_hut():
    shelter()
    def height(x,z):
        return (90-z)*.05+.3*np.sin(x/25)
    def level(x,z):return height(x,z)+.19
    roof=height(-12,10)+3.2
    for x in [-17.6,-6.4]:
        s=1 if x<-12 else -1
        for z in [4.4,10,15.6]:
            y=height(x,z)
            box(x,y-.12,z,.46,.59,.46,'77786d')
            box(x,y+.43,z,.48,.076,.48,'ada693')
            box(x,y+.5,z,.25,roof-y-.5,.25,walnut)
            box(x,y+.518,z,.29,.24,.29,iron)
            for h in [.55,.704]:
                rod((x-.157,y+h,z),(x+.157,y+h,z),.027,steel)
            rod((x,roof-1.01,z),(x+1.23*s,roof-.105,z),.102,walnut)
            if z==10:obstacle(x,z,.4,.4)
        for z in [7.2,12.6]:
            shade(x+s*.58,z,.68,2.6,.61)
        # Open side rail with a deliberate gap at the two walk-through ends.
        for dy in [.42,.93]:
            rod((x,height(x,4.4)+dy,4.4),(x,height(x,15.6)+dy,15.6),.056,oak)
        obstacle(x,10,.16,11.2)
        for i in range(31):
            z=4.61+i*.357
            y=height(x,z)
            box(x,y+.41,z,.043,.53,.044,walnut)
        for z in [5,9.9,15]:
            green(x+.73*s,level(x+.73*s,z),z,1.22,walnut)
            obstacle(x+.73*s,z,.5,.53)
            shade(x+.73*s,z,.53,.62)
        # Slotted drains and downpipes outside the seating.
        rod((x-.42*s,roof-.047,4),(x-.42*s,roof-.047,16),.104,iron)
        rod((x-.42*s,height(x,15.6),15.62),(x-.42*s,roof-.04,15.62),.062,steel)
        for i in range(60):
            z=4.1+i*.2
            box(x,level(x,z),z,.418,.023,.176,iron)
            for t in [-.05,.05]:box(x,level(x,z)+.023,z+t,.308,.008,.04,steel)
    for i in range(20):
        z=4.29+i*.6
        box(-12,roof-.204,z,11.89,.117,.089,oak)
    for z in [6.8,10.3,13.67]:
        box(-12,roof-.27,z,11.9,.157,.177,walnut)
        for x in [-15.46,-8.54]:lamp(x,roof-.23,z,'basket',.328)
    for side in [-1,1]:
        x=-12+side*3.43
        z=10
        y=level(x,z)
        box(x,y+.707,z,.874,.083,1.47,honey)
        for dx in [-.33,.33]:
            for dz in [-.58,.58]:
                leg=height(x+dx,z+dz)
                box(x+dx,leg,z+dz,.086,y+.707-leg,.085,iron)
        obstacle(x,z,.88,1.47)
        shade(x,z,.93,1.56)
        basket(x,y+.79,z-.311,.22,oak)
        drum(x,y+.79,z+.32,.097,.324,steel)
        drum(x,y+1.114,z+.32,.1,.054,teal)
        mug(x-.23,y+.79,z+.21,cream)
    ground(-12,10,11.86,11.98,level,'927050',2,.098,False)
    for x in [-17.91,-6.09]:
        for j in range(12):
            z=4.5+j
            box(x,height(x,z)-.091,z,.122,.258,1,walnut)
    for z in [4.03,15.97]:
        for j in range(12):
            x=-17.5+j
            box(x,height(x,z)-.052,z,1,.249,.158,walnut)


def stool(x,z,y,c):
    obstacle(x,z,.452,.452)
    for i in range(4):
        t=i*pi/2+pi/4
        rod((x+.222*cos(t),y,z+.222*sin(t)),(x+.16*cos(t),y+.531,z+.16*sin(t)),.025,iron)
    arch(x,y+.18,z,.2,.014,steel,'xz')
    drum(x,y+.51,z,.233,.061,walnut,18)
    drum(x,y+.568,z,.217,.027,c,18)
    shade(x,z,.413,.42,.517)


def pattern(x,y,z,r,c):
    for i in range(8):
        t=i*pi/4
        surface([(x,y+r*cos(t+a)*s,z+r*sin(t+a)*s)
                 for a,s in [(-.395,.4),(0,1),(.395,.4),(0,.14)]],[(0,1,2,3)],c)


def pastry(x,y,z,r,c):
    oval(x,y+r*.37,z,2*r,.8*r,1.57*r,c,14)
    for i in range(-1,2):
        rod((x+i*r*.44-r*.085,y+r*.73-abs(i)*.05*r,z-r*.35),
            (x+i*r*.44+r*.085,y+r*.73-abs(i)*.05*r,z+r*.35),r*.043,'f5cc86',6)


def display(x,y,z,w,d,h,edge):
    for side in [-1,1]:
        for dz in [-1,1]:
            box(x+side*w*.48,y,z+dz*d*.48,.036,h,.036,edge)
    for i in range(3):
        yy=y+i*h/2
        box(x,yy,z,w,.037,d,edge)
        if i==2:break
        box(x,yy+.038,z,w*.94,.015,d*.94,cream)
        for a in [-1,0,1]:
            for b in [-1,0,1]:
                u=x+w*.268*a
                v=z+d*.304*b
                if i:
                    pastry(u,yy+.052,v,min(w*.126,.115),'c8833f')
                else:
                    box(u,yy+.052,v,w*.21,.116,d*.23,walnut)
                    box(u,yy+.123,v,w*.21,.021,d*.23,honey)
                    box(u,yy+.168,v,w*.21,.023,d*.23,cream)
                    oval(u,yy+.217,v,.063,.07,.069,clay,8,4)
    box(x+w*.44,y+h-.025,z,.049,.022,d*.912,finish('ffdd9e',5))


def market_table(x,z,sg):
    obstacle(x,z,.91,1.28)
    shade(x,z,.93,1.41)
    drum(x,.04,z,.28,.07,iron)
    drum(x,.11,z,.079,.672,steel)
    box(x,.775,z,.916,.071,1.278,cream if sg else oak)
    for t in [-1,1]:
        stool(x,z+.915*t,.033,clay if sg else honey)
        place_setting(x,.847,z+.352*t,t,False)
    box(x-.313,.847,z,.157,.152,.21,teal)
    box(x-.313,.999,z,.044,.07,.127,white)


def ladles(x,y,z):
    rod((x,y,z-.88),(x,y,z+.88),.024,steel)
    for i in range(5):
        zz=z+(i-2)*.363
        arch(x+.029,y-.044,zz,.047,.008,steel)
        h=.4+.086*(i%3)
        rod((x+.069,y-.05,zz),(x+.069,y-h,zz),.019,walnut if i%2 else steel)
        if i%2:
            box(x+.07,y-h-.138,zz,.021,.157,.13,steel)
        else:
            oval(x+.083,y-h,zz,.093,.199,.19,steel)
            oval(x+.101,y-h+.01,zz,.079,.14,.151,'637476')


def kiosk(sg):
    if sg:
        # Continuous tile wainscot and glazed floral frieze.
        for j in range(25):
            z=7.584+j*.283
            for i in range(4):
                y=.034+i*.242
                box(-10.49,y,z,.029,.237,.279,teal if i!=2 else cream)
                if i==2:pattern(-10.467,y+.119,z,.119,teal if j%2 else '487f89')
            box(-10.49,2.56,z,.604,.237,.284,cream if j%2 else teal)
            rod((-10.174,2.57,z-.111),(-10.174,2.57,z+.111),.066,cream if j%2 else teal)
        for z in [7.56,9.95,12.35,14.45]:
            box(-10.49,2.782,z,.052,.46,.06,iron)
        box(-10.45,2.526,11,.136,.03,6.5,finish('ffedb0',5))
        for z in [8.45,13.57]:
            for y in [1.56,2.026]:
                box(-12.65,y,z,.414,.052,2.38,oak)
                for j in range(6):
                    v=z-.93+.37*j
                    if j%3==0:bowls(-12.61,y+.052,v,6)
                    elif y>2:pot(-12.61,y+.052,v,[teal,clay,cream][j%3],.142)
                    else:
                        drum(-12.61,y+.052,v,.127,.259,steel)
                        drum(-12.61,y+.311,v,.129,.025,iron)
            green(-12.585,2.078,z+1.03,.73,clay,False)
        for i in range(10):
            for j in range(5):
                box(-12.812,.74+.262*j,11+(i-4.5)*.275,.033,.258,.269,cream if j!=3 else teal)
        ladles(-12.62,1.925,11)
        box(-12.36,2.293,11,.95,.39,2.61,steel)
        box(-12.344,2.25,11,1.043,.062,2.722,iron)
        for z in [10.19,11,11.81]:box(-11.92,2.406,z,.069,.065,.58,cream)
        display(-11.112,1.072,13.546,.946,1.489,.79,iron)
        box(-11.043,1.07,9.409,1.09,.101,1.857,iron)
        box(-11.043,1.171,9.409,1.099,.023,1.88,steel)
        for z in [8.994,9.846]:
            drum(-11.028,1.194,z,.374,.039,iron,32)
            stockpot(-11.028,1.233,z,.321,steel,z<9.1)
            box(-10.487,1.091,z,.025,.052,.106,walnut)
            box(-10.479,1.099,z+.129,.013,.019,.022,finish('f6bc47',5))
        for z in [8.246,10.653,12.54]:
            x=-11.21 if z>12 else -10.89
            drum(x,1.071,z,.21,.028,walnut,20)
            bowls(x,1.099,z,6,cream,.166)
        for z in [11.497,11.74,11.98]:
            drum(-11.37,1.072,z,.084,.214,clay)
            drum(-11.37,1.286,z,.088,.034,cream)
        for z in [6.07,15.71]:
            market_table(-7.41,z,True)
            lamp(-7.41,3.206,z,'enamel',.259)
        for z in [7.41,14.74]:
            green(-11.96,.033,z,1.395,clay)
            obstacle(-11.96,z,.505,.505)
        flowers(-9.76,.844,.594,teal)
        for z in [3.99,-2.76]:market_table(-10.64,z,True)
        for v in [5,17]:
            for y in [1.22,1.814]:
                box(-12.677,y,v,.476,.061,3.76,walnut)
                for j in range(9):
                    zz=v-1.58+j*.395
                    if j%3==1:bowls(-12.57,y+.061,zz,6)
                    elif j%3==0:pot(-12.57,y+.061,zz,clay,.162)
                    else:green(-12.67,y+.061,zz,.45,cream)
        shade(-11.1,11,1.31,7.12)
        ground(-9.404,9.15,6.81,21.5,.035,'88847a',6,.1)
    else:
        cairo_counter()
        # Collared stock pot and an enamel lid on the existing stove.
        for y,r in [(.954,.372),(1.031,.373),(1.401,.379),(1.472,.392)]:
            drum(-10.8,y,12,r,.025,gold,32)
        lathe(-10.8,1.49,12,[(0,.38),(.066,.317),(.095,.136)],steel,32)
        arch(-10.8,1.581,12,.096,.024,walnut,'zy',0,pi)
        for z in [11.619,12.381]:
            box(-10.8,1.25,z,.276,.061,.145,walnut)
        for i in range(5):
            z=11.58+i*.2
            drum(-10.191,.954,z,.062,.139,'895431',14)
            arch(-10.191,1.096,z,.061,.005,gold,'xz')
            drum(-10.191,1.094,z,.055,.002,'4b210e',14)
        # Frame the communal table without touching the centre food anchor.
        box(-8,.738,-6,1.279,.056,.922,honey)
        for side in [-1,1]:
            x=-8+side
            box(x,.49,-6,.512,.037,.486,finish('226862',4))
            for j in range(6):
                box(x,.573+j*.094,-5.78,.521,.07,.085,oak)
            for dx in [-.224,.224]:
                box(x+dx,.432,-5.785,.057,.716,.082,walnut)
            box(x,1.116,-5.776,.541,.058,.11,honey)
            # Runners lie on the cafe table top (0.815 m, build_egypt_places.py). The diner's side (x>-8)
            # stays clear for the ful and bread the game serves there; only the far setting is laid.
            box(-8+.396*side,.815,-6,.29,.005,.725,finish('a95536',4))
            if side<0:
                mug(-8.396,.82,-5.753,teal)
                bowls(-8.396,.82,-6.184,2,cream,.106)
        for z in [-9,-5.85,-2.55]:
            box(-12.79,.03,z,.854,1.022,2.723,walnut)
            box(-12.79,1.042,z,.943,.087,2.81,honey)
            obstacle(-12.79,z,.943,2.81)
            for j in range(5):
                v=z+(j-2)*.501
                if j%2:pot(-12.57,1.129,v,clay,.19)
                else:bowls(-12.57,1.129,v,5,cream,.172)
            box(-12.96,1.791,z,.72,.077,2.782,oak)
            for j in range(4):basket(-12.74,1.868,z+(j-1.5)*.648,.265,honey)
            for t in [-1,1]:box(-13.071,.071,z+t*1.32,.146,2.94,.145,walnut)
        green(-11.065,.05,-6.823,2.046,clay)
        obstacle(-11.065,-6.823,.864,.864)
        ground(-10.15,-6,6.84,11.34,.038,'bfa176',6,.098,False)
        for z in [11.37,12.63]:
            # Brass taps, handles, finials, footed glasses.
            for i in [-1,1]:
                arch(-10.91,1.382,z+i*.208,.094,.015,walnut,'zy')
            rod((-10.71,1.227,z),(-10.545,1.227,z),.023,walnut)
            drum(-10.55,1.162,z,.021,.085,gold)
            drum(-10.58,1.232,z,.013,.085,gold)
            box(-10.58,1.317,z,.061,.024,.125,iron)
            drum(-10.53,.958,z,.072,.147,'b78b51')
            drum(-10.53,1.106,z,.076,.014,cream)
        for side in [-1,1]:
            zz=12+side*2.071
            x=-10.97
            obstacle(x,zz,1.246,2.04)
            box(x,.04,zz,1.21,.877,2.04,walnut)
            box(x,.906,zz,1.29,.063,2.076,honey)
            for j in range(8):
                v=zz+(j-3.5)*.247
                box(x+.611,.093,v,.024,.76,.232,oak)
                pattern(x+.63,.503,v,.119,gold)
            if side==1:
                display(x,.97,zz,1.021,1.86,.871,walnut)
            else:
                for j in range(3):
                    produce(x,.971,zz+(j-1)*.594,.291)
                    bowls(x+.413,.973,zz+(j-1)*.594,3)
            lamp(x,3.07,zz,'brass',.247)
            green(-10.84,.042,zz+side*1.31,1.55,clay)
            obstacle(-10.84,zz+side*1.31,.61,.61)
            stool(-9.608,zz+side*.563,.035,honey)
        # Recessed shelves from the existing stone arcade.
        for z in [-21,-12,2,16,11.7]:
            for y in [.94,1.59]:
                if z==11.7:
                    box(-12.775,y-.066,z,.568,.061,3.34,walnut)
                for i in range(6):
                    v=z-1.035+i*.408
                    if (i+int(y))%3:pot(-12.75,y,v,[gold,clay,teal][i%3],.168)
                    else:bowls(-12.75,y,v,5,cream,.151)
            box(-12.8,2.71,z,1.12,.076,.077,walnut)
            lamp(-12.344,2.708,z,'brass',.202)
        for i in range(30):
            v=8.55+.226*i
            box(-11.908,2.96,v,2.396,.049,.226,finish('d8a156' if i%4 else '9e5738',4))
        for z in [8.55,15.22]:
            box(-11.91,2.871,z,2.45,.093,.1,walnut)
            box(-11.98,0,z,.124,2.91,.123,walnut)
            obstacle(-11.98,z,.136,.136)
        for z in [-9.73,-3.32]:
            market_table(-8.81,z,False)
            lamp(-8.81,3.076,z,'brass',.235)
        rug(-8,.042,-6,3.64,2.015,'a84b31',True)
        for z in [10.01,12,14.1]:shade(-10.98,z,1.31,2.05,.53)
        ground(-10.446,12,5.35,8.4,.043,'bc976c',6,.093,False)


book_colors=['b46237','57706a','ae4533','dba649','87525a','7c8e57','434e69','d5c29e','78533d','446964']


def book_row(x,y,z,length,face=1,scale=1):
    start=z-length*.5
    end=start+length
    while start<end-.055:
        w=min(end-start,random.uniform(.032,.085)*scale)
        height=random.uniform(.224,.337)*scale
        depth=random.uniform(.176,.226)*scale
        c=random.choice(book_colors)
        at=start+w*.5
        box(x,y,at,depth,height,w-.003,c)
        spine=x+face*(depth*.5+.003)
        box(spine,y+height*.77,at,.007,.009,w*.95,honey)
        if w>.052:
            box(spine,y+height*.48,at,.007,height*.153,w*.75,cream)
            box(spine,y+.022,at,.007,.014,w*.93,walnut)
        box(x,y+height,at,depth*.89,.003,w*.8,cream)
        start+=w+.002


def book(x,y,z,c,a=0):
    box(x,y,z,.205,.038,.283,c,a)
    box(x,y+.006,z,.207,.026,.285,cream,a)
    box(x+.099*cos(a),y+.001,z+.099*sin(a),.014,.039,.28,c,a)


def open_book(x,y,z):
    box(x,y,z,.34,.014,.242,teal)
    for s in [-1,1]:
        for i in range(5):
            box(x+s*.081,y+.014+i*.003,z,.156,.003,.228,'f7e5c3')
        for j in range(8):
            box(x+s*.08,y+.03,z-.07+j*.018,.097+.021*sin(j+s),.001,.0025,'a99276')
        box(x+s*.013,y+.021,z,.015,.012,.229,'e4d2ac')
    rod((x-.169,y+.034,z-.087),(x-.008,y+.039,z+.035),.006,gold)


def bookshelf(x,z,w,levels):
    depth=.374
    h=.086+levels*.397
    box(x-.173,.021,z,.031,h,w,walnut)
    for s in [-1,1]:box(x,.019,z+s*(w/2-.022),depth,h,.046,oak)
    for j in range(levels+1):
        y=.084+j*.397
        box(x,y,z,depth+.012,.037,w,honey)
        if j==levels:continue
        section=w-.102
        if j%3==1:
            book_row(x+.025,y+.037,z-.182,section-.364)
            for k in range(4):book(x+.035,y+.038+.038*k,z+w/2-.212,book_colors[k+j],k*.04)
        else:book_row(x+.033,y+.037,z,section)
    box(x,h+.041,z,.432,.049,w+.062,oak)
    obstacle(x,z,depth+.028,w+.042)
    shade(x,z,depth,w)
    return h+.09


def cushion(x,y,z,w,h,d,c):
    def power(v):return math.copysign(abs(v)**.48,v)
    points=[]
    n=36
    for j in range(17):
        a=(j/16-.5)*3.124
        for i in range(n):
            t=i*2*pi/n
            u=power(cos(t))*power(cos(a))
            v=power(sin(t))*power(cos(a))
            points.append((x+u*w*.5,y+h*(.5*power(sin(a))+.022*sin(t*9)*sin(2*a)),z+v*d*.5))
    surface(points,[(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n)
                    for j in range(16) for i in range(n)],finish(c,4))
    for i in range(n):
        rod(points[8*n+i],points[8*n+(i+1)%n],.0045,cream,5)


def apartment():
    room()
    # Continuous folded bedspread with deep side drape and a loose hem.
    pts=[]
    for j in range(65):
        v=j/64
        for i in range(89):
            u=i/44-1
            edge=max(0,abs(u)-.828)/.172
            x=2.6+u*1.013-math.copysign(.12*edge**1.55,u)
            z=-1.706+v*1.543+.013*sin(14*u)
            y=.807+.009*sin(22*u+v*3)+.007*sin(42*u-3*v)-.392*edge**2
            y+=.022*math.exp(-((v-.045)*24)**2)
            y-=.221*(max(0,v-.93)/.07)**2
            pts.append((x+.01*edge*sin(v*54),y,z))
    for j in range(64):
        for i in range(88):
            idx=j*89+i
            c='728e7c' if j<42 else 'ead8b5'
            if j<42 and i%8==0:c='658570'
            if j>42 and (j%8==3 or i%15==2):c='997655'
            if j>42 and j%8==5:c=teal
            surface([pts[k] for k in [idx,idx+89,idx+90,idx+1]],[(0,1,2,3)],finish(c,4))
    for i in range(73):
        t=i/72
        x=1.729+1.743*t
        rod((x,.724,-.151),(x-.004,.635+.026*sin(i*3),-.147),.0045,honey,5)
    for x in [2.205,2.994]:
        cushion(x,.768,-2.058,.77,.238,.56,'f9f1d7')
    for j in range(17):
        box(1.783+.102*j,.412,-2.418,.075,.941,.023,oak)
    box(2.595,1.347,-2.486,1.92,.052,.178,honey)
    # Deep visible bedside book cubby wraps two exposed faces.
    box(1.30,.095,-1.746,.558,.346,.03,walnut)
    box(1.30,.454,-1.734,.564,.137,.036,oak)
    box(1.30,.518,-1.699,.133,.017,.04,gold)
    box(.997,.088,-2.05,.036,.351,.58,walnut)
    book_row(.969,.113,-2.05,.53,-1,.937)
    for j in range(8):
        x=1.073+j*.063
        h=.27+.045*sin(j*2)
        box(x,.117,-1.712,.058,h,.092,book_colors[j])
        box(x,.161,-1.661,.05,.011,.006,honey)
    for h in [.075,.428]:box(1.256,h,-2.023,.675,.033,.703,honey)
    drum(1.15,.681,-2.18,.068,.188,walnut)
    green(1.478,.659,-2.18,.531,teal)
    # Curtains hang from the existing rail.
    for side in [-1,1]:
        for j in range(32):
            x=side*(2.02+j*.033)
            z=-3.687+.061*sin(j*.807)
            box(x,.091,z,.047,2.84,.061,finish('bc9979' if sin(j*.807)<0 else 'e7d6b6',4))
            if j%3==0:arch(x,2.927,z,.043,.008,gold,'zy')
        box(side*2.541,1.133,-3.582,1.056,.066,.059,oak)
    green(.564,.815,-3.571,.727,cream)
    open_book(-.628,.816,-3.335)
    mug(-.934,.815,-3.34,teal)
    box(-.3,.719,-3.429,2.362,.065,.686,honey)
    for i in range(4):book(.22,.815+i*.038,-3.563,book_colors[i],.032*i)
    for u in [-3,-1.61]:
        cushion(u,.774,1.996,.456,.464,.239,'c58751' if u<-2 else 'e6c994')
    open_book(-2.391,.498,.535)
    mug(-2.048,.461,.635,teal)
    for y in [.084,.935]:book_row(3.103,y,2.339,1.84,-1)
    green(3.125,1.384,2.87,.944,teal,True)
    flowers(3.175,1.384,1.732,cream)
    for i in range(5):book(3.127,1.384+i*.038,2.187,book_colors[i],i*.052)
    for a,b,w,d in [(2.6,-1.32,1.73,2.34),(1.29,-2.05,.603,.59),(-.3,-3.41,2.31,.61),
                    (-2.3,1.93,2,.897),(3.245,2.34,.58,2),(-3.23,-1.38,.72,2.42)]:
        shade(a,b,w,d,.516)
    lights.extend([(1.161,-2.18,.992,.361),(-.64,-3.84,2.167,.179)])
    ground(0,0,7.222,8.03,.026,'be976e',2,.069)
    rug(.816,-.002+.033,-1.034,1.422,3.188,'b68951')
    rug(-2.18,.037,.986,2.604,2.368,'485e53')
    for x in [1.29,1.59]:
        oval(x,.093,.481,.196,.104,.365,finish('b68858',4))
        cushion(x,.133,.407,.214,.092,.182,'e9d9bf')


def reading_room():
    library()
    for z in [-3.152,3.152]:
        top=bookshelf(-4.707,z,1.54,7)
        green(-4.695,top,z,.666,clay)
        for i in [-1,1]:
            green(-5.03,.793,z*.584+i*.271,.43,cream)
        for i in range(8):
            x=-4.454
            y=top-.072*i
            oval(x+.05*sin(i),y,z+.069*cos(i*4),.04,.17,.173,'657c42')
    for j in range(5):
        z=-1.412+.707*j
        box(-4.363,.058,z,.026,.307,.654,walnut)
        if j%2==0:
            book_row(-4.317,.072,z,.601,1,.807)
        else:
            box(-4.297,.083,z,.144,.25,.594,finish('b8824e',4))
            box(-4.216,.198,z,.031,.049,.146,walnut)
        box(-4.309,.366,z,.134,.048,.71,oak)
    for z in [-.974,.481,1.203]:
        cushion(-4.973,.734,z,.22,.476,.413,teal if z<0 else 'bb7346')
    green(-4.924,.798,.037,.811,teal)
    for z in [-1.5,1.5]:
        open_book(-3.794,.783,z-.112)
        mug(-4.084,.783,z+.213,teal if z<0 else white)
        shade(-3.891,z,.87,.822)
        shade(-2.919,z,.576,.52)
        lights.append((-3.921,z,.756,.225))
    for k in range(4):book(-4.602,.518+k*.038,.032,book_colors[k],k*.1)
    box(-4.793,3.014,0,.423,.112,7.81,oak)
    for x in [-4.891,-4.741,-4.59]:
        box(x,3.154,0,.103,.316,7.679,honey)
    for i in range(7):
        z=-3.3+i*1.1
        drum(-4.714,2.988,z,.067,.027,finish('ffcf8b',5))
    for z in [-1.499,1.493]:
        box(-3.72,3.371,z,2.86,.158,.13,oak)
    for j in range(4):
        book(3.826,.951,1.32,book_colors[j],j*.113)
    flowers(3.839,.951,1.788,teal)
    shade(-4.786,0,.971,3.638)
    shade(3.194,1.497,1.794,.96)
    shade(0,-3.922,5.982,.72)
    ground(0,0,10.541,8.817,.021,'c5a985',2,.087)
    rug(-2.208,.026,0,1.142,4.762,'627368')


def observatory():
    # Preserve the central downward view. The guard follows the arc below it.
    for i in range(-9,9):
        a=(i+.5)*pi/24
        for r,y,h,depth,c in [(11.67,.29,.052,.122,oak),(11.59,.397,.045,.071,iron),
                              (11.59,.574,.044,.064,steel),(11.59,.767,.067,.094,honey),
                              (11.138,.021,.008,.028,gold),(10.965,.021,.007,.022,walnut)]:
            box(r*sin(a),y,-r*cos(a),2*r*math.tan(pi/48)+.009,h,depth,c,a)
        r=11.336
        x,z=r*sin(a),-r*cos(a)
        box(x,.024,z,.303,.019,.126,iron,a)
        box(x,.043,z,.242,.009,.078,finish('ffcd82',5),a)
        lights.extend([(x,z,.274,.8),(x,z+.104,.656,.22)])
        post=pi*i/24
        box(11.59*sin(post),.012,-11.59*cos(post),.063,.768,.073,iron,post)
        for dy in [.291,.741]:
            box(11.59*sin(post),dy,-11.59*cos(post),.094,.061,.101,gold,post)
    # A continuous segmented ring bench and warm kick light facing the city.
    for i in range(-18,18):
        a=(i+.5)*pi/91
        for r,y,h,depth,c in [(7.575,.021,.35,.32,iron),(7.746,.139,.037,.024,finish('edaa62',5)),
                             (7.568,.367,.138,.676,walnut),(7.29,.468,.583,.13,walnut)]:
            box(r*sin(a),y,-r*cos(a),r*.03464,h,depth,c,a)
        for j in range(6):
            r=7.381+.09*j
            box(r*sin(a),.502,-r*cos(a),r*.0344,.031,.081,honey if j%2 else oak,a)
            box(7.365*sin(a),.582+.086*j,-7.365*cos(a),.256,.072,.065,oak,a)
        if i%4==0:
            box(7.608*sin(a),.527,-7.608*cos(a),.044,.174,.042,iron,a)
            box(7.59*sin(a),.691,-7.59*cos(a),.082,.039,.578,walnut,a)
        lights.append((7.775*sin(a),-7.775*cos(a),.297,.161))
    for s in [1,-1]:
        x=s*3.951
        z=-9.809
        if s<0:obstacle(x,z,.52,.62)
        for r,y,h,c in [(.284,.017,.136,iron),(.241,.149,.063,steel),(.147,.206,.174,iron),
                         (.088,.37,.722,steel),(.147,1.071,.143,iron),(.18,1.182,.129,gold)]:
            drum(x,y,z,r,h,c,24)
        for j in range(8):
            a=j*pi/4
            drum(x+.241*cos(a),.149,z+.241*sin(a),.017,.017,gold)
        for dx in [-.154,.154]:
            box(x+dx,1.243,z,.083,.257,.139,iron)
        axis=Vector((s*.367,-.228,-.902))
        centre=Vector((x,1.463,z))
        for start,end,r,c in [(-.43,-.27,.081,iron),(-.287,-.182,.104,gold),(-.19,.14,.124,steel),
                              (.14,.287,.146,iron),(.28,.352,.152,gold),(.352,.361,.123,'223b59')]:
            rod(centre+axis*start,centre+axis*end,r,c,24)
        rod((x-.227,1.443,z),(x+.227,1.443,z),.067,walnut,18)
        for dx in [-.219,.219]:
            rod((x+dx,1.44,z),(x+dx,1.294,z+.228),.024,iron)
        shade(x,z,.598,.641,.68)
    # Follow the curve so the stone inlay has no rectangular end in the walkway.
    na,nr=440,108
    rings=np.linspace(7.12,11.97,nr+1)
    arc=np.linspace(-1.23,1.23,na+1)
    theta,radius=np.meshgrid(arc,rings)
    X=radius*np.sin(theta)
    Z=-radius*np.cos(theta)
    glow=np.zeros_like(X)
    for x,z,r,power in lights:
        glow+=power*np.exp(-((X-x)**2+(Z-z)**2)/r**2)
    values=np.array([.242,.26,.304])+glow[:,:,None]*np.array([1,.69,.353])
    start=len(verts)
    surface(np.stack((X,X*0+.017,Z),-1).reshape(-1,3).tolist(),
            [(i,i+na+1,i+na+2,i+1) for j in range(nr)
             for i in range(j*(na+1),j*(na+1)+na)],finish('424552',6))
    lighting.update(enumerate(values.reshape(-1,3).tolist(),start))


def print_frame(x,y,z,w,h,side,theme):
    # Layered paper landscapes on walls facing +/- X.
    box(x,y,z,.052,h,w,oak)
    box(x+side*.031,y+.034,z,.014,h-.068,w-.068,cream)
    box(x+side*.048,y+.098,z,.021,h-.196,w-.196,'ecd5a3' if theme else '99b2b7')
    xx=x+side*.063
    lathe(xx,y+h*.676,z+w*.193,[(0,h*.116),(.011*side,h*.116)],clay if theme else cream,25,True)
    for k,c in enumerate([['769b94','486e66','2c4d49'],['ce9462','a35734','4b4941']][theme]):
        pts=[]
        for i in range(37):
            zz=z+(w-.212)*(i/36-.5)
            u=xx+side*(.024+.004*k)
            pts.extend([(u,y+.101,zz),(u,y+h*(.529-k*.103+.097*sin(i*.23+theme*4+k*2)),zz)])
        surface(pts,[(i,i+1,i+3,i+2) for i in range(0,72,2)],c)


def domestic():
    apartment()
    for i in range(3):
        print_frame(-3.568,1.287,.934+i*.917,.771,.933,1,i%2)
    # Close the gap between the old door jamb and the partition.
    box(-.841,.0,4.086,.407,3.128,.154,'d8cdb6')
    box(-.84,.028,3.985,.442,.132,.049,oak)
    box(-.88,.17,3.986,.087,2.941,.052,honey)
    # Keep the shelf entirely to the right of the clear doorway.
    box(.749,1.572,3.821,2.255,.068,.336,oak)
    for x in [-.04,1.534]:
        rod((x,1.337,3.971),(x,1.584,3.689),.019,iron)
    for i in range(9):
        x=-.098+.073*i
        h=.279+.038*sin(i*2)
        box(x,1.64,3.843,.065,h,.227,book_colors[i])
        box(x,1.685,3.723,.043,.016,.008,cream)
    green(1.535,1.64,3.811,.745,cream)
    for z in [3.61,3.72,3.91]:
        for i in range(7):
            oval(1.574+.061*cos(i*1.72+z*5),1.79-i*.098,z-.111,.115,.125,.042,'587348',8,4)
    box(.923,1.64,3.834,.531,.496,.068,honey)
    box(.923,1.685,3.794,.454,.404,.016,cream)
    box(.923,1.741,3.778,.382,.301,.016,teal)
    oval(.981,1.921,3.752,.119,.119,.025,gold)
    green(-3.227,.891,3.201,1.043,teal)
    box(-2.3,.21,1.48,2.016,.175,.042,oak)
    # Lamp and wall moulding at the foot of the bed.
    box(3.597,.117,-1.954,.06,.119,3.737,honey)
    for i in range(3):
        box(1.308,.664+i*.032,-2.009,.161,.031,.221,book_colors[i+2],.098*i)
        box(1.308,.672+i*.032,-2.009,.163,.017,.223,cream,.098*i)

    # One low framed seat below the window, outside the bed transition.
    box(2.148,.109,-3.541,1.65,.371,.613,oak)
    box(2.148,.068,-3.541,1.53,.084,.56,walnut)
    cushion(2.148,.528,-3.541,1.656,.139,.633,'a26c46')
    for x in [1.767,2.537]:
        box(x,.167,-3.228,.714,.275,.033,honey)
        box(x,.294,-3.198,.173,.031,.04,walnut)
    obstacle(2.148,-3.541,1.65,.636)
    for i in range(3):book(1.713,.595+i*.038,-3.471,book_colors[i+1],.052*i)
    cushion(2.719,.775,-3.605,.409,.413,.25,cream)


def archive():
    reading_room()
    for side in [-1,1]:
        for i in range(1 if side<0 else 2):
            x=-3.809+i*1.104
            z=side*4.304
            box(x,1.345,z,.907,1.192,.038,oak)
            box(x,1.382,z-side*.027,.841,1.114,.025,cream)
            box(x,1.469,z-side*.052,.74,.942,.036,[teal,'b05934','658c86',walnut][i+side+1])
            oval(x-.054,2.079,z-side*.079,.254,.254,.026,'f3cb76',22,5)
            for j in range(4):
                u=z-side*(.103+j*.006)
                v=1.745-.044*j
                surface([(x-.355,v,u),(x-.355,1.491,u),(x+.355,1.491,u),
                         (x+.355,v,u),(x+.186,v+.244*cos(i+j),u),(x-.102,v+.215,u)],
                        [(0,1,2,3,4,5)],[oak,'57817d','48605a','263f41'][j])
    # Bookend pots and warm reveal along the large book wall.
    for x in [-2.731,2.713]:
        green(x,2.47,-3.967,.739,clay)
    for x in [-2.38,-1.216,1.216,2.38]:
        lamp(x,3.539,-3.173,'brass',.164)
    for j in range(2):
        x=-4.624-.058*j
        book(x,.52+j*.039,-.736,book_colors[j],.074*j)
    for z in [-.353,.372]:
        box(-4.861,.565,z,.086,.056,.162,honey)


def package(x,y,z,c,style=0):
    if style==0:
        lathe(x,y,z,[(0,.061),(.169,.084)],c,12)
        drum(x,y+.17,z,.087,.018,white,12)
        drum(x,y+.091,z,.078,.052,cream,12)
        drum(x,y+.146,z,.084,.014,gold,12)
    if style==1:
        box(x,y,z,.127,.179,.095,c)
        box(x,y+.179,z,.142,.031,.107,honey)
        for s in [-1,1]:
            box(x,y+.096,z+s*.048,.123,.045,.006,cream)
            oval(x,y+.068,z+s*.054,.058,.059,.015,clay,8,4)
    if style==2:
        lathe(x,y,z,[(0,.051),(.162,.054),(.204,.026),(.218,.026)],c,12)
        drum(x,y+.067,z,.056,.069,cream)
        drum(x,y+.222,z,.031,.029,teal)


def pavement(cafe):
    z=12.4 if cafe else 16.1
    # Tactile strip, staggered paving, curb, cast bollards and gutter.
    for j in range(32):
        x=(j-15.5)*.565
        box(x,-.057,5.96,.559,.026,1.893,'b7ab99' if j%2 else 'b3a894')
        box(x,-.081,6.998,.551,.065,.175,'81796e')
        if j%4==0:
            drum(x,-.02,6.871,.067,.683,iron)
            drum(x,.56,6.871,.069,.043,gold)
            drum(x,.651,6.871,.082,.054,steel)
        if not cafe:
            box(x,-.018,6.34,.564,.016,.287,'d6a34a')
            for i in range(4):box(x,-.002,6.235+i*.071,.537,.009,.037,'eac678')
    for x in [-7.44,-5.1,-2.76,-.42,1.92,4.26,6.6]:
        box(x,-.071,7.31,1.426,.052,.058,'e9c775')
    for i in range(6):
        x=(i-2.5)*4.6
        at=z-.977
        # Different uses across the street: florist, bookshop and bakery.
        if i%3==1:
            for j in range(3):
                u=x-1.23+j*.992
                box(u,-.024,at,.961,.367,.667,walnut)
                for k in range(4):box(u,.049+k*.076,at-.347,.92,.044,.029,oak)
                green(u,.343,at,1.656 if j==1 else .988,clay)
                flowers(u+.274,.343,at-.186,cream)
        if i%3==2:
            box(x,0,at,1.95,.81,.624,oak)
            for j in range(12):
                u=x-.854+j*.155
                box(u,.81,at,.135,.315+.121*sin(j),.357,book_colors[j%9])
                box(u,.854,at-.181,.095,.054,.017,cream)
            for dx in [-.91,.91]:box(x+dx,.81,at,.051,1.626,.055,walnut)
            box(x,2.425,at,1.987,.075,.64,teal)
        if i%3==0:
            box(x,0,at,2.76,.81,.68,'875338')
            display(x,.81,at,.605,.609,.638,iron)
            for dx in [-.82,.82]:produce(x+dx,.81,at,.357)
        if not cafe:
            for y in [.61,1.275,1.963]:
                box(x,y,z-.215,4.175,.062,.137,walnut)
                for k in range(16):
                    u=x-1.913+k*.245
                    if i%2==1 and k<5 or i%2==0 and k>11:continue
                    package(u,y+.062,z-.226,book_colors[(31+k+i)%10],(k+i)%3)
        if i%2==1:
            for j in range(14):
                box(x-2.067+j*.319,3.039,z-.209,.064,.61,.048,honey)
            for j in range(3):
                box(x-1.3+j*1.3,2.568,z-.546,.466,.065,.127,finish('ffe8aa',5))
        else:
            for j in range(3):
                rod((x-1+j,2.66,z-.413),(x-1+j,2.19,z-.413),.019,iron)
                oval(x-1+j,2.187,z-.413,.194,.252,.186,finish('ffdc97',5))
    if cafe:
        for x in [-3.79,3.514]:
            box(x,.0,5.75,1.031,.418,.637,walnut)
            for i in range(4):green(x-.389+.261*i,.418,5.766,.748,teal)


def shop():
    store()
    pavement(False)
    for x in [-1.35,1.35]:
        # Fully stocked, double-faced aisle ends, with shallow ticket rails.
        for j in range(5):
            y=.17+j*.277
            box(x,y,2.155,.831,.037,.216,iron)
            for i in range(4):
                xx=x-.298+i*.2
                package(xx,y+.037,2.164,book_colors[(j*3+i//2+(3 if x>0 else 0))%10],(j+int(x>0))%3)
                box(xx,y,2.271,.168,.032,.006,cream)
                box(xx,y+.006,2.276,.051,.019,.007,'ce4931')
        box(x,1.527,2.127,.841,.091,.27,teal)
        for dx in [-.383,.383]:box(x+dx,.031,2.095,.035,1.51,.094,steel)
        for i in range(6):
            package(x+.158*i-.391,1.621,2.106,[gold,clay,teal][i//2],1)
        shade(x,.114,.837,4.25)
    for z in [-1.9,-.95]:
        box(3.553,1.057,z-.244,.016,.305,.116,iron)
        box(3.541,1.277,z-.244,.019,.063,.102,finish('9ae7ba',5))
        for j in range(4):
            for i in range(3):
                box(3.537,1.086+j*.047,z-.282+.036*i,.013,.028,.025,clay if i==2 and j==0 else steel)
        for side in [-1,1]:
            box(3.571,1.074,z+side*.199,.025,.256,.027,steel)
        for y in [1.109,1.29]:box(3.534,y,z+.15,.088,.029,.024,steel)
    for z in [-2.614,-1.385,-.359,.72,1.667]:
        box(4.452,1.585,z,.055,.931,.042,walnut)
        for y in [1.97,2.394]:
            rod((4.44,y-.227,z),(4.05,y,z),.014,iron)
    for y in [2.046,2.476]:
        for i in range(14):
            z=-2.79+i*.3
            if y>2.3 and i%3!=0:continue
            drum(4.15,y+.07,z,.091,.068,cream)
            box(4.058,y+.092,z,.008,.039,.079,book_colors[(i+int(y*10))%10])
    for z in [-2.573,-.384,-.222]:
        drum(3.794,.994,z,.071,.151,steel)
        for i in range(9):
            rod((3.794,.994,z),(3.794+.054*sin(i*3),1.31+.037*sin(i),z+.064*cos(i*2.4)),.006,honey)
    for i in range(12):
        drum(3.986,1.003+i*.012,-.293,.115,.014,white)
    for i in range(2):
        z=.242+i*.152
        box(3.631,1.433,z,.113,.071,.05,[steel,clay][i])
        drum(3.573,1.329,z,.022,.113,iron)
    for j in range(3):
        box(3.477,.117,-2.184+j*1.36,.062,.71,1.233,'637876')
        box(3.437,.485,-2.184+j*1.36,.043,.274,.681,iron)
        box(3.395,.754,-2.184+j*1.36,.091,.038,.718,[teal,cream,gold][j])
    # Counter attractors and a stacked basket nest away from the umbrella and POS.
    for x in [-3.8,-2.45]:
        drum(x,.68,3.85,.214,.051,teal,20)
        arch(x,.261,3.85,.209,.017,steel,'xz')
        shade(x,3.85,.436,.433)
    for x in [-3.387,-2.883]:
        box(x,1.014,4.56,.168,.141,.146,oak)
        box(x,1.156,4.56,.101,.069,.022,white)
    green(-4.041,1.014,4.56,.646,cream)
    package(-2.283,1.014,4.547,clay,2)
    bowls(-3.853,1.015,4.539,1,cream)
    for j in range(6):
        y=.014+j*.066
        for s in [-1,1]:
            box(1.821+s*.156,y+.145,4.55,.026,.053,.518,teal)
            box(1.821,y+.145,4.55+s*.241,.326,.053,.032,teal)
            for i in range(9):box(1.821+s*.156,y,4.36+i*.046,.024,.156,.019,teal)
        box(1.821,y,4.55,.32,.016,.516,teal)
    obstacle(1.821,4.55,.345,.54)
    for z in [4.446,4.646]:box(1.821,.54,z,.37,.023,.039,iron)
    for i in range(6):package(2.66+.211*i,1.059,2.871,book_colors[i],1)
    for x,z,w,d in [(3.99,-.72,1,4.43),(3.14,3.236,2.28,1.182),(-3.17,4.531,2.43,.531),(-2.72,2.72,.538,.583)]:
        shade(x,z,w,d)
    # Cup dispenser, brew group, water collection grille and wall service panel.
    box(3.662,1.048,1.25,.032,.511,.494,'374347')
    box(3.639,1.35,1.25,.041,.158,.421,iron)
    box(3.612,1.383,1.25,.017,.075,.156,finish('98c3bd',5))
    for i in [-1,1]:
        z=1.25+.134*i
        drum(3.621,1.297,z,.039,.076,steel)
        drum(3.608,1.256,z,.011,.065,iron)
        box(3.599,1.391,z,.035,.052,.047,gold)
    box(3.586,1.061,1.25,.161,.042,.424,steel)
    for i in range(8):box(3.571,1.104,1.069+i*.05,.115,.004,.016,iron)
    box(3.951,1.173,1.531,.429,.264,.013,'465054')
    for i in range(6):box(3.961,1.207+i*.036,1.546,.253,.012,.019,iron)
    for i in range(9):
        box(3.627,1.054,.218+i*.026,.136,.014,.01,steel)
    for z in [.663,.883]:
        for j in range(6):drum(3.661,1.139+j*.021,z,.067,.012,teal)
    for j in range(8):
        for i in range(16):
            box(4.461,1.018+j*.244,-2.789+i*.288,.023,.239,.284,teal if j==5 else 'e4dbbf')
    for y in [1.981,2.41]:
        box(4.04,y,-.65,.02,.034,4.633,finish('ffecce',5))
    for z in [-2.523,-1.623,-.723,.177,1.077]:
        for j in range(2):package(4.179,2.476,z+.246*j,book_colors[j],1)
    print_frame(-4.432,1.426,3.865,1.082,.944,1,0)
    for z in [3.237,4.518]:
        box(-4.403,.051,z,.091,2.92,.073,oak)
    box(-4.293,2.528,3.891,.342,.055,1.33,honey)
    green(-4.213,2.586,3.75,.456,cream)
    for i in range(7):package(-4.219,2.59,3.34+i*.167,book_colors[i],2)
    box(-3.091,.84,4.545,2.262,.118,.22,walnut)
    for x in [-3.809,-2.475]:
        box(x,.046,4.54,.059,.892,.246,iron)
        rod((x,.709,4.63),(x,.969,4.374),.023,iron)
    # Register and small impulse display, clear of the umbrella handoff mat.
    for x in [2.75,3.65]:
        box(x,1.227,3.107,.349,.224,.025,'414a49')
        for j in range(5):box(x,1.297+.024*j,3.087,.221,.008,.019,iron)
        box(x,1.109,3.047,.06,.203,.091,steel)
        box(x,1.056,3.073,.287,.046,.195,iron)
    box(2.526,1.071,3.551,.212,.211,.194,white)
    box(2.419,1.209,3.542,.016,.036,.153,iron)
    box(2.399,1.208,3.552,.058,.009,.114,cream)
    for j in range(3):
        box(2.946,1.054+j*.162,3.672,.615,.028,.214,walnut)
        for k in range(4):
            box(2.726+k*.14,1.083+j*.162,3.672,.124,.132,.081,book_colors[(j+k)%9])
            box(2.726+k*.14,1.129+j*.162,3.62,.114,.031,.012,cream)
    for x in [-1.35,1.35]:
        obstacle(x,2.19,.831,.18)
    ground(0,0,8.964,9.951,.009,'b9bab2',6,.066)


def coffeehouse():
    coffee()
    pavement(True)
    # Return along the end of the mapped side street. Continue the sidewalk,
    # then stagger shop bays into the distance past the last window.
    box(-8.3,-.283,-24.71,13.6,.191,33.5,'505456')
    box(-10.757,-.099,-24.817,2.106,.093,31.67,'998e7b')
    box(-4.665,-.136,-23.51,1.674,.099,31.45,'978b81')
    for i in range(7):
        z=-12.783-i*4.6
        x=-11.823-(i%2)*.406
        box(x-1.7,-.22,z,3.4,14+i%3,4.658,[walnut,'877261','c3b59e'][i%3])
        box(x,.032,z,.195,2.913,4.311,iron)
        for k in range(4):
            v=z-1.59+1.062*k
            box(x+.103,.191,v,.067,2.383,.979,'506263')
            for y in [.628,1.092,1.634,2.087]:
                box(x+.198,y,v,.135,.056,.912,oak)
                for j in range(4):
                    box(x+.184,y+.065,v-.294+j*.194,.098,.189,.139,book_colors[(i+j+k+int(y*3))%9])
            for y in [4.01,6.82,9.3]:
                box(x+.08,y,v,.206,1.562,.88,'475658')
                box(x+.19,y,v,.142,.071,.976,cream)
        box(x+.272,2.757,z,.814,.327,4.545,[clay,teal,walnut][i%3])
        box(x+.21,3.091,z,.46,.585,4.551,iron)
        for k in range(5):box(x+.473,3.272,z-.955+k*.445,.071,.18,.21,cream)
        green(x+.651,.005,z+1.89,1.74,teal)
    # Front edge of the existing two-level showcase, kept behind glass.
    for j in range(6):
        z=.558+j*.209
        pastry(1.953,1.125,z,.092,'c48645' if j%2 else 'e7ac55')
        drum(1.946,1.341,z,.079,.074,walnut,16)
        drum(1.946,1.416,z,.081,.034,cream,16)
        for k in range(3):
            oval(1.942+.029*sin(k*2.1),1.477,z+.029*cos(k*2.1),.049,.051,.05,'b63829',8,5)
    for y in [1.107,1.327]:
        box(1.811,y,1.078,.036,.025,1.392,steel)
        box(1.836,y+.032,1.078,.041,.012,1.366,finish('fff6ce',5))
    for i in range(5):
        z=-3.477+.194*i
        drum(3.658,1.876,z,.091,.207,'946036',16)
        drum(3.658,2.082,z,.092,.029,walnut)
    for z in [-3.288,-.242,1.806]:
        green(3.627,2.331,z,.633,clay,True)
    for z in [-2.047,-1.444,-.65,.448,.928]:
        for j in range(3):
            mug(3.645,1.872+.11*j,z,cream if j!=2 else teal)
    for z in [-2.789,-2.395,.671,1.172]:
        kettle(3.627,1.016,z,.136,steel)
    for z in [-1.339,-1.115,-.917]:
        drum(2.498,1.057,z,.077,.167,steel)
        arch(2.498,1.16,z+.075,.049,.008,steel,'zy')
    box(2.392,1.049,-2.283,.572,.042,.645,walnut)
    for i in range(3):
        for j in range(3):mug(2.17+i*.184,1.093,-2.45+j*.177,cream)
    for z in [-1.172,1.148]:
        lamp(2.132,3.102,z,'brass',.174)
    for x in [-1.894,1.889]:
        box(x,.953,4.632,1.677,.063,.478,oak)
        for side in [-1,1]:
            box(x+.706*side,.026,4.644,.051,.936,.216,iron)
        obstacle(x,4.632,1.677,.478)
        stool(x,4.001,.012,teal)
        green(x+.5,1.018,4.587,.673,cream)
        mug(x-.289,1.018,4.592,teal)
        open_book(x,1.017,4.587)
        lamp(x,3.137,4.382,'enamel',.194)
        shade(x,4.635,1.634,.467)
    for z in [-3.022,.166,2.138]:
        flowers(-3.604,1.019,z,teal)
    for x in [-2.315,.24]:
        mug(x+.151,.763,-3.42,teal)
        flowers(x-.18,.763,-3.528,cream)
        shade(x,-3.46,.685,.644)
    for x,z,w,d in [(2.25,-.7,1.15,5.76),(-.751,-.7,.702,.684),(-1.1,-4.545,4.974,.911),
                       (-3.502,-.135,.57,6.76),(-3.11,-1.7,.423,.423),(-3.11,.55,.423,.423)]:
        shade(x,z,w,d)
    ground(0,0,7.86,9.984,.009,'c7bba8',6,.082)


def export(place):
    mesh=bpy.data.meshes.new(place)
    mesh.from_pydata(verts,[],polygons)
    mesh.update()
    uv=mesh.uv_layers.new(name='Finish')
    colors=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    key=Vector((.46,-.47,.75)).normalized()
    for poly,code in zip(mesh.polygons,paint):
        if isinstance(code,tuple):code,material=code
        elif code in [oak,honey,walnut]:material=1
        elif code in [gold,steel,iron]:material=3
        else:material=0
        rgb=[int(code[i:i+2],16)/255 for i in (0,2,4)]
        shade=.665+.335*max(0,poly.normal.dot(key))
        if material==5:shade=1
        for i in poly.loop_indices:
            index=mesh.loops[i].vertex_index
            y=verts[index][2]
            contact=.74 if .019<y<.093 and material!=5 else 1
            col=lighting.get(index)
            if col is None:col=[v*shade*contact for v in rgb]
            colors.data[i].color_srgb=(*col,1)
            uv.data[i].uv=(material,0)
    obj=bpy.data.objects.new('Interior15 '+place,mesh)
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    file=out/(place+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(file),use_selection=True,export_format='GLB',
        export_vertex_color='ACTIVE',export_normals=True,export_materials='NONE',
        export_animations=False,export_cameras=False,export_lights=False)
    manifest[place]=dict(colliders=solids,triangles=sum(len(f)-2 for f in polygons))
    obj.select_set(False)


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    ledger=out/'manifest.json'
    if args:manifest=json.loads(ledger.read_text())
    for place,build in [('ru_tiksi_town',lambda:hall(False)),('rw_musanze',lambda:hall(True)),
                        ('convenience',shop),('apartment',domestic),('rw_kinigi',rain_hut),
                        ('cafe',coffeehouse),('sg_kampong',lambda:kiosk(True)),('eg_cairo',lambda:kiosk(False)),
                        ('library',archive),('observatory',observatory)]:
        if args and place not in args:continue
        random.seed(place)
        verts,polygons,paint,solids=[],[],[],[]
        shadows,lights,lighting=[],[],{}
        build()
        export(place)
    ledger.write_text(json.dumps(manifest,indent=2)+'\n')

