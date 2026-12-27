"""Prepare user-supplied traffic copies; preserve originals and existing city geometry."""
import bpy,json,math,hashlib
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/life/traffic-meshy-v1';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/traffic-meshy-v1';SRC.mkdir(parents=True,exist_ok=True)
REPORT=ROOT/'reports/meshy-traffic-2026-09-17'
SPECS=[('audi','Meshy_AI_Black_Audi_on_City_St_0917005119_texture.glb',4.6),('coupe','Meshy_AI_a_car_0917005705_texture.glb',4.55),('jeep','Meshy_AI_Black_Jeep_Wrangler_i_0917005642_texture.glb',4.5)]
rows=[]
for ident,name,length in SPECS:
 path=Path('/Downloads')/name
 prepared=SRC/(ident+'-simplified.glb') if ident!='audi' else path
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(prepared))
 obj=next(o for o in bpy.context.scene.objects if o.type=='MESH');obj.name='Traffic_'+ident
 bpy.context.view_layer.objects.active=obj;obj.select_set(True)
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 before=next(r['triangles'] for r in json.loads((REPORT/'glb-structure.json').read_text()) if r['file']==str(path))
 # All three inspected source models face -X. Blender -Y is the existing traffic forward contract.
 obj.rotation_mode="XYZ";obj.rotation_euler.z=math.pi/2;bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
 vs=[v.co for v in obj.data.vertices];lo=Vector([min(v[i] for v in vs) for i in range(3)]);hi=Vector([max(v[i] for v in vs) for i in range(3)])
 scale=length/(hi.y-lo.y);center=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
 for v in obj.data.vertices:v.co=(v.co-center)*scale
 obj.data.update()
 bpy.context.view_layer.update()
 for im in bpy.data.images:
  if im.size[0]>1024 or im.size[1]>1024:im.scale(1024,1024)
  im.pack()
 for mat in obj.data.materials:
  mat.name='Traffic '+ident+' surface'
  p=mat.node_tree.nodes.get('Principled BSDF')
  if p and not p.inputs['Roughness'].is_linked:p.inputs['Roughness'].default_value=.38
 # Frozen texture copies and editable normalized mesh. No rigid body or driver logic.
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(ident+'.blend')))
 bpy.ops.export_scene.gltf(filepath=str(OUT/(ident+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_lights=False,export_tangents=True)
 rows.append(dict(id=ident,source=path.name,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),length=length,trianglesBefore=before,triangles=sum(len(p.vertices)-2 for p in obj.data.polygons),bytes=(OUT/(ident+'.glb')).stat().st_size,dimensions=list(obj.dimensions),forwardBlender='-Y',groundZ=0))
 # Inspection of the actual exported asset after reimport, using a neutral studio.
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(OUT/(ident+'.glb')))
 scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=16;scene.render.resolution_x=800;scene.render.resolution_y=600;scene.render.resolution_percentage=100
 scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.2,.2,.2,1)
 for loc,power in [((3,-4,7),1500),((-4,1,4),1300)]:
  bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=power;o.data.size=5;o.rotation_euler=(Vector((0,0,.8))-o.location).to_track_quat('-Z','Y').to_euler()
 bpy.ops.object.camera_add(location=(7,-8,5));cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,.8))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=6.5;scene.camera=cam;scene.render.filepath=str(REPORT/(ident+'-runtime.png'));bpy.ops.render.render(write_still=True)
 (OUT/'manifest.json').write_text(json.dumps(rows,indent=2)+'\n')
print(json.dumps(rows,indent=2))
