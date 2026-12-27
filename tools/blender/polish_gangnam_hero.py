"""Final close-slice assembly: solid projecting signs, exterior lamps, batched paving."""
import bpy,json,math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-hero-v2'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
hero=json.loads((OUT/'hero.json').read_text())
for s in hero['shops']:
 u=Vector((7.921,-22.545,0)).normalized()if s['style']!='gimbap'else Vector((12.002,-3.793,0)).normalized();n=Vector((u.y,-u.x,0));o=Vector((*s['origin'],0));w=s['frontageWidth'];center=o+u*(-w/2+.2)+n*.9+Vector((0,0,3.1))
 bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.365,depth=.085,location=center);ob=bpy.context.object;ob.name='Hero sign round metal plate';ob.rotation_mode='QUATERNION';ob.rotation_quaternion=u.to_track_quat('Z','Y');ob.data.materials.append(bpy.data.materials['H metal'])
 for direction in [-1,1]:
  curve=bpy.data.curves.new('Round sign icon','FONT');curve.body={'taco':'T','beauty':'R','gimbap':'K'}[s['style']];curve.align_x='CENTER';curve.align_y='CENTER';curve.size=.33;curve.extrude=.012
  ob=bpy.data.objects.new('Hero round sign icon',curve);bpy.context.collection.objects.link(ob);ob.location=center+u*.055*direction;ob.rotation_euler=(math.pi/2,0,math.atan2(u.y,u.x)+direction*math.pi/2);curve.materials.append(bpy.data.materials['H ivory']);bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob.select_set(False)
 for offset in [-w*.3,w*.3]:
  p=o+u*offset+n*.6+Vector((0,0,5.03));bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=.13,location=p);bpy.context.object.name='Hero exterior sign lamp';bpy.context.object.scale=(1,1,.55);bpy.context.object.data.materials.append(bpy.data.materials['H brass'])
  target=o+u*offset+n*.24+Vector((0,0,4.22));data=bpy.data.lights.new('Hero facade wash','AREA');data.energy=45;data.size=.45;data.color=(1,.80,.55);ob=bpy.data.objects.new('Hero facade wash',data);bpy.context.collection.objects.link(ob);ob.location=p;ob.rotation_euler=(target-p).to_track_quat('-Z','Y').to_euler()
  hero['lights'].append(dict(position=[p.x,p.z,-p.y],target=[target.x,target.z,-target.y],intensity=5,color=[1,.8,.55],range=5))
for mat in [m for m in bpy.data.materials if m.name.startswith('H paving')]:
 obs=[o for o in bpy.data.objects if o.type=='MESH'and o.name.startswith('Hero detail paving slab')and o.data.materials and o.data.materials[0]==mat]
 if obs:
  bpy.ops.object.select_all(action='DESELECT')
  for o in obs:o.select_set(True)
  bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join()
# Freeze a useful actual-walkway arrival without disturbing any loaded player save.
meta_path=ROOT/'public/assets/life/gangnam.json';meta=json.loads(meta_path.read_text());meta.update(spawn=[-16.585,1.59,-96.581],lookAt=[-1,2.5,-87]);meta['views'][0].update(position=meta['spawn'],target=meta['lookAt']);meta['lights']=[{**l,'intensity':l['intensity']*3}for l in hero['lights']];meta_path.write_text(json.dumps(meta,ensure_ascii=False,indent=2));(OUT/'hero.json').write_text(json.dumps(hero,ensure_ascii=False,indent=2))
scene=bpy.context.scene;scene.camera.location=(-25,88,2.0);target=Vector((-7.8,91.4,4.2));scene.camera.rotation_euler=(target-scene.camera.location).to_track_quat('-Z','Y').to_euler();scene.camera.data.lens=24;scene.cycles.samples=16
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
scene.render.filepath=str(ROOT/'output/gangnam/hero-v2/hero-final.png');bpy.ops.render.render(write_still=True)
