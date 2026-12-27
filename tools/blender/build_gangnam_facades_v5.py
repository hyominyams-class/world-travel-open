"""Reference-led facade replacement. Preserve mapped footprints and existing ground shops."""
import bpy,bmesh,json,math,random,importlib.util,numpy as np
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-facade-v5';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-night-v3.blend'))
spec=importlib.util.spec_from_file_location('g',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());ids=['way/555228273','way/555228277','way/504508984'];buildings=[next(b for b in D['buildings']if b['id']==id)for id in ids]
def inside(x,y,ring):
 ok=False
 for a,b in zip(ring,ring[1:]+ring[:1]):
  if (a[1]>y)!=(b[1]>y)and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:ok=not ok
 return ok
# Clear only the three selected upper envelopes; include outward window projections.
for ob in list(bpy.data.objects):
 if ob.type!='MESH' or not ('Building sector'in ob.name or 'Hero upper' in ob.name):continue
 if 'upper fascia' in ob.name:continue
 bm=bmesh.new();bm.from_mesh(ob.data);remove=[]
 for f in bm.faces:
  c=ob.matrix_world@f.calc_center_median()
  if c.z<5.85:continue
  for b in buildings:
   ring=b['ring'][:-1];cx=sum(p[0]for p in ring)/len(ring);cy=sum(p[1]for p in ring)/len(ring)
   dx,dy=cx-c.x,cy-c.y;ll=max(.001,math.hypot(dx,dy))
   if inside(c.x+dx/ll*.65,c.y+dy/ll*.65,ring):remove.append(f);break
 bmesh.ops.delete(bm,geom=remove,context='FACES');bm.to_mesh(ob.data);bm.free()
 if not len(ob.data.polygons):bpy.data.objects.remove(ob,do_unlink=True)
for n,c,rough,metal,e in [
 ('stone',(.37,.34,.29),.77,0,0),('pale stone',(.49,.47,.42),.74,0,0),('bronze',(.12,.085,.047),.36,.55,0),('frame',(.024,.036,.045),.39,.45,0),('spandrel',(.038,.063,.081),.32,.25,0),('dark glazing',(.024,.045,.065),.22,.4,0),('room warm',(.62,.52,.37),.85,0,0),('room cool',(.48,.54,.55),.85,0,0),('ceiling',(.78,.75,.67),.85,0,0),('floor',(.15,.12,.09),.8,0,0),('furniture',(.08,.065,.045),.74,0,0),('curtain',(.28,.245,.20),.95,0,0),('lamp warm',(1,.70,.37),.6,0,3),('lamp cool',(.64,.79,1),.6,0,2),('far warm',(.4,.27,.12),.7,0,.5),('far cool',(.18,.28,.34),.65,0,.45)]:g.material('Facade '+n,c,rough,metal,emission=e)
g.material('Facade glass',(.25,.34,.39),.20,.08);gm=g.MATS['Facade glass'];gm.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.10;gm.surface_render_method='DITHERED'
nearLights=[];roomCount=0;R=random.Random(9172026)
for bi,b in enumerate(buildings):
 ring=b['ring'][:-1];h=b['height'];style='glass'if bi==0 else'stone';cx=sum(p[0]for p in ring)/len(ring);area=sum(a[0]*bb[1]-bb[0]*a[1]for a,bb in zip(ring,ring[1:]+ring[:1]));skin='spandrel'if style=='glass'else'pale stone'if bi==1 else'stone'
 for ei,(a,bb)in enumerate(zip(ring,ring[1:]+ring[:1])):
  dx,dy=bb[0]-a[0],bb[1]-a[1];L=math.hypot(dx,dy)
  if L<.5:continue
  ux,uy=dx/L,dy/L;nx,ny=(uy,-ux)if area>0 else(-uy,ux);angle=math.atan2(uy,ux)
  prominent=nx*(-1 if cx>0 else 1)>.45 or ny>.65
  def P(u,v,z):return(a[0]+ux*u-nx*v,a[1]+uy*u-ny*v,z)
  def B(u,v,z,w,d,hh,mat,near=True):g.box(('FacadeNear'if near else'FacadeFar')+str(bi),*P(u,v,z),w,d,hh,'Facade '+mat,angle)
  levels=max(1,int((h-6)/3.7));fh=(h-6)/levels;cols=max(1,int(L/(3.2 if style=='glass'else 3.8)));bay=L/cols
  for level in range(levels):
   z0=6+level*fh;near=prominent and level<6
   B(L/2,.14,z0+.36,L,.42 if style=='glass'else .66,.72,skin,near)
   if style=='stone':B(L/2,-.20,z0+.12,L+.06,.28,.14,'stone',near)
   for col in range(cols):
    x=(col+.5)*bay;ww=max(.35,bay-(.22 if style=='glass'else .62));wh=fh-.92;z=z0+.72+wh/2
    for side in [-1,1]:
     B(x+side*(ww/2+.055),-.05,z,.11,.38,wh,'frame'if style=='glass'else'bronze',near)
    B(x,-.05,z-wh/2,ww,.40,.10,'frame',near);B(x,-.05,z+wh/2,ww,.38,.10,'frame',near)
    B(col*bay,.12,z,.12 if style=='glass'else .50,.48,wh,skin,near)
    lit=R.random()<( .43 if near else .12);warm=R.random()<.72
    if near and lit:
     roomCount+=1;depth=1.35;wall='room warm'if warm else'room cool'
     B(x,depth,z,ww,.07,wh,wall);B(x,depth/2,z-wh/2+.035,ww,depth,.07,'floor');B(x,depth/2,z+wh/2-.035,ww,depth,.07,'ceiling')
     for side in [-1,1]:B(x+side*ww/2,depth/2,z,.055,depth,wh,wall)
     B(x,.15,z,.045,.12,wh,'frame');B(x,.10,z,ww,.014,wh,'glass')
     B(x,.72,z+wh/2-.09,ww*.65,.10,.026,'lamp warm'if warm else'lamp cool')
     # An actual area emitter per occupied room, baked rather than runtime lights.
     ld=bpy.data.lights.new('Facade room illumination','AREA');ld.energy=65 if warm else 55;ld.color=(1,.72,.42)if warm else(.67,.82,1);ld.shape='RECTANGLE';ld.size=ww*.75;ld.size_y=.7
     light=bpy.data.objects.new(ld.name,ld);bpy.context.collection.objects.link(light);light.location=P(x,.62,z+wh/2-.17);light.rotation_euler=(Vector(P(x,-.10,z-wh/2))-light.location).to_track_quat('-Z','Y').to_euler()
     if level<3:
      B(x,.85,z-wh/2+.77,ww*.50,.55,.06,'furniture');B(x+.35,1.02,z-wh/2+1.02,.43,.08,.35,'frame')
      B(x-.34,.65,z-wh/2+.45,.38,.38,.08,'furniture');B(x-.34,.81,z-wh/2+.75,.38,.05,.48,'furniture')
     if R.random()<.40:
      for k in range(4):B(x-ww*.34+k*.08,.25,z,.045,.08,wh*.94,'curtain')
    else:
     B(x,.15,z,ww,.04,wh,('far warm'if warm else'far cool')if lit else'dark glazing',near)
     if near and R.random()<.65:
      for k in range(5):B(x,.07,z+wh*.35-k*.18,ww,.065,.035,'bronze')
    # Small lit window ledge catches light and gives depth even at an oblique view.
   B(L-.06,.1,z0+fh/2,.12,.40,fh,skin,near)
  # Cornice, stone piers and inset roof cap give the envelope a silhouette.
  for u in [0,L]:B(u,-.10,(h+6)/2,.36 if style=='glass'else .66,.65,h-6,skin,False)
  B(L/2,-.12,h+.16,L+.22,.64,.28,skin,False)
  if prominent:
   # Broad neighboring-city/sky fill: static illumination of the facade, not a glowing wall.
   ld=bpy.data.lights.new('Facade neighboring city fill','AREA');ld.energy=2200;ld.color=(.58,.71,1);ld.shape='RECTANGLE';ld.size=max(6,L);ld.size_y=20
   fill=bpy.data.objects.new(ld.name,ld);bpy.context.collection.objects.link(fill);fill.location=P(L/2,-12,18);fill.rotation_euler=(Vector(P(L/2,.1,15))-fill.location).to_track_quat('-Z','Y').to_euler()
   B(L/2,-.20,6.0,L,.72,.24,'bronze',True)
   for u in [1,L-1]:
    ld=bpy.data.lights.new('Facade wall wash','AREA');ld.energy=115;ld.color=(1,.72,.44);ld.shape='RECTANGLE';ld.size=1;ld.size_y=.25
    light=bpy.data.objects.new(ld.name,ld);bpy.context.collection.objects.link(light);light.location=P(u,-.7,6.15);light.rotation_euler=(Vector(P(u,.10,11))-light.location).to_track_quat('-Z','Y').to_euler()
 # Preserve the measured roof level; modest inset rooftop equipment only.
 g.box('FacadeFar'+str(bi),sum(p[0]for p in ring)/len(ring),sum(p[1]for p in ring)/len(ring),h+.35,4,4,.7,'Facade frame')
g.flush();scene=bpy.context.scene
# Lightmap only near detail, leaving the earlier ground-floor lightmap and UVs untouched.
selected=[];clones={}
for ob in list(scene.objects):
 if ob.type!='MESH'or not ob.name.startswith('GEN_FacadeNear'):continue
 m=ob.data.materials[0]
 if m.name in ['Facade glass','Facade lamp warm','Facade lamp cool']:continue
 if m.name not in clones:
  copy=m.copy();copy.name='FacadeBaked '+m.name;clones[m.name]=copy
 ob.data.materials[0]=clones[m.name];ob.data.uv_layers.new(name='FacadeLightUV');ob.data.uv_layers.active_index=1;selected.append(ob)
bpy.ops.object.select_all(action='DESELECT')
for ob in selected:ob.select_set(True)
bpy.context.view_layer.objects.active=selected[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.002,area_weight=.3,correct_aspect=True,scale_to_bounds=True);bpy.ops.object.mode_set(mode='OBJECT')
print('FACADE_BAKE_START',len(selected),roomCount,flush=True)
baked=bpy.data.images.new('Facade irradiance',width=1536,height=1536,alpha=True,float_buffer=True);baked.colorspace_settings.name='Non-Color'
for m in clones.values():
 target=m.node_tree.nodes.new('ShaderNodeTexImage');target.image=baked;m.node_tree.nodes.active=target
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16;scene.cycles.max_bounces=3;scene.cycles.sample_clamp_indirect=3;scene.render.threads_mode='FIXED';scene.render.threads=6;scene.render.bake.margin=5
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
pixels=np.array(baked.pixels[:],dtype=np.float32).reshape(-1,4);maximum=float(np.nanmax(pixels[:,:3]));scale=max(1,math.ceil(maximum));pixels[:,:3]=np.clip(np.nan_to_num(pixels[:,:3])/scale,0,1);pixels[:,3]=1;baked.pixels.foreach_set(pixels.ravel())
scene.view_settings.view_transform='Raw';scene.view_settings.exposure=0;scene.view_settings.gamma=1;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.image_settings.color_depth='16';baked.save_render(str(OUT/'irradiance.png'),scene=scene)
neutral=bpy.data.images.new('Facade UV declaration',width=1,height=1,alpha=False);neutral.pixels[:]=[1,1,1,1]
group=bpy.data.node_groups.get('glTF Material Output')or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
if not group.interface.items_tree:group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
for m in clones.values():
 uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='FacadeLightUV';tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=neutral;m.node_tree.links.new(uv.outputs[0],tex.inputs['Vector']);hook=m.node_tree.nodes.new('ShaderNodeGroup');hook.node_tree=group;m.node_tree.links.new(tex.outputs[0],hook.inputs['Occlusion'])
for ob in selected:ob.data.uv_layers.active_index=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-facade-v5.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=False)
report=dict(buildings=ids,occupiedNearRooms=roomCount,meshes=[o.name for o in selected],scale=scale,resolution=1536,maximumLinearValue=maximum,notes=['OSM footprint/height preserved; authored facade treatment from real photos and two generated targets','No photo or target image baked onto the facade','New near-facade illumination baked in Cycles; original ground lightmap retained'])
(OUT/'bake.json').write_text(json.dumps(report,indent=2));print('FACADE_READY',roomCount,scale,flush=True)
