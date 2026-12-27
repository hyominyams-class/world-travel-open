"""blender -b -t 4 -P tools/blender/build_food_props.py -- [food_id ...]
Source geometry uses metres, Z up, diner on -Y. State meshes share local origins.
"""
from pathlib import Path
from math import sin,cos,pi,exp,atan2,hypot
from random import Random
import sys
import bpy
from mathutils import Vector
from mathutils.noise import noise

ROOT=Path(__file__).resolve().parents[2]
TAU=2*pi
rng=Random()
parts={}
def rgb(hexcolor):
    return tuple((c/255/12.92 if c<=10 else ((c/255+.055)/1.055)**2.4)
                 for c in bytes.fromhex(hexcolor))
def blend(a,b,t):
    t=max(0,min(1,t))
    return tuple(x*(1-t)+y*t for x,y in zip(rgb(a),rgb(b)))
def surface(name,n,m,point,color,wrap=True):
    verts,faces,colors=parts.setdefault(name,([],[],[]))
    start=len(verts)
    for j in range(m):
        for i in range(n):
            p=point(i,j)
            verts.append(p)
            colors.append(color(*p) if callable(color) else rgb(color))
            if j and (i<n-1 or wrap):
                a=start+(j-1)*n+i
                b=start+(j-1)*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
def lathe(name,profile,color,n=32,x=0,y=0):
    def point(i,j):
        r,z=profile[j]
        r=max(.00008,r)
        return x+r*cos(i*TAU/n),y+r*sin(i*TAU/n),z
    surface(name,n,len(profile),point,color)
def oval(name,pos,radii,color,n=10,m=6,angle=0):
    def point(i,j):
        a=i*TAU/n
        b=(j/(m-1)-.5)*(pi-.035)
        x=radii[0]*cos(a)*cos(b)
        y=radii[1]*sin(a)*cos(b)
        return pos[0]+x*cos(angle)-y*sin(angle),pos[1]+x*sin(angle)+y*cos(angle),pos[2]+radii[2]*sin(b)
    surface(name,n,m,point,color)
def tube(name,pts,radius,color,n=6):
    pts=[Vector(v) for v in pts]
    def point(i,j):
        d=(pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)]).normalized()
        u=d.cross(Vector((0,0,1))).normalized()
        v=d.cross(u)
        return tuple(pts[j]+(u*cos(i*TAU/n)+v*sin(i*TAU/n))*radius)
    surface(name,n,len(pts),point,color)
def block(name,pos,size,color,angle=0):
    # Rounded plan, narrow chamfers on both faces.
    def point(i,j):
        sx,sy,sz=size
        a=TAU*(i+.5)/12
        x,y=cos(a),sin(a)
        k=[.002,.84,1,1,.84,.002][j]
        x=(1 if x>0 else -1)*abs(x)**.3*sx*k/2
        y=(1 if y>0 else -1)*abs(y)**.3*sy*k/2
        return pos[0]+x*cos(angle)-y*sin(angle),pos[1]+x*sin(angle)+y*cos(angle),pos[2]+sz*[-.5,-.5,-.39,.39,.5,.5][j]
    surface(name,12,6,point,color)
def bowl(h=.068):
    lathe('dish',[(0,0),(.052,0),(.054,.006),(.054,.011),(.069,.017),(.087,.032),(.101,h-.013),(.106,h),(.104,h+.002),(.101,h),(.097,h-.012),(.080,.032),(.045,.014),(0,.014)],'b27742' if current in ('ru_salamaat','ru_berries','ru_cream','rw_isombe') else 'fff2d7',40)
    lathe('dish',[(.103,h-.009),(.105,h-.005)],'286565',40)
    lathe('dish',[(.098,h-.019),(.099,h-.017)],'bf572b',40)
def hotteok():
    def bread(x,y,z):
        a=noise(Vector((x*63,y*63,5)))+.45*noise(Vector((x*185,y*185,2)))
        return blend('ffcc72','7f300c',.47+a*1.42-max(0,.018-z)*45)
    # Fixed rear shell, removable scalloped edge and exposed filling.
    for name,low,high in [('body',-.032,.063),('portion',-.063,-.032)]:
        def point(i,j):
            y=low+(high-low)*j/(rows-1)
            u=i*TAU/46
            r=max(.002,(max(0,.063**2-y*y))**.5)
            x=r*cos(u)
            z=.013+.012*sin(u)*min(1,r/.026)
            return x,y,z+.0017*noise(Vector((x*45,y*45,z*6)))
        rows=27 if name=='body' else 10
        surface(name,46,rows,lambda i,j:point(-i,j),bread)
    oval('inside',(0,-.032,.013),(.054,.002,.012),'f5c981',24,9)
    oval('inside',(0,-.034,.013),(.043,.002,.005),'884114',22,7)
    for _ in range(12):
        oval('inside',(rng.uniform(-.038,.038),-.036,rng.uniform(.011,.015)),(.0028,.0016,.002),'dc9a48',6,4)
    block('wrapper',(0,.040,.012),(.135,.064,.034),'deb783')
    block('wrapper',(0,.013,.012),(.136,.009,.035),'f6d39a')
def laksa():
    bowl()
    lathe('body',[(.099,.059),(.098,.061),(0,.061)],'e97018',40)
    for j in range(17):
        a=j*2.4
        r=.027+.0036*j
        pts=[]
        for k in range(15):
            b=a+.12*k
            rr=r+.005*sin(b*6+j)
            pts.append((rr*cos(b),rr*sin(b),.062+.0018*sin(k*.8+j)))
        tube('portion' if j in [4,8,11] else 'body',pts,.0023,'ffdfa1')
    for x,y,angle in [(-.048,.030,.15),(-.029,-.038,1.1)]:
        for j in range(10):
            a=j*.44+angle
            size=.013-j*.00066
            oval('body',(x+.021*cos(a),y+.021*sin(a),.067+size*.28),(size,size*.78,size*.84),'ff812b' if j%2==0 else 'ffbc75',9,5,a)
    for x,y,a in [(.053,.03,.3),(.055,-.024,-.4)]:
        block('body',(x,y,.068),(.042,.037,.022),'e4a240',a)
        for j in range(16):
            oval('body',(x+rng.uniform(-.014,.014),y+rng.uniform(-.013,.013),.079),(.0018,.002,.0006),'a5531a',5,3)
    for j in range(14):
        oval('body',(rng.uniform(-.018,.018),rng.uniform(-.014,.014),.073+j*.00055),(.023,.002,.0014),rng.choice(['337736','498737','638725']),7,4,j*1.5)
def water():
    lathe('glass',[(0,0),(.031,0),(.033,.004),(.039,.116),(.037,.116),(.031,.011),(0,.011)],'e4faff')
    lathe('rim',[(.039,.114),(.039,.116),(.037,.116),(.037,.114)],'e7ffff')
    lathe('rim',[(.033,0),(.033,.004),(.030,.004)],'9ebac7')
    lathe('liquid',[(0,.011),(.031,.011),(.035,.090),(.034,.092),(0,.092)],'98d3ed')

def platter(wood=False):
    lathe('dish',[(0,0),(.075,0),(.084,.003),(.111,.014),(.112,.018),(.104,.019),(.08,.008),(0,.008)],'be8a56' if wood else 'f8f3e7',40)
    lathe('dish',[(.11,.014),(.1121,.015),(.1121,.017)],'8b522e' if wood else '305f73',40)

def marbled(light,dark,frequency=150):
    def color(x,y,z):
        a=noise(Vector((x*frequency,y*frequency,z*frequency)))
        return blend(light,dark,.44+a*1.16)
    return color

def roll():
    block('dish',(0,0,.004),(.231,.127,.008),'3a413d')
    for i in range(6):
        x=(i%3-1)*.065
        cy=(i//3-.5)*.060
        name='body' if i else 'portion'
        # Local disc in the YZ plane, slightly tilted to show the cut.
        def disc(r,dx,c,dy=0,dz=0,n=14):
            def point(i,j):
                a=TAU*i/n
                y=cos(a)*r*[.001,.96,1,.97,.001][j]+dy
                z=sin(a)*r*[.001,.96,1,.97,.001][j]+dz
                w=dx+[.011,.011,0,-.011,-.011][j]
                return x-y,cy-.26*w-.966*z,.031-.966*w+.26*z
            surface(name,n,5,point,c)
        disc(.032,0,'222728',n=24)
        disc(.028,-.001,marbled('fffce0','d5c1a2'),n=24)
        for y,z,c in [(-.007,.01,'faca41'),(.008,.008,'426d19'),(.006,-.008,'ef7216'),(-.01,-.005,'f29326')]:
            disc(.009,-.002,c,y,z,8)
def toast():
    platter()
    for i in range(3):
        name='body' if i<2 else 'portion'
        for dz,h,c in [(0,.014,'e2a54f'),(.009,.006,'92500e'),(.012,.005,'ffda79'),(.021,.014,'eaaa52')]:
            block(name,(0,0,.016+i*.035+dz),(.134,.094,h),c,.065*(i-1))
    # A thin grilled face shares the movement of the top sandwich, leaving the
    # butter, kaya and bread edges readable from the side.
    block('toast',(0,0,.114),(.125,.088,.0011),'ffffff',.065)
def pancakes():
    platter(True)
    for i,(x,y) in enumerate([(-.045,.026),(.016,.037),(-.007,-.034)]):
        name='body' if i<2 else 'portion'
        oval(name,(x,y,.021+i*.006),(.044,.041,.015),'edab4f',24,9)
        oval(name,(x,y,.032+i*.006),(.036,.034,.006),marbled('ffdd81','9c4010',125),24,11)
    lathe('dish',[(.018,.01),(.022,.036),(.020,.038),(0,.036)],'fcf2d9',20,.066,-.014)
def falafel():
    platter()
    for j,(x,y) in enumerate([(-.043,.025),(.028,.04),(.053,-.026),(-.029,-.033)]):
        name='portion' if j==3 else 'body'
        oval(name,(x,y,.032),(.037,.033,.021),marbled('e4a73d','60270a',266),24,12)
        for _ in range(22):
            a,r=rng.random()*TAU,rng.random()*.028
            oval(name,(x+r*cos(a),y+r*sin(a),.032+.021*(1-(r/.035)**2)**.5),(.002,.001,.0008),'ffe1a0',5,3,a)
    for i in [-1,1]:
        oval('inside',(-.029+i*.021,-.033,.027),(.018,.032,.017),'ab561e',14,7)
        oval('inside',(-.029+i*.021,-.033,.038),(.016,.029,.009),marbled('adc839','436314',265),16,8)
def beans(x,y,name='body',count=40):
    for i in range(count):
        a=i*2.4
        r=(i/count)**.5
        oval(name,(x+.034*r*cos(a),y+.061*r*sin(a),.02+.024*(1-r*.8)),(.011,.007,.007),rng.choice(['a4502a','893928','b45030','633228']),8,5,a)
def plate(id):
    platter()
    if id=='sg_chicken':
        oval('rice',(-.037,.01,.012),(.049,.048,.064),'ffffff',22,14)
        for i in range(4):
            x=.008+i*.017
            oval('body',(x,-.060,.015),(.019,.019,.003),'65943a')
            oval('body',(x,-.060,.018),(.016,.016,.002),'d4e18b')
        for i in range(28):
            a=i*2.4;r=.041*(i/28)**.5
            oval('body',(-.037+r*cos(a),.01+r*sin(a),.012+.064*(1-(r/.049)**2)**.5),(.005,.002,.002),'fff1c7',6,4,a)
        for i in range(6):
            x=.018+.009*i
            oval('body' if i!=5 else 'portion',(x,-.02,.025+i*.003),(.016,.047,.013),marbled('ffedc0','c88942'),12,7,-.28)
        for x,c in [(.025,'cd3521'),(.064,'e8aa44')]:
            lathe('dish',[(.015,.01),(.021,.032),(.019,.034),(.016,.031)],'b53c24',16,x,.05)
            oval('body',(x,.05,.031),(.018,.018,.002),c)
        return
    beans(.046,0)
    if id=='rw_ugali':
        oval('body',(-.037,.014,.012),(.052,.043,.063),marbled('ffffdc','d4bd90',290),26,15)
        oval('portion',(-.038,-.044,.022),(.024,.017,.013),'fff5d3')
    else:
        for i in range(7):
            block('portion' if i==0 else 'body',(-.037+.017*(i%3-1),-.041+.04*(i//3),.026+.005*(i%3)),(.028,.035,.033),'f6d57b',i*.5)

def grain_bowl(id):
    bowl()
    if id=='eg_koshary':
        oval('body',(0,0,.057),(.099,.099,.025),marbled('e7c57a','703924',300),34,16)
        for i in range(54):
            a=i*2.4
            x,y=.08*cos(a),.08*sin(a)
            tube('body',[(x+.011*cos(a+k*.46),y+.011*sin(a+k*.46),.07+.003*sin(k*.6)) for k in range(5)],.0035,'ffd086',5)
        oval('body',(0,0,.079),(.067,.065,.011),'b93f1a',20,6)
        for i in range(20):
            a=i*2.4
            x,y=.037*cos(a),.037*sin(a)
            tube('portion' if i%4==0 else 'body',[(x+.015*cos(a+k*.7),y+.014*sin(a+k*.7),.09+.01*sin(k*.65+i)) for k in range(8)],.0028,rng.choice(['813413','ce6525','f2983e']),5)
    elif id=='ru_fish_soup':
        lathe('body',[(.098,.06),(0,.06)],'da8f32')
        for i in range(13):
            a=i*2.4;r=.067*(i/13)**.5
            block('portion' if not i else 'body',(r*cos(a),r*sin(a),.06),(.029,.023,.016),['fff0c2','e37b28','eab951'][i%3],a)
        for j in range(15):
            oval('body',(rng.uniform(-.04,.04),rng.uniform(-.04,.04),.069),(.008,.0013,.0015),'337944',6,4,j)
    elif id=='rw_isombe':
        oval('body',(0,0,.057),(.097,.097,.023),marbled('758332','2a3117',195),38,19)
        for i in range(55):
            a=i*2.4;r=.089*(i/55)**.5
            oval('portion' if i<6 else 'body',(r*cos(a),r*sin(a),.08-.015*(r/.088)**2),(.014,.006,.005),rng.choice(['506223','66732a','394a13','586015','935129']),8,4,a)
    elif id in ('ru_cream','ru_salamaat'):
        cream=id=='ru_cream'
        oval('body',(0,0,.06),(.098,.098,.022),'ffe9dc' if cream else 'e6ac46',20,10)
        pts=[]
        for i in range(115):
            a=i*.24;r=.082*(1-i/120)
            pts.append((r*cos(a),r*sin(a),.068+(.033 if cream else .019)*i/115))
        tube('body',pts,.011,marbled('fff7e7','db9ba2' if cream else 'edb553',76),8)
        for i in range(15 if cream else 1):
            x,y,z=pts[114-i*7]
            oval('portion' if i<4 else 'body',(x,y,z+.008),(.009,.008,.006),'a0374f' if cream else 'ffdd85')
    else:
        for i in range(74):
            a=i*2.4;r=.083*(i/74)**.5
            oval('portion' if i<5 else 'body',(r*cos(a),r*sin(a),.093-.026*(r/.083)**2),(.012,.012,.012),rng.choice(['a81926','303453','563248','bf2434']),9,5)
        for i in range(6):
            oval('body',(.06*cos(i),.06*sin(i),.094),(.023,.008,.003),'4e802e',8,4,i+.6)

def drink(id):
    cold=id in ('bandung','tea')
    is_bottle=id=='eg_water'
    ceramic=id in ('ru_warm_water','rw_coffee','broth')
    h=.136 if cold else .094
    if is_bottle:
        lathe('glass',[(0,0),(.036,0),(.036,.134),(.015,.163),(.015,.185),(.013,.185),(.013,.163),(.033,.133),(.033,.007),(0,.007)],'cff4ff')
        lathe('rim',[(.015,.158),(.016,.164),(.015,.168)],'347f95')
        lathe('liquid',[(0,.008),(.032,.008),(.032,.13),(0,.13)],'add7ec')
        return
    colors={'kr_omija':'b20925','rw_coffee':'3c1c0e','rw_tea':'ba4c07','ru_warm_water':'b4d5d7','bandung':'ff94b9','tea':'ef900f','broth':'ab651c'}
    lathe('dish' if ceramic else 'glass',[(0,0),(.032,0),(.034,.005),(.045,h-.004),(.044,h),(.041,h),(.039,h-.006),(.03,.008),(0,.008)],'f3e3bf' if ceramic else 'e8fbff')
    lathe('rim',[(.044,h-.004),(.045,h),(.041,h)],'b57a42' if id=='rw_coffee' else 'fffbe3')
    lathe('liquid',[(0,.009),(.030,.009),(.039,h-.015),(0,h-.015)],colors[id])
    if not cold and id!='broth':
        surface('dish' if ceramic else 'glass',8,17,lambda i,j:(.037+(.03+.005*cos(i*TAU/8))*sin(pi*j/16),.005*sin(i*TAU/8),.049+(.029+.005*cos(i*TAU/8))*cos(pi*j/16)),'f2dcb9' if ceramic else 'daebf0')
        lathe('saucer',[(0,-.004),(.048,-.004),(.072,.005),(.072,.009),(0,0)],'cf9c62' if id=='rw_coffee' else 'efe8ce')
    if cold:
        for i in range(4):
            block('liquid',(.019*cos(i*1.57),.019*sin(i*1.57),h-.015),(.021,.021,.02),'ffe6cb' if id=='tea' else 'ffdde5',i)
        lathe('rim',[(.002,.054),(.002,.19),(.0018,.19)],'fffada',10,.015,.012)
    if id=='broth':
        lathe('dish',[(.037,.022),(.043,.064)],'b28150')

def textured(id,name):
    if id=='sg_kaya':return name=='toast'
    if id=='sg_chicken':return name=='rice'
    return id in ('kr_hotteok','eg_taameya') and name in ('body','portion')

def base_uv(id,x,y,z):
    if id=='sg_chicken':
        x+=.037
        y-=.01
        r=max(.00001,hypot(x,y))
        scale=min(.489,.49*atan2(r/.049,(z-.012)/.064)/(pi/2))/r
        return .5+x*scale,.5+y*scale
    if id=='sg_kaya':return (.5+x/.155,.5+y/.114)
    if id=='eg_taameya':return (.5+x/.19,.5+y/.158)
    return .5+x/.132,.5+y/.132

def export(id):
    parts.clear()
    rng.seed(id)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    recipes[id]()
    objects={}
    for name,(verts,faces,colors) in parts.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        for p in mesh.polygons:p.use_smooth=True
        obj=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        objects[name]=obj
        if textured(id,name):
            uv=mesh.uv_layers.new(name='Surface')
            for loop in mesh.loops:uv.data[loop.index].uv=base_uv(id,*verts[loop.vertex_index])
        else:
            attr=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
            for c,v in zip(attr.data,colors):c.color=(*v,1)
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        tree=mat.node_tree
        shader=tree.nodes.get('Principled BSDF')
        shader.inputs['Roughness'].default_value=.24 if name in ('glass','liquid','dish') else .69
        if textured(id,name):
            col=tree.nodes.new('ShaderNodeTexImage')
            col.image=bpy.data.images.load(str(ROOT/'reports/food-journey/references'/(id+'.jpg')),check_existing=True)
            shader.inputs['Metallic'].default_value=0
        else:
            col=tree.nodes.new('ShaderNodeVertexColor')
            col.layer_name='Color'
        tree.links.new(col.outputs['Color'],shader.inputs['Base Color'])
        if name=='glass' or name=='liquid' and id in ('rw_water','eg_water','ru_warm_water'):
            shader.inputs['Alpha'].default_value=.27 if name=='glass' else .61
            mat.surface_render_method='BLENDED'
        mesh.materials.append(mat)
    if 'toast' in objects:objects['toast'].parent=objects['portion']
    country={'tea':'kr','broth':'kr','bandung':'sg'}.get(id,id[:2])
    dest=ROOT/'public/assets/travel/food-3d'/country
    dest.mkdir(parents=True,exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(dest/(id+'-v1.glb')),export_format='GLB',export_texcoords=True,export_animations=False,export_yup=True)
recipes={'kr_hotteok':hotteok,'sg_laksa':laksa,'rw_water':water}
recipes.update(kr_gimbap=roll,sg_kaya=toast,ru_oladi=pancakes,eg_taameya=falafel)
for function,items in [(plate,['rw_ugali','sg_chicken','rw_potato_beans']),
                       (grain_bowl,['eg_koshary','rw_isombe','ru_fish_soup','ru_cream','ru_salamaat','ru_berries']),
                       (drink,['kr_omija','rw_coffee','rw_tea','bandung','tea','ru_warm_water','eg_water','broth'])]:
    for item in items:recipes[item]=lambda item=item,function=function:function(item)
targets=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for current in targets or recipes:export(current)
