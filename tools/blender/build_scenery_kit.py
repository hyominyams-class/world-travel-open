"""Author standalone park/street assets. Never writes existing city or life assets.

Blender --background --python-exit-code 1 --python tools/blender/build_scenery_kit.py
Optional -- <asset-id> ... selects assets; --no-render skips Cycles previews.
All dimensions are authored design dimensions in metres, not site measurements.
"""
import bpy, math, random, json, sys, hashlib, struct
from pathlib import Path
from mathutils import Vector
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'assets-src/blender/scenery-kit-v1'
OUT=ROOT/'public/assets/scenery-kit-v1'
PRE=OUT/'previews'
for p in [SRC,OUT,PRE]:p.mkdir(parents=True,exist_ok=True)
M={}; C=None; R=random.Random(91226)

def material(name,color,rough=.65,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
    b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*color,1)
    b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    M[name]=m;return m

def pbr(name,folder,prefix,normal=.3,color=True):
    m=M[name];b=m.node_tree.nodes.get('Principled BSDF')
    for suffix,slot in [('Color','Base Color'),('Roughness','Roughness'),('NormalGL','Normal')]:
        if suffix=='Color' and not color:continue
        paths=list((ROOT/folder).glob(prefix+'*'+suffix+'.jpg'));assert paths,(name,suffix)
        tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(paths[0]),check_existing=True)
        if suffix!='Color':tex.image.colorspace_settings.name='Non-Color'
        if suffix=='NormalGL':
            n=m.node_tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=normal
            m.node_tree.links.new(tex.outputs['Color'],n.inputs['Color']);m.node_tree.links.new(n.outputs[0],b.inputs[slot])
        else:m.node_tree.links.new(tex.outputs['Color'],b.inputs[slot])

def initialize(asset_id):
    global M,C,R
    bpy.ops.wm.read_factory_settings(use_empty=True);M={};R=random.Random(91226+sum(map(ord,asset_id)))
    bpy.context.scene.unit_settings.system='METRIC'
    C=bpy.data.collections.new(asset_id);bpy.context.scene.collection.children.link(C)
    for name,color,rough,metal in [
        ('Oiled oak',(.36,.23,.12),.5,0),('Graphite powder coat',(.045,.060,.055),.38,.55),
        ('Brushed stainless',(.48,.53,.54),.27,.88),('Aged bronze',(.26,.16,.068),.34,.78),
        ('Cast limestone',(.53,.50,.43),.78,0),('Granite',(.32,.35,.33),.82,0),
        ('Bark',(.27,.20,.13),.94,0),('Soil',(.064,.046,.027),.98,0),
        ('Warm ceramic',(.63,.57,.44),.65,0),('Porcelain dial',(.87,.85,.76),.29,0),
        ('Charcoal gasket',(.014,.019,.018),.85,0),('Window shadow',(.028,.041,.040),.94,0),
        ('Leaf',(.14,.26,.052),.62,0),('Dry seed',(.41,.27,.13),.92,0),
        ('Grass',(.19,.29,.057),.91,0),('Petal',(.46,.24,.43),.62,0),
        ('Diffuser',(.86,.90,.76),.3,0),('Studio',(.66,.68,.65),.95,0)]:material(name,color,rough,metal)
    pbr('Oiled oak','assets-src/textures/cc0/cafe-v2/bright-oak','Wood049',.25)
    pbr('Cast limestone','assets-src/textures/cc0/cafe-v2/light-microcement','Concrete048',.45,False)
    pbr('Granite','assets-src/textures/cc0/scenery-kit-v1','Rock024',.55)
    pbr('Bark','assets-src/textures/cc0/scenery-kit-v1','Bark012',.7)
    for name in ['Leaf','Grass']:
        m=M[name];m.use_backface_culling=False
        v=m.node_tree.nodes.new('ShaderNodeVertexColor');v.layer_name='Tint'
        m.node_tree.links.new(v.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    glass=material('Smoked glass',(.19,.28,.28),.13,.28)
    # Opaque reflective glass is used for the window recess, avoiding transparent sorting issues.
    emit=M['Diffuser'].node_tree.nodes.get('Principled BSDF');emit.inputs['Emission Color'].default_value=(1,.82,.50,1);emit.inputs['Emission Strength'].default_value=.6

def move_collection(o):
    for c in list(o.users_collection):c.objects.unlink(o)
    C.objects.link(o);return o

def mesh(name,verts,faces,mat,smooth=False,uvs=None,colors=None):
    d=bpy.data.meshes.new(name);d.from_pydata(verts,[],faces);d.update()
    o=bpy.data.objects.new(name,d);C.objects.link(o);d.materials.append(M[mat])
    for f in d.polygons:f.use_smooth=smooth
    if uvs:
        uv=d.uv_layers.new(name='SurfaceUV')
        for i,l in enumerate(d.loops):uv.data[i].uv=uvs[l.vertex_index]
    else:project_uv(o)
    if colors:
        col=d.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        col.data.foreach_set('color',np.asarray(colors,dtype=np.float32).ravel());d.color_attributes.active_color=col
    return o

def project_uv(o,scale=1.25,offset=0):
    d=o.data;uv=d.uv_layers.active or d.uv_layers.new(name='SurfaceUV')
    uv.name='SurfaceUV'
    for face in d.polygons:
        axis=max(range(3),key=lambda a:abs(face.normal[a]));axes=([1,2] if axis==0 else [0,2] if axis==1 else [0,1])
        for li in face.loop_indices:
            p=d.vertices[d.loops[li].vertex_index].co
            uv.data[li].uv=(p[axes[0]]*scale+offset,p[axes[1]]*scale+offset*.37)

def box(name,center,size,mat,bevel=.006):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center);o=move_collection(bpy.context.object);o.name=name;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(M[mat]);project_uv(o,1.25,R.random()*3)
    if bevel:
        mod=o.modifiers.new('Manufactured edge radius','BEVEL');mod.width=bevel;mod.segments=3
        mod=o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL');mod.keep_sharp=True
    return o

def lathe(name,center,profile,mat,n=48):
    verts=[];uv=[]
    for radius,z in profile:
        for i in range(n+1):
            a=i*math.tau/n;verts.append((center[0]+radius*math.cos(a),center[1]+radius*math.sin(a),center[2]+z));uv.append((i/n*max(.3,radius*math.tau)*1.25,z*1.25))
    faces=[]
    for j in range(len(profile)-1):
        for i in range(n):
            a=j*(n+1)+i;faces.append((a,a+1,a+n+2,a+n+1))
    return mesh(name,verts,faces,mat,True,uv)

def cylinder(name,p,r,h,mat,n=32):
    # Caps use actual triangles; no collapsed radius-zero lathe rings.
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=h,location=p)
    o=move_collection(bpy.context.object);o.name=name;o.data.materials.append(M[mat]);project_uv(o)
    for f in o.data.polygons:f.use_smooth=len(f.vertices)==4
    mod=o.modifiers.new('Machined edge','BEVEL');mod.width=min(.003,h*.15,r*.08);mod.segments=2
    mod=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');mod.keep_sharp=True
    return o

def tube(name,points,radii,mat,n=10):
    points=[Vector(p) for p in points];verts=[];uv=[];run=0
    for j,p in enumerate(points):
        if j:run+=(p-points[j-1]).length
        tangent=(points[min(j+1,len(points)-1)]-points[max(0,j-1)]).normalized()
        ref=Vector((0,1,0)) if abs(tangent.y)<.9 else Vector((1,0,0))
        u=tangent.cross(ref).normalized();v=tangent.cross(u).normalized();r=radii[j] if isinstance(radii,list) else radii
        for i in range(n+1):
            a=i*math.tau/n;irregular=1+.035*math.sin(i*4.13+j*.61) if mat=='Bark' else 1
            q=p+r*irregular*(u*math.cos(a)+v*math.sin(a));verts.append(q);uv.append((i/n*math.tau*max(r,.06),run*1.6))
    faces=[]
    for j in range(len(points)-1):
        for i in range(n):a=j*(n+1)+i;faces.append((a,a+1,a+n+2,a+n+1))
    faces.extend([tuple(range(n-1,-1,-1)),tuple((len(points)-1)*(n+1)+i for i in range(n))])
    return mesh(name,verts,faces,mat,True,uv)

def bolt(p,axis='Z',r=.008):
    o=cylinder('Stainless hex fastener',p,r,r*.65,'Brushed stainless',6)
    if axis=='Y':o.rotation_euler.x=math.pi/2
    if axis=='X':o.rotation_euler.y=math.pi/2
    return o

def bench(back=True):
    width=1.86 if back else 1.52
    for x in [-width*.36,width*.36]:
        for y in [-.19,.19]:
            box('Anchored foot',(x,y,.017),(.15,.13,.034),'Graphite powder coat',.009)
            for dx in [-.045,.045]:bolt((x+dx,y,.041))
        tube('Continuous sled leg',[(x,-.19,.035),(x,-.19,.38),(x,.19,.38),(x,.19,.035)],.032,'Graphite powder coat',12)
        box('Seat carrier',(x,0,.407),(.085,.53,.035),'Graphite powder coat',.009)
        if back:
            tube('Inclined back support',[(x,.16,.28),(x,.19,.52),(x,.29,.90)],[.029,.029,.024],'Graphite powder coat',12)
            tube('Rounded armrest',[(x,-.20,.44),(x,-.20,.63),(x,-.15,.67),(x,.20,.67),(x,.25,.59)],.022,'Graphite powder coat',12)
    box('Longitudinal stretcher',(0,.05,.28),(width*.75,.048,.055),'Graphite powder coat',.008)
    for j in range(6):
        y=-.225+j*.09;z=.452+.012*((j-2.5)/2.5)**2
        box('Separate seat oak slat',(0,y,z),(width,.077,.038),'Oiled oak',.006)
        for x in [-width*.36,width*.36]:bolt((x,y,z+.023),r=.006)
    if back:
        for j in range(4):
            z=.575+j*.09;y=.23+(z-.575)*.24
            o=box('Reclined back oak slat',(0,y,z),(width,.034,.075),'Oiled oak',.006);o.rotation_euler.x=-.235
            for x in [-width*.36,width*.36]:bolt((x,y-.023,z),'Y',.006)

def leaf_shape(vs,fs,cs,origin,direction,length,width,tint,fan=False):
    origin=Vector(origin);d=Vector(direction).normalized();ref=Vector((0,0,1)) if abs(d.z)<.85 else Vector((0,1,0))
    side=d.cross(ref).normalized();normal=side.cross(d).normalized();base=len(vs)
    if fan:
        vs.append(origin);cs.append((*[c*.68 for c in tint],1))
        for i in range(9):
            a=-1.0+i*.25;notch=.85 if i==4 else 1
            vs.append(origin+d*length*math.cos(a)*notch+side*width*math.sin(a)+normal*length*.12*math.cos(a*2));cs.append((*tint,1))
        fs.extend((base,base+i+1,base+i+2) for i in range(8))
    else:
        # Rounded, lightly folded lamina with a curved pointed tip.
        steps=[.14,.32,.50,.70,.88]
        shape=[(0,0,0)]+[(t,-.46*math.sin(t*math.pi)**.8,.05*math.sin(t*math.pi)-.08*t*t) for t in steps]+[(1,0,-.08)]+[(t,.46*math.sin(t*math.pi)**.8,.05*math.sin(t*math.pi)-.08*t*t) for t in reversed(steps)]+[(.48,0,.12)]
        for t,w,h in shape:vs.append(origin+d*length*t+side*width*w+normal*length*h);cs.append((*[c*(.82+.18*t) for c in tint],1))
        fs.extend((base+i,base+(i+1)%12,base+12) for i in range(12))

def tree(fan=False):
    height=5.8 if fan else 4.5;vs=[];fs=[];cs=[]
    trunks=[(0,0,0)] if fan else [(-.14,0,0),(.12,.09,0),(.035,-.14,0)]
    for ti,origin in enumerate(trunks):
        base=Vector(origin);lean=Vector((.12*math.sin(ti*2+1),.12*math.cos(ti*2),0))
        h=height*(1-ti*.07)
        pts=[base+Vector((0,0,h*t))+lean*(t*t*2) for t in [0,.12,.32,.54,.76,1]]
        tube('Main tapering trunk',pts,[.14 if fan else .079,.10 if fan else .069,.08 if fan else .051,.052,.028,.004],'Bark',16)
        for j in range(5):
            a=j*math.tau/5+ti;end=base+Vector((math.cos(a)*.43,math.sin(a)*.43,.005))
            tube('Buttress root',[base+Vector((0,0,.23)),base.lerp(end,.48)+Vector((0,0,.055)),end],[.05,.032,.009],'Bark',8)
        for j in range(21 if fan else 14):
            t=.32+j/(21 if fan else 14)*.57;angle=j*2.399+ti*1.7
            radial=(1.85 if fan else 1.6)*(math.sin((t-.20)/.80*math.pi)**.6)*R.uniform(.8,1.1)
            start=base+Vector((0,0,h*t))+lean*t*t*2
            direction=Vector((math.cos(angle),math.sin(angle),0))
            end=start+direction*radial+Vector((0,0,.6 if fan else .25))
            mid=start.lerp(end,.45)+Vector((0,0,-.05))
            tube('Primary living branch',[start,mid,end],[.042*(1-t)+.012,.022,.005],'Bark',10)
            for k in range(7):
                tt=.20+k*.115;p=start.lerp(end,tt);a=angle+(-1 if k%2 else 1)*R.uniform(.55,1.3)
                twig_end=p+Vector((math.cos(a)*R.uniform(.40,.72),math.sin(a)*R.uniform(.4,.72),R.uniform(.13,.43)))
                tube('Fine foliage twig',[p,p.lerp(twig_end,.6),twig_end],[.009,.005,.0014],'Bark',6)
                for q in range(26 if fan else 24):
                    f=R.uniform(.12,1);center=p.lerp(twig_end,f)+Vector((R.uniform(-.22,.22),R.uniform(-.22,.22),R.uniform(-.14,.18)))
                    d=Vector((R.uniform(-1,1),R.uniform(-1,1),R.uniform(-.3,.8)))
                    tint=(R.uniform(.12,.23),R.uniform(.24,.39),R.uniform(.025,.08)) if fan else (R.uniform(.07,.14),R.uniform(.17,.30),R.uniform(.035,.075))
                    leaf_shape(vs,fs,cs,center,d,R.uniform(.085,.14) if fan else R.uniform(.10,.17),R.uniform(.09,.16),tint,fan)
    mesh('Seasonal foliage',vs,fs,'Leaf',True,colors=cs)['seasonal_part']='leaves'

def shrub(center=(0,0,0),size=1):
    center=Vector(center);vs=[];fs=[];cs=[];stems=[];stem_faces=[]
    for j in range(30):
        a=j*2.399;r=R.uniform(.05,.36)*size;end=center+Vector((math.cos(a)*r,math.sin(a)*r,R.uniform(.46,.78)*size))
        tube('Shrub stem',[center,center.lerp(end,.65),end],[.011*size,.005*size,.0015*size],'Bark',6)
        for k in range(42):
            anchor=center.lerp(end,R.uniform(.3,1));pos=anchor+Vector((R.uniform(-.13,.13)*size,R.uniform(-.13,.13)*size,R.uniform(-.05,.07)*size))
            axis=(pos-anchor).normalized();side=axis.cross(Vector((0,0,1))).normalized();up=axis.cross(side);idx=len(stems)
            for p,r in [(anchor,.0014*size),(pos,.0007*size)]:
                for q in range(4):a=q*math.tau/4;stems.append(p+r*(side*math.cos(a)+up*math.sin(a)))
            stem_faces.extend((idx+q,idx+(q+1)%4,idx+(q+1)%4+4,idx+q+4) for q in range(4))
            leaf_shape(vs,fs,cs,pos,(R.uniform(-1,1),R.uniform(-1,1),R.uniform(0,.8)),R.uniform(.055,.09)*size,.07*size,(R.uniform(.06,.13),R.uniform(.16,.27),R.uniform(.025,.06)))
    mesh('Connected leaf petioles',stems,stem_faces,'Bark',True)
    return mesh('Small evergreen leaves',vs,fs,'Leaf',True,colors=cs)

def ornamental(center=(0,0,0),size=1,seed=True):
    center=Vector(center);vs=[];fs=[];cs=[]
    for j in range(230):
        a=R.random()*math.tau;rad=R.random()**.6*(.11+.05*math.sin(a*3)**2)*size;h=R.uniform(.32,.78)*size;bend=R.uniform(.18,.51)*size
        base=center+Vector((math.cos(a)*rad,math.sin(a)*rad,R.uniform(-.012,.006)*size));side=Vector((-math.sin(a),math.cos(a),0));idx=len(vs);blade_width=R.uniform(.0035,.0075)*size
        tint=(R.uniform(.12,.23),R.uniform(.20,.33),R.uniform(.045,.105))
        for k in range(12):
            t=k/11;p=base+Vector((math.cos(a)*bend*t*t,math.sin(a)*bend*t*t,h*math.sin(t*math.pi*.72)))
            w=blade_width*(1-t)**.8+.00006*size
            for s in [-1,1]:vs.append(p+side*w*s);cs.append((*[c*(.62+.38*t) for c in tint],1))
        fs.extend((idx+k*2,idx+k*2+1,idx+k*2+3,idx+k*2+2) for k in range(11))
    mesh('Arching grass blades',vs,fs,'Grass',True,colors=cs)
    if seed:
        sv=[];sf=[]
        for j in range(15):
            a=j*2.399;x=math.cos(a)*R.uniform(.08,.30)*size;y=math.sin(a)*R.uniform(.08,.30)*size;h=R.uniform(.70,1.02)*size
            tube('Seed culm',[center,center+Vector((x*.6,y*.6,h*.72)),center+Vector((x,y,h))],.002*size,'Dry seed',5)
            for k in range(12):
                z=h-.19*size+k*.016*size;radius=.021*math.sin((k+1)/13*math.pi)*size
                for q in range(5):
                    angle=q*math.tau/5+k*2.399+j;direction=Vector((math.cos(angle),math.sin(angle),1.2)).normalized();u=direction.cross(Vector((0,0,1))).normalized();v=direction.cross(u)
                    origin=center+Vector((x+math.cos(angle)*radius*.55,y+math.sin(angle)*radius*.55,z));idx=len(sv)
                    for ring in range(5):
                        t=ring/4;rr=max(.00015,.0042*math.sin(math.pi*t))*size
                        for n in range(6):a=n*math.tau/6;sv.append(origin+direction*t*.021*size+rr*(u*math.cos(a)+v*math.sin(a)))
                    sf.extend((idx+ring*6+n,idx+ring*6+(n+1)%6,idx+(ring+1)*6+(n+1)%6,idx+(ring+1)*6+n) for ring in range(4) for n in range(6))
        mesh('Soft clustered seed heads',sv,sf,'Dry seed',True)

def planter(round_shape=False):
    if round_shape:
        lathe('Rolled ceramic vessel',(0,0,0),[(.26,.015),(.30,.04),(.34,.45),(.35,.49),(.35,.52),(.305,.52),(.30,.48),(.265,.10)],'Warm ceramic',64)
        cylinder('Raised foot',(0,0,.018),.265,.036,'Graphite powder coat',64)
        cylinder('Visible planting soil',(0,0,.445),.301,.025,'Soil',64)
        ornamental((0,0,.46),.67)
    else:
        box('Recessed planter base',(0,0,.035),(1.33,.57,.07),'Graphite powder coat',.02)
        for y in [-.34,.34]:box('Cast planter long wall',(0,y,.34),(1.5,.09,.59),'Cast limestone',.019)
        for x in [-.705,.705]:box('Cast planter end wall',(x,0,.34),(.09,.60,.59),'Cast limestone',.019)
        box('Planter floor',(0,0,.12),(1.4,.63,.11),'Cast limestone',.018)
        box('Inset soil',(0,0,.535),(1.31,.59,.035),'Soil',.003)
        for x in [-.43,0,.43]:shrub((x,0,.55),.64)
        for j in range(24):
            a=R.random()*math.tau;r=R.uniform(.03,.20);x=R.uniform(-.61,.61);y=R.uniform(-.21,.21);z=R.uniform(.84,1.05)
            tube('Flower stem',[(x,y,.545),(x,y,z)],.0018,'Bark',5)
            for k in range(5):
                theta=k*math.tau/5;petal=[(x,y,z),(x+.02*math.cos(theta-.5),y+.02*math.sin(theta-.5),z+.01),(x+.036*math.cos(theta),y+.036*math.sin(theta),z+.015),(x+.02*math.cos(theta+.5),y+.02*math.sin(theta+.5),z+.01)]
                mesh('Small seasonal flower',petal,[(0,1,2,3)],'Petal',True)

def turf():
    m=material('Existing Higgsfield turf',(1,1,1),.96)
    n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(str(ROOT/'public/assets/cityhall/seoul-turf-basecolor.jpg'))
    m.node_tree.links.new(n.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    vs=[];fs=[];uv=[]
    for y in range(33):
        for x in range(33):
            xx=x/16-1;yy=y/16-1;z=.015+.004*math.sin(xx*8)*math.sin(yy*7)
            vs.append((xx,yy,z));uv.append((xx/.6,yy/.6))
    for y in range(32):
        for x in range(32):i=y*33+x;fs.append((i,i+1,i+34,i+33))
    mesh('Reusable two metre turf',vs,fs,'Existing Higgsfield turf',True,uv)
    vs=[];fs=[];cs=[]
    for j in range(14500):
        x=R.uniform(-.994,.994);y=R.uniform(-.994,.994);z=.015+.004*math.sin(x*8)*math.sin(y*7);h=R.uniform(.025,.065);a=R.random()*math.tau;w=R.uniform(.0012,.0025)
        p=Vector((x,y,z));side=Vector((-math.sin(a),math.cos(a),0))*w;lean=Vector((math.cos(a),math.sin(a),0))*h*.32;idx=len(vs)
        tint=(R.uniform(.13,.25),R.uniform(.24,.37),R.uniform(.035,.085))
        for v,c in [(p-side,.55),(p+side,.55),(p+lean*.35+Vector((0,0,h*.62))-side*.5,.86),(p+lean*.35+Vector((0,0,h*.62))+side*.5,.86),(p+lean+Vector((0,0,h)),1)]:vs.append(v);cs.append((*[t*c for t in tint],1))
        fs.extend([(idx,idx+1,idx+3,idx+2),(idx+2,idx+3,idx+4)])
    mesh('Short individual blades',vs,fs,'Grass',True,colors=cs)

def rocks():
    for i,(pos,scale) in enumerate([((-.31,.03,.36),(.66,.49,.51)),((.49,.16,.22),(.39,.35,.30)),((.26,-.43,.12),(.25,.21,.19))]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1,location=pos);o=move_collection(bpy.context.object);o.name='Weathered granite boulder'
        for v in o.data.vertices:
            f=1+.08*math.sin(v.co.x*9+v.co.y*6)+.05*math.cos(v.co.z*11+v.co.y*4);v.co*=f
            v.co.x*=scale[0];v.co.y*=scale[1];v.co.z*=scale[2];v.co.z=max(v.co.z,-pos[2])
        o.data.materials.append(M['Granite']);o.data.update();project_uv(o,2.5,i*.27)
        for f in o.data.polygons:f.use_smooth=True

def lamp():
    cylinder('Lamp pedestal',(0,0,.09),.18,.18,'Graphite powder coat',48)
    lathe('Tapered column',(0,0,0),[(.080,.12),(.066,.24),(.052,3.15),(.052,3.34)],'Graphite powder coat',32)
    for a in [0,math.pi/2,math.pi,math.pi*1.5]:bolt((math.cos(a)*.12,math.sin(a)*.12,.185),r=.012)
    box('Recessed access panel',(0,-.071,.48),(.073,.009,.23),'Charcoal gasket',.014)
    for z in [.39,.57]:bolt((0,-.079,z),'Y',.005)
    tube('Swept luminaire arm',[(0,0,2.98),(0,0,3.35),(.14,0,3.50),(.65,0,3.50)],.048,'Graphite powder coat',16)
    box('Slim luminaire housing',(.59,0,3.48),(.73,.26,.075),'Graphite powder coat',.032)
    box('Inset warm LED diffuser',(.62,0,3.437),(.51,.195,.014),'Diffuser',.013)
    for x in [.34,.46,.58,.70,.82]:box('Optical baffle',(x,0,3.42),(.009,.19,.032),'Graphite powder coat',.002)

def bollard():
    cylinder('Ground anchor',(0,0,.035),.15,.07,'Graphite powder coat',48)
    lathe('Bollard column',(0,0,0),[(.092,.065),(.083,.12),(.083,.83),(.078,.86),(.065,.872)],'Graphite powder coat',48)
    cylinder('Bollard end cap',(0,0,.866),.070,.012,'Graphite powder coat',48)
    lathe('Reflective stainless band',(0,0,0),[(.084,.69),(.084,.726)],'Brushed stainless',48)
    for a in [0,math.pi*2/3,math.pi*4/3]:bolt((math.cos(a)*.112,math.sin(a)*.112,.075),r=.008)

def bin_asset():
    cylinder('Bin inset foot',(0,0,.04),.23,.08,'Graphite powder coat',48)
    lathe('Open inner steel receptacle',(0,0,0),[(.218,.075),(.228,.10),(.228,.77),(.216,.77),(.216,.10)],'Charcoal gasket',48)
    cylinder('Receptacle bottom',(0,0,.10),.217,.022,'Charcoal gasket',48)
    for j in range(24):
        a=j*math.tau/24;o=box('Vertical ventilated oak batten',(.264*math.cos(a),.264*math.sin(a),.41),(.056,.027,.64),'Oiled oak',.006);o.rotation_euler.z=a-math.pi/2
        # Rotate surface UVs so the grain follows the vertical battens.
        for uv in o.data.uv_layers.active.data:uv.uv=(uv.uv.y,uv.uv.x)
    for z in [.13,.67]:lathe('Steel retaining hoop',(0,0,0),[(.277,z),(.277,z+.027)],'Graphite powder coat',64)
    lathe('Open rolled bin rim',(0,0,0),[(.278,.75),(.285,.78),(.285,.81),(.272,.825),(.212,.825),(.205,.80),(.213,.765)],'Graphite powder coat',64)
    for x in [-.19,.19]:tube('Rain hood upright',[(x,0,.77),(x,0,.97)],.016,'Graphite powder coat',10)
    box('Rain hood',(0,0,.975),(.59,.48,.035),'Graphite powder coat',.028)

def window_asset():
    # Asset faces -Y, the same convention as the bench and clock.
    for x in [-.89,.89]:box('Dressed stone jamb',(x,0,1.37),(.24,.32,2.5),'Cast limestone',.013)
    box('Stone lintel',(0,0,2.68),(2.03,.35,.22),'Cast limestone',.018)
    box('Projecting sill',(0,-.075,.15),(2.15,.56,.17),'Cast limestone',.016)
    box('Sill drip edge',(0,-.34,.095),(2.0,.028,.025),'Cast limestone',.003)
    box('Interior shadow recess',(0,.115,1.4),(1.57,.055,2.36),'Window shadow',.003)
    for col in range(2):
        for row in range(3):
            x=-.405+col*.81;z=.605+row*.78
            box('Reflective glass pane',(x,-.02,z),(.72,.018,.685),'Smoked glass',.002)
            for dx in [-.368,.368]:box('Pane gasket',(x+dx,-.034,z),(.018,.016,.715),'Charcoal gasket',.002)
            for dz in [-.35,.35]:box('Pane gasket',(x,-.034,z+dz),(.75,.016,.018),'Charcoal gasket',.002)
    for x in [-.8,0,.8]:box('Bronze vertical frame',(x,-.080,1.405),(.059,.11,2.4),'Aged bronze',.005)
    for z in [.225,1.00,1.78,2.58]:box('Bronze horizontal frame',(0,-.080,z),(1.64,.11,.052),'Aged bronze',.004)
    for x in [-.066,.066]:tube('Opening handle',[(x,-.14,1.14),(x,-.20,1.14),(x,-.20,1.31),(x,-.14,1.31)],.012,'Aged bronze',10)

def clock_asset():
    # Dial authored in XY, then rotate the entire assembly upright facing -Y.
    start=set(C.objects)
    cylinder('Rear clock housing',(0,0,.07),.61,.14,'Graphite powder coat',96)
    lathe('Machined stepped bezel',(0,0,0),[(.60,.04),(.625,.08),(.625,.15),(.61,.18),(.574,.18),(.565,.16)],'Aged bronze',96)
    cylinder('Porcelain clock face',(0,0,.149),.567,.022,'Porcelain dial',96)
    for j in range(60):
        a=j*math.tau/60;major=j%5==0;r=.492 if major else .512
        o=box('Hour index' if major else 'Minute index',(math.sin(a)*r,math.cos(a)*r,.169),(.016 if major else .006,.071 if major else .025,.007),'Graphite powder coat',.001);o.rotation_euler.z=-a
    for name,length,width,angle,z in [('hour-hand',.32,.038,-math.pi/3,.18),('minute-hand',.44,.021,math.pi/3,.194)]:
        ob=mesh(name,[(-width/2,-.075,z),(width/2,-.075,z),(width*.36,length*.82,z),(0,length,z),(-width*.36,length*.82,z)],[(0,1,2,3,4)],'Graphite powder coat')
        mod=ob.modifiers.new('Hand thickness','SOLIDIFY');mod.thickness=.009;ob.rotation_euler.z=angle;ob['keep_separate']=True;ob['pivot']='dial centre; rotate local Z'
    cylinder('Central spindle',(0,0,.205),.037,.035,'Aged bronze',48)
    assembly=bpy.data.objects.new('Clock assembly',None);C.objects.link(assembly)
    for o in set(C.objects)-start-{assembly}:o.parent=assembly
    assembly.rotation_euler.x=math.pi/2;assembly.location=(0,0,.63)

ASSETS=[
    ('park-bench',('목재 공원 벤치','Timber park bench','Banco de parque'),lambda:bench(True)),
    ('backless-bench',('등받이 없는 벤치','Backless bench','Banco sin respaldo'),lambda:bench(False)),
    ('fan-leaf-tree',('부채잎 가로수','Fan-leaf street tree','Árbol de hojas de abanico'),lambda:tree(True)),
    ('multi-stem-tree',('다간형 정원수','Multi-stem garden tree','Árbol de varios troncos'),lambda:tree(False)),
    ('evergreen-shrub',('상록 관목','Evergreen shrub','Arbusto perenne'),shrub),
    ('ornamental-grass',('장식풀 군락','Ornamental grasses','Gramíneas ornamentales'),ornamental),
    ('turf-patch',('입체 잔디 패치','Detailed turf patch','Parche de césped'),turf),
    ('granite-rocks',('자연석 군집','Landscape rock cluster','Grupo de rocas'),rocks),
    ('planted-trough',('꽃과 관목 화단','Planted stone trough','Jardinera con flores'),lambda:planter(False)),
    ('round-planter',('장식풀 원형 화분','Round grass planter','Maceta redonda'),lambda:planter(True)),
    ('park-light',('공원 가로등','Park light','Farola de parque'),lamp),
    ('bollard',('금속 볼라드','Metal bollard','Bolardo metálico'),bollard),
    ('litter-bin',('목재 가로 쓰레기통','Timber litter bin','Papelera de madera'),bin_asset),
    ('heritage-window',('석재 창문 모듈','Stone window module','Módulo de ventana'),window_asset),
    ('wall-clock',('청동 외벽 시계','Bronze wall clock','Reloj de pared de bronce'),clock_asset),
]

def bounds(objects):
    bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();points=[]
    for o in objects:
        if o.type!='MESH':continue
        e=o.evaluated_get(deps);points.extend(e.matrix_world@Vector(c) for c in e.bound_box)
    return Vector([min(p[i] for p in points) for i in range(3)]),Vector([max(p[i] for p in points) for i in range(3)])

def stage(lo,hi):
    global C
    previous=C;C=bpy.data.collections.new('PREVIEW_ONLY');bpy.context.scene.collection.children.link(C)
    size=hi-lo;span=max(size);center=(lo+hi)/2
    box('Studio floor',(center.x,center.y,lo.z-.05*span),(span*200,span*200,.1*span),'Studio',0)
    scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=32;scene.cycles.use_denoising=True
    configure_cycles(scene)
    scene.cycles.max_bounces=6;scene.render.resolution_x=1000;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('Studio ambient');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.71,.76,.8,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.32
    try:scene.view_settings.view_transform='AgX'
    except:pass
    for name,offset,power,scale in [('Key',(-3,-4,6),750,4),('Rim',(3,2,4),950,3),('Fill',(1,-4,2),140,4)]:
        d=bpy.data.lights.new(name,'AREA');o=bpy.data.objects.new(name,d);C.objects.link(o);o.location=center+Vector(offset)*span;d.energy=power*span*span;d.shape='DISK';d.size=scale*span;o.rotation_euler=(center-o.location).to_track_quat('-Z','Y').to_euler()
    d=bpy.data.cameras.new('Asset camera');cam=bpy.data.objects.new('Asset camera',d);C.objects.link(cam)
    cam.location=center+Vector((1.25,-2.5,1.05))*span;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler();d.type='ORTHO';d.ortho_scale=span*1.36;scene.camera=cam
    C=previous

def configure_cycles(scene):
    # Use the locally verified Metal device when available. Do not save global preferences.
    try:
        prefs=bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type='METAL';prefs.get_devices()
        gpu=[d for d in prefs.devices if d.type=='METAL']
        if gpu:
            for device in prefs.devices:device.use=device.type=='METAL'
            scene.cycles.device='GPU'
    except (TypeError,RuntimeError):scene.cycles.device='CPU'

def export_asset(asset_id):
    # Evaluate bevels, bake transforms, then merge static parts by material to cap draw calls.
    deps=bpy.context.evaluated_depsgraph_get();group=bpy.data.collections.new('EXPORT_ONLY');bpy.context.scene.collection.children.link(group);copies=[]
    for original in C.objects:
        if original.type!='MESH':continue
        d=bpy.data.meshes.new_from_object(original.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps)
        o=bpy.data.objects.new(original.name,d);group.objects.link(o)
        if original.get('keep_separate'):
            o.matrix_world=original.matrix_world.copy();o['pivot']=original['pivot'];o['export_part']=original.name
        else:d.transform(original.matrix_world)
        copies.append(o)
    groups={}
    for o in copies:
        key=o.get('export_part',o.data.materials[0].name)
        groups.setdefault(key,[]).append(o)
    merged=[]
    for key,items in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in items:o.select_set(True)
        bpy.context.view_layer.objects.active=items[0]
        if len(items)>1:bpy.ops.object.join()
        o=bpy.context.object;o.name=asset_id+'__'+key
        if key in ['Leaf','Grass']:o['part_role']='foliage'
        if key=='Bark':o['part_role']='woody_structure'
        merged.append(o)
    root=bpy.data.objects.new(asset_id,None);group.objects.link(root);root['asset_id']=asset_id;root['units']='metres';root['forward']='-Y in Blender; +Z in glTF';root['origin']='ground centre'
    for o in merged:o.parent=root
    bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
    for o in merged:o.select_set(True)
    # Blender's MikkTSpace calculation rejects n-gons even on otherwise valid bevels.
    # Triangulate the export copy only; retain editable quads in the source collection.
    for o in merged:o.modifiers.new('Portable tangent triangulation','TRIANGULATE')
    # Uncompressed glTF remains portable and independently validator-decodable.
    bpy.ops.export_scene.gltf(filepath=str(OUT/(asset_id+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_tangents=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_image_format='AUTO')
    strip_unused_tangents(OUT/(asset_id+'.glb'))
    tris=sum(sum(len(f.vertices)-2 for f in o.data.polygons) for o in merged)
    for o in list(group.objects):bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.collections.remove(group)
    return tris,len(merged)

def strip_unused_tangents(path):
    # Tangents have meaning only with a normal map. UV-degenerate metal caps can
    # produce zero tangents; omit that unused attribute from untextured materials.
    data=path.read_bytes();length=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+length])
    for shape in doc.get('meshes',[]):
        for primitive in shape['primitives']:
            mat=doc['materials'][primitive['material']]
            if 'normalTexture' not in mat:primitive['attributes'].pop('TANGENT',None)
    encoded=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode();encoded+=b' '*((-len(encoded))%4)
    remaining=data[20+length:];total=12+8+len(encoded)+len(remaining)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,total)+struct.pack('<I4s',len(encoded),b'JSON')+encoded+remaining)

def main():
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    selected=[a for a in args if not a.startswith('--')];catalog_path=OUT/'catalog.json'
    old=json.loads(catalog_path.read_text()) if catalog_path.exists() else {'schemaVersion':1,'id':'seoul-scenery-kit-v1','units':'metres','assets':[]}
    records={r['id']:r for r in old['assets']}
    for asset_id,labels,build in ASSETS:
        if selected and asset_id not in selected:continue
        print('BUILD_START',asset_id,flush=True);initialize(asset_id);build();bpy.context.view_layer.update()
        lo,hi=bounds(C.objects);triangles,batches=export_asset(asset_id)
        C.asset_mark();C.asset_data.description=labels[1]+'; authored metre-scale scenery; ground-centred origin'
        for tag in ['Seoul','scenery','metres',asset_id]:C.asset_data.tags.new(tag)
        stage(lo,hi);bpy.ops.file.pack_all();bpy.context.scene.render.filepath=str(PRE/(asset_id+'.png'))
        bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(asset_id+'.blend')))
        if '--no-render' not in args:bpy.ops.render.render(write_still=True)
        target=OUT/(asset_id+'.glb')
        records[asset_id]={'id':asset_id,'name':dict(zip(['ko','en','es'],labels)),'glb':f'/assets/scenery-kit-v1/{asset_id}.glb','blend':str((SRC/(asset_id+'.blend')).relative_to(ROOT)),'preview':f'/assets/scenery-kit-v1/previews/{asset_id}.png','boundsBlender':{'min':list(lo),'max':list(hi)},'dimensionsM':list(hi-lo),'triangles':triangles,'drawBatches':batches,'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'status':'standalone authored asset; not placed in game maps','lod':'LOD0 only; scene-level LOD and collider integration pending'}
        old['assets']=[records[a[0]] for a in ASSETS if a[0] in records];catalog_path.write_text(json.dumps(old,ensure_ascii=False,indent=2)+'\n')
        print('BUILD_READY',asset_id,triangles,target.stat().st_size,flush=True)

if __name__=='__main__':main()
