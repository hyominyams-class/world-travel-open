"""Render/GLB roundtrip study of the generated material candidates, not a final environment."""
import bpy, math, json, hashlib
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'assets-src/blender'; OUT=ROOT/'public/assets/studies'; OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene;scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1

def mat(name,color,rough=.8,texture=None):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough
    if texture:
        tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(texture));tex.image.colorspace_settings.name='sRGB'
        m.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
    return m

stone=mat('granite_candidate',(.7,.7,.7),.85,ROOT/'assets-src/textures/generated/granite-paving-v1.png')
bark=mat('pine_bark_candidate',(.4,.3,.2),.9,ROOT/'assets-src/textures/generated/pine-bark-v1.png')
grey=mat('neutral_platform',(.48,.54,.51),.9)
white=mat('calibration_white',(.8,.8,.8),.65)
red=mat('axis_east',(.7,.12,.10));green=mat('axis_north',(.12,.5,.2));blue=mat('axis_up',(.12,.25,.7))

def cube(name,loc,scale,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
    bevel=o.modifiers.new('small physical edge','BEVEL');bevel.width=.016;bevel.segments=2
    o.modifiers.new('normals','WEIGHTED_NORMAL');return o

cube('calibration_1m_cube',(-2.4,1.9,.5),(1,1,1),white)
cube('plinth',(.3,0,-.14),(7,5,.28),grey)
bpy.ops.mesh.primitive_plane_add(size=4.8,location=(.6,-.3,.018));plane=bpy.context.object;plane.name='granite_2x2_repeat_4p8m';plane.data.materials.append(stone)
for uv in plane.data.uv_layers.active.data:uv.uv*=2
bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=.32,depth=2.2,location=(2.65,1.3,1.1));trunk=bpy.context.object;trunk.name='bark_cylinder_0p64m_diameter';trunk.data.materials.append(bark)
for p in trunk.data.polygons:p.use_smooth=len(p.vertices)==4
for uv in trunk.data.uv_layers.active.data:uv.uv.x*=2.51;uv.uv.y*=2.75
bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=.5,location=(-2.45,-1.25,.5));sphere=bpy.context.object;sphere.name='granite_response_sphere';sphere.data.materials.append(stone)
for p in sphere.data.polygons:p.use_smooth=True
for name,loc,size,m in [('X_EAST',(-1.75,2,.06),(.7,.06,.06),red),('Y_NORTH',(-2.1,2.35,.06),(.06,.7,.06),green),('Z_UP',(-2.1,2,.4),(.06,.06,.7),blue)]:cube(name,loc,size,m)

world=bpy.data.worlds.new('Neutral studio');world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.35,.42,.4,1);world.node_tree.nodes['Background'].inputs[1].default_value=.5;scene.world=world
ld=bpy.data.lights.new('Large diffuse key','AREA');ld.energy=1200;ld.shape='DISK';ld.size=5
lo=bpy.data.objects.new('Large diffuse key',ld);scene.collection.objects.link(lo);lo.location=(-3,-2,6);lo.rotation_euler=(Vector((0,0,0))-lo.location).to_track_quat('-Z','Y').to_euler()
cd=bpy.data.cameras.new('Study camera');camera=bpy.data.objects.new('Study camera',cd);scene.collection.objects.link(camera)
camera.location=(7,-9,7);camera.rotation_euler=(Vector((0,0,.25))-camera.location).to_track_quat('-Z','Y').to_euler();cd.type='ORTHO';cd.ortho_scale=9;scene.camera=camera
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True
scene.render.resolution_x=1440;scene.render.resolution_y=1000;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX'
scene.render.image_settings.file_format='PNG'
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'material_study.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'material-study.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_cameras=False,export_lights=False)
scene.render.filepath=str(OUT/'material-study-dry.png');bpy.ops.render.render(write_still=True)
bs=stone.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.25
# A wetness look study with scalar roughness only; not a measured physical wet material.
scene.render.filepath=str(OUT/'material-study-smooth.png');bpy.ops.render.render(write_still=True)
report={'blenderVersion':bpy.app.version_string,'glbBytes':(OUT/'material-study.glb').stat().st_size,'sha256':hashlib.sha256((OUT/'material-study.glb').read_bytes()).hexdigest(),
        'unit':'metres','glbCoordinates':'right-handed, Y-up','cubeMetres':1,'sourceColorSpace':'sRGB','roughness':{'granite':.85,'pineBark':.9,'smoothStudy':.25},
        'normalMap':False,'heightMap':False,'status':'material and coordinate study; image-generated candidates are not calibrated PBR scans','renders':['material-study-dry.png','material-study-smooth.png']}
(ROOT/'reports/MATERIAL_STUDY.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report))
