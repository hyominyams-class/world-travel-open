"""Three educational scene reconstructions. Landmark footprints use recorded OSM data.
Gameplay paths, facilities and farm/restaurant interiors are authored, not surveyed.
"""
import bpy,json,math,random,sys,os
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/egypt';SRC=ROOT/'assets-src/blender/egypt';OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(ROOT/'tools/blender'))
from egypt_scenery_v3 import stone_pyramid,upgrade
from egypt_giza_v4 import pyramid_surface,upgrade_giza
from giza_enrichment import enrich
random.seed(2601001)
def mat(name,c,rough=.9,metal=0):
 m=bpy.data.materials.new('EG '+name);m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 surface=next((key for key,terms in {'sand':['sand'],'limestone':['limestone','mudbrick'],'wood':['wood'],'canvas':['canvas'],'soil':['soil'],'plaster':['plaster','city facade'],'pavement':['pavement']}.items() if any(term in name for term in terms)),None)
 if surface:
  m['tile_m']=4 if surface in ['limestone','pavement'] else 3 if surface=='plaster' else 2
  for channel in ['base','normal']:
   folder='egypt-v3'if surface in ['limestone','sand','plaster','soil']else'egypt-v1'
   path=ROOT/f'assets-src/textures/{folder}/{surface}-{channel}.png';image=bpy.data.images.load(str(path),check_existing=True);node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=image
   if channel=='base':m.node_tree.links.new(node.outputs['Color'],p.inputs['Base Color'])
   else:
    image.colorspace_settings.name='Non-Color';normal=m.node_tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.25 if 'limestone course' in name else .45 if surface=='sand'else .65;m.node_tree.links.new(node.outputs['Color'],normal.inputs['Color']);m.node_tree.links.new(normal.outputs['Normal'],p.inputs['Normal'])
 return m
def surface_uv(o):
 if o.type!='MESH' or not o.data.materials:return
 if o.get('authored_uv'):return
 uv=o.data.uv_layers.get('UVMap')or o.data.uv_layers.new(name='UVMap')
 for poly in o.data.polygons:
  material=o.data.materials[min(poly.material_index,len(o.data.materials)-1)];scale=o.get('stone_course_m',0)*4 or(material.get('tile_m',2)if material else 2)
  normal=o.matrix_world.to_3x3()@poly.normal;axis=max(range(3),key=lambda i:abs(normal[i]));axes=[i for i in range(3)if i!=axis]
  for loop in poly.loop_indices:
   point=o.matrix_world@o.data.vertices[o.data.loops[loop].vertex_index].co;uv.data[loop].uv=(point[axes[0]]/scale,point[axes[1]]/scale)
def cube(name,x,y,z,w,d,h,m):
 # Direct mesh construction avoids quadratic operator/depsgraph work on the
 # many small window/market pieces. Object-local axes preserve later rotations.
 data=bpy.data.meshes.new(name);data.from_pydata([(a*w/2,b*d/2,c*h/2)for a,b,c in [(-1,-1,-1),(-1,-1,1),(-1,1,-1),(-1,1,1),(1,-1,-1),(1,-1,1),(1,1,-1),(1,1,1)]],[],[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)]);
 for poly in data.polygons:poly.flip()
 data.update();o=bpy.data.objects.new('EG '+name,data);bpy.context.collection.objects.link(o);o.location=(x,-z,y+h/2);o.data.materials.append(m);return o
def cylinder(name,x,y,z,r,h,m):
 n=16;verts=[(math.cos(i*math.tau/n)*r,math.sin(i*math.tau/n)*r,yy)for yy in [-h/2,h/2]for i in range(n)];faces=[(i,(i+1)%n,(i+1)%n+n,i+n)for i in range(n)]+[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))];data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update();o=bpy.data.objects.new('EG '+name,data);bpy.context.collection.objects.link(o);o.location=(x,-z,y+h/2);o.data.materials.append(m);return o
def sphere(name,x,y,z,r,m,segments=8,rings=4):
 verts=[(math.sin(j*math.pi/rings)*math.cos(i*math.tau/segments)*r,math.sin(j*math.pi/rings)*math.sin(i*math.tau/segments)*r,math.cos(j*math.pi/rings)*r)for j in range(rings+1)for i in range(segments)];faces=[]
 for j in range(rings):
  for i in range(segments):a=j*segments+i;b=j*segments+(i+1)%segments;faces.append((a,b,b+segments,a+segments))
 data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update();o=bpy.data.objects.new('EG '+name,data);bpy.context.collection.objects.link(o);o.location=(x,-z,y);o.data.materials.append(m);return o
def curve(name,points,m,r=.035):
 data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.bevel_depth=r;data.bevel_resolution=1;s=data.splines.new('POLY');s.points.add(len(points)-1)
 for p,(x,y,z)in zip(s.points,points):p.co=(x,-z,y,1)
 o=bpy.data.objects.new('EG '+name,data);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def bench(x,z):
 cube('bench seat',x,.46,z,2,.48,.08,wood);cube('bench back',x,.6,z+.22,2,.06,.55,wood)
 for dx in [-.78,.78]:cube('bench foot',x+dx,0,z,.08,.35,.46,iron)
def table(x,z,w=1.4,d=.75):
 cube('table top',x,.76,z,w,d,.055,wood)
 for dx in [-w*.42,w*.42]:
  for dz in [-d*.4,d*.4]:cube('table leg',x+dx,0,z+dz,.07,.07,.76,wood)
def chair(x,z):
 cube('chair seat',x,.43,z,.5,.52,.06,wood);cube('chair back',x,.5,z+.22,.5,.065,.63,wood)
 for dx in [-.2,.2]:
  for dz in [-.2,.2]:cube('chair leg',x+dx,0,z+dz,.045,.045,.43,wood)
def awning(x,z,width,depth,side=1,height=3):
 # Sagging cloth profile, striped tile, scalloped edge and visible timber supports.
 verts=[];faces=[]
 for i in range(9):
  along=i/8;yy=height-.12*math.sin(along*math.pi)-along*.22
  for dz in [-depth/2,depth/2]:verts.append((x-side*width*along,-(z+dz),yy))
 for i in range(8):faces.append((i*2,i*2+1,i*2+3,i*2+2))
 mesh=bpy.data.meshes.new('awn cloth');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('EG striped shop awning',mesh);bpy.context.collection.objects.link(o);o.data.materials.append(canvas)
 for dz in [-depth*.45,depth*.45]:curve('awning brace',[(x,height-.3,z+dz),(x-side*width,height-.22,z+dz)],wood,.045)
 for i in range(int(depth/.32)):
  zz=z-depth/2+i*.32+.16;cube('awning valance',x-side*width,height-.48,zz,.035,.34,.26,canvas)
def plant(name,x,z,size=.5):
 # Curved broad crop leaves with a raised midrib; the old four-corner blades
 # read as folded paper in the playable irrigation/photo view.
 verts=[];faces=[]
 for k in range(6):
  angle=k*math.tau/6+random.random()*.3;length=size*(.75+random.random()*.4);start=len(verts)
  for j in range(5):
   t=j/4;wide=math.sin(t*math.pi)**.8*size*.22;cx=x+math.cos(angle)*length*t;cz=z+math.sin(angle)*length*t;yy=.045+math.sin(t*math.pi*.86)*size*.7
   for sign in [-1,1]:verts.append((cx-math.sin(angle)*wide*sign,-(cz+math.cos(angle)*wide*sign),yy-wide*.10))
  for j in range(4):a=start+j*2;faces.append((a,a+2,a+3,a+1))
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('EG '+name,mesh);bpy.context.collection.objects.link(o);o.data.materials.append(leaf)
def terrain(name,cx,cz,sx,sz,amp,base,m,n=32):
 verts=[];faces=[]
 for j in range(n+1):
  for i in range(n+1):
   x=cx+sx*(i/n-.5);z=cz+sz*(j/n-.5);height=base+amp*(.45*math.sin(x*.017+z*.008)+.25*math.cos(z*.027-x*.003)+.15*math.sin(x*.04+z*.04));verts.append((x,-z,height))
 for j in range(n):
  for i in range(n):a=j*(n+1)+i;faces.append((a,a+1,a+n+2,a+n+1))
 data=bpy.data.meshes.new(name);data.from_pydata(verts,[],[tuple(reversed(f))for f in faces]);data.update();o=bpy.data.objects.new('EG '+name,data);bpy.context.collection.objects.link(o);o.data.materials.append(m)
def pyramid(name,x,z,width,height,base=0,casing=False):
 if zone=='giza':return pyramid_surface(name,x,z,width,height,base,casing,stone_variants+[limestone])
 return stone_pyramid(name,x,z,width,height,base,casing,stone_variants+[limestone])
def export(zone,meta):
 # Merge opaque decorative geometry by material while retaining interactive/photo identities.
 groups={}
 for o in list(bpy.context.scene.objects):
  if o.type=='CURVE':bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o.select_set(False)
 bpy.context.view_layer.update()
 if zone=='siwa':
  meta['egyptResidents']=meta['egyptResidents'][1:]+[{'id':'siwa-palm-weaver','model':4,'role':'worker','at':[26,-38],'yaw':3.141593,'behavior':'work'}]
 if zone=='giza':
  for o in bpy.context.scene.objects:
   if o.type=='MESH' and (o.name.startswith('shelter ') or o.name.startswith('door stone jamb') or o.name.startswith('water station') or (o.name.startswith('bench') and abs(o.location.x+24)<2 and abs(o.location.y-66)<2)):
    o.location.x+=120;o.location.y-=168
  for c in meta['colliders']:
   if -29<=c['x']<=-11 and -69<=c['z']<=-55:c['x']+=120;c['z']+=168
  meta['shelterRevision']='edge-v2'
 for o in bpy.context.scene.objects:
  if o.type=='MESH':surface_uv(o)
 for o in bpy.context.scene.objects:
  if o.type=='MESH'and not any(k in o.name for k in ['Pyramid','Irrigation wheel','Irrigation flow','Ground']):groups.setdefault(tuple(m.name for m in o.data.materials),[]).append(o)
 for key,objects in groups.items():
  if len(objects)<2:continue
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name='EG '+zone+' scenery '+key[0]
 # Normal-map tangents need explicit triangles, including terrain quads.
 for o in bpy.context.scene.objects:
  if o.type=='MESH':
   bpy.context.view_layer.objects.active=o;modifier=o.modifiers.new('Export triangles','TRIANGULATE');bpy.ops.object.modifier_apply(modifier=modifier.name)
 folder=SRC/('scenery-v4'if zone=='giza'else'scenery-v3');folder.mkdir(parents=True,exist_ok=True)
 bpy.ops.wm.save_as_mainfile(filepath=str(folder/(zone+('-v4.blend'if zone=='giza'else'-v3.blend'))))
 bpy.ops.export_scene.gltf(filepath=str(OUT/(zone+'.glb')),export_format='GLB',export_yup=True,export_animations=False,export_tangents=True,export_lights=False,export_cameras=False)
 meta.update({'id':'eg_'+zone,'revision':meta.get('revision','egypt-scenery-v3'),'glb':'/assets/egypt/'+zone+'.glb','floorY':0,'collisionPolygons':[],'signs':[],'provenance':{'geography':'OpenStreetMap recorded 2026-10-01; ODbL; landmark footprint placement only','layout':'Authored educational corridor; facilities and generic facades are not measured reconstructions','referenceLedger':'data/sources/egypt-photo-ledger.json','surfaceLedger':'reports/EGYPT_SURFACES.json'}})
 (OUT/(zone+'.json')).write_text(json.dumps(meta,indent=2)+'\n')
 if os.environ.get('EGYPT_SKIP_REFERENCE_RENDERS')=='1':
  print('EGYPT_PLACE',zone,'exported; game-camera QA replaces source renders',flush=True);return
 # Include the same normalized vegetation in reference renders. Runtime loads the
 # shared GLBs separately; trees are intentionally absent from the place export.
 for tree in meta.get('egyptTrees',[]):
  before=set(bpy.context.scene.objects);bpy.ops.import_scene.gltf(filepath=str(OUT/f'models/{tree["slug"]}-v1.glb'));created=set(bpy.context.scene.objects)-before
  p=tree['position'];root=bpy.data.objects.new('PREVIEW '+tree['prefix'],None);bpy.context.collection.objects.link(root);root.location=(p[0],-p[2],p[1]);root.scale=(tree['height'],)*3;root.rotation_euler[2]=-tree['yaw']
  for node in created:
   if node.parent not in created:node.parent=root
 # Fixed-camera source renders for later game/target comparison.
 scene=bpy.context.scene;scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=1280;scene.render.resolution_y=720;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.world=bpy.data.worlds.new('EG world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.55,.67,.76,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.7
 sun_data=bpy.data.lights.new('EG daylight','SUN');sun_data.energy=3;sun_data.angle=.03;sun=bpy.data.objects.new('EG daylight',sun_data);bpy.context.collection.objects.link(sun);sun.rotation_euler=(.52,-.35,-.5)
 cam_data=bpy.data.cameras.new('EG reference camera');cam=bpy.data.objects.new('EG reference camera',cam_data);bpy.context.collection.objects.link(cam);scene.camera=cam;cam_data.lens=24
 for view in meta['views']:
  p=view['position'];t=view['target'];cam.location=(p[0],-p[2],p[1]);target=Vector((t[0],-t[2],t[1]));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();path=ROOT/f'output/egypt/places/{zone}-{view["id"]}.png';path.parent.mkdir(parents=True,exist_ok=True);scene.render.filepath=str(path);bpy.ops.render.render(write_still=True)
 print('EGYPT_PLACE',zone,len([o for o in scene.objects if o.type=='MESH']),flush=True)
for zone in sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else ['giza','siwa','cairo']:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 sand=mat('sand',(.60,.47,.30));limestone=mat('limestone',(.73,.65,.49));wood=mat('aged wood',(.25,.17,.085));iron=mat('iron',(.13,.15,.14),.45,.55);canvas=mat('canvas',(.81,.75,.61));soil=mat('soil',(.27,.23,.12));leaf=mat('crop leaves',(.16,.30,.07));water=mat('irrigation water',(.10,.26,.22),.16);plaster=mat('plaster',(.73,.66,.53));blue=mat('shutters',(.18,.29,.29));dark=mat('door recess',(.09,.075,.055));brick=mat('mudbrick',(.48,.36,.22));paving=mat('pavement',(.65,.58,.45));stone_variants=[mat('limestone course '+str(i),(.59+i*.014,.48+i*.014,.32+i*.014))for i in range(8)]
 colliders=[]
 def solid(name,x,y,z,w,d,h,m):
  o=cube(name,x,y,z,w,d,h,m);colliders.append({'x':x,'z':z,'width':w,'depth':d});return o
 if zone=='giza':
  cube('Ground',-100,-.14,0,2700,2500,.14,sand);terrain('desert ridges',-300,780,2400,1000,11,-2,sand);terrain('plateau edge',-760,-500,900,1300,5,-1,limestone)
  geo=json.loads((ROOT/'data/processed/geo/egypt/giza.json').read_text());keys={'Great Pyramid of Giza':('Khufu',138.8,0,False),'Pyramid of Khafre':('Khafre',136,3,True),'Pyramid of Menkaure':('Menkaure',66,6,False)}
  for f in geo['features']:
   title=f['tags'].get('name:en','')
   if title in keys:
    points=f['outer'][0];xs=[p[0]for p in points];zs=[p[1]for p in points];name,h,b,c=keys[title];pyramid(name,(max(xs)+min(xs))/2,(max(zs)+min(zs))/2,max(max(xs)-min(xs),max(zs)-min(zs)),h,b,c)
   elif title in ['Pyramid of Hetepheres I','Pyramid of Henutsen princess']:
    p=f['outer'][0];pyramid(title,(max(v[0]for v in p)+min(v[0]for v in p))/2,(max(v[1]for v in p)+min(v[1]for v in p))/2,46,29)
  for x in range(-280,190,27):
   for z in [-147,-171]:cube('mastaba remains',x,0,z,16,9,1.2+random.random()*1.6,stone_variants[random.randrange(8)])
  solid('prepare counter',31,0,59,2.1,.6,.9,wood)
  for x,z in [(16,64),(25,64),(16,73),(25,73)]:solid('shade post',x,0,z,.16,.16,3.1,wood)
  # awning() takes its attachment edge, not its centre. Edge26-width11 places
  # the cloth at x15..26, centred20.5, with margin around the study point20,68.
  awning(26,68.5,11,9,1,3.1);bench(22,71)
  for x in [17,20,23]:curve('shade cross beam',[(x,3.0,64),(x,3.0,73)],wood,.055)
  cube('prepare mat',30,.005,60,3.5,2.5,.01,canvas)
  solid('shelter back',-20,0,-68,16,.24,3.4,limestone);solid('shelter left',-28,0,-62,.25,12,3.4,limestone)
  # East window permits a sheltered/outside comparison.
  solid('shelter right sill',-12,0,-62,.25,12,1.05,limestone);cube('shelter right lintel',-12,2.65,-62,.25,12,.75,limestone)
  for z in [-67,-62,-57]:solid('shelter window mullion',-12,1.05,z,.25,.3,1.6,limestone)
  solid('shelter front left',-25,0,-56,6,.24,3.4,limestone);solid('shelter front right',-15,0,-56,6,.24,3.4,limestone);cube('shelter roof',-20,3.4,-62,16,12,.18,limestone);solid('water station',-23,0,-62,1.5,.7,.87,wood);bench(-24,-66)
  cube('shelter paving',-20,.001,-62,15.6,11.5,.025,paving)
  for x in [-26,-23,-20,-17,-14]:cube('shelter roof beam',x,3.12,-62,.16,11.5,.20,wood)
  for z in [-66.4,-64.5,-60.2,-58.2]:
   for y in [1.25,1.6,1.95,2.3]:cube('shelter window lattice',-12.08,y,z,.04,.85,.035,wood)
  for x in [-22.2,-17.8]:cube('door stone jamb',x,0,-55.8,.35,.6,3.38,limestone)
  cube('shelter door lintel',-20,3.0,-55.8,4.7,.6,.4,limestone)
  for x,z in [(-62,15),(-145,-46)]:cylinder('viewpoint stone',x,0,z,.5,.5,limestone)
  for i in range(95):
   x=random.uniform(-350,180);z=random.uniform(-180,165)
   if -225<x<145 and -96<z<141:continue
   bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(x,-z,.2));o=bpy.context.object;o.name='EG plateau rock';o.scale=(random.uniform(.3,1.2),random.uniform(.3,.8),random.uniform(.15,.4));o.data.materials.append(limestone)
  meta={'spawn':[0,0,115],'lookAt':[-90,40,-310],'walkBounds':{'minX':-220,'maxX':150,'minZ':-95,'maxZ':140},'colliders':colliders,'meterPosition':[0,1.65,102],'views':[{'id':'arrival','position':[0,1.6,102],'target':[-96,40,-310]},{'id':'riding','position':[-140,3.2,-36],'target':[-96,50,-310]}]}
 elif zone=='siwa':
  cube('Ground',0,-.1,0,850,800,.1,sand);terrain('oasis limestone ridge',0,-240,900,240,16,8,limestone)
  for side in [-1,1]:solid('farm boundary',side*48,0,11,.6,298,1.8,brick)
  for x,z in [(-30,43),(-30,-5),(14,-30),(27,-23),(29,-56),(-30,-60),(14,-104),(27,-96)]:
   cube('irrigated soil bed',x,.005,z,15,15,.015,soil)
   for i in range(11):
    cube('raised soil furrow',x-6+i*1.15,.025,z,.7,14,.035,soil)
    for j in range(12):
     xx=x-6+i*1.15;zz=z-6.5+j*1.18;plant('irrigated leafy crop',xx+random.uniform(-.14,.14),zz+random.uniform(-.14,.14),.34+random.random()*.12)
  # A real opening, not the former black disk covering the water surface.
  for i in range(20):
   angle=i*math.tau/20;x=-16+math.cos(angle)*1.17;z=47+math.sin(angle)*1.17;o=cube('well stone rim',x,0,z,.41,.46,.78,limestone);o.rotation_euler[2]=-angle
  cylinder('well groundwater',-16,.48,47,.96,.012,water)
  curve('well rope',[(-16,1.25,47),(-16,.53,47)],wood,.016)
  cube('well support',-16,.82,47,.18,2.8,.13,wood);curve('well pump pipe',[(-16,.9,47),(-16,1.4,47),(-15,1.4,47),(-15,.20,42)],iron,.09)
  curve('Irrigation flow spout',[(-15,.20,42),(-15,.09,41.5)],water,.058)
  for z0,z1 in [(42,22),(22,-8),(-8,-48)]:
   centre=(z0+z1)/2;length=abs(z1-z0)
   cube('irrigation channel bed',-15,-.03,centre,1.25,length,.1,limestone)
   for x in [-15.7,-14.3]:
    for zz in range(int(min(z0,z1)),int(max(z0,z1)),1):cube('irrigation stone bank',x,.0,zz+.5,.25,.96,.21+random.random()*.04,limestone)
   cube('Irrigation flow main',-15,.07,centre,1.12,length,.025,water)
  cube('Irrigation flow crop branch',.5,.05,-24,31,.42,.018,water);cube('channel crop bank',.5,0,-24,31,.13,.12,limestone)
  # The photographed bed receives water through a second visible branch. It is
  # the same authored irrigation event, not instantaneous crop growth.
  cube('Irrigation flow photo branch',4,.05,-62,38,.42,.018,water)
  for z in [-62.35,-61.65]:cube('photo bed channel bank',4,0,z,38,.16,.16,limestone)
  cube('Irrigation flow photo bed inlet',23,.05,-55.5,.42,13,.018,water)
  for x in [22.65,23.35]:cube('photo bed inlet bank',x,0,-55.5,.16,13,.16,limestone)
  cube('Irrigation gate',-15,0,22,.85,.12,.4,iron);cylinder('Irrigation gate support',-15,.3,22,.06,.6,iron)
  bpy.ops.mesh.primitive_torus_add(major_segments=20,minor_segments=6,location=(-15,-23,1.0),major_radius=.22,minor_radius=.018);wheel=bpy.context.object;wheel.name='EG Irrigation wheel';wheel.rotation_euler[0]=math.pi/2;wheel.data.materials.append(iron)
  for zz in [-14.8,-14.4,-14,-13.6,-13.2]:cube('footbridge planks',-15,.014,zz,3,.38,.07,wood)
  table(31,-112);cube('date basket',31,.82,-112,.35,.28,.065,wood);bench(34,-116)
  for x,z in [(-43,58),(-41,-65),(43,-50),(44,31)]:
   solid('garden mudbrick hut',x,0,z,4,6,2.5,brick);cube('garden hut roof',x,2.5,z,4.4,6.4,.16,wood);cube('hut door recess',x+(-2.01 if x>0 else 2.01),0,z,.045,1.1,1.9,dark)
  trees=[]
  for i,(x,z)in enumerate([(x,z)for x in [-37,-25,6,18,34]for z in [122,95,55,28,2,-22,-48,-74,-100,-126]]):
   if abs(x+15)<3:continue
   trees.append({'slug':'date-palm','position':[x,0,z],'height':.92+(i%5)*.035,'yaw':i*2.3,'prefix':'EG Oasis Palm Photo'if x==18 and z==-74 else 'EG Oasis Palm'})
  for i,(x,z)in enumerate([(-32,13),(-30,-38),(8,-26),(36,-35),(10,40),(35,12)]):trees.append({'slug':'olive-tree','position':[x,0,z],'height':1,'yaw':i,'prefix':'EG Oasis Olive'})
  # Denser groves behind the educational corridor, keeping every interaction and
  # the photographed palm clear. These are authored plantings, not mapped trees.
  for i,(x,z)in enumerate([(x,z)for x in [-51,-36,-21,-6,9,24,39,54]for z in [-149,-169]]+[(-42,z)for z in [44,15,-12,-40,-68,-105]]+[(44,z)for z in [44,15,-12,-40,-68,-105]]):
   trees.append({'slug':'date-palm','position':[x+random.uniform(-2,2),0,z+random.uniform(-2,2)],'height':.85+random.random()*.25,'yaw':i*1.7,'prefix':'EG Oasis Background Palm'})
  meta={'spawn':[0,0,140],'lookAt':[0,2,100],'walkBounds':{'minX':-46,'maxX':46,'minZ':-138,'maxZ':160},'colliders':colliders,'meterPosition':[0,1.65,125],'egyptTrees':trees,'views':[{'id':'source','position':[-12,1.6,46],'target':[-16,.8,42]},{'id':'farm','position':[24,1.6,-45],'target':[18,6,-65]}]}
 else:
  cube('Ground',0,-.1,0,800,900,.1,paving)
  wall_mats=[mat('city facade '+str(i),(.60+i*.018,.53+i*.016,.42+i*.014))for i in range(7)]
  frontages=[]
  for side in [-1,1]:
   for i,z in enumerate(range(-135,141,18)):
    front=12 if side<0 and -35<z<60 else 7.8+((i*3+(2 if side>0 else 0))%5)*.65
    x=side*(front+6);h=[8.7,13.2,10.6,15.0,9.4,11.8,14.1][i%7];w=12;d=15.2+(i%3)*.65
    body=solid('neighbourhood building',x,0,z,w,d,h,wall_mats[i%7]);facade_x=x-side*6.06
    frontages.append({'side':side,'z':z,'x':facade_x,'height':h})
    if side<0 and -35<z<60:
     verts=[v.co[:]for v in body.data.vertices];faces=[list(f.vertices)for f in body.data.polygons if f.normal.x<.9];body.data.clear_geometry();body.data.from_pydata(verts,[],faces);body.data.update()
     cube('breakfast upper frontage',facade_x,3,z,.20,d,h-3,wall_mats[i%7])
    cube('shop recess',facade_x,0,z,.045,5,3,dark);cube('shop shutter',facade_x-side*.02,.25,z+5,.045,2,2.55,blue)
    awning(facade_x,z,2.5,7,side,3.2)
    for y in [.35,2.82]:cube('shop stone surround',facade_x-side*.08,y,z,.22,5.5,.16,limestone)
    for zz in [-2.65,2.65]:cube('shop stone pier',facade_x-side*.08,0,z+zz,.28,.22,3.0,limestone)
    for y in [3.1,6.0,h-.5]:cube('facade cornice',facade_x-side*.14,y,z,.32,d+.4,.20,limestone)
    # Different working shop fronts, using generic produce, cookware and woven fabric.
    if i%3==0:
     for shelf in [.4,1.1,1.8]:
      cube('shop shelf',facade_x+.35*side,shelf,z,1.2,4.5,.065,wood)
      for j in range(5):cylinder('market pottery',facade_x+.25*side,shelf+.03,z-1.8+j*.85,.17,.22,wood)
    elif i%3==1:
     for j in range(5):cube('hanging textiles',facade_x-side*.10,.30,z-1.8+j*.85,.06,.64,2.0,canvas)
    else:
     cube('shop display bench',facade_x-side*.45,.65,z,1,4,.1,wood)
     for j in range(6):cylinder('copper cookware',facade_x-side*.4,.75,z-1.5+j*.6,.18,.16,iron)
    for level in range(1,int(h/3)):
     for dz in [-5,0,5]:
      cube('window recess',facade_x,level*3+.3,z+dz,.03,1.35,1.7,dark)
      for yy in [level*3+.22,level*3+2.0]:cube('window stone trim',facade_x-side*.06,yy,z+dz,.14,1.7,.13,limestone)
      for shift in [-.42,.42]:cube('window shutter',facade_x-side*.035,level*3+.3,z+dz+shift,.05,.39,1.7,blue)
      for yy in [level*3+.55,level*3+.9,level*3+1.25,level*3+1.6]:cube('shutter slat',facade_x-side*.09,yy,z+dz,.055,1.35,.055,wood)
      if level==2:
       cube('balcony floor',facade_x-side*.5,level*3+.2,z+dz,1.05,2,.12,limestone)
       for dz2 in [-.85,-.42,0,.42,.85]:cube('balcony iron rail',facade_x-side*1,level*3+.32,z+dz+dz2,.035,.035,.7,iron)
       cube('balcony rail top',facade_x-side*1,level*3+1.0,z+dz,.04,1.85,.04,iron)
    cube('parapet',x,h,z,w,d,.42,wall_mats[i%7])
    for dx,dz in [(side*2,4),(-side*3,-3)]:
     cylinder('roof water tank',x+dx,h+.5,z+dz,.60,1.4,iron)
    if i%4==0:
     for dz in [-4,3]:
      cube('timber bay bottom',facade_x-side*.45,6.1,z+dz,1.0,2.3,.14,wood);cube('timber bay top',facade_x-side*.45,8.3,z+dz,1.0,2.3,.14,wood)
      for zz in [dz-1.05,dz+1.05]:cube('timber bay upright',facade_x-side*.9,6.1,z+zz,.06,.06,2.2,wood)
      for yy in [6.4,6.7,7,7.3,7.6,7.9,8.2]:cube('timber bay lattice',facade_x-side*.9,yy,z+dz,.05,2.2,.035,wood)
      for zz in range(-7,8):cube('timber bay lattice upright',facade_x-side*.9,6.2,z+dz+zz*.14,.04,.035,2.0,wood)
  # Breakfast shop occupies an authored alcove along the same open pedestrian corridor.
  awning(-12,1,7,28,-1,3.4);solid('breakfast counter',-10.8,0,12,1.8,2,.95,wood)
  cylinder('ful cooking pot',-10.8,.95,12,.36,.48,iron);cylinder('cooking pot lid',-10.8,1.43,12,.37,.045,iron)
  table(-8,-6,1.25,.9);chair(-7,-6);chair(-9,-6)
  for x,z in [(-8,-17),(-9,0)]:table(x,z);chair(x+1,z)
  for x,z in [(8.2,78),(-8.8,98),(8.2,-69),(-8.8,-93)]:bench(x,z)
  for x,z in [(-9.2,54),(8.8,19),(8.8,-43)]:
   cube('market crate',x,0,z,1.2,.8,.65,wood)
   for i in range(12):
    sphere('market produce',x+(i%4-.5)*.2,.68,z-(i//4-.5)*.2,.10,leaf)
  for side in [-1,1]:
   for z in [-100,-40,40,100]:cylinder('street lamp pole',side*9,0,z,.07,4.2,iron);cube('street lamp shade',side*9,4.2,z,.4,.4,.35,iron)
  # Authored skyline and planted pocket corners break the former empty vanishing point.
  solid('stone courtyard behind street',-26,0,32,20,28,12,limestone)
  cylinder('minaret shaft behind street',-22,12,32,1.9,15,limestone);cylinder('minaret balcony',-22,26,32,2.4,.65,limestone);cylinder('minaret upper',-22,27,32,1.25,8,limestone)
  o=sphere('authored minaret crown',-22,35.6,32,1,limestone,20,10);o.scale=(1.45,1.45,2.0)
  trees=[]
  for i,z in enumerate([92,60,32,-38,-72,-105]):
   x=10.4 if i%2==0 else -10.4;cube('street planter',x,0,z,2.4,2.6,.38,limestone);trees.append({'slug':'date-palm'if i%2==0 else'olive-tree','position':[x,.4,z],'height':.8 if i%2==0 else .75,'yaw':i*2.2,'prefix':'EG Cairo Street Tree'})
  meta={'spawn':[0,0,135],'lookAt':[0,2,68],'walkBounds':{'minX':-11.5,'maxX':11.5,'minZ':-136,'maxZ':145},'colliders':colliders,'meterPosition':[0,1.65,110],'egyptTrees':trees,'frontages':frontages,'views':[{'id':'street','position':[0,1.6,110],'target':[-5,2,68]},{'id':'meal','position':[-5,1.6,-4],'target':[-8,.9,-6]}]}
 meta=upgrade(zone,globals(),meta)
 if zone=='giza':meta=enrich(upgrade_giza(globals(),meta))
 export(zone,meta)
