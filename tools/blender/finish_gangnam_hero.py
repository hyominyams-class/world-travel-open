"""Finish the close storefront slice with original LED artwork and physical street detail."""
import bpy,bmesh,math,json,random
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-hero-v2'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
hero=json.loads((OUT/'hero.json').read_text());rng=random.Random(172)
# Reuse project CC0 material maps, keeping provenance in the existing surface ledger.
for name,folder,stem in [('H wood','bright-oak','Wood049'),('H stone','light-microcement','Concrete048'),('H interior','light-plaster','Plaster004')]:
 m=bpy.data.materials[name];nodes=m.node_tree.nodes;links=m.node_tree.links;bs=nodes['Principled BSDF']
 for suffix,socket in [('Color','Base Color'),('Roughness','Roughness')]:
  tex=nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(ROOT/f'assets-src/textures/cc0/cafe-v2/{folder}/{stem}_1K-JPG_{suffix}.jpg'),check_existing=True)
  if suffix=='Roughness':tex.image.colorspace_settings.name='Non-Color'
  links.new(tex.outputs['Color'],bs.inputs[socket])
 tex=nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(ROOT/f'assets-src/textures/cc0/cafe-v2/{folder}/{stem}_1K-JPG_NormalGL.jpg'),check_existing=True);tex.image.colorspace_settings.name='Non-Color';normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.45;links.new(tex.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs[0],bs.inputs['Normal'])
def box(n,p,dim,mat,angle=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.name='Hero detail '+n;o.dimensions=dim;o.rotation_euler.z=angle;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(bpy.data.materials[mat]);return o
# Billboard basis follows the mapped west facade, with separate casing and screen.
u=Vector((7.921,-22.545,0)).normalized();normal=Vector((u.y,-u.x,0));center=Vector((-7.85,91.39,8.25))+normal*.4;angle=math.atan2(u.y,u.x)
box('LED casing',center,(4.2,.34,6.3),'H metal',angle)
poster=bpy.data.materials.new('H coffee LED');poster.use_nodes=True;bs=poster.node_tree.nodes['Principled BSDF'];im=bpy.data.images.load(str(ROOT/'assets-src/textures/gangnam-ads/bam-coffee-v1.png'));im.pack();tex=poster.node_tree.nodes.new('ShaderNodeTexImage');tex.image=im;poster.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color']);poster.node_tree.links.new(tex.outputs['Color'],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=1.05;bs.inputs['Roughness'].default_value=.4
verts=[center+normal*.20+u*x+Vector((0,0,z))for x,z in [(-2,-3),(2,-3),(2,3),(-2,3)]];mesh=bpy.data.meshes.new('LED artwork');mesh.from_pydata(verts,[],[(0,1,2,3)]);mesh.materials.append(poster);uv=mesh.uv_layers.new()
for loop,co in zip(uv.data,[(0,0),(1,0),(1,1),(0,1)]):loop.uv=co
ob=bpy.data.objects.new('Hero original coffee advertisement',mesh);bpy.context.collection.objects.link(ob)
# Recessed poster repeats only on one small street display, maintaining original aspect ratio.
small=ob.copy();small.data=ob.data.copy();bpy.context.collection.objects.link(small);small.name='Hero menu advertisement';small.scale=(.19,.19,.19);small.location=Vector((-14,86,1.55))-center*.19
# Dome canopy at the actual OSM exit 11 anchor. Its detailed shape is photo-led authored geometry.
origin=Vector((-17.353,72.575,0));cross=Vector((.944,.33,0));along=Vector((.33,-.944,0))
def p(x,t,z):return origin+cross*x+along*t+Vector((0,0,z))
def tube(n,points,r,material):
 curve=bpy.data.curves.new(n,'CURVE');curve.dimensions='3D';curve.resolution_u=2;curve.bevel_depth=r;curve.bevel_resolution=1;spline=curve.splines.new('POLY');spline.points.add(len(points)-1)
 for v,co in zip(spline.points,points):v.co=(*co,1)
 ob=bpy.data.objects.new('Hero detail '+n,curve);bpy.context.collection.objects.link(ob);curve.materials.append(bpy.data.materials[material]);bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob.select_set(False)
for t in [-2.6,-1.3,0,1.3,2.6]:tube('exit canopy rib',[p(1.5*math.cos(i*math.pi/24),t,.45+2.05*math.sin(i*math.pi/24))for i in range(25)],.035,'H metal')
for i in range(0,25,4):
 a=i*math.pi/24;tube('exit canopy brace',[p(1.5*math.cos(a),-2.6,.45+2.05*math.sin(a)),p(1.5*math.cos(a),2.6,.45+2.05*math.sin(a))],.03,'H metal')
vertices=[p(1.5*math.cos(i*math.pi/24),t,.45+2.05*math.sin(i*math.pi/24))for t in [-2.6,2.6]for i in range(25)];mesh=bpy.data.meshes.new('Canopy glazing');mesh.from_pydata(vertices,[],[(i,i+1,i+26,i+25)for i in range(24)]);mesh.materials.append(bpy.data.materials['H glass']);ob=bpy.data.objects.new('Hero exit canopy glazing',mesh);bpy.context.collection.objects.link(ob)
# Realistic paving joints and a tactile strip in the immediate walkway, with restrained surface variation.
for k,c in enumerate([(.23,.24,.23),(.28,.27,.245),(.20,.22,.22)]):
 m=bpy.data.materials.new('H paving '+str(k));m.use_nodes=True;bs=m.node_tree.nodes['Principled BSDF'];bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=.76
for i in range(29):
 for j in range(7):
  pos=Vector((-11.813,102.664,0))+u*(i*.82)+normal*(1+j*.82);pos.z=.14
  box('paving slab',pos,(.80,.80,.025),'H paving '+str((i+2*j)%3),angle)
# Keep foreground crowd from occluding the close storefront review camera.
for ob in bpy.data.objects:
 if ob.type!='MESH'or not ob.name.startswith('GEN_Pedestrian'):continue
 bm=bmesh.new();bm.from_mesh(ob.data);faces=[f for f in bm.faces if math.hypot(f.calc_center_median().x+20,f.calc_center_median().y-93)<5]
 bmesh.ops.delete(bm,geom=faces,context='FACES');bm.to_mesh(ob.data);bm.free()
# Physical localized lighting metadata for the runtime, including light direction.
meta=json.loads((ROOT/'public/assets/life/gangnam.json').read_text());meta.update(glb='/assets/life/gangnam-hero-v2/gangnam.glb',spawn=hero['spawn'],lookAt=hero['lookAt'],views=[dict(id='street',position=hero['spawn'],target=hero['lookAt'])],heroRevision=2)
meta['lights']=[{**l,'intensity':l['intensity']*3}for l in hero['lights']]+meta['lights'][:4]
(ROOT/'public/assets/life/gangnam.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
for mat in [m for m in bpy.data.materials if m.name.startswith('H paving')]:
 obs=[o for o in bpy.data.objects if o.type=='MESH'and o.name.startswith('Hero detail paving slab')and o.data.materials and o.data.materials[0]==mat]
 if obs:
  bpy.ops.object.select_all(action='DESELECT')
  for o in obs:o.select_set(True)
  bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join()
scene=bpy.context.scene;scene.cycles.samples=16;scene.render.resolution_x=1440;scene.render.resolution_y=900
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
scene.render.filepath=str(ROOT/'output/gangnam/hero-v2/hero.png');bpy.ops.render.render(write_still=True)
print('HERO_FINISH_READY',flush=True)
