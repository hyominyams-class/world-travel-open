"""Giza distant masonry, recorded cemetery footprints and readable Sphinx.
Landmark placement is geographic; erosion/height/detail are authored interpretations.
"""
import bpy,math,random,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]

def pyramid_surface(name,x,z,width,height,base,casing,materials):
 adoption=ROOT/'assets-src/meshy/giza-khufu-v1/adoption.json'
 if name=='Khufu'and adoption.exists()and json.loads(adoption.read_text()).get('adopted'):
  model=ROOT/'assets-src/blender/egypt/khufu-meshy-v1/khufu-meshy-v1.blend'
  with bpy.data.libraries.load(str(model),link=False)as(source,target):target.objects=[n for n in source.objects if n.startswith('EG Meshy Khufu')]
  meshes=[]
  for obj in target.objects:
   if obj and obj.type=='MESH':
    bpy.context.collection.objects.link(obj);obj.name='EG Pyramid Khufu Meshy';obj['authored_uv']=True;obj['source_kind']='Meshy 7.1; normalized to recorded footprint';meshes.append(obj)
  if not meshes:raise RuntimeError('Adopted Khufu candidate has no mesh')
  return meshes[0]
 slug={'Khufu':'khufu','Khafre':'khafre','Menkaure':'menkaure'}.get(name,'queen')
 material=bpy.data.materials.get('EG distant masonry '+slug)
 if not material:
  material=bpy.data.materials.new('EG distant masonry '+slug);material.use_nodes=True;p=material.node_tree.nodes['Principled BSDF'];p.inputs['Roughness'].default_value=.94
  for channel in ['base','normal']:
   image=bpy.data.images.load(str(ROOT/f'assets-src/textures/egypt-v4/{slug}-{channel}.png'),check_existing=True);node=material.node_tree.nodes.new('ShaderNodeTexImage');node.image=image
   if channel=='base':material.node_tree.links.new(node.outputs['Color'],p.inputs['Base Color'])
   else:
    image.colorspace_settings.name='Non-Color';normal=material.node_tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.85;material.node_tree.links.new(node.outputs['Color'],normal.inputs['Color']);material.node_tree.links.new(normal.outputs['Normal'],p.inputs['Normal'])
 vertices=[];faces=[];uvs=[];slots=[];rng=random.Random(sum(map(ord,name))+2601004)
 # Continuous sloping faces retain a mildly eroded silhouette. Stone courses
 # move to filtered full-face atlases instead of subpixel vertical block faces.
 rows=48 if height>60 else 24;cols=16;top=3.5 if name=='Khufu'else .35
 for side in range(4):
  start=len(vertices)
  def rot(a,b):return [(a,b),(-b,a),(-a,-b),(b,-a)][side]
  for j in range(rows+1):
   v=j/rows;half=width/2*(1-v)+top*v
   for k in range(cols+1):
    u=k/cols;along=(u*2-1)*half;relief=math.sin(u*17+v*29+side)*math.sin(u*math.pi)*.12*(1-v)
    px,pz=rot(along,half+relief);vertices.append((x+px,-(z+pz),base+height*v));uvs.append((.5+along/width,v))
  for j in range(rows):
   for k in range(cols):
    a=start+j*(cols+1)+k;faces.append((a,a+1,a+cols+2,a+cols+1));slots.append(1 if casing and j/rows>.81 else 0)
 data=bpy.data.meshes.new(name+' distant surface');data.from_pydata(vertices,[],faces);data.update()
 o=bpy.data.objects.new('EG Pyramid '+name,data);bpy.context.collection.objects.link(o);data.materials.append(material);data.materials.append(materials[-1]);o['authored_uv']=True;o['pyramid_surface_version']=4
 uv=data.uv_layers.new(name='UVMap')
 for poly,slot in zip(data.polygons,slots):
  poly.material_index=slot;poly.use_smooth=True
  for loop in poly.loop_indices:uv.data[loop].uv=uvs[data.loops[loop].vertex_index]
 # The raised Khafre/Menkaure base must meet the plateau, never float above it.
 if base>0:
  verts=[];rings=[]
  for half,y in [(width/2+14,0),(width/2+5,base*.75),(width/2,base)]:
   rings.append(len(verts))
   for px,pz in [(-half,half),(half,half),(half,-half),(-half,-half)]:verts.append((x+px,-(z+pz),y))
  panels=[(j*4+k,j*4+(k+1)%4,(j+1)*4+(k+1)%4,(j+1)*4+k)for j in range(2)for k in range(4)]
  support=bpy.data.meshes.new(name+' plateau foundation');support.from_pydata(verts,[],panels);support.update();obj=bpy.data.objects.new('EG '+name+' plateau foundation',support);bpy.context.collection.objects.link(obj);support.materials.append(materials[-1])
 o['photographic_detail']='Continuous distant surface, authored masonry relief, retained recorded footprint centre'
 return o

def upgrade_giza(e,meta):
 cube=e['cube'];sphere=e['sphere'];curve=e['curve'];stone=e['limestone'];sand=e['sand'];rng=random.Random(2601004)
 geo=json.loads((ROOT/'data/processed/geo/egypt/giza.json').read_text())
 # Remove the regular invented cemetery rows and the old sphere/box sculpture.
 for obj in list(bpy.context.scene.objects):
  if obj.name.startswith('EG mastaba remains')or obj.name.startswith('EG Great Sphinx'):
   bpy.data.objects.remove(obj,do_unlink=True)
 def mesh(name,verts,faces,material):
  data=bpy.data.meshes.new(name);data.from_pydata([(x,-z,y)for x,y,z in verts],[],[tuple(reversed(f))for f in faces]);data.update();obj=bpy.data.objects.new('EG '+name,data);bpy.context.collection.objects.link(obj);data.materials.append(material);return obj
 def segment_distance(p,a,b):
  dx=b[0]-a[0];dz=b[1]-a[1];t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/max(.01,dx*dx+dz*dz)));return math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t)
 routes=[[[-20,110],[-20,88],[22,71],[38,44],[-62,20],[-145,-40],[-10,-53],[-20,-61]]]
 for person in meta['egyptResidents']:
  routes.append(person.get('route')or[person['at'],person['at']])
 routes.append([[38,44],[95,64],[142,75]])
 bounds=meta['walkBounds'];ruins=[];candidates=[]
 for f in geo['features']:
  ring=f.get('outer',[[]])[0]
  if f['tags'].get('historic')!='ruins'or len(ring)<4:continue
  xs=[p[0]for p in ring];zs=[p[1]for p in ring];a,b,c,d=min(xs),max(xs),min(zs),max(zs);cx=(a+b)/2;cz=(c+d)/2
  if not(-630<cx<320 and -510<cz<300):continue
  inside=not(b<bounds['minX']or a>bounds['maxX']or d<bounds['minZ']or c>bounds['maxZ'])
  radius=math.hypot(b-a,d-c)/2
  if inside and any(segment_distance((cx,cz),p,q)<radius+7 for route in routes for p,q in zip(route,route[1:])):continue
  candidates.append((math.hypot(cx+30,cz-20),f,inside,(a,b,c,d)))
 for _,f,inside,(a,b,c,d)in sorted(candidates,key=lambda row:row[0])[:180]:
  ring=f['outer'][0];height=rng.uniform(.75,2.4);cx=(a+b)/2;cz=(c+d)/2
  # Low open wall remnants use the recorded outline, never a displaced landmark.
  for edge,(p,q)in enumerate(zip(ring,ring[1:])):
   dx=q[0]-p[0];dz=q[1]-p[1];length=math.hypot(dx,dz)
   if length<.2:continue
   n=max(1,int(length/2.5));angle=-math.atan2(dz,dx)
   for k in range(n):
    if edge==0 and k==n//2:continue
    t=(k+.5)/n;x=p[0]+dx*t;z=p[1]+dz*t;h=height*rng.uniform(.55,1.0)
    obj=cube('recorded cemetery wall',x,0,z,length/n-.12,.85,h,stone);obj.rotation_euler[2]=angle
    # A worn, offset upper course breaks the regular rectangular horizon.
    if h>1.25:
     cap=cube('eroded cemetery upper course',x+rng.uniform(-.15,.15),h,z,length/n*.78,.75,.28,stone);cap.rotation_euler[2]=angle
  if inside:meta['colliders'].append({'x':cx,'z':cz,'width':b-a+.9,'depth':d-c+.9})
  ruins.append({'osmId':f['id'],'footprint':ring,'height':round(height,3),'interpretation':'Recorded outline; authored remnant height and erosion','collision':inside})
 # Near and middle distance limestone shelves/gravel flank, never cross, paths.
 outcrops=[]
 shelves=[(-190,-101,32,9,2.3),(-88,-108,23,7,1.8),(2,-110,20,8,1.5),(105,-106,22,9,2.4),(-241,36,18,36,3.8),(172,22,18,38,2.8)]
 near=[(12,91,4,3,.85),(-43,77,4,3,1.2),(5,50,5,4,1.1),(-10,56,3.5,3,.7),(56,67,4,3,1.05),(-87,5,5,4,1.6),(-52,-10,6,4,1.2),(-114,-27,4,3,.85),(-169,-16,4,4,1.15),(13,-35,5,4,1.45),(74,19,7,5,1.6),(101,50,5,6,1.5)]
 for cx,cz,rx,rz,h in near:
  if any(segment_distance((cx,cz),p,q)<math.hypot(rx,rz)+7 for route in routes for p,q in zip(route,route[1:])):continue
  shelves.append((cx,cz,rx,rz,h))
 for cx,cz,rx,rz,h in shelves:
  verts=[];faces=[];n=24
  for y,scale in [(0,1),(.2,.96),(h*.45,.85),(h*.48,.77),(h*.82,.70),(h,.55)]:
   for k in range(n):
    angle=k*math.tau/n;r=1+.14*math.sin(k*3+cx)+.075*math.cos(k*5+cz);verts.append((cx+math.cos(angle)*rx*scale*r,y*(.94+.06*math.sin(k*2)),cz+math.sin(angle)*rz*scale*r))
  for j in range(5):
   for k in range(n):a=j*n+k;b=j*n+(k+1)%n;faces.append((a,b,b+n,a+n))
  faces.append(tuple(range(n*5,n*6)));mesh('plateau exposed limestone shelf',verts,faces,stone);outcrops.append([cx,cz,rx,rz,h])
  if cx+rx>bounds['minX']and cx-rx<bounds['maxX']and cz+rz>bounds['minZ']and cz-rz<bounds['maxZ']:meta['colliders'].append({'x':cx,'z':cz,'width':rx*2,'depth':rz*2})
 verts=[];faces=[]
 for _ in range(1900):
  x=rng.uniform(-220,150);z=rng.uniform(-95,140)
  if any(segment_distance((x,z),p,q)<4.0 for route in routes[:1]for p,q in zip(route,route[1:])):continue
  # Pebbles sit below a foot; they add grain/depth without blocking optional walking.
  size=rng.uniform(.05,.23);h=size*.42;start=len(verts)
  for yy,scale in [(0,1),(h,.55)]:
   for k in range(5):aa=k*math.tau/5;verts.append((x+math.cos(aa)*size*scale,yy,z+math.sin(aa)*size*.72*scale))
  for k in range(5):faces.append((start+k,start+(k+1)%5,start+(k+1)%5+5,start+k+5))
  faces.append(tuple(range(start+5,start+10)))
 mesh('plateau near gravel clusters',verts,faces,stone)
 # Recognizable east-facing lion silhouette: shoulders, long paws, eroded face
 # and angular nemes, at the original OSM centre. This is not a survey scan.
 source=next(f for f in geo['features']if f['tags'].get('name:en')=='The Great Sphinx');ring=source['outer'][0];cx=(min(p[0]for p in ring)+max(p[0]for p in ring))/2;cz=(min(p[1]for p in ring)+max(p[1]for p in ring))/2
 sections=[(-36,1.0,.9,1.2),(-31,4.0,5.0,6.7),(-24,4.2,6.5,7.8),(-6,4.3,6.7,8.0),(6,4.8,7.0,8.6),(13,4.6,5.8,7.4),(18,1.8,1.8,4.2)];verts=[];faces=[];n=24
 for along,cy,ry,rz in sections:
  for k in range(n):a=k*math.tau/n;verts.append((cx+along,max(.1,cy+math.sin(a)*ry),cz+math.cos(a)*rz))
 for j in range(len(sections)-1):
  for k in range(n):a=j*n+k;b=j*n+(k+1)%n;faces.append((a,b,b+n,a+n))
 faces.extend([tuple(range(n-1,-1,-1)),tuple(range((len(sections)-1)*n,len(sections)*n))])
 mesh('Great Sphinx weathered lion body',verts,faces,stone)
 for dz in [-3.6,3.6]:
  for k in range(9):cube('Great Sphinx paw courses',cx+20+k*.5,.08+k*.22,cz+dz,22-k*1.4,4.4-k*.08,.3,stone)
  for zz in [-1.2,0,1.2]:cube('Great Sphinx toe groove',cx+30,.12,cz+dz+zz,2.0,.05,.10,e['wood'])
 neck=sphere('Great Sphinx eroded neck',cx+9,12.6,cz,1,stone,20,12);neck.scale=(3.6,4.0,3.8)
 head=sphere('Great Sphinx face mass',cx+12.5,16.5,cz,1,stone,24,16);head.scale=(3.4,3.5,3.5)
 # One closed nemes mass: the side flaps connect across the crown/back.
 # Separate floating side planes read as pointed ears from the playable west.
 vs=[];faces=[]
 for y,left,right,wide in [(11.5,5.5,11,6.8),(16.3,5.3,14.3,4.1),(19.5,8,13.5,2.7),(20.2,8.5,13.0,2.5)]:
  vs.extend([(cx+left,y,cz+wide),(cx+right,y,cz+wide),(cx+right,y,cz-wide),(cx+left,y,cz-wide)])
 for j in range(3):
  for k in range(4):faces.append(tuple(reversed((j*4+k,j*4+(k+1)%4,(j+1)*4+(k+1)%4,(j+1)*4+k))))
 faces.extend([tuple(range(4)),tuple(range(15,11,-1))]);mesh('Great Sphinx connected nemes',vs,faces,stone)
 cube('Great Sphinx forehead',cx+14.6,18.0,cz,1.1,5.9,1.1,stone);cube('Great Sphinx eroded mouth',cx+15.8,14.6,cz,.38,3.0,.42,stone)
 cube('Great Sphinx chin',cx+15.0,13.3,cz,1.35,3.7,1.05,stone)
 for side in [-1,1]:
  eyebrow=cube('Great Sphinx brow ridge',cx+15.2,17.1,cz+side*1.55,.4,2.0,.45,stone)
  ear=sphere('Great Sphinx ear',cx+12.0,16.4,cz+side*3.3,1,stone,12,8);ear.scale=(.75,1.1,.4)
 for side in [-1,1]:cube('Great Sphinx enclosure wall',cx,0,cz+side*13,84,1.2,1.8,stone)
 for i in range(18):
  along=-32+i*3.2;curve('Sphinx exposed body strata',[(cx+along,.8+(i%3)*.3,cz-7),(cx+along,1.0,cz+7)],stone,.10)
 # A side path allows optional viewing within the existing eastern walk limit.
 points=[[38,44],[95,64],[142,75]];vs=[]
 for i,(x,z)in enumerate(points):
  a=points[max(0,i-1)];b=points[min(len(points)-1,i+1)];dx=b[0]-a[0];dz=b[1]-a[1];length=math.hypot(dx,dz)
  for sign in [-1,1]:vs.append((x-sign*dz/length*1.5,.008,z+sign*dx/length*1.5))
 # Track faces already point upward in converted Blender axes.
 data=bpy.data.meshes.new('optional east track');data.from_pydata([(x,-z,y)for x,y,z in vs],[],[(0,1,3,2),(2,3,5,4)]);data.update();o=bpy.data.objects.new('EG optional Sphinx viewing track',data);bpy.context.collection.objects.link(o);data.materials.append(sand)
 if (ROOT/'public/assets/egypt/landmarks/sphinx-meshy-v1.glb').exists():
  for old in list(bpy.context.scene.objects):
   if old.name.startswith('EG Great Sphinx')and 'enclosure wall'not in old.name:bpy.data.objects.remove(old,do_unlink=True)
 meta['sceneryVersion']=4;meta['revision']='egypt-giza-v4';meta['egyptRuins']=ruins;meta['gizaLandscape']={'version':4,'outcrops':outcrops,'sphinxView':[142,0,75],'pyramidRepresentation':'Continuous distant faces with authored full-face masonry/normal atlases','referencePhotos':['giza-01.jpg','giza-05.jpg','giza-06.jpg'],'ruinsHeightAuthored':True}
 adoption=ROOT/'assets-src/meshy/giza-khufu-v1/adoption.json'
 if adoption.exists()and json.loads(adoption.read_text()).get('adopted'):
  task=json.loads((adoption.parent/'task.json').read_text());meta['revision']='egypt-giza-khufu-meshy-v1';meta['khufuMeshy']={'sourceTask':task['result'],'sourceKind':'Meshy 7.1; Blender normalization','sourceTextureResolution':'4k','sourceLedger':'data/sources/khufu-meshy-v1.json','targetCentre':[-90.0125,0,-308.4615],'mandatoryJourneyChanged':False};meta['gizaLandscape']['pyramidRepresentation']='Khufu: Meshy PBR masonry at recorded footprint; other pyramids: authored distant surfaces'
 return meta
