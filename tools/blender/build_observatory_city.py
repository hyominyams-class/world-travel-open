"""Geographic 3D north Seoul view: actual OSM footprints + sampled public DEM.
Facade styling, inferred heights and vegetation are authored, never survey claims.
"""
import bpy,json,math,random,sys,importlib.util,os
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life';R=random.Random(919)
spec=importlib.util.spec_from_file_location('p',Path(__file__).with_name('build_life_places.py'));p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p);p.init()
if os.environ.get('SEOUL_OBSERVATORY_CANDIDATE_DIR'):
 p.OUT=Path(os.environ['SEOUL_OBSERVATORY_CANDIDATE_DIR']);p.SRC=p.OUT;p.OUT.mkdir(parents=True,exist_ok=True)
raw=ROOT/'data/raw/geo/observatory';dem=json.loads((raw/'terrain.json').read_text())
def elev(x,y):
 fx=(x-dem['minX'])/dem['step'];fy=(-y-dem['minZ'])/dem['step'];ix=int(fx);iy=int(fy)
 if ix<0 or iy<0 or ix>=dem['columns']-1 or iy>=dem['rows']-1:return 0
 tx=fx-ix;ty=fy-iy;cols=dem['columns'];hs=dem['heights'];i=iy*cols+ix
 return (hs[i]*(1-tx)+hs[i+1]*tx)*(1-ty)+(hs[i+cols]*(1-tx)+hs[i+cols+1]*tx)*ty
def xy(lon,lat):return ((lon-126.98822)*111320*math.cos(math.radians(37.5512)),(lat-37.5512)*111320)
groups={}
def geo(mat,vs,fs):
 v,f=groups.setdefault(mat,([],[]));offset=len(v);v.extend(vs);f.extend(tuple(i+offset for i in face) for face in fs)
for i in range(12):
 c=[(.45,.47,.46),(.49,.50,.46),(.34,.40,.42),(.60,.58,.51),(.56,.55,.50),(.39,.43,.43)][i%6]
 p.material('City'+str(i),tuple(v+(.035 if i>=6 else 0) for v in c),.70,.12 if i%3==2 else 0)
p.material('CityGlass',(.10,.17,.20),.27,.4);p.material('Roof',(.37,.40,.36),.84)
p.material('Road',(.22,.25,.25),.83)
p.material('Windows',(1,.73,.35),.45);bs=p.M['Windows'].node_tree.nodes.get('Principled BSDF');bs.inputs['Emission Color'].default_value=(1,.70,.27,1);bs.inputs['Emission Strength'].default_value=1
for name,color in [('WindowGlowWarm',(1,.72,.43)),('WindowGlowSoft',(.86,.83,.74)),('WindowGlowHighlight',(1,.91,.69)),('WindowGlowCrown',(1,.80,.56))]:
 p.material(name,(.006,.008,.012),.9)
 bs=p.M[name].node_tree.nodes.get('Principled BSDF');bs.inputs['Emission Color'].default_value=(*color,1);bs.inputs['Emission Strength'].default_value=1
for i in range(8):p.material('Forest'+str(i),(.08+i*.006,.15+i*.009,.09+i*.003),.95)
for i in range(5):p.material('Terrain'+str(i),(.17+i*.012,.22+i*.012,.16+i*.008),.97)
verts=[];cols=dem['columns'];rows=dem['rows']
for j in range(rows):
 for i in range(cols):verts.append((dem['minX']+i*80,-dem['minZ']-j*80,dem['heights'][j*cols+i]-400))
# Share vertices per elevation color batch, smooth normals keep DEM facets from looking like origami.
for j in range(rows-1):
 for i in range(cols-1):
  a=j*cols+i;ids=[a,a+1,a+cols+1,a+cols];points=[verts[k] for k in ids];h=sum(v[2]+400 for v in points)/4
  # Low city terrain quiet grey, mountains greener; all heights remain from the raster.
  mat='Terrain'+str(min(4,int(max(0,h)/90)))
  geo(mat,points,[(3,2,1,0)])
count=0;inferred=0;nightWindows=0;nearWindows=0
def prism(mat,ring,z,h):
 n=len(ring);vs=[(x,y,z) for x,y in ring]+[(x,y,z+h) for x,y in ring]
 fs=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 # Triangulate concave footprint roofs; courtyards are a known simplified LOD limitation.
 tris=tessellate_polygon([[Vector((x,y,z+h)) for x,y in ring]])
 lookup={(round(x,6),round(y,6)):i+n for i,(x,y) in enumerate(ring)}
 fs += [tuple(v+n if isinstance(v,int) else lookup[(round(v.x,6),round(v.y,6))] for v in tri) for tri in tris]
 geo(mat,vs,fs)
for e in json.loads((raw/'north-seoul.overpass.json').read_text())['elements']:
 points=e.get('geometry',[]);tags=e.get('tags',{})
 if len(points)<2:continue
 ring=[xy(v['lon'],v['lat']) for v in points]
 if 'building' not in tags:
  if not tags.get('highway'):continue
  width={'trunk':20,'primary':15,'secondary':10,'tertiary':7}.get(tags['highway'],6)
  for (x,y),(xx,yy) in zip(ring,ring[1:]):
   dx=xx-x;dy=yy-y;l=math.hypot(dx,dy)
   if l<.1:continue
   nx=-dy/l*width/2;ny=dx/l*width/2
   vs=[(a,b,elev(a,b)-399.8) for a,b in [(x+nx,y+ny),(x-nx,y-ny),(xx-nx,yy-ny),(xx+nx,yy+ny)]];geo('Road',vs,[(0,1,2,3)])
  continue
 if ring[0]==ring[-1]:ring.pop()
 if len(ring)<3:continue
 area=sum(ring[i][0]*ring[(i+1)%len(ring)][1]-ring[(i+1)%len(ring)][0]*ring[i][1] for i in range(len(ring)))/2
 if area<0:ring.reverse()
 if abs(area)<8:continue
 cx=sum(v[0] for v in ring)/len(ring);cy=sum(v[1] for v in ring)/len(ring);z=elev(cx,cy)-400
 distance=math.hypot(cx,cy)
 try:h=float(tags.get('height','').replace('m','').strip())
 except ValueError:
  try:h=float(tags.get('building:levels',''))*3.1
  except ValueError:h=R.uniform(7,15) if abs(area)<180 else R.uniform(17,30);inferred+=1
 h=max(3,min(h,260))
 # Distant small masses collapse into larger silhouettes at the observation window.
 # Their sub-pixel facades made the old skyline shimmer like a repeated grid.
 if distance>5200 and h<18 and abs(area)<110:continue
 prism('City'+str((e['id']%6)+(6 if distance>3000 else 0)),ring,z,h);count+=1
 # A few lit rooms on camera-facing facades give the whole skyline depth at
 # night. They are three material batches, not thousands of runtime lights.
 buildingSeed=(int(e['id'])*1103515245+12345)&0xffffffff
 if 420<distance<4800 and h>12 and buildingSeed%10>=2 and nightWindows<80000:
  for side,((x,y),(xx,yy)) in enumerate(zip(ring,ring[1:]+ring[:1])):
   dx=xx-x;dy=yy-y;l=math.hypot(dx,dy)
   if l<7:continue
   nx=dy/l;ny=-dx/l;mx=(x+xx)/2;my=(y+yy)/2
   if (nx*-mx+ny*-my)/max(1,distance)<.22:continue
   near=distance<2000
   floors=min(14,max(3,int(h/2.8))) if near else min(4,max(1,int(h/10)))
   columns=min(14,max(1,int(l/3.5))) if near else min(4,max(1,int(l/12)))
   for row in range(floors):
    for column in range(columns):
     seed=(int(e['id'])*73856093+side*19349663+row*83492791+column*2654435761)&0xffffffff
     occupancy=(78 if buildingSeed%7==0 else 58 if buildingSeed%7<4 else 38) if near else 72
     if seed%100>=occupancy or distance>3300 and seed%3==0:continue
     width=min(1.85 if near else 6.8,l/(columns+1)*.78)
     low=z+min(h-2.2,3.4+(row+.45)*max(0,h-6)/floors)
     u=(column+1)/(columns+1)+(seed%13-6)/180
     cx=x+dx*u+nx*.085;cy=y+dy*u+ny*.085
     ux=dx/l*width/2;uy=dy/l*width/2
     height=1.18 if near else 3.1
     vs=[(cx-ux,cy-uy,low),(cx+ux,cy+uy,low),(cx+ux,cy+uy,low+height),(cx-ux,cy-uy,low+height)]
     glow='WindowGlowHighlight' if seed%19==0 else 'WindowGlowSoft' if buildingSeed%5==0 else 'WindowGlowWarm'
     geo(glow,vs,[(0,1,2,3)])
     nightWindows+=1
     if near:nearWindows+=1
     if nightWindows>=80000:break
    if nightWindows>=80000:break
   if nightWindows>=80000:break
 # A small number of tall roofs anchor the panorama without inventing signs
 # or adding point lights. One camera-facing upper edge per selected tower.
 if h>65 and 700<distance<4500 and buildingSeed%4==0:
  best=None
  for (x,y),(xx,yy) in zip(ring,ring[1:]+ring[:1]):
   dx=xx-x;dy=yy-y;l=math.hypot(dx,dy)
   if l<12:continue
   nx=dy/l;ny=-dx/l;facing=(nx*-(x+xx)/2+ny*-(y+yy)/2)/distance
   if facing>.35 and (best is None or facing>best[0]):best=(facing,x,y,dx,dy,l,nx,ny)
  if best:
   _,x,y,dx,dy,l,nx,ny=best
   a=.5-min(.29,11/l);b=1-a
   geo('WindowGlowCrown',[(x+dx*a+nx*.11,y+dy*a+ny*.11,z+h-.9),(x+dx*b+nx*.11,y+dy*b+ny*.11,z+h-.9),(x+dx*b+nx*.11,y+dy*b+ny*.11,z+h-.36),(x+dx*a+nx*.11,y+dy*a+ny*.11,z+h-.36)],[(0,1,2,3)])
 # Near blocks keep a few architectural bands; distant blocks rely on silhouette.
 if h>19 and cy<4300 and distance<1800:
  # Avoid synchronised floor stripes across neighbouring buildings. The
  # footprints stay geographic; only the authored facade rhythm varies.
  bandStep=(6+e['id']%4) if distance<900 else (13+e['id']%5)
  for (x,y),(xx,yy) in zip(ring,ring[1:]+ring[:1]):
   dx=xx-x;dy=yy-y;l=math.hypot(dx,dy)
   if l<(5 if distance<900 else 12):continue
   # Only facades visible from south, east or west: no all-sides draw-call explosion.
   if dx<-.2*l:continue
   nx=dy/l*.025;ny=-dx/l*.025
   for zz in range(4+e['id']%3,int(h)-2,bandStep):
    bandHeight=1.55 if distance<900 else 1.15
    geo('CityGlass',[(x+nx,y+ny,z+zz),(xx+nx,yy+ny,z+zz),(xx+nx,yy+ny,z+zz+bandHeight),(x+nx,y+ny,z+zz+bandHeight)],[(0,1,2,3)])
    if distance>=900:continue
    for k in range(1,int(l/4)):
     if R.random()>.24:continue
     a=k*4/l;b=min(1,(k*4+1.7)/l)
     geo('Windows',[(x+dx*a+nx*2,y+dy*a+ny*2,z+zz+.1),(x+dx*b+nx*2,y+dy*b+ny*2,z+zz+.1),(x+dx*b+nx*2,y+dy*b+ny*2,z+zz+1.6),(x+dx*a+nx*2,y+dy*a+ny*2,z+zz+1.6)],[(0,1,2,3)])
 # Rooftop plant boxes are an accent, not a cap on every mid-rise. At a
 # distance their identical squares read as a grid and cause shimmer.
 if h>20 and abs(area)>150 and distance<3500 and e['id']%5<(2 if distance<1000 else 1):
  w=min(8,math.sqrt(abs(area))*.22);prism('Roof',[(cx-w,cy-w),(cx+w,cy-w),(cx+w,cy+w),(cx-w,cy+w)],z+h,1.0+(e['id']%5)*.25)
# Near Namsan forest: authored vegetation on DEM, not invented topography.
def canopy(level):
 if level==0:
  # Preserve nearby round crowns; a distant crown projects to only a few pixels.
  vs=[(0,0,1),(1,0,0),(0,1,0),(-1,0,0),(0,-1,0),(0,0,-1)]
  fs=[(0,1,2),(0,2,3),(0,3,4),(0,4,1),(5,2,1),(5,3,2),(5,4,3),(5,1,4)]
  return vs,fs
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=level);o=bpy.context.object
 shape=([tuple(v.co) for v in o.data.vertices],[tuple(f.vertices) for f in o.data.polygons])
 bpy.data.objects.remove(o,do_unlink=True);return shape
nearCanopy=canopy(2);farCanopy=canopy(int(os.environ.get('SEOUL_FOREST_FAR_SUBDIVISIONS','0')))
fineRadius=float(os.environ.get('SEOUL_FOREST_NEAR_RADIUS','480'))
treeCount=0
for x0 in range(-980,1000,16):
 for y0 in range(-220,1010,16):
  x=x0+R.uniform(-7,7);y=y0+R.uniform(-7,7);h=elev(x,y)
  if h<83 or (x/1030)**2+((y-230)/800)**2>1 or (abs(x)<8 and y>0):continue
  # Summit viewing structure kept clear.
  if math.hypot(x,y)<40:continue
  r=R.uniform(8,13);height=R.uniform(9,17)
  iv,ifs=nearCanopy if math.hypot(x,y)<fineRadius else farCanopy
  for dx,dy,dz,sc in [(0,0,height,.75),(-r*.44,0,height*.77,.64),(r*.4,r*.25,height*.72,.66),(0,-r*.47,height*.73,.58)]:
   vs=[]
   for a,b,c in iv:
    rough=1+.07*math.sin(a*17+b*11+c*21+x*.1)
    vs.append((x+dx+a*r*sc*rough,y+dy+b*r*sc*rough,h-400+dz+c*r*.75*sc*rough))
   geo('Forest'+str(R.randrange(8)),vs,ifs)
  treeCount+=1
for name,(vs,fs) in groups.items():
 o=p.mesh(name,vs,fs,name,name.startswith('Forest'))
 if name.startswith('Terrain'):
  # Weld adjacent samples before smoothing; do not smooth disconnected-building corners.
  bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=.01);bpy.ops.object.mode_set(mode='OBJECT');o.select_set(False)
  for f in o.data.polygons:f.use_smooth=True
print('CITY_GEOMETRY',count,inferred,treeCount,'nightWindows',nightWindows,'nearWindows',nearWindows,flush=True)
p.export('seoul-north',{'id':'seoul-north','source':'OSM footprints and Mapzen terrain','floorElevationM':400,'buildingCount':count,'inferredHeights':inferred,'authoredTrees':treeCount,'northViewOnly':True})
