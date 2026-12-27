"""Four shared Giza props, meter-normalized, with three offline geometry levels."""
import bpy,json,math,sys
from pathlib import Path
from mathutils import Vector,Matrix
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/blender/egypt/giza-props-v1';OUT=ROOT/'public/assets/egypt/props-v1';SRC.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
def material(name,color):
 m=bpy.data.materials.new('EG Prop '+name);m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.92
 key='canvas'if name=='cloth'else'wood'if name=='wood'else None
 if key:
  for channel in ['base','normal']:
   image=bpy.data.images.load(str(ROOT/f'assets-src/textures/egypt-v1/{key}-{channel}.png'),check_existing=True);t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=image
   if channel=='base':m.node_tree.links.new(t.outputs['Color'],p.inputs['Base Color'])
   else:image.colorspace_settings.name='Non-Color';n=m.node_tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.45;m.node_tree.links.new(t.outputs['Color'],n.inputs['Color']);m.node_tree.links.new(n.outputs['Normal'],p.inputs['Normal'])
 return m
def uv_project(obj):
 uv=obj.data.uv_layers.new(name='UVMap')
 for face in obj.data.polygons:
  axis=max(range(3),key=lambda k:abs(face.normal[k]));axes=[k for k in range(3)if k!=axis]
  for loop in face.loop_indices:
   p=obj.data.vertices[obj.data.loops[loop].vertex_index].co;uv.data[loop].uv=(p[axes[0]],p[axes[1]])
def cylinder(name,at,radius,depth,mat,vertices=12):
 bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=at);o=bpy.context.object;o.name=name;o.data.materials.append(mat);return o
def canopy():
 wood=material('wood',(.42,.30,.18));cloth=material('cloth',(.83,.79,.65));verts=[];faces=[];nx=12;ny=10
 for j in range(ny+1):
  y=-4.75+j/ny*9.5
  for i in range(nx+1):x=-5.5+i/nx*11;z=3.1-.15*math.cos(x/5.5*math.pi/2)*math.cos(y/4.75*math.pi/2);verts.append((x,y,z))
 for j in range(ny):
  for i in range(nx):a=j*(nx+1)+i;faces.append((a,a+1,a+nx+2,a+nx+1))
 data=bpy.data.meshes.new('woven canopy');data.from_pydata(verts,[],faces);data.update();o=bpy.data.objects.new('Giza shade cloth',data);bpy.context.collection.objects.link(o);data.materials.append(cloth);uv_project(o)
 # Thin closed cloth edges make the roof visible from below without alpha cards.
 bpy.context.view_layer.objects.active=o;solid=o.modifiers.new('cloth thickness','SOLIDIFY');solid.thickness=.015;bpy.ops.object.modifier_apply(modifier=solid.name)
 for x in [-4.5,4.5]:
  for y in [-4.5,4.5]:cylinder('canopy support',(x,y,1.55),.085,3.1,wood,12)
 for y in [-4.5,4.5]:
  beam=cylinder('canopy timber brace',(0,y,2.91),.055,9.2,wood);beam.rotation_euler[1]=math.pi/2
 for x,y in [(-4.5,-4.5),(4.5,-4.5),(-4.5,4.5),(4.5,4.5)]:
  for z in [2.8,2.9,3.0]:
   bpy.ops.mesh.primitive_torus_add(major_segments=12,minor_segments=4,location=(x,y,z),major_radius=.09,minor_radius=.012);bpy.context.object.data.materials.append(wood)
def jar():
 clay=material('clay',(.56,.34,.19));inside=material('clay interior',(.31,.18,.095));n=32;profile=[(.0,.16),(.05,.19),(.13,.235),(.24,.27),(.37,.255),(.47,.205),(.54,.135),(.62,.12),(.655,.135),(.66,.115),(.62,.10),(.54,.113),(.48,.183),(.36,.231),(.24,.245),(.13,.213),(.055,.17),(.035,.0)];verts=[];faces=[]
 for z,r in profile:
  for k in range(n):a=k*math.tau/n;verts.append((math.cos(a)*r,math.sin(a)*r,z))
 for j in range(len(profile)-1):
  for k in range(n):a=j*n+k;b=j*n+(k+1)%n;faces.append((a,b,b+n,a+n))
 data=bpy.data.meshes.new('thrown terracotta jar');data.from_pydata(verts,[],faces);data.update();o=bpy.data.objects.new('Giza water jar',data);bpy.context.collection.objects.link(o);data.materials.append(clay);data.materials.append(inside)
 for p in data.polygons:p.use_smooth=True;p.material_index=1 if p.index>=9*n else 0
 uv_project(o)
 for z,r in [(.11,.226),(.41,.242),(.59,.122)]:
  bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=6,location=(0,0,z),major_radius=r,minor_radius=.009);bpy.context.object.data.materials.append(clay)
def normalize_meshy(slug):
 bpy.ops.import_scene.gltf(filepath=str(ROOT/f'assets-src/meshy/giza-props-v1/{slug}/model.glb'));meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];points=[o.matrix_world@v.co for o in meshes for v in o.data.vertices];lo=Vector(tuple(min(p[i]for p in points)for i in range(3)));hi=Vector(tuple(max(p[i]for p in points)for i in range(3)));size=(2.4,1.7,.9)if slug=='rubble'else(.60,.60,.42);scale=Vector(tuple(size[i]/(hi[i]-lo[i])for i in range(3)));centre=Vector(((hi.x+lo.x)/2,(hi.y+lo.y)/2,lo.z));matrix=Matrix.Diagonal((*scale,1))@Matrix.Translation(-centre)
 for obj in meshes:
  world=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=matrix@world;bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
  for m in obj.data.materials:
   if m and m.use_nodes:
    m.name='EG Prop '+slug;p=m.node_tree.nodes.get('Principled BSDF')
    if p:
     for link in list(p.inputs['Metallic'].links):m.node_tree.links.remove(link)
     p.inputs['Metallic'].default_value=0;p.inputs['Roughness'].default_value=.95
def tri_count():return sum(len(p.vertices)-2 for o in bpy.context.scene.objects if o.type=='MESH'for p in o.data.polygons)
def export(slug,suffix):
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];bpy.ops.object.select_all(action='DESELECT')
 for o in meshes:o.select_set(True);o.name='EG Prop '+slug
 bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join();obj=bpy.context.object
 if not obj.data.uv_layers:uv_project(obj)
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 bpy.ops.export_scene.gltf(filepath=str(OUT/f'{slug}-{suffix}.glb'),export_format='GLB',export_yup=True,export_animations=False,export_tangents=True,export_lights=False,export_cameras=False,use_selection=True)
 return tri_count()
report=[]
for slug in sys.argv[sys.argv.index('--')+1:]if'--'in sys.argv else['rubble','basket','canopy','jar']:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 if slug in ['rubble','basket']:normalize_meshy(slug)
 elif slug=='canopy':canopy()
 elif slug=='jar':jar()
 for obj in list(bpy.context.scene.objects):
  if obj.type!='MESH':bpy.data.objects.remove(obj,do_unlink=True)
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/f'{slug}.blend'));base=export(slug,'v1');counts=[base]
 for level,ratio in [('lod1',.45),('lod2',.15)]:
  obj=bpy.context.view_layer.objects.active;modifier=obj.modifiers.new('Offline LOD','DECIMATE');modifier.ratio=ratio;bpy.ops.object.modifier_apply(modifier=modifier.name);counts.append(export(slug,level))
 report.append({'slug':slug,'triangles':counts,'source':'Meshy T2; normalized in Blender'if slug in ['rubble','basket']else'Blender authored','textureBudget':'2K color, 1K normal, 512 packed; shared across LODs'})
(ROOT/'reports/GIZA_PROP_GEOMETRY.json').write_text(json.dumps(report,indent=2)+'\n')
