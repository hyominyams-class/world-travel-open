import bpy,bmesh,math,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
u=Vector((7.921,-22.545,0)).normalized();n=Vector((u.y,-u.x,0));o=Vector((-11.813,102.664,0))+u*5.9+n*.31+Vector((0,0,4.26))
for ob in bpy.data.objects:
 if ob.type!='MESH'or not ob.name.startswith(('ART_sign','Sign text','Hero Letticia Hangul')):continue
 bm=bmesh.new();bm.from_mesh(ob.data);faces=[]
 for f in bm.faces:
  c=ob.matrix_world@f.calc_center_median()
  if 3.94<c.z<4.74 and math.hypot(c.x-o.x,c.y-o.y)<4:faces.append(f)
 bmesh.ops.delete(bm,geom=faces,context='FACES');bm.to_mesh(ob.data);bm.free()
curve=bpy.data.curves.new('Hangul channel letters','FONT');curve.body='레티시아';curve.font=bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc');curve.align_x='CENTER';curve.align_y='CENTER';curve.size=1;curve.extrude=.055;curve.resolution_u=8;curve.bevel_depth=.002;curve.bevel_resolution=0
ob=bpy.data.objects.new('Hero Letticia Hangul channel letters',curve);bpy.context.collection.objects.link(ob);ob.location=o;ob.rotation_euler=(math.pi/2,0,math.atan2(u.y,u.x));curve.materials.append(bpy.data.materials['H ivory']);bpy.context.view_layer.update();h=max(p[1]for p in ob.bound_box)-min(p[1]for p in ob.bound_box);ob.scale=(.65/h,)*3;bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob.select_set(False)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/life/gangnam-hero-v2/gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=False,export_meshopt_extension='EXT_meshopt_compression')
if '--render'in sys.argv:
 bpy.context.scene.render.filepath=str(ROOT/'output/gangnam/hero-v2/hero-final.png');bpy.ops.render.render(write_still=True)
