"""Authored office facade modules on the verified OSM footprint. No base-city rebuild.
Blender -b --python-exit-code 1 --python tools/blender/build_architecture_office.py -- --sample
"""
import bpy, bmesh, json, math, hashlib, sys
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'output/architecture-quality-v1/candidates'; OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/architecture-quality-v1'; SRC.mkdir(parents=True,exist_ok=True)
ID=sys.argv[sys.argv.index('--id')+1] if '--id' in sys.argv else 'osm-way-223165014'
record=json.loads((OUT/f'{ID}-ownership.json').read_text())
building=record['building']
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system='METRIC';bpy.context.scene.unit_settings.scale_length=1
M={};batches={};windows=[];CURRENT_LOD=0
def material(name,color,rough=.7,metal=0,alpha=1,emit=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,alpha);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,alpha);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal;bs.inputs['Alpha'].default_value=alpha
 if alpha<1:m.surface_render_method='DITHERED'
 if emit:bs.inputs['Emission Color'].default_value=(1,.72,.40,1);bs.inputs['Emission Strength'].default_value=emit
 M[name]=m;return m
palette=[(.64,.65,.63),(.57,.58,.55),(.61,.58,.52),(.52,.57,.58)]
material('ARCH ceramic cladding',palette[int(hashlib.sha256(ID.encode()).hexdigest()[:8],16)%4] if '--id' in sys.argv else palette[0],.76)
material('ARCH anodized frame',(.13,.16,.17),.27,.75)
material('ARCH dielectric glazing',(.47,.57,.61),.13,0,.30)
for state,emission in [('off',0),('dim',.06),('bright',.26)]:material('ARCH shade '+state,(.61,.59,.52),.9,emit=emission)
material('ARCH partition oak',(.23,.16,.105),.7)
for state,emission in [('off',0),('dim',.20),('bright',.75)]:
 m=material('ARCH room '+state,(1,1,1),.9,emit=emission)
 color=m.node_tree.nodes.new('ShaderNodeVertexColor');color.layer_name='Surface color'
 m.node_tree.links.new(color.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
for state,emission in [('off',0),('dim',.12),('bright',.4)]:
 m=material('ARCH far glazing '+state,(1,1,1),.22,.1,emit=emission)
 color=m.node_tree.nodes.new('ShaderNodeVertexColor');color.layer_name='Surface color'
 m.node_tree.links.new(color.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
# Existing CC0 microdetail, physically sized UVs; no new media downloads.
m=M['ARCH ceramic cladding'];bs=m.node_tree.nodes.get('Principled BSDF')
normal_file=ROOT/'assets-src/textures/cc0/cafe-v2/light-microcement/Concrete048_1K-JPG_NormalGL.jpg'
tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(normal_file));tex.image.colorspace_settings.name='Non-Color'
n=m.node_tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.12
m.node_tree.links.new(tex.outputs['Color'],n.inputs['Color']);m.node_tree.links.new(n.outputs['Normal'],bs.inputs['Normal'])
def emit_geo(role,verts,faces,mat,color=(1,1,1,1)):
 key=(CURRENT_LOD,role,mat);v,f,c=batches.setdefault(key,([],[],[]));base=len(v)
 v.extend(verts);f.extend(tuple(base+i for i in face) for face in faces);c.extend([color]*len(verts))
def face_basis(a,b,area):
 along=(Vector(b)-Vector(a)).normalized();out=Vector((along.y,-along.x))*(1 if area>0 else -1)
 return along,out
def facade(a,b,area,cols,rows,lod=0,edge=0,sample=False):
 along,out=face_basis(a,b,area);length=(Vector(b)-Vector(a)).length;pitch=length/cols;height=rows*3.5+2.05 if sample else building['heightM']
 def p(u,h,d):
  q=Vector(a)+along*u+out*d
  return (q.x,-q.y,h) # glTF X/Z footprint -> Blender X/Y/Z
 def plane(role,points,mat,color=(1,1,1,1),normal=(0,0,1)):
  vs=[p(*v) for v in points]
  expected=Vector((along.x,-along.y,0))*normal[0]+Vector((0,0,1))*normal[1]+Vector((out.x,-out.y,0))*normal[2]
  cross=(Vector(vs[1])-Vector(vs[0])).cross(Vector(vs[2])-Vector(vs[0]))
  emit_geo(role,vs,[(0,1,2,3) if cross.dot(expected)>0 else (3,2,1,0)],mat,color)
 def quad(role,u0,u1,h0,h1,d,mat,color=(1,1,1,1)):
  plane(role,[(u0,h0,d),(u1,h0,d),(u1,h1,d),(u0,h1,d)],mat,color)
 def box(role,u,h,d,w,hh,depth,mat,color=(1,1,1,1)):
  frame='frames' in role or role=='central mullions'
  if frame and lod>0:
   quad(role,u-w/2,u+w/2,h-hh/2,h+hh/2,d+depth/2,mat,color);return
  vs=[p(u+sx*w/2,h+sy*hh/2,d+sz*depth/2) for sx,sy,sz in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
  fs=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
  if frame:fs=[fs[i] for i in ([1,3,5] if hh>w else [1,2,4])]
  if Vector((along.x,-along.y,0)).cross(Vector((0,0,1))).dot(Vector((out.x,-out.y,0)))<0:fs=[tuple(reversed(f)) for f in fs]
  emit_geo(role,vs,fs,mat,color)
 glass_width=min(2.25*(length/math.hypot((b[0]-a[0])/.78,b[1]-a[1])),pitch-.28)
 if sample:
  a0,b0=building['ringXZ'][:2];ratio=math.dist(a0,b0)/math.hypot((b0[0]-a0[0])/.78,b0[1]-a0[1]);glass_width=min(2.25*ratio,pitch-.25*ratio)
 win_h=2.35;bottom=2.625
 # Far silhouette has an opaque shell; near/middle retain real apertures.
 entry=not sample and edge==0
 entry_u=(cols//2+.5)*pitch
 if lod==2:
  quad('far shell',0,length,0,height,0,'ARCH ceramic cladding')
 else:
  for col in range(cols+1):
   u=col*pitch;width=(pitch-glass_width) if 0<col<cols else (pitch-glass_width)/2
   box('wall piers',u+((width/2) if col==0 else (-width/2) if col==cols else 0),height/2,-.20,width,height,.40,'ARCH ceramic cladding')
  for floor in range(rows+1):
   low=0 if floor==0 else (floor-1)*3.5+bottom+win_h
   high=height if floor==rows else floor*3.5+bottom
   if high<=low:continue
   spans=[(0,length,low,high)]
   if entry and floor==0:
    spans=[(0,entry_u-1.06,low,high),(entry_u+1.06,length,low,high),(entry_u-1.06,entry_u+1.06,2.48,high)]
   for left,right,lo,hi in spans:
    if right>left and hi>lo:box('floor spandrels',(left+right)/2,(lo+hi)/2,-.20,right-left,hi-lo,.40,'ARCH ceramic cladding')
 for floor in range(rows):
  h0=floor*3.5+bottom;h1=h0+win_h
  for col in range(cols):
   u=(col+.5)*pitch;w=glass_width
   seed=int(hashlib.sha256(f'{ID}:{edge}:{floor}:{col//3}'.encode()).hexdigest()[:8],16)
   reference_sample=sample or (edge==0 and floor<3 and col<3)
   variant=(floor*3+col)%4 if reference_sample else seed%4
   night=['off','dim','bright'][(floor+col)%3] if reference_sample else ('off' if seed%10<5 else 'dim' if seed%10<8 else 'bright')
   tint=[(.055,.070,.08,1),(.31,.32,.29,1),(.17,.19,.19,1),(.13,.16,.17,1)][variant]
   key=f'{ID}:e{edge}:f{floor}:c{col}'
   windows.append({'id':key,'lod':lod,'edge':edge,'floor':floor,'column':col,'style':variant,'night':night,'center':[(Vector(a)+along*u).x,(h0+h1)/2,(Vector(a)+along*u).y]})
   frame_depth=.055 if lod==2 else -.065
   # Full-sized metal frame with real reveal depth, shared per-material batches.
   for side in [-1,1]:box('vertical metal frames',u+side*(w/2-.028),(h0+h1)/2,frame_depth,.056,win_h,.16,'ARCH anodized frame')
   for hh in [h0+.028,h1-.028]:box('horizontal metal frames',u,hh,frame_depth,w,.056,.16,'ARCH anodized frame')
   box('central mullions',u,(h0+h1)/2,frame_depth-.015,.034,win_h,.12,'ARCH anodized frame')
   if lod==2:
    color=[(.11,.17,.20,1),(.29,.31,.29,1),(.21,.25,.25,1),(.17,.21,.22,1)][variant]
    quad('far window',u-w/2+.058,u+w/2-.058,h0+.06,h1-.06,.025,'ARCH far glazing '+night,color)
    continue
   quad('recessed glass',u-w/2+.058,u+w/2-.058,h0+.06,h1-.06,-.17,'ARCH dielectric glazing')
   depth=-.92 if lod==0 else -.62
   quad('interior back',u-w/2,u+w/2,h0,h1,depth,'ARCH room '+night,tint)
   for side in [-1,1]:
    x=u+side*w/2
    plane('interior reveal',[(x,h0,depth),(x,h0,-.4),(x,h1,-.4),(x,h1,depth)],'ARCH room '+night,(.11,.12,.12,1),(-side,0,0))
   for hh,sign in [(h0,1),(h1,-1)]:
    plane('interior floor ceiling',[(u-w/2,hh,depth),(u+w/2,hh,depth),(u+w/2,hh,-.4),(u-w/2,hh,-.4)],'ARCH room '+night,(.19,.20,.18,1),(0,sign,0))
   if variant==1:
    quad('roller shade',u-w/2+.07,u+w/2-.07,h0+.30,h1-.07,-.37,'ARCH shade '+night)
   elif variant==2:
    for slat in range(7):quad('half lowered blinds',u-w/2+.075,u+w/2-.075,h1-.155-slat*.145,h1-.085-slat*.145,-.36,'ARCH shade '+night)
   elif variant==3:
    box('partial interior partition',u+w*.25,(h0+h1)/2,-.53,w*.20,win_h-.1,.06,'ARCH partition oak')
    box('interior desk',u-w*.10,h0+.45,-.61,w*.64,.045,.4,'ARCH partition oak')
 # A projecting but attached roof edge and a grounded plinth.
 box('roof termination',length/2,height+.08,0,length,.16,.52,'ARCH ceramic cladding')
 if entry:
  for left,right in [(0,entry_u-1.06),(entry_u+1.06,length)]:box('plinth',(left+right)/2,.15,-.01,right-left,.30,.43,'ARCH ceramic cladding')
  for side in [-1,1]:box('entrance metal frames',entry_u+side*1.035,1.32,.015,.05,2.35,.16,'ARCH anodized frame')
  box('entrance metal frames',entry_u,2.47,.015,2.12,.06,.16,'ARCH anodized frame')
  box('entrance central frames',entry_u,1.32,.015,.055,2.35,.16,'ARCH anodized frame')
  quad('entrance glazing',entry_u-1.0,entry_u+1.0,.20,2.43,-.12,'ARCH dielectric glazing')
  quad('entrance vestibule',entry_u-1.06,entry_u+1.06,.14,2.50,-.90,'ARCH room off',(.055,.075,.08,1))
  box('entrance threshold',entry_u,.155,.04,2.14,.03,.52,'ARCH ceramic cladding')
  box('entrance canopy',entry_u,2.53,.42,2.52,.10,1.1,'ARCH anodized frame')
  for side in [-1,1]:box('entrance handles',entry_u+side*.13,1.16,.13,.027,.40,.045,'ARCH anodized frame')
 else:box('plinth',length/2,.15,-.01,length,.30,.43,'ARCH ceramic cladding')

sample='--sample' in sys.argv
if sample:
 a0,b0=building['ringXZ'][:2];pitch=math.dist(a0,b0)/int(math.hypot((b0[0]-a0[0])/.78,b0[1]-a0[1])/3.2)
 facade((-pitch*1.5,0),(pitch*1.5,0),-1,3,3,sample=True)
 name='office-facade-sample'
else:
 ring=building['ringXZ'];area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]))
 for level in range(3):
  CURRENT_LOD=level
  for edge,(a,b) in enumerate(zip(ring,ring[1:])):
   raw_length=math.hypot((b[0]-a[0])/.78,b[1]-a[1]);cols=max(1,int(raw_length/3.2));rows=max(1,int((building['heightM']-3)/3.5))
   facade(a,b,area,cols,rows,lod=level,edge=edge)
  vertices=[(x,-z,building['heightM']) for x,z in ring[:-1]]
  roof=list(range(len(vertices)))
  if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(vertices,vertices[1:]+vertices[:1]))<0:roof.reverse()
  emit_geo('roof cap',vertices,[tuple(roof)],'ARCH ceramic cladding')
 name=ID+'-office'
parents={}
for level in range(1 if sample else 3):
 collection=bpy.data.collections.new(f'LOD{level}');bpy.context.scene.collection.children.link(collection)
 parent=bpy.data.objects.new(f'ARCH_{name}_LOD{level}',None);collection.objects.link(parent);parent['entityId']=ID;parent['architectureLod']=level
 parents[level]=(parent,collection)
for (level,role,mat),(verts,faces,colors) in batches.items():
 mesh=bpy.data.meshes.new(role);mesh.from_pydata(verts,[],faces);mesh.update()
 ob=bpy.data.objects.new('ARCH_'+role.replace(' ','_')+'__'+mat,mesh);parents[level][1].objects.link(ob);ob.parent=parents[level][0];ob['architectureLod']=level;mesh.materials.append(M[mat])
 attr=mesh.color_attributes.new(name='Surface color',type='FLOAT_COLOR',domain='POINT')
 for item,color in zip(attr.data,colors):item.color=color
 uv=mesh.uv_layers.new(name='UVMap')
 for poly in mesh.polygons:
  # Authored metre-based tri-planar projection, no per-object random scale.
  normal=poly.normal;axes=(0,2) if abs(normal.y)>.5 else (1,2) if abs(normal.x)>.5 else (0,1)
  for loop in poly.loop_indices:
   point=mesh.vertices[mesh.loops[loop].vertex_index].co;uv.data[loop].uv=(point[axes[0]]/.7,point[axes[1]]/.7)
 ob['role']=role;ob['entityId']=ID
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(name+'.blend')))
# Keep editable role objects in the source; material batches are the web derivative.
for level in parents:
 for mat in M:
  objects=[ob for ob in bpy.context.scene.objects if ob.type=='MESH' and ob.get('architectureLod')==level and ob.data.materials and ob.data.materials[0].name==mat]
  if not objects:continue
  bpy.ops.object.select_all(action='DESELECT')
  for ob in objects:ob.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name=f'ARCH_{name}_LOD{level}__{mat}'
  bpy.context.object['role']='material_batch'
  if not mat.startswith(('ARCH room','ARCH far glazing')):
   for attribute in list(bpy.context.object.data.color_attributes):bpy.context.object.data.color_attributes.remove(attribute)
for ob in bpy.context.scene.objects:
 if ob.type=='MESH':
  bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
old=meshopt.EXP_FILTER_BITS
try:
 meshopt.EXP_FILTER_BITS=20
 bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.next.glb')),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_tangents=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=old
(OUT/(name+'.next.glb')).replace(OUT/(name+'.glb'))
(OUT/(name+'.json')).write_text(json.dumps({'id':ID,'sample':sample,'windows':windows,'source':str((SRC/(name+'.blend')).relative_to(ROOT)),'note':'Authored facade based on verified existing footprint and bay spacing; not a surveyed reconstruction.'},indent=2)+'\n')
print('OFFICE_READY',name,len(windows),flush=True)
