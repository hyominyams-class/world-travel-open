"""Singapore foreground detail. Metre-scaled authored interpretation of cited photographs."""
import bpy,math,random
from mathutils import Vector

def materials(g,root):
 def pbr(name,folder,prefix,color=True,normal=.35):
  m=g.MATS[name];bs=m.node_tree.nodes['Principled BSDF']
  for suffix,slot in [('Color','Base Color'),('Roughness','Roughness'),('NormalGL','Normal')]:
   if suffix=='Color' and not color:continue
   p=root/folder/(prefix+'_'+suffix+'.jpg')
   tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(p),check_existing=True)
   if suffix!='Color':tex.image.colorspace_settings.name='Non-Color'
   if suffix=='NormalGL':
    n=m.node_tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=normal;m.node_tree.links.new(tex.outputs['Color'],n.inputs['Color']);m.node_tree.links.new(n.outputs['Normal'],bs.inputs[slot])
   else:m.node_tree.links.new(tex.outputs['Color'],bs.inputs[slot])
 for name in list(g.MATS):
  if 'plaster' in name or name=='SG white trim':pbr(name,'assets-src/textures/cc0/cafe-v2/light-plaster','Plaster004_1K-JPG',False,.4)
 for name in ['SG wood']:
  pbr(name,'assets-src/textures/cc0/cafe-v2/bright-oak','Wood049_1K-JPG',True,.35)
 pbr('SG bark','assets-src/textures/cc0/scenery-kit-v1','Bark012_1K-JPG',True,.7)
 for name in ['SG paving','SG warm limestone']:
  pbr(name,'assets-src/textures/cc0/cafe-v2/light-microcement','Concrete048_1K-JPG',False,.5)
 for name,c,r,m in [('SG terracotta',(.31,.13,.07),.8,0),('SG ink',(.025,.043,.038),.78,0),('SG porcelain',(.83,.82,.73),.23,0),('SG nickel',(.48,.51,.49),.28,.75),('SG fabric cream',(.65,.54,.36),.95,0),('SG fabric indigo',(.05,.14,.17),.95,0),('SG warm lamp',(.9,.72,.39),.3,0),('SG moss',(.10,.14,.035),1,0),('SG serving tray',(.10,.145,.13),.76,0)]:g.material(name,c,r,m)
 bs=g.MATS['SG warm lamp'].node_tree.nodes['Principled BSDF'];bs.inputs['Emission Color'].default_value=(1,.72,.36,1);bs.inputs['Emission Strength'].default_value=.55
 g.material('SG foliage canopy',(.5,.7,.35),.77,0)
 m=g.MATS['SG foliage canopy'];m.use_backface_culling=False;bs=m.node_tree.nodes['Principled BSDF'];tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(root/'assets-src/textures/generated/singapore-canopy-v1.png'),check_existing=True)
 m.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color']);m.node_tree.links.new(tex.outputs['Alpha'],bs.inputs['Alpha']);m.surface_render_method='DITHERED';m['gltf_alpha_mode']='MASK';m.alpha_threshold=.45

# Two intersecting leaf sprays. UVs are emitted explicitly by the parent exporter.
def canopy(g,n,x,y,z,size,angle,tilt):
 center=Vector((x,-z,y));u=Vector((math.cos(angle),-math.sin(angle),0))*size*.5
 for az in [tilt,tilt+math.pi*.5]:
  v=Vector((math.sin(angle)*math.cos(az),math.cos(angle)*math.cos(az),math.sin(az)))*size*.5
  verts=[center-u-v,center+u-v,center+u+v,center-u+v]
  g.add_geo(n+' canopy cards',verts,[(0,1,2,3)],'SG foliage canopy')

def lathe(g,n,x,y,z,profile,material,segments=48):
 vertices=[]
 for h,r in profile:
  for i in range(segments):
   a=i*math.tau/segments;vertices.append((x+r*math.cos(a),-z-r*math.sin(a),y+h))
 faces=[]
 for j in range(len(profile)-1):
  for i in range(segments):a=j*segments+i;b=j*segments+(i+1)%segments;faces.append((a,b,b+segments,a+segments))
 g.add_geo(n,vertices,faces,material,True)

def arch(g,n,x,y,z,width,height,depth,mat,axis='z'):
 # Ring segment with thickness; open centre reveals recessed shadow surface.
 radius=width/2;points=[]
 for i in range(25):
  a=math.pi*i/24;points.append((radius*math.cos(a),height+radius*.82*math.sin(a)))
 for i in range(24):
  a,b=points[i],points[i+1]
  def p(u,v,d):return (x+d,-(z+u),y+v) if axis=='x' else (x+u,-(z+d),y+v)
  g.add_geo(n,[p(a[0],a[1],0),p(b[0],b[1],0),p(b[0]*1.10,b[1]+.14,depth),p(a[0]*1.10,a[1]+.14,depth)],[(0,1,2,3)],mat)

def street_details(g,box,rod,cyl,ell,meta):
 # Patterned paving, not featureless stretches of unbroken concrete.
 for z in range(-62,65,6):
  box('SG street border courses',0,.083,z,10.7,.14,.016,'SG terracotta')
  for side in [-1,1]:
   box('SG street side granite',side*4.9,.083,z,1.0,5.85,.016,'SG paving')
  # Diamond inset at a human-scale interval, kept clear of action anchors.
  box('SG geometric paving inset',0,.084,z,2.0,2.0,.018,'SG paving',math.pi/4)
 for i,z in enumerate(range(-55,66,11)):
  for side in [-1,1]:
   x=side*14;front=side*10;group='SG heritage details '+str((i+(12 if side==1 else 0))//3)
   # A second-floor frontage over the food stall matches the continuous street.
   if side==-1 and -12<=z<=22:
    box(group+' stall upper volume',-14,6.05,z,8,10,5.2,['SG coral plaster','SG white plaster','SG jade plaster'][i%3]);box(group+' cornice',-14,8.8,z,8.5,10.4,.3,'SG white trim')
    for zz in [-3,0,3]:
     box(group+' stall windows',-9.94,5.95,z+zz,.08,1.7,2.4,'SG shutter')
     for k in range(10):box(group+' upper louvres',-9.85,4.95+k*.22,z+zz,.08,1.6,.06,'SG white trim')
   for zz in [-3,0,3]:
    arch(g,group+' arched window crown',front-side*.22,0,z+zz,1.95,7.02,.16,'SG white trim','x')
    # Relief panels, rosettes and sill brackets break repeated flat rectangles.
    box(group+' recessed relief panel',front-side*.18,4.05,z+zz,.09,1.85,.6,'SG white trim')
    ell(group+' plaster rosette',front-side*.27,4.08,z+zz,(.09,.18,.18),'SG warm limestone')
    for dd in [-.65,.65]:box(group+' sill brackets',front-side*.25,4.46,z+zz+dd,.32,.13,.27,'SG white trim')
   for zz in [-4.85,4.85]:
    box(group+' drain pipe',front-side*.30,4.3,z+zz,.10,.10,8.5,'SG bronze')
    for yy in [1,3.1,5.2,7.3]:box(group+' pipe collars',front-side*.30,yy,z+zz,.15,.15,.06,'SG bronze')
   # Sloping textile awnings with a projecting scalloped valance.
   for (key) in list(g.GEOS):
    if key[0] in ['SG Shophouses '+str((i+(12 if side==1 else 0))//3)+' canvas canopy']:g.GEOS.pop(key,None)
   mat='SG fabric indigo' if i%3 else 'SG fabric cream';near=front-side*.3;edge=front-side*3.0
   g.add_geo(group+' sloped awning',[(near,-(z-4.65),3.08),(near,-(z+4.65),3.08),(edge,-(z+4.65),2.65),(edge,-(z-4.65),2.65)],[(0,1,2,3)],mat)
   for j in range(24):
    zz=z-4.5+j*.39;box(group+' fabric valance',edge,2.56,zz,.035,.40,.22,mat)
   for zz in [-4.55,4.55]:rod(group+' awning braces',[near,2.4,z+zz],[edge,2.64,z+zz],.026,'SG bronze')
   # Slim hanging shop plaques; their readable text is added by the locale layer.
   box(group+' plaque frame',side*7.2,2.3,z+4.1,1.2,.08,.55,'SG wood')
   meta.setdefault('shopSigns',[]).append({'position':[side*7.2,2.3,z+4.04],'kind':['food','textiles','crafts'][i%3]})
   if side==1 and i%2==0:
    for zz in [-2.2,2.2]:
     box(group+' sidewalk table',7.6,.74,z+zz,1.0,1.0,.06,'SG warm limestone');cyl(group+' table stand',7.6,.36,z+zz,.05,.70,'SG bronze')
     for dz in [-.8,.8]:
      box(group+' cafe chair seat',7.6,.40,z+zz+dz,.43,.43,.055,'SG wood');box(group+' cafe chair back',8.0,.73,z+zz+dz,.06,.43,.55,'SG wood')
      for dx in [-.16,.16]:rod(group+' cafe chair legs',[7.6+dx,.05,z+zz+dz-.17],[7.6+dx,.38,z+zz+dz-.17],.025,'SG bronze')
   cyl(group+' ceramic planter',side*6.65,.28,z+4.4,.35,.56,'SG terracotta',24,.28)
 # Food stall: modest tile-lined working space, with actual stations and warm lamps.
 for z in range(-12,24):
  for y in range(5):
   box('SG stall dado tiles',-12.80,.20+y*.29,z+.45,.035,.97,.26,'SG white trim' if (z+y)%3 else 'SG jade plaster')
 for z in [6,15,20]:
  cyl('SG stall pendant cable',-10.8,2.92,z,.012,.56,'SG bronze',8);cyl('SG stall pendant shade',-10.8,2.59,z,.24,.17,'SG bronze',24,.08);cyl('SG stall pendant glow',-10.8,2.50,z,.19,.028,'SG warm lamp',24)
 box('SG stall display tray',-11.1,1.10,9.2,.9,1.2,.06,'SG nickel')
 for z in [11.8,12.2,12.6]:
  cyl('SG stall ingredient jar',-11.5,1.22,z,.12,.28,'SG porcelain',24);cyl('SG stall jar lid',-11.5,1.37,z,.13,.025,'SG wood',24)
 box('SG food preparation bench',-12.25,.82,16,.9,3,.09,'SG nickel');box('SG food preparation cabinet',-12.35,.41,16,.7,3,.74,'SG wood')
 for z in [15.4,16,16.6]:box('SG cupboard handle',-11.94,.55,z,.06,.21,.025,'SG nickel')
 # Separate tray supports the cup and pastry; its rim remains outside reach paths.
 box('SG diner tray',-9.46,.855,1,.80,.92,.022,'SG serving tray')
 cyl('SG pastry plate',-9.22,.884,.73,.14,.016,'SG porcelain',32)
 box('SG napkin holder',-9.78,.9,1.32,.12,.14,.12,'SG wood');box('SG napkins',-9.78,.98,1.32,.10,.12,.06,'SG white trim')
 box('SG return basket',-9.51,.92,1.6,.7,.22,.14,'SG wood')
 # Mosque: layered portico, scalloped parapet, lantern drums and an onion profile.
 for key in list(g.GEOS):
  if key[0].startswith('SG Sultan'):g.GEOS.pop(key)
 box('SG Sultan main volume',0,8.2,-90,29,24,16.4,'SG white plaster')
 box('SG Sultan front portico',0,6.4,-75.5,15,7,12.8,'SG white trim')
 for x in [-5,0,5]:
  box('SG Sultan portico dark opening',x,3.4,-71.94,3.0,.09,5.7,'SG ink');arch(g,'SG Sultan portico arches',x,0,-71.85,3.1,5.9,-.2,'SG warm limestone')
 for y in [1,7.4,9.5,12.6,16.1]:box('SG Sultan layered cornices',0,y,-77.6,29.5,.55,.24,'SG warm limestone')
 for x in range(-14,15,2):
  cyl('SG Sultan parapet finials',x,16.5,-77.6,.16,.65,'SG white trim',12,.03)
 for x in [-12,-9,9,12]:
  box('SG Sultan upper window recess',x,11.2,-77.87,1.4,.13,2.6,'SG ink');arch(g,'SG Sultan upper window arch',x,0,-77.68,1.55,12.5,-.16,'SG warm limestone')
 lathe(g,'SG Sultan dome drum',0,16.4,-89,[(0,5.7),(1.8,5.7),(2.1,6),(2.4,6)],'SG white trim')
 lathe(g,'SG Sultan gold onion dome',0,18.8,-89,[(0,5.8),(1.3,6.6),(3.2,6.7),(5.1,5.5),(6.8,3.2),(8.4,.32),(8.6,.04)],'SG gold')
 cyl('SG Sultan finial mast',0,29.1,-89,.08,3.6,'SG gold',12)
 for x in [-13,13]:
  cyl('SG Sultan minaret plinth',x,3,-84,1.5,6,'SG white trim',8);cyl('SG Sultan minaret shaft',x,13.2,-84,.95,20,'SG white plaster',12)
  for y,r in [(11.7,1.5),(20.5,1.65),(24.5,1.45)]:cyl('SG Sultan balcony ring',x,y,-84,r,.28,'SG white trim',24)
  for a in range(8):
   angle=a*math.tau/8;rod('SG Sultan lantern columns',[x+math.cos(angle)*1.1,20.6,-84+math.sin(angle)*1.1],[x+math.cos(angle)*1.1,24.3,-84+math.sin(angle)*1.1],.075,'SG white trim')
  lathe(g,'SG Sultan minaret cap',x,24.6,-84,[(0,1.45),(.5,1.5),(1.1,1.1),(1.7,.1)],'SG gold',32)

def marina_details(g,box,rod,cyl,ell):
 # Replace massing with split/sloping towers, repeated balcony reveals and a
 # rounded cantilevered SkyPark. This is a compressed skyline, not a survey.
 for key in list(g.GEOS):
  if key[0].startswith('SG Marina Sands') or key[0].startswith('SG rooftop'):g.GEOS.pop(key)
 for tower,cx in enumerate([140,182,224]):
  for wing in [-1,1]:
   z=-300+wing*18
   verts=[]
   for h,lean,w in [(0,wing*8,16),(72,wing*3,15),(176,0,13)]:
    verts.extend([(cx+lean-w/2,-(z-20),h),(cx+lean+w/2,-(z-20),h),(cx+lean+w/2,-(z+20),h),(cx+lean-w/2,-(z+20),h)])
   faces=[(a+i,a+(i+1)%4,a+4+(i+1)%4,a+4+i) for a in [0,4] for i in range(4)]+[(8,9,10,11)]
   g.add_geo('SG Marina Sands leaning towers',verts,faces,'SG glazing')
  for level in range(3,177,3):
   box('SG Marina Sands balcony shadows',cx,level,-260.0,31,.8,.32,'SG ink')
   box('SG Marina Sands balcony rims',cx,level+.36,-259.8,31,.4,.18,'SG white trim')
  for dx in [-13,-8,-3,3,8,13]:box('SG Marina Sands vertical ribs',cx+dx,88,-259.5,.42,.35,176,'SG white trim')
 # Elliptical prow and horizontal underbelly.
 ell('SG Marina Sands skypark hull',182,181,-300,(85,5,33),'SG warm limestone')
 box('SG Marina Sands roof deck',182,185,-300,135,54,1.2,'SG wood')
 for z in [-326,-275]:rod('SG Marina Sands roof balustrade',[114,188,z],[251,188,z],.40,'SG glazing')
 for x in range(121,250,9):ell('SG Marina Sands roof trees',x,189,-296,(2.8,3,2.5),'SG leaf deep')
 # Historic Fullerton-style riverfront facade to the west of the authored walk.
 box('SG Fullerton podium',-126,7,50,75,48,14,'SG warm limestone')
 box('SG Fullerton main facade',-126,19,50,71,46,24,'SG white plaster')
 box('SG Fullerton upper cornice',-126,32,50,76,50,1.6,'SG white trim')
 for x in range(-157,-91,6):
  for y in [7,13,19,25]:
   box('SG Fullerton window shadow',x,y,25.85,3,.25,3.4,'SG glazing');box('SG Fullerton stone lintel',x,y+1.85,25.55,3.5,.65,.24,'SG white trim')
  cyl('SG Fullerton facade columns',x,19,25.3,.55,21,'SG white trim',20)
  box('SG Fullerton column capital',x,29.6,25.3,1.5,1.5,.6,'SG white trim')
 for y in [2,10,30,33.2]:box('SG Fullerton facade bands',-126,y,25.0,76,1.4,.60,'SG white trim')
 # Promenade fittings, tactile edge, warm stone seats and small drain inlets.
 for x in range(-48,49,8):
  box('SG waterfront tactile strip',x,.088,2.6,7.8,.30,.018,'SG warm limestone')
  for k in range(15):box('SG tactile ridges',x-3.5+k*.48,.104,2.6,.07,.32,.026,'SG white trim')
  box('SG marina drain inlet',x,.09,27,.5,.22,.02,'SG bronze')
 for x in [-40,-12,35]:
  cyl('SG promenade bollard',x,.42,3.7,.09,.84,'SG nickel',20);cyl('SG bollard dark cap',x,.81,3.7,.094,.065,'SG bronze',20)
 for x in [-40,-20,0,20,40]:
  cyl('SG promenade light pole',x,2.8,29,.045,5.6,'SG bronze',12);rod('SG promenade light arm',[x,5.5,29],[x+1.6,5.6,29],.05,'SG bronze');box('SG promenade luminaire',x+1.5,5.56,29,.65,.25,.10,'SG white trim')
