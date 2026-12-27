"""P2 representative areas, then P3 authored corridors informed by OSM.
Blender: --background --python tools/blender/build_new_map_blockouts.py -- kinigi tiksi_town
All gameplay facilities and route clearances are authored; source footprints remain in data/processed/geo.
"""
import bpy, bmesh, json, math, random, sys, hashlib
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
random.seed(20261025)
sys.path.insert(0,str(ROOT/'tools/blender'))
from new_map_surfaces import apply_surface,world_uv

def material(name,color,roughness=.8,metallic=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=roughness;p.inputs['Metallic'].default_value=metallic
 kind='snow' if ('ground' in name or 'roof' in name) and name.startswith('RU') and color[0]>.5 else 'grass' if 'ground' in name or 'ridge' in name or 'leaves' in name else 'soil' if 'soil' in name or 'path' in name else 'plaster' if 'facade' in name else 'metal' if 'roof' in name else 'stone' if 'stone' in name or 'rock' in name else 'wood' if 'timber' in name else None
 if kind:apply_surface(m,kind,color,3 if kind in ['grass','snow','soil'] else 2)
 return m

def mesh(name,points,faces,mat):
 d=bpy.data.meshes.new(name);d.from_pydata([(x,-z,y) for x,y,z in points],[],faces);d.update()
 o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.data.materials.append(mat);return o

def box(name,x,y,z,w,h,d,mat):
 points=[(x+a*w/2,y+b*h,z+c*d/2) for a,b,c in [(-1,0,-1),(1,0,-1),(1,0,1),(-1,0,1),(-1,1,-1),(1,1,-1),(1,1,1),(-1,1,1)]]
 return mesh(name,points,[tuple(reversed(face)) for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]],mat)

def rod(name,a,b,r,mat,sides=10):
 # Direct geometry avoids rebuilding Blender's dependency graph for every branch/pipe.
 av=Vector(a);bv=Vector(b);axis=(bv-av).normalized();guide=Vector((0,1,0)) if abs(axis.y)<.9 else Vector((1,0,0));u=axis.cross(guide).normalized();v=axis.cross(u).normalized()
 points=[tuple(center+(u*math.cos(i*math.tau/sides)+v*math.sin(i*math.tau/sides))*r) for center in [av,bv] for i in range(sides)]
 faces=[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]+[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
 return mesh(name,points,faces,mat)

def height(zone,x,z):
 if zone=='kinigi':return max(0,(90-z)*.05)+.3*math.sin(x/25)
 if zone=='kigali':return max(0,(80-z)*.06)+.25*math.sin(x/30)
 return 0

def ground(zone,mat):
 n=25;step=10;start=-120;vertices=[];faces=[];heights=[]
 for j in range(n):
  for i in range(n):
   x=start+i*step;z=start+j*step;y=height(zone,x,z);vertices.append((x,y,z));heights.append(y)
 for j in range(n-1):
  for i in range(n-1):
   a=j*n+i;b=a+1;c=a+n;d=c+1;faces.extend([(a,d,b),(a,c,d)])
 mesh(('RU Tiksi Summer Tundra Hero ground' if zone=='tiksi_tundra' else 'Authored ground '+zone),vertices,faces,mat)
 return {'originX':start,'originZ':start,'cellSize':step,'columns':n,'rows':n,'heights':heights}

def terrain_strip(name,a,b,zone,width,mat):
 ax,az=a;bx,bz=b;length=math.hypot(bx-ax,bz-az)
 if length<.05:return
 dx=(bz-az)/length*width/2;dz=-(bx-ax)/length*width/2
 n=max(2,int(length/2));v=[];f=[]
 for i in range(n+1):
  t=i/n;x=ax+(bx-ax)*t;z=az+(bz-az)*t
  for sign in [-1,1]:v.append((x+dx*sign,height(zone,x+dx*sign,z+dz*sign)+.025,z+dz*sign))
 for i in range(n):a=i*2;f.append((a,a+2,a+3,a+1))
 mesh(name,v,f,mat)

def distance_segment(p,a,b):
 dx=b[0]-a[0];dz=b[1]-a[1];t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz or 1)))
 return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)

def building(prefix,x,z,w,d,h,zone,palette,index,colliders):
 y=height(zone,x,z);wall=palette['walls'][index%len(palette['walls'])]
 box(prefix+' plaster',x,y,z,w,h,d,wall);box(prefix+' roof',x,y+h,z,w+.5,.22,d+.5,palette['roof'])
 box(prefix+' plinth',x,y,z,w+.15,.3,d+.15,palette['stone'])
 if zone in ['musanze','kinigi']:
  mesh(prefix+' pitched metal roof',[(x-w/2-.3,y+h+.2,z-d/2-.3),(x+w/2+.3,y+h+.2,z-d/2-.3),(x-w/2-.3,y+h+1.0,z),(x+w/2+.3,y+h+1.0,z),(x-w/2-.3,y+h+.2,z+d/2+.3),(x+w/2+.3,y+h+.2,z+d/2+.3)],[(0,2,3,1),(2,4,5,3)],palette['roof'])
 # Separate roof profiles and reveal depths instead of a uniform box facade.
 if zone=='kigali' and index%3==0:
  for side in [-1,1]:box(prefix+' parapet',x,y+h+.22,z+side*d/2,w,.48,.18,palette['trim'])
 if zone.startswith('tiksi'):
  box(prefix+' roof snow lip',x,y+h+.23,z,w+.65,.12,d+.65,palette['roof'])
 for sign in [-1,1]:
  zz=z+sign*(d/2+.035)
  for floor in range(max(1,round(h/3))):
   for j in range(max(2,int(w/2.7))):
    xx=x-w/2+1.1+j*(w-2.2)/max(1,int(w/2.7)-1);yy=y+floor*3+1.2
    box(prefix+' window trim',xx,yy-.09,zz,1.25,1.4,.10,palette['trim'])
    box(prefix+' glazing',xx,yy,zz+sign*.06,1.05,1.2,.04,palette['glass'])
    box(prefix+' mullion',xx,yy,zz+sign*.10,.045,1.2,.045,palette['trim'])
    box(prefix+' sill',xx,yy-.12,zz+sign*.12,1.35,.08,.3,palette['trim'])
    if (index+j+floor)%3!=0:
     # Recessed curtains/shade, shared materials, no extra point lights.
     box(prefix+' curtain',xx+(.23 if j%2 else -.23),yy+.07,zz+sign*.085,.30,1.04,.018,palette['walls'][(index+1)%len(palette['walls'])])
    if zone in ['musanze','kinigi'] and floor==0 and j%2==0:
     for side in [-1,1]:box(prefix+' timber shutter',xx+side*.79,yy-.04,zz+sign*.10,.30,1.3,.055,palette['wood'])
    if zone=='kigali' and floor==0 and index%2==0:
     box(prefix+' window sun hood',xx,yy+1.4,zz+sign*.22,1.50,.08,.58,palette['roof'])
 # Side elevations need the same window depth as the street-facing elevations.
 for side in [-1,1]:
  for floor in range(max(1,round(h/3))):
   for j in range(max(1,int(d/3.6))):
    zz=z-d/2+1.7+j*3.3;yy=y+floor*3+1.2;xx=x+side*(w/2+.035)
    box(prefix+' side window trim',xx,yy-.09,zz,.10,1.4,1.25,palette['trim'])
    box(prefix+' side glazing',xx+side*.06,yy,zz,.04,1.2,1.05,palette['glass'])
    box(prefix+' side mullion',xx+side*.10,yy,zz,.045,1.2,.045,palette['trim'])
    box(prefix+' side sill',xx+side*.12,yy-.12,zz,.3,.08,1.35,palette['trim'])
 box(prefix+' entrance',x,y+.1,z+d/2+.1,1.3,2.1,.14,palette['wood'])
 box(prefix+' entrance canopy',x,y+2.35,z+d/2+.7,2.2,.12,1.4,palette['roof'])
 box(prefix+' entrance glass inset',x,y+.9,z+d/2+.18,.72,.92,.022,palette['glass'])
 box(prefix+' door handle',x+.45,y+1.0,z+d/2+.21,.035,.22,.04,palette['trim'])
 for side in [-1,1]:box(prefix+' door jamb',x+side*.72,y+.1,z+d/2+.19,.10,2.14,.13,palette['trim'])
 if zone.startswith('tiksi'):
  for side in [-1,1]:rod(prefix+' canopy bracket',(x+side*.9,y+1.9,z+d/2+.18),(x+side*.9,y+2.35,z+d/2+1.25),.035,palette['stone'])
 for side in [-1,1]:
  rod(prefix+' rainwater pipe',(x+side*(w/2-.28),y+.2,z+d/2+.20),(x+side*(w/2-.28),y+h,z+d/2+.20),.055,palette['stone'])
 for floor in range(1,max(1,round(h/3))):box(prefix+' floor band',x,y+floor*3,z,w+.06,.07,d+.06,palette['trim'])
 if zone.startswith('tiksi'):
  for level in range(3):box(prefix+' front step',x,y+level*.10,z+d/2+.40-level*.10,2.0,.10,.55,palette['stone'])
 colliders.append({'x':x,'z':z,'width':w+.2,'depth':d+.2})

def tree(prefix,x,z,size,zone,palette):
 y=height(zone,x,z);rod(prefix+' trunk',(x,y,z),(x,y+size*.72,z),size*.055,palette['wood'])
 for i in range(7):
  a=i*2.4;spread=.16+(i%3)*.055;cx=x+math.cos(a)*size*spread;cz=z+math.sin(a)*size*spread
  rod(prefix+' branch '+str(i),(x,y+size*.48,z),(cx,y+size*(.62+i*.035),cz),size*.018,palette['wood'],6)
  bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=size*(.21+(i%3)*.025))
  data=bpy.data.meshes.new(prefix+' crown');bm.to_mesh(data);bm.free();o=bpy.data.objects.new(prefix+' crown',data);bpy.context.collection.objects.link(o)
  o.location=(cx,-cz,y+size*(.66+i*.035));o.scale.z=.85+(i%3)*.23;o.data.materials.append(palette['leaf'])
  for f in o.data.polygons:f.use_smooth=True

def ridge(name,x,z,width,peak,mat):
 verts=[];faces=[];nx=48;nz=30;depth=width*.65
 for row in range(nz+1):
  for col in range(nx+1):
   u=col/nx;v=row/nz
   sx=max(0,1-abs(u-.5)*2)**1.2;sz=max(0,1-abs(v-.5)*2)**1.1
   profile=1-.19*math.sin(u*27)**2-.08*math.cos(u*43)**2
   y=peak*sx*sz*profile
   verts.append((x+(u-.5)*width,y,z+(v-.5)*depth))
 for row in range(nz):
  for col in range(nx):
   a=row*(nx+1)+col;b=a+1;c=a+nx+1;d=c+1;faces.extend([(a,d,b),(a,c,d)])
 o=mesh(name,verts,faces,mat)
 for face in o.data.polygons:face.use_smooth=True

def dem_backdrop(country,zone,prefix,mat):
 file=ROOT/'data/processed/geo'/country/(zone+'-dem.json')
 if not file.exists():return False
 data=json.loads(file.read_text());grid=data['grid'];nx=grid['columns'];nz=grid['rows'];scale=data['authoredDisplay']['horizontalScale'];vertical=data['authoredDisplay']['verticalScale'];points=[]
 for j in range(nz):
  for i in range(nx):
   x=(grid['originEastM']+i*grid['cellSizeM'])*scale;z=(grid['originSouthM']+j*grid['cellSizeM'])*scale;raw=grid['elevationsM'][j*nx+i]
   if raw is None:points.append(None);continue
   distance=math.hypot(x,z);blend=max(0,min(1,(distance-115)/65));blend=blend*blend*(3-2*blend)
   y=height(zone,x,z)*(1-blend)+(raw-data['sourceElevationM'])*vertical*blend
   points.append((x,y,z))
 for row in range(0,nz-1,16):
  for col in range(0,nx-1,16):
   vertices=[];faces=[];vertex_indices={}
   for j in range(row,min(row+16,nz-1)):
    for i in range(col,min(col+16,nx-1)):
     corners=[points[j*nx+i],points[j*nx+i+1],points[(j+1)*nx+i],points[(j+1)*nx+i+1]]
     if any(p is None for p in corners) or all(math.hypot(p[0],p[2])<115 for p in corners):continue
     for key,point in zip(((i,j),(i+1,j),(i,j+1),(i+1,j+1)),corners):
      if key not in vertex_indices:
       vertex_indices[key]=len(vertices)
       vertices.append(point)
     a,b,c,d=(vertex_indices[key] for key in ((i,j),(i+1,j),(i,j+1),(i+1,j+1)))
     faces.extend([(a,d,b),(a,c,d)])
   if not vertices:continue
   name=('RW Kigali Hill Panorama' if zone=='kigali' else 'RW Virunga Ridge Hero') if country=='rwanda' and row<nz//2 else prefix+' geographic backdrop'
   ob=mesh(name+' DEM '+str(row)+' '+str(col),vertices,faces,mat)
   for f in ob.data.polygons:f.use_smooth=True
 return True

def snow_edges(path,zone,mat):
 for a,b in zip(path,path[1:]):
  length=math.hypot(b[0]-a[0],b[1]-a[1])
  if length<3:continue
  normal=((b[1]-a[1])/length,-(b[0]-a[0])/length)
  for i in range(int(length/4)+1):
   t=(i+.5)/(int(length/4)+1)
   for sign in [-1,1]:
    x=a[0]+(b[0]-a[0])*t+normal[0]*sign*3.0;z=a[1]+(b[1]-a[1])*t+normal[1]*sign*3.0
    if -25<x<0 and -26<z<1:continue
    n=14;vertices=[(x,.32+random.random()*.25,z)];faces=[]
    for k in range(n):
     angle=k*math.tau/n;radius=1.4+random.random()*.8;vertices.append((x+math.cos(angle)*radius,0,z+math.sin(angle)*radius))
    for k in range(n):faces.append((0,(k+1)%n+1,k+1))
    ob=mesh('RU snowbank',vertices,faces,mat)
    for f in ob.data.polygons:f.use_smooth=True

def shelter(prefix,zone,palette,colliders):
 if zone=='kinigi':
  x,z,w,d=-12,10,12,12;y=height(zone,x,z)
  box(prefix+' roof shelter canopy',x,y+3.2,z,w,.2,d,palette['roof'])
  for dx in [-5.6,5.6]:box(prefix+' shelter side beam',x+dx,y+3.04,z,.20,.16,d,palette['wood'])
  for dz in [-5.6,-2.8,0,2.8,5.6]:box(prefix+' shelter rafter',x,y+3.09,z+dz,w,.11,.12,palette['wood'])
  for dx in [-5.6,5.6]:
   for dz in [-5.6,5.6]:rod(prefix+' shelter post',(x+dx,height(zone,x+dx,z+dz),z+dz),(x+dx,y+3.2,z+dz),.12,palette['wood']);colliders.append({'x':x+dx,'z':z+dz,'width':.3,'depth':.3})
  return
 if zone not in ['musanze','tiksi_town']:return
 winter=zone=='tiksi_town';x0,x1,z0,z1=(-23,-3,-24,-3) if winter else (-24,0,-37,-11);door=-10 if winter else -12;h=3.2 if winter else 3.8
 wall=palette['walls'][0]
 # A 3m doorway and large window openings keep the actual route and window view accessible.
 walls=[((x0+x1)/2,z0,x1-x0,.22),(x0,(z0+z1)/2,.22,z1-z0),(x1,(z0+z1)/2,.22,z1-z0),((x0+door-1.5)/2,z1,door-1.5-x0,.22),((door+1.5+x1)/2,z1,x1-door-1.5,.22)]
 for i,(x,z,w,d) in enumerate(walls):
  if i in [0,2]:
   box(prefix+' window wall base',x,0,z,w,.8,d,wall);box(prefix+' window lintel',x,2.5,z,w,h-2.5,d,wall)
   for t in [-.45,0,.45]:box(prefix+' window pillar',x+(w*t if w>d else 0),.8,z+(d*t if d>w else 0),.18,1.7,.18,palette['trim'])
   for level in [.78,1.55,2.45]:
    box(prefix+' window frame rail',x,level,z,w+.06,.07,d+.09,palette['trim'])
   for t in [-.32,-.16,.16,.32]:
    box(prefix+' window mullion',x+(w*t if w>d else 0),.85,z+(d*t if d>w else 0),.07,1.6,.07,palette['trim'])
  else:box(prefix+' shelter wall',x,0,z,w,h,d,wall)
  colliders.append({'x':x,'z':z,'width':w,'depth':d})
 box(prefix+' shelter roof',(x0+x1)/2,h,(z0+z1)/2,x1-x0+.6,.2,z1-z0+.6,palette['roof'])
 # Outdoor path strips sit 2.5cm above terrain. Keep the room floor above
 # that layer so snowy path surfaces cannot show through the dining room.
 box(prefix+' room floor',(x0+x1)/2,-.03,(z0+z1)/2,x1-x0,.064,z1-z0,palette['wood'])
 for x in [x0+4,(x0+x1)/2,x1-4]:
  box(prefix+' ceiling beam',x,h-.16,(z0+z1)/2,.19,.16,z1-z0,palette['wood'])
 fixture=material(prefix+' interior lamp diffuser',(.9,.84,.67),.35)
 lamp=fixture.node_tree.nodes.get('Principled BSDF')
 lamp.inputs['Emission Color'].default_value=(1,.85,.64,1)
 lamp.inputs['Emission Strength'].default_value=.6
 for z in [z0+5,z1-6]:
  x=(x0+x1)/2
  box(prefix+' light mounting',x,h-.12,z,1.50,.12,.32,palette['trim'])
  box(prefix+' light diffuser',x,h-.15,z,1.35,.035,.23,fixture)
 sx,sz=(-12,-18) if winter else (-8,-30)
 # Chair points towards decreasing Z; tabletop edge is within reach without swallowing the seated player.
 box(prefix+' dining tabletop',sx,.76,sz-.8,1.6,.07,.8,palette['wood'])
 for dx in [-.65,.65]:
  for dz in [-.33,.33]:box(prefix+' dining table leg',sx+dx,0,sz-.8+dz,.07,.76,.07,palette['trim'])
 box(prefix+' seat',sx,.45,sz,.52,.07,.50,palette['wood']);box(prefix+' chair back',sx,.5,sz+.24,.52,.55,.06,palette['wood'])
 for dx in [-.2,.2]:
  for dz in [-.2,.2]:box(prefix+' chair leg',sx+dx,0,sz+dz,.05,.45,.05,palette['trim'])
 cx,cz=(-18,-10) if winter else (-17,-16)
 box(prefix+' service counter',cx,.0,cz-.9,2.6,1.0,.8,palette['wood'])
 if not winter:
  box(prefix+' pickup counter',-17,0,-20.9,2.6,1,.8,palette['wood']);colliders.append({'x':-17,'z':-20.9,'width':2.6,'depth':.8})
 # Furniture collisions exclude the authored sitting anchor and stand-up path.
 colliders.extend([{'x':sx,'z':sz-.8,'width':1.6,'depth':.8},{'x':cx,'z':cz-.9,'width':2.6,'depth':.8}])


def build(zone):
 random.seed(20261025+sum((i+1)*ord(c) for i,c in enumerate(zone)))
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 for datablocks in [bpy.data.meshes,bpy.data.materials]:
  for block in list(datablocks):
   if block.users==0:datablocks.remove(block)
 print('START',zone,flush=True)
 country='russia' if zone.startswith('tiksi') else 'rwanda';prefix='RU' if country=='russia' else 'RW';pid=('ru_' if country=='russia' else 'rw_')+zone;winter=zone in ['tiksi_town','tiksi_station'];summer=zone=='tiksi_tundra'
 out=ROOT/'public/assets'/country;src=ROOT/'assets-src/blender'/country
 groundmat=material(prefix+' ground',(0.68,.74,.78) if winter else (.28,.34,.20) if summer else (.29,.36,.20))
 palette={'walls':[material(prefix+' facade '+str(i),c) for i,c in enumerate([(.68,.63,.50),(.63,.73,.75),(.72,.55,.40),(.72,.73,.67)] if winter else [(.69,.56,.42),(.72,.69,.59),(.53,.62,.57),(.65,.47,.35)])], 'roof':material(prefix+' roof',(.78,.83,.86) if winter else (.32,.35,.34)), 'stone':material(prefix+' stone',(.34,.37,.36)), 'trim':material(prefix+' window trim',(.78,.80,.76)), 'glass':material(prefix+' glass',(.15,.24,.29),.24), 'wood':material(prefix+' timber',(.34,.23,.14)), 'leaf':material(prefix+' leaves',(.19,.30,.14)), 'path':material(prefix+' path',(.48,.53,.55) if winter else (.40,.35,.27))}
 if winter:
  node=palette['glass'].node_tree.nodes.get('Principled BSDF');node.inputs['Emission Color'].default_value=(.60,.34,.12,1);node.inputs['Emission Strength'].default_value=.18
 field=ground(zone,groundmat);colliders=[]
 has_dem=dem_backdrop(country,zone,prefix,material(prefix+' ridge terrain',(.45,.50,.52) if winter else (.24,.32,.19)))
 story=(ROOT/'src/travel'/country/'story.ts').read_text();start=story.index('Steps:TravelStep[] = ')+len('Steps:TravelStep[] = ');steps=json.loads(story[start:].strip().rstrip(';'));anchors=[s['at'] for s in steps if s['place']==pid]
 spawn=[0,0,{'kigali':80,'musanze':104,'kinigi':98,'tiksi_town':88,'tiksi_station':72,'tiksi_tundra':72}[zone]]
 path=[[spawn[0],spawn[2]]]+anchors
 for i,(a,b) in enumerate(zip(path,path[1:])):terrain_strip(prefix+' walking path '+str(i),a,b,zone,4,palette['path'])
 source=json.loads((ROOT/'data/processed/geo'/country/(zone+'.json')).read_text());selected=[]
 if zone in ['kigali','musanze','kinigi','tiksi_town']:
  features=[f for f in source['features'] if f['kind']=='building']
  features.sort(key=lambda f:(0 if zone=='kigali' and f['heightM']>=30 else 1,sum(x*x+z*z for x,z in f['outer'][0])/len(f['outer'][0])))
  for f in features:
   ring=f['outer'][0];cx=sum(p[0] for p in ring)/len(ring)*.28;cz=sum(p[1] for p in ring)/len(ring)*.28
   if abs(cx)>105 or abs(cz)>108 or any(distance_segment((cx,cz),a,b)<14 for a,b in zip(path,path[1:])):continue
   if zone=='kigali':
    aim=json.loads((ROOT/'src/travel/newMaps/photoTargets.generated.json').read_text())['rw_hills']
    if distance_segment((cx,cz),(16,8),(aim[0],aim[2]))<13:continue
   if -36<cx<12 and -50<cz<27:continue
   if any(math.hypot(cx-p[0],cz-p[1])<20 for p in selected):continue
   w=min(18,max(7,(max(x for x,z in ring)-min(x for x,z in ring))*.28));d=min(15,max(7,(max(z for x,z in ring)-min(z for x,z in ring))*.28));h=min(44 if zone=='kigali' else 13,max(4,float(f.get('heightM',8))*.65))
   building(prefix+' context '+f['id'],cx,cz,w,d,h,zone,palette,len(selected),colliders);selected.append((cx,cz,f['id']))
   if len(selected)>=26:break
 shelter(prefix,zone,palette,colliders)
 if winter:snow_edges(path,zone,groundmat)
 if country=='rwanda':
  for i in range(22):
   x=random.choice([-1,1])*random.uniform(32,105);z=random.uniform(-104,104)
   if any(math.hypot(x-p[0],z-p[1])<12 for p in selected):continue
   tree(prefix+' tree '+str(i),x,z,random.uniform(4,7),zone,palette)
  for i in range(0 if has_dem else 3 if zone=='kigali' else 1):ridge(('RW Kigali Hill Panorama' if zone=='kigali' else 'RW Virunga Ridge Hero')+' '+str(i),(i-1)*180 if zone=='kigali' else 0,-350-i*80,520 if zone=='kigali' else 700,65 if zone=='kigali' else 145,material(prefix+' ridge '+str(i),(.25+i*.025,.35+i*.02,.30+i*.025)))
  if zone!='kigali':
   soil=material(prefix+' agricultural soil',(.26,.17,.10))
   def field_clear(x,z):
    # Exclude the whole authored room, not only wall/furniture collision rectangles.
    room=(-24,-37,0,-11) if zone=='musanze' else (-18,4,-6,16)
    if room[0]-2<=x<=room[2]+2 and room[1]-2<=z<=room[3]+2:return False
    return not any(abs(x-c['x'])<c['width']/2+2 and abs(z-c['z'])<c['depth']/2+2 for c in colliders) and not any(distance_segment((x,z),a,b)<5 for a,b in zip(path,path[1:]))
   for fieldx in [-70,-30,30,70]:
    for k in range(8):
     xx=fieldx-12+k*3
     for zz in range(-80,70,5):
      if all(field_clear(xx,zz+offset) for offset in [0,2.5,5]):terrain_strip(prefix+' field furrow',(xx,zz),(xx,zz+5),zone,.8,soil)
    for k in range(180):
     if k%17==0:continue
     x=fieldx-12+(k%8)*3;z=-78+(k//8)*7;y=height(zone,x,z)
     if not field_clear(x,z):continue
     for j in range(5):
      angle=j*math.tau/5+(k%3)*.3;vertices=[];faces=[]
      for segment in range(4):
       t=.05+segment*.30;width=math.sin(t*math.pi)*(.14 if fieldx<0 else .09);length=(.48 if fieldx<0 else .35)*t;yy=y+(.10 if fieldx<0 else .28)+math.sin(t*math.pi*.85)*(.26 if fieldx<0 else .38)
       for side in [-1,1]:vertices.append((x+math.cos(angle)*length-math.sin(angle)*width*side,yy,z+math.sin(angle)*length+math.cos(angle)*width*side))
      for segment in range(3):a=segment*2;faces.append((a,a+1,a+3,a+2))
      leaf=mesh(prefix+(' potato crop leaf' if fieldx<0 else ' bean crop leaf'),vertices,faces,palette['leaf'])
      for face in leaf.data.polygons:face.use_smooth=True
 else:
  coast=material(prefix+' coast',(.47,.59,.65) if winter else (.20,.36,.40),.3)
  box('RU Tiksi Winter Coast Hero' if winter else 'RU Tiksi Summer Tundra Hero',190,-.4,-30,150,.2,420,coast)
  for i in range(0 if has_dem else 4):ridge(prefix+' low coastal ridge '+str(i),-210-i*25,-150+i*35,260,28+i*6,material(prefix+' coastal rock '+str(i),(.31+i*.025,.38+i*.025,.41+i*.025)))
  if zone!='tiksi_town':
   # Historical station/CAF references: an elevated modular building, roof rail and slender mast.
   hero='RU Tiksi Winter Coast Hero facility' if winter else 'RU station facility'
   x,z=48,-48;y=1.3;w,d,h=14,9,3.1
   box(hero+' wall',x,y,z,w,h,d,palette['walls'][1]);box(hero+' roof',x,y+h,z,w+.25,.17,d+.25,palette['roof'])
   for dx in [-6.4,-3.2,0,3.2,6.4]:
    for dz in [-3.8,3.8]:rod(hero+' foundation post',(x+dx,0,z+dz),(x+dx,1.3,z+dz),.10,palette['stone'])
   for dx in [-6.4,-3.2,0,3.2]:
    for dz in [-3.8,3.8]:rod(hero+' foundation brace',(x+dx,0,z+dz),(x+dx+3.2,1.3,z+dz),.065,palette['wood'])
   trim=material('RU station red trim',(.58,.09,.07))
   for dx in [-6.85,0,6.85]:box(hero+' red frame',x+dx,y,z+d/2+.03,.18,h,.08,trim)
   for dx in [-5,-2.6,2.6,5]:
    box(hero+' window frame',x+dx,y+.9,z+d/2+.06,1.15,1.65,.12,palette['trim']);box(hero+' window',x+dx,y+1,z+d/2+.13,.95,1.45,.035,palette['glass'])
   for dz in [-4.4,4.4]:
    rod(hero+' roof rail',(x-6.8,y+h+.8,z+dz),(x+6.8,y+h+.8,z+dz),.025,palette['stone'])
    for dx in [-6.8,-3.4,0,3.4,6.8]:rod(hero+' rail post',(x+dx,y+h,z+dz),(x+dx,y+h+.8,z+dz),.025,palette['stone'])
   colliders.append({'x':x,'z':z,'width':w+.2,'depth':d+.2})
   for xx in [39.5,40.5]:rod(hero+' observation tower leg',(xx,0,-48),(xx,20,-48),.06,palette['stone'])
   for height_m in range(20):rod(hero+' tower cross brace',(39.5,height_m,-48),(40.5,height_m+1,-48),.025,palette['stone'])
   rod(hero+' sensor arm',(40,18,-48),(42.2,18,-48),.035,palette['stone'])
   for j in range(3):box(hero+' instrument screen',35+j*4,1,-57,1.0,.7,.7,palette['trim'])
   if summer:
    for i in range(0):
     x=random.uniform(-105,100);z=random.uniform(-105,105)
     if any(distance_segment((x,z),a,b)<3 for a,b in zip(path,path[1:])):continue
     for a in [0,2.1,4.2]:mesh('RU Tiksi Summer Tundra Hero grass',[(x,0,z),(x+math.cos(a)*.4,.4,z+math.sin(a)*.4),(x+.08,0,z+.05)],[(0,1,2)],palette['leaf'])
 bpy.context.view_layer.update()
 print('UV',zone,len(bpy.context.scene.objects),flush=True)
 for ob in list(bpy.context.scene.objects):world_uv(ob)
 # Merge opaque static parts per material and spatial cell; retain photograph hero tags.
 groups={}
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH' or not o.data.materials:continue
  hero=next((tag for tag in ['RW Kigali Hill Panorama','RW Virunga Ridge Hero','RU Tiksi Winter Coast Hero','RU Tiksi Summer Tundra Hero'] if o.name.startswith(tag)),None)
  center=sum((o.matrix_world@v.co for v in o.data.vertices),Vector())/max(1,len(o.data.vertices))
  key=(hero or 'Scenery',o.data.materials[0].name,math.floor(center.x/45),math.floor(center.y/45))
  groups.setdefault(key,[]).append(o)
 for key,objects in groups.items():
  # Merge through mesh data, retaining authored UVs, without context-sensitive operators.
  vertices=[];faces=[];uvs=[];smooth=[];mat=objects[0].data.materials[0]
  for ob in objects:
   offset=len(vertices);vertices.extend(tuple(ob.matrix_world@v.co) for v in ob.data.vertices)
   uv=ob.data.uv_layers.active
   for poly in ob.data.polygons:
    faces.append(tuple(offset+i for i in poly.vertices));smooth.append(poly.use_smooth)
    uvs.extend(tuple(uv.data[i].uv) if uv else (0,0) for i in poly.loop_indices)
  data=bpy.data.meshes.new(' '.join(map(str,key)));data.from_pydata(vertices,[],faces);data.update();data.materials.append(mat)
  layer=data.uv_layers.new(name='UVMap')
  for i,co in enumerate(uvs):layer.data[i].uv=co
  for poly,value in zip(data.polygons,smooth):poly.use_smooth=value
  joined=bpy.data.objects.new(data.name,data);bpy.context.collection.objects.link(joined)
  for ob in objects:
   old=ob.data;bpy.data.objects.remove(ob,do_unlink=True)
   if old.users==0:bpy.data.meshes.remove(old)
 for ob in list(bpy.context.scene.objects):
  if ob.type!='MESH':continue
  bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
 # glTF exports the Blender (X,-Z,Y) geometry to the shared web X/Y/Z convention.
 revision='scenery-v3'
 basename=f'{zone}-{revision}'
 bpy.ops.wm.save_as_mainfile(filepath=str(src/(basename+'.blend')))
 bpy.ops.export_scene.gltf(filepath=str(out/(basename+'.glb')),export_format='GLB',export_yup=True,export_tangents=True,export_animations=False,export_lights=False,export_cameras=False)
 roofs=[]
 if zone=='kinigi':roofs=[{'minX':-18,'maxX':-6,'minZ':4,'maxZ':16,'height':height(zone,-12,10)+3.4}]
 if zone=='musanze':roofs=[{'minX':-24,'maxX':0,'minZ':-37,'maxZ':-11,'height':4}]
 if zone=='tiksi_town':roofs=[{'minX':-23,'maxX':-3,'minZ':-24,'maxZ':-3,'height':3.5}]
 meta={'id':pid,'revision':'blockout-v1','glb':f'/assets/{country}/{zone}-blockout-v1.glb','spawn':spawn,'lookAt':[0,2,spawn[2]-30],'floorY':0,'heightField':field,'walkBounds':{'minX':-110,'maxX':110,'minZ':-110,'maxZ':112},'colliders':colliders,'collisionPolygons':[],'views':[{'id':'start','position':[0,1.45,spawn[2]],'target':[0,2,spawn[2]-30]}],'weather':{'roofs':roofs,'puddles':[],'runoff':[]},'signs':[],'lights':([{'position':[-12,2.8,-12],'color':[1,.78,.51],'intensity':3,'range':14}] if zone=='tiksi_town' else [{'position':[-12,3.1,-25],'color':[1,.9,.75],'intensity':2,'range':16}] if zone=='musanze' else []),'source':{'attribution':'OpenStreetMap contributors, ODbL 1.0','geography':'data/processed/geo/'+country+'/'+zone+'.json','authored':True,'horizontalContextScale':.28,'selectedContextBuildings':selected,'note':'Approximate context blocks derived from footprint centroids, with authored route clearances and visitor rooms. Not a surveyed reconstruction.'}}
 meta.update(revision=revision,glb=f'/assets/{country}/{basename}.glb')
 if zone=='kinigi':
  meta['weather']['runoff']=[[-16.6,3.92],[-7.4,3.92],[-16.6,16.08],[-7.4,16.08]]
  meta['weather']['puddles']=[[-16.6,3.42,.38],[-7.4,3.39,.4],[-16.6,16.52,.47],[-7.4,16.52,.39]]
 (out/(zone+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
 (src/(basename+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
 print('BUILT',pid,len(selected),'buildings',len(bpy.data.objects),'objects',flush=True)

if __name__=='__main__':
 args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['kinigi','tiksi_town']
 for zone in args:build(zone)
