"""Optional authored LED media poles, placed on mapped sidewalk points."""
import bpy,math,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-night.blend'))
for ob in list(bpy.data.objects):
 if ob.name.startswith(('Gangnam media ','Media light')):bpy.data.objects.remove(ob,do_unlink=True)
# These are authored media displays inspired by the documented Gangnam media streets.
points=[(-56,72),(-62,88),(-72,115),(20,70),(9,105),(-3,139)]
mat=bpy.data.materials['GN frame'];glow=bpy.data.materials['GN cyan'];white=bpy.data.materials['GN ledwhite']
def cube(n,p,dim,m):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.name='Gangnam media '+n;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);return o
font=bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc')
for i,(x,y)in enumerate(points):
 cube('column',(x,y,2.85),(.65,.58,5.7),mat)
 cube('screen',(x,y-.30,3.45),(.54,.025,3.9),glow)
 for side in [-1,1]:cube('edge',(x+side*.29,y-.32,3.45),(.025,.03,4.1),white)
 # Broad-band abstract LED design: original graphic, no copied advertisement.
 for k in range(8):cube('pixel line',(x,y-.32,1.8+k*.44),(.40 if k%2 else .24,.025,.075),mat)
 cube('kiosk',(x,y-.38,1.10),(.60,.17,.60),mat)
 data=bpy.data.lights.new('Media light','AREA');data.energy=70;data.color=(.18,.62,1);data.size=2;ob=bpy.data.objects.new('Media light',data);bpy.context.collection.objects.link(ob);ob.location=(x,y-.6,3);ob.rotation_euler=(math.pi/2,0,0)
meta_path=ROOT/'public/assets/life/gangnam.json';meta=json.loads(meta_path.read_text());meta['colliders']=[dict(x=x,z=-y,width=.8,depth=.75)for x,y in points];meta_path.write_text(json.dumps(meta,ensure_ascii=False,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-night.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/life/gangnam-osm-v1/gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
bpy.context.scene.cycles.samples=16;bpy.context.scene.render.filepath=str(ROOT/'output/gangnam/blender-night.png');bpy.ops.render.render(write_still=True)
