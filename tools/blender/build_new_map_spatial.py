"""ImageGen spatial targets -> reproducible authored geometry. Existing quest IDs/anchors stay valid."""
import sys,json,math,random,bpy,bmesh
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'tools/blender'))
import build_new_map_blockouts as b
from new_map_osm_facades import build_osm_building
from new_map_surfaces import world_uv
LAYOUT=json.loads((ROOT/'src/travel/newMaps/spatialLayout.json').read_text());BASE_HEIGHT=b.height

def samples(points):
 result=[]
 for i in range(len(points)-1):
  p0=points[max(0,i-1)];p1=points[i];p2=points[i+1];p3=points[min(len(points)-1,i+2)]
  n=max(2,int(math.dist(p1,p2)/1.2))
  for j in range(n):
   t=j/n
   result.append([.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t) for k in range(2)])
 return result+[points[-1]]
def distance(x,z,points):return min(b.distance_segment((x,z),a,c) for a,c in zip(points,points[1:]))
def texture_mat(name,file,scale=3,tint=(1,1,1),rough=.95):
 m=bpy.data.materials.new(name);m.use_nodes=True;m['tile_m']=scale;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*tint,1);p.inputs['Roughness'].default_value=rough
 t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(ROOT/'public/assets/new-map-nature-v1'/file),check_existing=True);t.image.pack();m.node_tree.links.new(t.outputs['Color'],p.inputs['Base Color']);return m

def build(zone):
 random.seed(12122026+sum(map(ord,zone)));bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 rw=not zone.startswith('tiksi');country='rwanda' if rw else 'russia';prefix='RW' if rw else 'RU';pid=('rw_' if rw else 'ru_')+zone;winter=zone in ['tiksi_town','tiksi_station'];layout=LAYOUT[pid]
 meta=json.loads((ROOT/f'public/assets/{country}/{zone}.json').read_text());routes=[(r,samples(r['points'])) for r in layout['roads']]
 room=(-24,-37,0,-11) if zone=='musanze' else (-23,-24,-3,-3) if zone=='tiksi_town' else (-18,4,-6,16) if zone=='kinigi' else None
 def height(zone,x,z):
  base=BASE_HEIGHT(zone,x,z)
  near=min(distance(x,z,r['points'])-r['width']/2 for r in layout['roads'])
  blend=max(0,min(1,(near-2)/8))*max(0,min(1,(115-max(abs(x),abs(z)))/15))
  if room and room[0]-3<x<room[2]+3 and room[1]-3<z<room[3]+3:blend=0
  depression=max([max(0,1-((x-cx)/rx)**2-((z-cz)/rz)**2)*.38 for cx,cz,rx,rz in layout['wetPatches']]+[0])
  shore=88+4*math.sin(z/26)+2*math.sin(z/9)
  coast_drop=max(0,x-shore)*.16 if zone in ['tiksi_station','tiksi_tundra'] else 0
  return base+blend*(.46*math.sin(x*.075)*math.cos(z*.08)+.12*math.sin((x+z)*.23))-depression-coast_drop
 b.height=height
 groundmat=b.material(prefix+' ground',(.70,.76,.80)) if winter else texture_mat(prefix+' ground','highland-ground.png' if rw else 'tundra-ground.png',4)
 gravel=texture_mat(prefix+' path','gravel-road.png',3);soil=b.material(prefix+' agricultural soil',(.24,.18,.12));stone=b.material(prefix+' stone',(.42,.43,.39));wood=b.material(prefix+' timber',(.30,.20,.12));trim=b.material(prefix+' window trim',(.66,.65,.55));roof=b.material(prefix+' roof',(.68,.74,.79) if winter else (.27,.28,.25),.8)
 palette={'walls':[b.material(prefix+' facade '+str(i),c) for i,c in enumerate([(.58,.63,.65),(.55,.40,.31),(.68,.60,.40)] if winter else [(.53,.43,.31),(.62,.56,.44),(.53,.33,.23)])],'roof':roof,'stone':stone,'trim':trim,'glass':b.material(prefix+' glass',(.12,.17,.18),.28),'wood':wood,'leaf':b.material(prefix+' leaves',(.24,.35,.16)),'path':gravel}
 warm=b.material(prefix+' warm window',(.28,.16,.07),.3)
 warm.node_tree.nodes.get('Principled BSDF').inputs['Emission Color'].default_value=(1,.58,.25,1)
 warm.node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=.7
 palette['walls'][0]=texture_mat(prefix+' facade crafted', 'warm-brick.png' if rw else 'metal-siding.png',3.2 if rw else 3.5)
 # Height field and rendered ground use precisely the same grid.
 start=-120;cell=4;n=61;points=[];heights=[];faces=[]
 for j in range(n):
  for i in range(n):x=start+i*cell;z=start+j*cell;y=height(zone,x,z);points.append((x,y,z));heights.append(y)
 for j in range(n-1):
  for i in range(n-1):a=j*n+i;faces.extend([(a,a+n+1,a+1),(a,a+n,a+n+1)])
 ob=b.mesh('RU Tiksi Summer Tundra Hero ground' if zone=='tiksi_tundra' else prefix+' authored terrain',points,faces,groundmat)
 for f in ob.data.polygons:f.use_smooth=True
 meta['heightField']={'originX':start,'originZ':start,'cellSize':cell,'columns':n,'rows':n,'heights':heights}
 b.dem_backdrop(country,zone,prefix,b.material(prefix+' ridge terrain',(.42,.47,.50) if winter else (.25,.33,.22)))
 if zone in ['tiksi_station','tiksi_tundra']:
  # Keep the far geographic backdrop, but open the previously covered authored sea bay.
  for ob in list(bpy.context.scene.objects):
   if ob.type!='MESH' or 'DEM' not in ob.name:continue
   bm=bmesh.new();bm.from_mesh(ob.data);remove=[f for f in bm.faces if 88<f.calc_center_median().x<285 and -185<f.calc_center_median().y<245];bmesh.ops.delete(bm,geom=remove,context='FACES')
   for edge in list(bm.edges):
    if len(edge.link_faces)!=1:continue
    a,c=edge.verts;mid=(a.co+c.co)*.5
    if not (78<mid.x<295 and -195<mid.y<255) or max(a.co.z,c.co.z)<=-.18:continue
    bottom=min(a.co.z,c.co.z,-.5)-.1;aa=bm.verts.new((a.co.x,a.co.y,bottom));cc=bm.verts.new((c.co.x,c.co.y,bottom));bm.faces.new((a,aa,cc,c))
   bm.normal_update();bm.to_mesh(ob.data);bm.free()
   if not ob.data.polygons:
    data=ob.data;bpy.data.objects.remove(ob,do_unlink=True);bpy.data.meshes.remove(data)
  meta['walkBounds']['maxX']=84
 def box_angle(name,x,y,z,w,h,d,angle,mat):
  o=b.box(name,0,0,0,w,h,d,mat);o.location=(x,-z,y);o.rotation_euler.z=-angle;return o
 def ribbon(name,path,width,offset,mat):
  vertices=[]
  for i,(x,z) in enumerate(path):
   a=path[max(0,i-1)];c=path[min(len(path)-1,i+1)];length=math.dist(a,c) or 1;nx=(c[1]-a[1])/length;nz=-(c[0]-a[0])/length
   for side in [-1,1]:xx=x+nx*width/2*side;zz=z+nz*width/2*side;vertices.append((xx,height(zone,xx,zz)+offset,zz))
  return b.mesh(name,vertices,[(i*2,i*2+2,i*2+3,i*2+1) for i in range(len(path)-1)],mat)
 for r,path in routes:
  width=r['width']
  if r['kind']!='boardwalk':
   ribbon(prefix+' compacted shoulder',path,width+1.4,.018,soil if rw else gravel)
   ribbon(prefix+' traversable road',path,width,.045,gravel)
  if r['kind']=='street':
   for side in [-1,1]:
    edge=[]
    for i,(x,z) in enumerate(path):
     a=path[max(0,i-1)];c=path[min(len(path)-1,i+1)];length=math.dist(a,c) or 1;offset=side*(width/2+.18+r['sidewalkWidth']/2);edge.append([x+(c[1]-a[1])/length*offset,z-(c[0]-a[0])/length*offset])
    ribbon(prefix+' continuous sidewalk',edge,r['sidewalkWidth'],.075,stone)
  for i in range(0,len(path)-1,2):
   a=path[i];c=path[min(i+2,len(path)-1)];length=math.dist(a,c);angle=math.atan2(c[1]-a[1],c[0]-a[0]);nx=math.sin(angle);nz=-math.cos(angle);x=(a[0]+c[0])/2;z=(a[1]+c[1])/2
   if length<.01:continue
   if r['kind']=='boardwalk':
    for j in range(max(1,int(length/.28))):
     t=j/max(1,int(length/.28));xx=a[0]+(c[0]-a[0])*t;zz=a[1]+(c[1]-a[1])*t;box_angle(prefix+' visitor boardwalk plank',xx,height(zone,xx,zz)+.035,zz,.23,.045,width,angle,wood)
   for side in [-1,1]:
    xx=x+nx*(width/2+.10)*side;zz=z+nz*(width/2+.10)*side
    if r['kind']=='street':
     box_angle(prefix+' stone curb',xx,height(zone,xx,zz)+.025,zz,length,.12,.18,angle,stone)

    elif r['kind']!='boardwalk' and i%4==0:
     box_angle(prefix+' verge stone',xx,height(zone,xx,zz),zz,.40,.16,.26,angle,stone)
   if rw and i%6==0:
    xx=x+nx*(width/2+.7);zz=z+nz*(width/2+.7);box_angle(prefix+' drainage channel base',xx,height(zone,xx,zz)+.01,zz,length,.025,.40,angle,stone)
 if not winter:
  water=b.material(prefix+' wet hollow',(.15,.23,.25),.14,.12)
  for cx,cz,rx,rz in layout['wetPatches']:
   wy=height(zone,cx,cz)+.16
   vertices=[(cx,wy,cz)]+[(cx+math.cos(i*math.tau/32)*rx*.75,wy,cz+math.sin(i*math.tau/32)*rz*.75) for i in range(32)]
   b.mesh(prefix+' shallow water',vertices,[(0,(i+1)%32+1,i+1) for i in range(32)],water)
 for x,z,w,d in layout['clearings']:b.box(prefix+' arrival courtyard',x,height(zone,x,z)+.02,z,w,.045,d,gravel)
 colliders=[]
 inventory_path=ROOT/'data/processed/geo/new-map-buildings'/f'{zone}.json'
 inventory=json.loads(inventory_path.read_text())
 terrain_vertices=[];terrain_faces=[]
 for ob in bpy.context.scene.objects:
  if ob.type!='MESH' or (' DEM ' not in ob.name and 'authored terrain' not in ob.name and 'Hero ground' not in ob.name):continue
  start=len(terrain_vertices)
  terrain_vertices.extend(tuple(vertex.co) for vertex in ob.data.vertices)
  terrain_faces.extend(tuple(start+i for i in polygon.vertices) for polygon in ob.data.polygons)
 terrain=BVHTree.FromPolygons(terrain_vertices,terrain_faces)
 def ground(x,z):
  hit,*_=terrain.ray_cast(Vector((x,-z,500)),Vector((0,0,-1)),1100)
  return None if hit is None else hit.z
 building_solids=[]
 built=[]
 skipped=[]
 for building in inventory['selected']:
  if not build_osm_building(b,prefix,building,ground,palette,warm,winter,zone in ['musanze','kinigi']):
   skipped.append({'id':building['id'],'reason':'outside_rendered_land_surface'})
   continue
  built.append(building['id'])
  if building['near']:
   for i,part in enumerate(building['parts']):
    # Triangle storage for courtyard buildings leaves the hole traversable.
    rings=part['roofTriangles'] if part['holes'] else [part['outer']]
    building_solids.extend({'id':f"{building['id']}-{i}-{j}",'ring':r} for j,r in enumerate(rings))
 def building_near(x,z,margin):
  for solid in building_solids:
   ring=solid['ring']
   if any(b.distance_segment((x,z),a,c)<margin for a,c in zip(ring,ring[1:]+ring[:1])):return True
   inside=False
   for (ax,az),(bx,bz) in zip(ring,ring[1:]+ring[:1]):
    if (az>z)!=(bz>z) and x<(bx-ax)*(z-az)/(bz-az)+ax:inside=not inside
   if inside:return True
  return False
 b.shelter(prefix,zone,palette,colliders)
 if zone in ['musanze','tiksi_town','kinigi']:
  x,z,w,d=(-12,-24,24,26) if zone=='musanze' else (-13,-13.5,20,21) if winter else (-12,10,12,12);y=height(zone,x,z)+(3.8 if zone=='musanze' else 3.2)
  b.mesh(prefix+' pitched shelter roof',[(x-w/2-.6,y+.25,z-d/2-.6),(x+w/2+.6,y+.25,z-d/2-.6),(x-w/2-.6,y+2.6,z),(x+w/2+.6,y+2.6,z),(x-w/2-.6,y+.25,z+d/2+.6),(x+w/2+.6,y+.25,z+d/2+.6)],[(0,2,3,1),(2,4,5,3)],roof)
  for side in [-1,1]:
   b.mesh(prefix+' shelter gable wall',[(x+side*w/2,y+.25,z-d/2-.6),(x+side*w/2,y+2.6,z),(x+side*w/2,y+.25,z+d/2+.6)],[(0,1,2)],wood if zone=='kinigi' else palette['walls'][0])
  if zone=='musanze':
   for xx in [-22,-15,-7,-1]:b.rod(prefix+' porch post',(xx,0,-7),(xx,3,-7),.14,wood)
   b.box(prefix+' shaded porch roof',-12,3.15,-8,25,.15,6,roof)
   for tx in [-20,-5]:
    b.box(prefix+' porch table',tx,.74,-5,1.4,.06,.8,wood)
    for side in [-1,1]:b.box(prefix+' porch bench',tx,.42,-5+side*.85,1.4,.08,.4,wood)
    colliders.append({'x':tx,'z':-5,'width':1.5,'depth':2.2})
 if zone=='tiksi_town':
  for x,z in [(-2,50),(18,16),(11,-36)]:
   b.rod(prefix+' street lamp',(x,0,z),(x,3.5,z),.065,stone);b.box(prefix+' warm lamp diffuser',x,3.4,z,.55,.10,.45,warm);colliders.append({'x':x,'z':z,'width':.18,'depth':.18})
  meta['lights']=[{'position':[-12,2.8,-12],'color':[1,.73,.43],'intensity':7,'range':18}]+[{'position':[x,3.3,z],'color':[1,.69,.35],'intensity':6,'range':13} for x,z in [(-2,50),(18,16),(11,-36)]]
 if winter:
  # Continuous berms stay outside the plowed road instead of overlapping it as cones.
  r,path=routes[0];width=r['width'];profile=[(.15,.01),(.50,.16),(1.0,.27),(1.5,.12),(2.0,.01)]
  for side in [-1,1]:
   vertices=[];faces=[]
   for i,(x,z) in enumerate(path):
    a=path[max(0,i-1)];c=path[min(len(path)-1,i+1)];length=math.dist(a,c) or 1;nx=(c[1]-a[1])/length;nz=-(c[0]-a[0])/length
    for offset,h in profile:
     xx=x+nx*(width/2+offset)*side;zz=z+nz*(width/2+offset)*side
     junction=min([b.distance_segment((xx,zz),a,c)-extra['width']/2 for extra in layout['roads'][1:] for a,c in zip(extra['points'],extra['points'][1:])]+[100])
     taper=max(0,min(1,(junction-.3)/1.4))
     if any(abs(xx-cx)<cw/2+.4 and abs(zz-cz)<cd/2+.4 for cx,cz,cw,cd in layout['clearings']):taper=0
     vertices.append((xx,height(zone,xx,zz)+h*taper*(.9+.1*math.sin(i*.27)),zz))
   for i in range(len(path)-1):
    for j in range(4):
     a=i*5+j;face=(a,a+5,a+6,a+1);faces.append(face if side==1 else tuple(reversed(face)))
   ob=b.mesh(prefix+' continuous plowed snowbank',vertices,faces,groundmat)
   for f in ob.data.polygons:f.use_smooth=True
 for fx,fz,w,d in layout['fields']:
  for kk in range(int(w/1.35)):
   xx=fx-w/2+kk*1.35
   for zz in range(int(fz-d/2),int(fz+d/2)-3,3):
    if min(distance(xx,zz,r['points'])-r['width']/2 for r in layout['roads'])<3:continue
    if any(abs(xx-c['x'])<c['width']/2+2 and abs(zz-c['z'])<c['depth']/2+2 for c in colliders):continue
    if any(building_near(xx,zz+j,.75) for j in range(4)):continue
    b.terrain_strip(prefix+' crop furrow',(xx,zz),(xx,zz+3),zone,.55,soil)
  # Low boundaries make fields distinct parcels instead of stripes across the village.
  for side in [-1,1]:b.box(prefix+' field boundary',fx,height(zone,fx,fz+side*d/2),fz+side*d/2,w,.22,.28,stone)
 if zone in ['tiksi_station','tiksi_tundra']:
  hero='RU Tiksi Winter Coast Hero' if winter else 'RU Tiksi Summer Tundra Hero';coast=b.material(prefix+' coast',(.48,.58,.65) if winter else (.18,.31,.36),.36)
  b.box(hero+' sea',190,-.26,-30,220,.08,440,coast)
  x,z=48,-48;y=1.3;w,d,h=14,9,3.1
  b.box(hero+' facility wall',x,y,z,w,h,d,palette['walls'][0]);b.box(hero+' facility roof',x,y+h,z,w+.5,.18,d+.5,roof)
  for dx in [-6,-3,0,3,6]:
   for dz in [-4,4]:b.rod(hero+' foundation',(x+dx,0,z+dz),(x+dx,1.3,z+dz),.12,stone)
  for dz in [-4,4]:
   for dx in [-6,-3,0,3]:
    b.rod(hero+' diagonal foundation brace',(x+dx,.2,z+dz),(x+dx+3,1.23,z+dz),.065,stone)
  for dx in [-6,0,6]:
   b.rod(hero+' transverse foundation brace',(x+dx,.2,z-4),(x+dx,1.23,z+4),.065,stone)
  for dx in [-5,-2.5,2.5,5]:
   b.box(hero+' window trim',x+dx,y+.7,z+4.6,1.4,1.7,.15,trim);b.box(hero+' window',x+dx,y+.8,z+4.69,1.2,1.5,.03,palette['glass'])
  for dx in range(-6,7):b.box(hero+' facade seam',x+dx,y,z+4.54,.025,h,.035,trim)
  b.box(hero+' porch',48,1.15,-41,16,.15,4,wood)
  b.box(hero+' recessed entry frame',48,1.3,-43.43,1.42,2.35,.12,trim)
  b.box(hero+' entry panel',48,1.34,-43.35,1.18,2.22,.06,wood)
  for j in range(7):
   b.box(hero+' stair',48,j*.185,-36.78-j*.37,2.6,.185,.42,stone)
  for dx in [-7,7]:
   for zz in [-43,-41,-39]:
    b.rod(hero+' porch post',(48+dx,1.3,zz),(48+dx,2.25,zz),.045,stone)
   b.rod(hero+' porch rail',(48+dx,2.25,-43),(48+dx,2.25,-39),.045,trim)
  for dx in [-1.28,1.28]:
   b.rod(hero+' stair handrail',(48+dx,.96,-36.78),(48+dx,2.17,-39),.043,stone)
  b.rod(hero+' mast',(40,0,-48),(40,20,-48),.085,stone);b.rod(hero+' sensor arm',(40,18,-48),(42.2,18,-48),.04,stone)
  for j in range(3):b.box(hero+' instrument',35+j*4,.9,-57,.8,.65,.8,trim)
  colliders.append({'x':48,'z':-48,'width':14.2,'depth':9.2})
  b.box(hero+' viewing deck',65,height(zone,65,-31)+.03,-31,7,.08,7,wood)
  for zz in [-34,-28]:b.rod(hero+' deck rail',(62,1.05,zz),(68,1.05,zz),.045,wood)
 # Trunk collisions and rendering share one selected tree inventory.
 candidates=list(layout['trees'])
 for cx,cz,radius,count in layout['forestClusters']:
  for i in range(count):
   angle=i*2.399;rr=math.sqrt((i+.5)/count)*radius;candidates.append([cx+math.cos(angle)*rr,cz+math.sin(angle)*rr,6.5+random.random()*3.5])
 selected=[];steps=json.loads((ROOT/'src/travel'/country/'story.ts').read_text().split('Steps:TravelStep[] = ')[1].strip().rstrip(';'));anchors=[st['at'] for st in steps if st['place']==pid]
 for x,z,size in candidates:
  if min(distance(x,z,path)-r['width']/2 for r,path in routes)<2:continue
  if any(abs(x-c['x'])<c['width']/2+1 and abs(z-c['z'])<c['depth']/2+1 for c in colliders):continue
  if building_near(x,z,1.2):continue
  if any(math.dist([x,z],a)<4 for a in anchors):continue
  if room and room[0]-2<x<room[2]+2 and room[1]-2<z<room[3]+2:continue
  if zone=='kigali':
   aim=json.loads((ROOT/'src/travel/newMaps/photoTargets.generated.json').read_text())['rw_hills']
   if b.distance_segment((x,z),(16,8),(aim[0],aim[2]))<15:continue
  selected.append([x,z,size])
  colliders.append({'x':x,'z':z,'width':.44,'depth':.44})
 for x,z,size in selected:
  if any(abs(x-cx)<w/2 and abs(z-cz)<d/2 for cx,cz,w,d in layout['clearings']):
   b.box(prefix+' tree planting soil',x,height(zone,x,z)+.06,z,1.3,.035,1.3,soil)
   for side in [-1,1]:
    b.box(prefix+' tree pit edge',x+side*.72,height(zone,x,z)+.04,z,.10,.13,1.5,stone);b.box(prefix+' tree pit edge',x,height(zone,x,z)+.04,z+side*.72,1.5,.13,.10,stone)
 meta['natureTrees']=selected
 bpy.context.view_layer.update()
 for ob in list(bpy.context.scene.objects):world_uv(ob)
 groups={}
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH' or not o.data.materials or not o.data.polygons:continue
  hero=next((tag for tag in ['RW Kigali Hill Panorama','RW Virunga Ridge Hero','RU Tiksi Winter Coast Hero','RU Tiksi Summer Tundra Hero'] if o.name.startswith(tag)),None)
  center=sum((o.matrix_world@v.co for v in o.data.vertices),Vector())/max(1,len(o.data.vertices));key=(hero or 'Spatial',o.data.materials[0].name,math.floor(center.x/30),math.floor(center.y/30));groups.setdefault(key,[]).append(o)
 for key,objects in groups.items():
  vertices=[];faces=[];uvs=[];smooth=[];mat=objects[0].data.materials[0]
  for ob in objects:
   matrix=ob.matrix_world.copy();offset=len(vertices);vertices.extend(tuple(matrix@v.co) for v in ob.data.vertices);uv=ob.data.uv_layers.active
   for poly in ob.data.polygons:faces.append(tuple(offset+i for i in poly.vertices));smooth.append(poly.use_smooth);uvs.extend(tuple(uv.data[i].uv) for i in poly.loop_indices)
  data=bpy.data.meshes.new(' '.join(map(str,key)));data.from_pydata(vertices,[],faces);data.update();data.materials.append(mat);layer=data.uv_layers.new(name='UVMap');layer.data.foreach_set('uv',[v for pair in uvs for v in pair])
  for poly,value in zip(data.polygons,smooth):poly.use_smooth=value
  joined=bpy.data.objects.new(data.name,data);bpy.context.collection.objects.link(joined)
  for ob in objects:
   old=ob.data;bpy.data.objects.remove(ob,do_unlink=True)
   if old.users==0:bpy.data.meshes.remove(old)
 for ob in list(bpy.context.scene.objects):
  if ob.type!='MESH':continue
  bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
 revision='osm-buildings-v5';out=ROOT/f'public/assets/{country}';src=ROOT/f'assets-src/blender/{country}';src.mkdir(parents=True,exist_ok=True)
 if '--save-blend' in sys.argv:bpy.ops.wm.save_as_mainfile(filepath=str(src/f'{zone}-{revision}.blend'))
 bpy.ops.export_scene.gltf(filepath=str(out/f'{zone}-{revision}-staging.glb'),export_format='GLB',export_yup=True,export_tangents=True,export_animations=False,export_lights=False,export_cameras=False)
 (out/f'{zone}-{revision}-staging.glb').replace(out/f'{zone}-{revision}.glb')
 meta.update(revision=revision,glb=f'/assets/{country}/{zone}-{revision}.glb',colliders=colliders,collisionPolygons=building_solids,routeLift=.16,preferredPaths=[{'width':r['width']+2*(r['sidewalkWidth']+.18 if r['sidewalkWidth'] else 0),'points':path} for r,path in routes])
 if zone=='kigali':meta['spawn']=[-6,0,86]
 focus={'kigali':[-14,36],'musanze':[-10,60],'kinigi':[12,44],'tiksi_town':[-6,34],'tiksi_station':[8,30],'tiksi_tundra':[-8,20]}[zone]
 meta['lookAt']=[focus[0],height(zone,focus[0],focus[1])+1.6,focus[1]]
 meta['views']=[{'id':'start','position':[meta['spawn'][0],height(zone,meta['spawn'][0],meta['spawn'][2])+1.6,meta['spawn'][2]],'target':meta['lookAt']}]
 meta['source']['spatialTarget']='data/sources/new-map-spatial-redesign-v1.json';meta['source']['authored']=True
 source=meta['source']
 if 'selectedContextBuildings' in source:source['legacyOsmContextSelection']=source.pop('selectedContextBuildings')
 if 'horizontalContextScale' in source:source['legacyContextScale']=source.pop('horizontalContextScale')
 source.update(streetLayout='src/travel/newMaps/spatialLayout.json',builder='tools/blender/build_new_map_spatial.py',surfaceAssetLedger='data/sources/new-map-nature-v1.json',note='Authored street frontages, parcels and visitor facilities based on the spatial-v4 concept targets. Geographic DEM background retained, with an authored sea opening for the Tiksi coast. Not a surveyed reconstruction.')
 source.update(buildingInventory=str(inventory_path.relative_to(ROOT)),buildingIds=built,buildingExclusions=skipped)
 source['note']='OpenStreetMap footprints at original scale with tagged or estimated heights. Visitor facilities and gameplay roads are authored. Ground and distant context follow the existing terrain.'
 pending=out/f'{zone}.json.tmp';pending.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');pending.replace(out/f'{zone}.json');print('SPATIAL BUILT',zone,len(groups),flush=True)
if __name__=='__main__':
 for zone in sys.argv[sys.argv.index('--')+1:]:
  if not zone.startswith('--'):build(zone)
