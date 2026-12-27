"""Editable, metre-scaled living spaces. No reference photograph is exported.
Run Blender --background --python-exit-code 1 --python tools/blender/build_life_places.py
Optional -- apartment/library/convenience/observatory/myeongdong selects one scene.
"""
import bpy, json, math, random, sys
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/life'; SRC=ROOT/'assets-src/blender/life'
OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
M={};R=random.Random(910)
def material(name,c,rough=.65,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*c,1)
 b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;M[name]=m;return m
def init():
 global M,R
 bpy.ops.wm.read_factory_settings(use_empty=True);M={};R=random.Random(910)
 for n,c,r,mt in [('wall',(.76,.73,.66),.84,0),('oak',(.6,.44,.28),.46,0),('stone',(.62,.62,.57),.5,0),('tile',(.43,.47,.46),.28,0),('grout',(.3,.32,.31),.88,0),('metal',(.48,.5,.49),.28,.8),('dark',(.033,.045,.044),.37,.25),('brass',(.48,.33,.16),.3,.75),('ceramic',(.84,.82,.72),.25,0),('linen',(.51,.49,.41),.95,0),('sage',(.22,.3,.21),.8,0),('navy',(.075,.13,.18),.8,0),('sand',(.5,.39,.25),.8,0),('leaf',(.10,.20,.10),.82,0),('leaf2',(.19,.26,.12),.85,0),('paper',(.84,.81,.7),.92,0),('rubber',(.1,.12,.12),.9,0),('wetmat',(.16,.18,.17),.65,0)]:material(n,c,r,mt)
 glass=material('window_glass',(.92,.96,.97),.07);b=glass.node_tree.nodes.get('Principled BSDF');b.inputs['Alpha'].default_value=.075;glass.diffuse_color=(.92,.96,.97,.075);glass.surface_render_method='DITHERED'
 lamp=material('lamp',(1,.83,.56),.3);b=lamp.node_tree.nodes.get('Principled BSDF');b.inputs['Emission Color'].default_value=(1,.78,.48,1);b.inputs['Emission Strength'].default_value=2
 for i,c in enumerate([(.08,.22,.25),(.52,.31,.12),(.35,.18,.13),(.25,.3,.17),(.15,.22,.34),(.49,.26,.25),(.37,.33,.23),(.23,.12,.28)]):material('book'+str(i),c,.66)
 texroot=ROOT/'assets-src/textures/cc0/cafe-v2'
 for mat,prefix,strength in [('oak','white_maple_veneer',.15),('wall','Plaster004',.10),('stone','Concrete048',.16),('tile','Concrete048',.07)]:
  m=M[mat];b=m.node_tree.nodes.get('Principled BSDF')
  for suffix,slot in [('Color','Base Color'),('Roughness','Roughness'),('NormalGL','Normal')]:
   if suffix=='Color' and mat!='oak':continue
   if suffix=='Roughness' and mat=='tile':continue
   path=next((ROOT/'assets-src/textures/cc0/life-wood' if mat=='oak' else texroot).rglob(prefix+'*'+suffix+'*'));t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(path),check_existing=True)
   if suffix!='Color':t.image.colorspace_settings.name='Non-Color'
   if suffix=='NormalGL':
    n=m.node_tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=strength;m.node_tree.links.new(t.outputs['Color'],n.inputs['Color']);m.node_tree.links.new(n.outputs[0],b.inputs[slot])
   else:m.node_tree.links.new(t.outputs['Color'],b.inputs[slot])
 bpy.context.scene.unit_settings.system='METRIC'
def mesh(name,verts,faces,mat,smooth=False):
 data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update();o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);data.materials.append(M[mat])
 for p in data.polygons:p.use_smooth=smooth
 return o
def uv(o,scale=1):
 data=o.data;uvs=data.uv_layers.active or data.uv_layers.new()
 for p in data.polygons:
  a=max(range(3),key=lambda i:abs(p.normal[i]));axes=([1,2] if a==0 else [0,2] if a==1 else [0,1])
  for li in p.loop_indices:
   v=o.location+data.vertices[data.loops[li].vertex_index].co;uvs.data[li].uv=(v[axes[0]]*scale,v[axes[1]]*scale)
def box(n,p,d,mat='oak',b=.008):
 vs=[(x*d[0]/2,y*d[1]/2,z*d[2]/2) for x,y,z in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
 o=mesh(n,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat);o.location=p;uv(o,1)
 if b:
  m=o.modifiers.new('Soft manufactured edges','BEVEL');m.width=b;m.segments=3;m=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');m.keep_sharp=True
 return o
def lathe(n,p,profile,mat,nv=32):
 vs=[(p[0]+r*math.cos(i*math.tau/nv),p[1]+r*math.sin(i*math.tau/nv),p[2]+h) for r,h in profile for i in range(nv)]
 o=mesh(n,vs,[(j*nv+i,j*nv+(i+1)%nv,(j+1)*nv+(i+1)%nv,(j+1)*nv+i) for j in range(len(profile)-1) for i in range(nv)],mat,True);uv(o);return o
def cyl(n,p,r,h,mat='metal',nv=32):return lathe(n,p,[(0,-h/2),(r,-h/2),(r,h/2),(0,h/2)],mat,nv)
def sphere(n,p,scale,mat):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=p);o=bpy.context.object;o.name=n;o.scale=scale;o.data.materials.append(M[mat]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 for face in o.data.polygons:face.use_smooth=True
 return o
def tube(n,points,r,mat):
 data=bpy.data.curves.new(n,'CURVE');data.dimensions='3D';data.bevel_depth=r;data.bevel_resolution=3;spline=data.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
 for bp,p in zip(spline.bezier_points,points):bp.co=p;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
 o=bpy.data.objects.new(n,data);bpy.context.collection.objects.link(o);data.materials.append(M[mat]);return o
def plant(x,y,z,h=1):
 lathe('Planter',(x,y,z),[(0,0),(.16*h,0),(.21*h,.29*h),(.19*h,.3*h),(.17*h,.04*h),(0,.04*h)],'ceramic')
 for j in range(5):
  a=j*2.399;dx=math.sin(a)*h*.2;dy=math.cos(a)*h*.2
  tube('Plant stem',[(x,y,z+.2*h),(x+dx*.4,y+dy*.4,z+.7*h),(x+dx,y+dy,z+h)],.006*h,'oak')
  for k in range(5):
   t=.38+k*.13;ang=a+k*2.1;length=h*.18;cx=x+dx*t;cy=y+dy*t;cz=z+t*h;lx=math.cos(ang)*length;ly=math.sin(ang)*length
   mesh('Leaf',[(cx,cy,cz),(cx+lx*.5-ly*.3,cy+ly*.5+lx*.3,cz+.06*h),(cx+lx,cy+ly,cz+.07*h),(cx+lx*.5+ly*.3,cy+ly*.5-lx*.3,cz+.04*h),(cx+lx*.5,cy+ly*.5,cz+.08*h)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'leaf2' if k%2 else 'leaf',True)
def book(n,x,y,z,i,flat=False):
 # Page block inset between real covers and a curved-looking beveled spine.
 d=(.19,.04,.265)
 before=set(bpy.context.scene.objects)
 box(n+' pages',(x,y,z+.133),(.179,.031,.251),'paper',.004)
 for yy in [-.022,.022]:box(n+' cover',(x,y+yy,z+.134),(.195,.004,.27),'book'+str(i),.002)
 box(n+' spine',(x-.097,y,z+.134),(.011,.047,.27),'book'+str(i),.004)
 # Original abstract cover art: embossed geometric mark and two quiet rules, without baked text.
 o=cyl(n+' cover emblem',(x+.02,y-.027,z+.17),.025,.0014,'paper',32);o.rotation_euler.x=math.pi/2
 for zz in [.069,.078]:box(n+' cover rule',(x,y-.0255,z+zz),(.112,.001,.0018),'paper',0)
 if flat:
  for o in set(bpy.context.scene.objects)-before:
   v=o.location-Vector((x,y,z));o.location=Vector((x,y,z))+Vector((v.x,-v.z,v.y));o.rotation_euler.x=math.pi/2
def umbrella(n,x,y,z,color):
 lathe(n+' fabric',(x,y,z),[(.008,0),(.036,.04),(.033,.27),(.009,.34)],color,32)
 cyl(n+' strap',(x,y,z+.17),.037,.027,color)
 tube(n+' handle',[(x,y,z+.31),(x,y,z+.4),(x+.018,y,z+.43),(x+.048,y,z+.415),(x+.048,y,z+.385)],.009,'dark')
def bottle(x,y,z):
 lathe('Pack_water',(x,y,z),[(0,0),(.033,0),(.037,.025),(.035,.19),(.023,.215),(.023,.25),(0,.25)],'ceramic');cyl('Pack_water lid',(x,y,z+.25),.025,.035,'sage')
def light_strip(x,y,z,w):box('Ceiling light',(x,y,z),(w,.06,.035),'lamp',.008)
def room(w,d,h=2.8):
 box('Floor',(0,0,-.055),(w,d,.11),'stone',.002)
 box('Ceiling',(0,0,h+.07),(w+.2,d+.2,.14),'wall',.004)
 for x in [-w/2,w/2]:box('Side wall',(x,0,h/2),(.15,d,h),'wall');box('Skirting',(x-math.copysign(.08,x),0,.065),(.022,d,.13),'oak',.003)
 box('Back wall',(0,d/2,h/2),(w,.16,h),'wall')
def window(x,y,width,h=1.75,sill=.55):
 # Window on Y plane. Dark rubber sits behind a warm narrow frame.
 box('Window glass',(x,y,sill+h/2),(width,.015,h),'window_glass',0)
 for xx in [x-width/2,x,x+width/2]:box('Window frame',(xx,y-.025,sill+h/2),(.065,.13,h+.13),'oak',.008);box('Window seal',(xx+.039,y-.029,sill+h/2),(.009,.06,h),'rubber',.001)
 for zz in [sill,sill+h]:box('Window rail',(x,y-.026,zz),(width+.1,.13,.065),'oak')
 box('Window sill',(x,y-.11,sill-.035),(width+.2,.34,.07),'oak',.014)
def metadata(id,views,lights,**kw):
 def v(p):return [p[0],p[2],-p[1]]
 return dict(id=id,glb=f'/assets/life/{id}.glb',views=[{'id':key,'position':v(a),'target':v(b),'fov':2*math.atan(24/(2*lens))} for key,(a,b,lens) in views.items()],lights=[{'position':v(p),'intensity':power,'color':color} for p,power,color in lights],**kw)
def apartment():
 room(3.5,4,2.3)
 # Cut a real aperture; omit the original rear wall.
 bpy.data.objects.remove(bpy.data.objects['Back wall'],do_unlink=True)
 box('Window breast',(0,2,.25),(3.5,.18,.5),'wall');box('Window header',(0,2,2.22),(3.5,.18,.16),'wall')
 for x in [-1.6,1.65]:box('Window pier',(x,2,1.35),(.3,.18,1.8),'wall')
 window(.02,1.98,2.9,1.65,.51)
 for i in range(24):
  x=-1.68+i*.145
  for j in range(4):box('Oak floor plank',(x,-1.42+j*.98,.008),(.143,.975,.02),'oak',.001)
 box('Entry stone',(0,-1.52,.025),(3.45,.9,.05),'stone',.004)
 box('Entry mat',(-.85,-1.43,.06),(1.05,.67,.025),'wetmat',.025)
 box('Door frame',(-1.64,-1.22,1.03),(.09,.96,2.06),'oak',.01);box('Door panel',(-1.579,-1.22,1.03),(.025,.84,1.96),'sage',.015)
 for z in [.65,1.6]:box('Door inset',(-1.56,-1.22,z),(.025,.66,.47),'sage',.008)
 tube('Door lever',[(-1.53,-.95,1),(-1.47,-.95,1),(-1.47,-1.09,1)],.014,'brass')
 box('Shoe cabinet',(-1.4,.35,.44),(.54,1.9,.8),'oak',.018)
 for y in [-.30,.35,1.0]:box('Cabinet inset',(-1.118,y,.43),(.018,.61,.70),'oak',.008);tube('Handle',[(-1.102,y-.05,.70),(-1.076,y-.05,.7),(-1.076,y+.05,.7),(-1.102,y+.05,.7)],.006,'brass')
 box('Cabinet stone top',(-1.4,.35,.873),(.57,1.98,.048),'stone',.016)
 bottle(-1.4,.72,.9);umbrella('Pack_umbrella',-1.45,.05,.9,'sage')
 sphere('Pack_cap',(-1.43,.39,.96),(.10,.13,.085),'sand');sphere('Pack_cap brim',(-1.30,.37,.91),(.13,.13,.012),'sand')
 box('Day bag',(-1.38,1.13,1.02),(.25,.27,.26),'linen',.045);tube('Bag handle',[(-1.39,1.02,1.13),(-1.39,1.08,1.32),(-1.39,1.23,1.13)],.014,'linen')
 box('Desk',(.70,1.61,.76),(1.25,.6,.045),'oak',.016)
 for x in [.18,1.2]:
  for y in [1.38,1.84]:box('Desk leg',(x,y,.38),(.035,.035,.73),'oak',.008)
 cyl('Desk stool',(.65,1.03,.45),.21,.055,'oak');cyl('Stool foot',(.65,1.03,.22),.027,.42,'dark')
 book('Home_book0',.64,1.53,.81,0,True)
 cyl('Umbrella pot',(-.96,-.78,.18),.12,.36,'ceramic');umbrella('Home_umbrella',-.96,-.78,.12,'sage')
 plant(1.33,.6,0,.85)
 # Pleated linen curtains with genuine folds, distinct from a flat white card.
 for side in [-1,1]:
  vs=[]
  for j in range(13):
   x=side*1.40+(j-6)*.028;yy=1.78+.035*math.cos(j*math.pi/2)
   vs.extend([(x,yy,.55),(x,yy,2.17)])
  mesh('Linen curtain',vs,[(i*2,i*2+2,i*2+3,i*2+1) for i in range(12)],'linen',True)
 light_strip(0,0,2.27,.85)
 # Only abstract neighbouring buildings outside this fictional home.
 for x,y,w,h in [(-4,16,3,4),(3,21,5,6),(8,27,4,8)]:
  box('Neighbour silhouette',(x,y,h/2-4),(w,3,h),'stone',.025)
  for xx in range(int(w)-1):
   for zz in [0,1.25,2.5]:box('Neighbour window',(x-w/2+xx+1,y-1.51,zz-3),(.46,.012,.68),'dark',.006)
 return metadata('apartment',{'forecast':((-.8,-1.28,1.45),(.35,1.45,1.20),27),'pack':((.9,-.85,1.45),(-1.35,.08,.97),29),'home':((.10,-.8,1.35),(.60,1.4,.86),30)},[((0,0,2.18),5,[1,.85,.69]),((.4,1.6,1.9),3,[.86,.92,1])],bounds=[-1.5,1.5,-1.8,1.8])
def library():
 room(6.8,6,3)
 # Entrance has depth: sandstone surround, inset timber double doors and brass kick plates.
 for x in [-2.22,2.22]:box('Front wall',(x,-3,1.5),(2.36,.25,3),'wall')
 box('Door lintel',(0,-3,2.7),(2.15,.35,.6),'stone')
 for x in [-1.04,1.04]:box('Entry jamb',(x,-3.06,1.35),(.20,.42,2.7),'stone')
 for x in [-.48,.48]:
  # Extend only the meeting edges to x=0. Keep the glazing and outer jambs fixed.
  side=1 if x>0 else -1
  box('Door lower panel',(side*.465,-3.15,.30),(.93,.07,.60),'oak',.012)
  box('Door top rail',(side*.465,-3.15,2.27),(.93,.07,.10),'oak',.009)
  box('Door stile',(side*.899,-3.15,1.43),(.061,.075,1.7),'oak',.009)
  box('Door stile',(side*.04575,-3.15,1.43),(.0915,.075,1.7),'oak',.009)
  box('Entry glass',(x,-3.15,1.42),(.77,.014,1.61),'window_glass',.001);box('Brass kick plate',(x,-3.095,.23),(.83,.018,.37),'brass',.003)
  tube('Entry pull',[(x*.22,-3.03,.9),(x*.22,-2.98,.94),(x*.22,-2.98,1.27),(x*.22,-3.03,1.31)],.014,'brass')
 box('Outside landing',(0,-5,-.09),(11,5,.18),'stone');box('Exit mat',(0,-2.63,.014),(1.88,.6,.027),'wetmat',.012)
 for x in range(-5,6):box('Outside paving joint',(x,-5,.004),(.009,5,.004),'grout',0)
 for y in [-3.5,-4.5,-5.5,-6.5]:box('Outside paving joint',(0,y,.005),(11,.01,.005),'grout',0)
 for x in [-3,3]:plant(x,-5,0,1.7)
 # The window is a genuine opening, not opaque wall with a glass label.
 bpy.data.objects.remove(bpy.data.objects['Side wall'],do_unlink=True)
 for y in [-2.55,2.65]:box('Window side pier',(-3.4,y,1.5),(.15,.85,3),'wall')
 box('Window breast',(-3.4,0,.38),(.15,4.8,.76),'wall');box('Window header',(-3.4,0,2.84),(.15,4.8,.32),'wall')
 for y in [-2,0,2]:box('Library window frame',(-3.4,y,1.72),(.15,.065,1.9),'oak')
 box('Library glass',(-3.42,0,1.72),(.016,4,1.9),'window_glass',0)
 for x in [-2.5,-1.25,0,1.25,2.5]:box('Floor joint',(x,0,.002),(.006,5.9,.002),'grout',0)
 for y in [-2,-1,0,1,2]:box('Floor joint',(0,y,.002),(6.7,.005,.002),'grout',0)
 # Human-scale book wall, 2.4m wide / 1.8m high.
 box('Shelf backing',(0,2.76,.93),(2.4,.05,1.76),'wall',.012)
 for x in [-1.2,0,1.2]:box('Shelf upright',(x,2.58,.94),(.035,.39,1.8),'oak',.008)
 for z in [.07,.49,.91,1.33,1.81]:box('Shelf ledge',(0,2.54,z),(2.46,.48,.037),'oak',.009)
 for i in range(8):
  x=-.91+(i%4)*.6;z=.51+(i//4)*.42
  book('Display_book'+str(i),x,2.30,z,i)
 for i in range(10):book('Shelf volume',-1.04+i*.23,2.5,.09,i%8)
 for x in [-2.25,2.25]:
  box('Low shelf',(x,2.68,.43),(1.18,.48,.82),'oak',.018)
  for z in [.15,.52]:
   for i in range(5):book('Shelf volume',x-.45+i*.225,2.44,z,i%8)
 box('Checkout base',(1.86,.6,.43),(1.63,.82,.85),'oak',.025);box('Checkout stone',(1.86,.6,.9),(1.72,.91,.09),'stone',.022)
 for i in range(14):box('Desk fluting',(1.1+i*.11,.166,.45),(.035,.035,.70),'oak',.009)
 book('Checkout_book',1.5,.45,.98,0,True)
 box('Reading bench',(-2.45,.20,.22),(1.1,1.9,.4),'oak',.028);box('Reading cushion',(-2.45,.2,.46),(1.08,1.85,.12),'sage',.042)
 plant(2.82,2.3,0,1.4)
 for y in [-1.8,.0,1.8]:light_strip(0,y,2.95,2.8)
 return metadata('library',{'entrance':((-.9,-2.1,1.45),(.1,2.0,1.05),26),'shelf':((.2,-.75,1.45),(0,2.48,.97),35),'checkout':((.35,-.7,1.45),(1.76,.55,.90),32),'exit':((.3,-.8,1.45),(0,-4,1.05),30)},[((0,1,2.8),6,[1,.89,.75]),((-2.5,0,2.1),5,[.87,.94,1]),((1.8,.6,2.6),3,[1,.9,.78])],bounds=[-3.1,3.1,-2.7,2.7])
def convenience():
 room(2.5,3,2.55)
 for x in [-1.2,1.2]:box('Shopfront mullion',(x,-1.5,1.25),(.065,.14,2.5),'dark')
 box('Shopfront glass',(0,-1.5,1.25),(2.35,.012,2.5),'window_glass',0);box('Shopfront header',(0,-1.5,2.49),(2.5,.2,.12),'dark')
 tube('Door handle',[(.6,-1.39,.93),(.6,-1.32,.95),(.6,-1.32,1.35),(.6,-1.39,1.37)],.014,'metal')
 box('Entry mat',(.45,-1.10,.018),(1.13,.68,.03),'wetmat',.022)
 box('Outside wet paving',(0,-3,-.035),(8,4,.07),'stone');box('Entrance canopy',(0,-2.12,2.51),(2.7,1.4,.10),'metal')
 box('Umbrella display backing',(-.48,1.39,1.2),(1.2,.10,1.8),'wall')
 for z in [.55,1.08,1.61]:
  box('Display shelf',(-.48,1.15,z),(1.14,.52,.035),'metal',.005)
  for x in [-.9,-.5,-.1]:
   for y in [1.0,1.13]:umbrella('Retail_'+str(x),x,y,z+.02,['sage','navy','sand'][round((x+.9)/.4)])
 for x in [-1.06,.10]:box('Rack upright',(x,1.36,1.10),(.045,.045,1.85),'metal',.006)
 box('Checkout cabinet',(.89,.4,.49),(.63,1.65,.94),'oak',.018);box('Checkout top',(.85,.4,1),(.73,1.77,.07),'stone',.018)
 box('Paper bag',(.85,.75,1.17),(.18,.16,.28),'paper',.01)
 # Generic unlabeled bottles; no retail packaging/chain colors or payment UI.
 for y in [.1,.38,.66, .94]:
  for z in [1.48,1.88]:
   lathe('Unlabelled bottle',(1.09,y,z),[(0,0),(.04,0),(.04,.15),(.025,.18),(.025,.22),(0,.22)],'ceramic',20)
 for z in [1.45,1.85]:box('Side shelf',(1.1,.51,z),(.22,1.2,.025),'oak')
 for x in [-.65,.55]:light_strip(x,0,2.5, .7)
 return metadata('convenience',{'display':((-.12,-1.05,1.45),(-.43,1.19,1.22),28),'exit':((-.6,.6,1.45),(.4,-2,1.1),30)},[((-.2,.55,2.4),6,[.96,.98,1]),((.3,-1,2.3),3,[1,.9,.76])],bounds=[-1.1,1.1,-1.3,1.3])
def observatory():
 # Floor is local 0; city/DEM elevations are offset from the official approximate 400m ASL.
 # Partial viewing ring with honest architectural dimensions, not a surveyed interior replica.
 cyl('Observation floor',(0,0,-.12),12.2,.24,'tile',128);cyl('Ceiling',(0,0,2.93),12.3,.18,'wall',128)
 cyl('Central core',(0,0,1.4),7.1,2.8,'wall',96)
 for z in [.18,.95,1.8,2.63]:lathe('Core metal trim',(0,0,z),[(7.1,0),(7.16,.015),(7.16,.04),(7.1,.055)],'metal',96)
 for i in range(48):
  a=i*math.tau/48;aa=(i+.5)*math.tau/48
  x=math.sin(a)*12;y=math.cos(a)*12;xx=math.sin(aa)*12;yy=math.cos(aa)*12
  o=box('Observation pier',(x,y,1.43),(.15,.29,2.86),'metal',.012);o.rotation_euler.z=-a
  for z,h,mat in [(.25,.5,'wall'),(2.63,.4,'metal')]:
   o=box('Window band',(xx,yy,z),(1.59,.19,h),mat,.006);o.rotation_euler.z=-aa
  o=box('Observation glass',(xx,yy,1.48),(1.45,.013,1.96),'window_glass',0);o.rotation_euler.z=-aa
  o=box('Window sill',(math.sin(aa)*11.89,math.cos(aa)*11.89,.515),(1.56,.36,.055),'metal',.014);o.rotation_euler.z=-aa
  for r,z in [(11.3,2.8),(7.5,2.78)]:cyl('Recess light',(math.sin(a)*r,math.cos(a)*r,z),.075,.04,'lamp',16)
 for i in range(-14,15):
  # Real joints follow the annulus. Avoid geometry cutting through the core.
  x=i*.8
  for j in range(-14,15):
   y=j*.8
   if 7.25<math.hypot(x,y)<11.8:box('Stone tile joint',(x,y,.002),(.004,.8,.002),'grout',0);box('Stone tile joint',(x,y,.002),(.8,.004,.002),'grout',0)
 # Telescope outside the core camera view; a physical safe viewing distance remains.
 cyl('Telescope foot',(3.5,10.1,.06),.23,.12,'metal');cyl('Telescope post',(3.5,10.1,.62),.05,1.1,'metal')
 o=cyl('Telescope barrel',(3.5,10.1,1.25),.09,.44,'metal');o.rotation_euler.x=math.pi/2
 # Authored padded seating against the central core.
 for a in [-.5,.5]:
  o=box('Viewing bench',(math.sin(a)*7.65,math.cos(a)*7.65,.38),(1.6,.65,.18),'linen',.07);o.rotation_euler.z=-a
 return metadata('observatory',{'room':((-.8,8.55,1.45),(1.5,18, .80),23),'down':((.68,10.7,1.45),(.68,420,-170),28),'dusk':((.68,10.2,1.45),(-650,2300,-220),28)},[((-3,9,2.7),4,[1,.90,.77]),((3,9,2.7),4,[1,.90,.77])],bounds=[-4,4,-11.35,-8],cityGlb='/assets/life/seoul-north.glb',floorElevationM=400,viewBearingDegrees=0)
def myeongdong():
 # A short authored street; detailed ground-floor modules replace the old repeating boxes.
 box('Street base',(0,0,-.10),(30,105,.20),'stone',.004)
 for x in [-4.2,4.2]:
  box('Drainage channel',(x,0,.005),(.15,104,.012),'metal',0)
  for y in range(-50,51):
   for i in range(6):box('Drain slot',(x,y+i*.14,.015),(.11,.018,.012),'dark',0)
 for j in range(-50,51):
  for i in range(-5,6):box('Paving joint',(i*.8,j,.008),(.009,.995,.012),'grout',0)
 facades=[('wall',4.8,12),('stone',5.5,18),('oak',4.2,9),('wall',6.2,15),('stone',4.6,22),('sage',5.3,12)]
 for side in [-1,1]:
  y=-47
  for idx in range(15):
   mat,w,h=facades[(idx+(side+1))%6];x=side*(8.1+(.2 if idx%3 else .6))
   box('Street masonry',(x,y+w/2,h/2),(7,w-.10,h),mat,.015)
   front=x-side*3.52
   for floor in range(1,int(h/3)):
    for yy in [y+w*.24,y+w*.70]:
     box('Upper window reveal',(front,yy,3+floor*2.8),(.12,w*.3,1.65),'dark',.012)
     box('Upper window',(front-side*.08,yy,3+floor*2.8),(.018,w*.27,1.49),'window_glass',0)
   box('Shop recessed interior',(front-side*.04,y+w/2,1.45),(.10,w-.35,2.9),'dark',0)
   box('Shop back wall',(front+side*.6,y+w/2,1.4),(.04,w-.4,2.8),'oak' if idx%2 else 'wall')
   for yy in [y+.18,y+w*.62,y+w-.16]:box('Shop frame',(front-side*.2,yy,1.45),(.14,.065,2.85),'metal',.006)
   box('Shop sill',(front-side*.12,y+w/2,.09),(.37,w-.14,.18),'stone',.01)
   box('Shop glass',(front-side*.24,y+w*.31,1.45),(.012,w*.56,2.64),'window_glass',0)
   box('Door inset',(front+side*.15,y+w*.81,1.3),(.1,w*.27,2.5),'oak',.008)
   tube('Shop pull',[(front-side*.1,y+w*.8,.95),(front-side*.20,y+w*.8,1),(front-side*.20,y+w*.8,1.34)],.014,'brass')
   box('Shop fascia',(front-side*.20,y+w/2,3.12),(.27,w-.18,.55),'sage' if idx%3==0 else 'navy' if idx%3==1 else 'sand',.016)
   # Blank fascias; localized signs are rendered by the web scene.
   if idx%3==0:
    o=box('Canvas awning',(front-side*.7,y+w/2,2.77),(1.35,w-.16,.05),'linen',.012);o.rotation_euler.y=side*.13
   if idx%2:
    box('Projecting sign',(front-side*.55,y+.22,4.1),(1.0,.16,1.25),'ceramic',.02)
   for yy in [y+.7,y+1.3,y+1.9]:
    cyl('Shop display',(front+side*.15,yy,1.0),.18,.4,'ceramic' if idx%2 else 'book2',24)
   box('Shop warm light',(front+side*.1,y+w/2,2.6),(.08,w-.45,.04),'lamp')
   if idx%4==0:plant(front-side*.48,y+w-.5,0,.85)
   if idx%3==1:
    box('AC housing',(front-side*.25,y+w-.6,3.95),(.45,.82,.6),'stone',.028)
    for k in range(10):box('AC fins',(front-side*.49,y+w-.93+k*.067,3.94),(.012,.019,.40),'metal',.002)
   tube('Rain downpipe',[(front,y+.08,.1),(front,y+.08,h-.5)],.035,'metal')
   y+=w
 for y in [-34,-12,10,32]:
  for x in [-3.8,3.8]:cyl('Bollard',(x,y,.35),.075,.7,'dark')
 return metadata('myeongdong',{'street':((0,-36,1.45),(0,0,3),24),'cafe':((1.4,-15,1.45),(5.3,-12,1.9),30)},[],bounds=[-3.6,3.6,-46,30],spawn=[0,1.45,36],lookAt=[0,2.4,0],signs=[{'position':[4.1,3.1,12],'key':'life.place.cafe','side':1},{'position':[-4.1,3.1,21],'key':'life.shop.books','side':-1},{'position':[4.1,3.1,-2],'key':'life.shop.flower','side':1}])
def export(id,meta,before_export=None):
 scene=bpy.context.scene
 # Maintain editable per-object source; export merged material batches, keeping stateful props distinct.
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(id+'.blend')))
 if before_export:before_export()
 bpy.ops.object.select_all(action='DESELECT')
 obs=[o for o in scene.objects if o.type in ('MESH','CURVE')]
 for o in obs:o.select_set(True)
 bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.convert(target='MESH')
 groups={}
 for o in list(scene.objects):
  if o.type!='MESH' or not o.data.materials:continue
  key=o.data.materials[0].name
  if o.name.startswith(('Pack_','Home_','Display_book','Checkout_book')):key=o.name.split(' ')[0]+'_'+key
  groups.setdefault(key,[]).append(o)
 for key,obs in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in obs:o.select_set(True)
  bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();bpy.context.object.name=id+'_'+key
 old=meshopt.EXP_FILTER_BITS
 try:
  meshopt.EXP_FILTER_BITS=20;bpy.ops.export_scene.gltf(filepath=str(OUT/(id+'.glb')),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
 finally:meshopt.EXP_FILTER_BITS=old
 (OUT/(id+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2))
 print('PLACE_READY',id,len(groups),(OUT/(id+'.glb')).stat().st_size,flush=True)
if __name__=='__main__':
 choices=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['apartment','library','convenience','observatory','myeongdong']
 for id in choices:init();meta=globals()[id]();export(id,meta)
