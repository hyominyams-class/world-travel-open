"""Two authored architectural upgrades on frozen OSM footprints; v6 remains immutable."""
import bpy,bmesh,json,math,random,importlib.util,numpy as np
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-architecture-v7';SRC=ROOT/'assets-src/blender/gangnam/architecture-v7';OUT.mkdir(exist_ok=True);SRC.mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-towers-v6.blend'))
spec=importlib.util.spec_from_file_location('g',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());ids=['way/379232113','way/379232121','way/504194692','way/504194693'];bs=[next(b for b in D['buildings']if b['id']==i)for i in ids]
def inside(x,y,rr):
 ok=False
 for a,b in zip(rr,rr[1:]+rr[:1]):
  if (a[1]>y)!=(b[1]>y)and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:ok=not ok
 return ok
removed=0
for ob in list(bpy.data.objects):
 if ob.type!='MESH'or not any(t in ob.name for t in ['Building sector','GEN_Tower ','ART_sign','Sign text']):continue
 bm=bmesh.new();bm.from_mesh(ob.data);ff=[]
 for f in bm.faces:
  c=ob.matrix_world@f.calc_center_median()
  for b in bs:
   rr=b['ring'][:-1];cx=sum(p[0]for p in rr)/len(rr);cy=sum(p[1]for p in rr)/len(rr);dx,dy=cx-c.x,cy-c.y;ll=max(.001,math.hypot(dx,dy))
   distance=1e9
   for aa,bb in zip(rr,rr[1:]+rr[:1]):
    vx,vy=bb[0]-aa[0],bb[1]-aa[1];t=max(0,min(1,((c.x-aa[0])*vx+(c.y-aa[1])*vy)/max(.001,vx*vx+vy*vy)));distance=min(distance,math.hypot(c.x-aa[0]-t*vx,c.y-aa[1]-t*vy))
   if (inside(c.x,c.y,rr)or distance<.85)and c.z<b['height']+1:ff.append(f);break
 removed+=len(ff);bmesh.ops.delete(bm,geom=ff,context='FACES');bm.to_mesh(ob.data);bm.free()
 if not len(ob.data.polygons):bpy.data.objects.remove(ob,do_unlink=True)
# Portable texture maps, no Blender-only procedural shading in the GLB.
for n,c,rough,metal,e in [('limestone',(.58,.56,.50),.77,0,0),('granite',(.14,.16,.17),.63,0,0),('panel',(.05,.09,.115),.38,.55,0),('bronze',(.25,.19,.105),.32,.7,0),('silver',(.48,.53,.55),.3,.8,0),('frame',(.022,.032,.04),.42,.6,0),('glass',(.045,.08,.12),.19,.4,0),('plaster',(.65,.60,.50),.85,0,0),('ceiling',(.76,.74,.66),.85,0,0),('wood',(.18,.09,.035),.72,0,0),('curtain',(.40,.35,.27),.93,0,0),('warm',(.72,.48,.23),.6,0,.48),('cool',(.35,.48,.60),.6,0,.32),('lamp',(1,.74,.44),.6,0,2.2),('letter',(.85,.81,.65),.38,.45,.3)]:g.material('Tower V7 '+n,c,rough,metal,emission=e)
rng=np.random.default_rng(919)
for name,rough in [('limestone',.77),('granite',.63),('panel',.38)]:
 n=512;y,x=np.mgrid[:n,:n];noise=rng.normal(0,.008,(n,n));joints=(x%256<2)|(y%128<2);base=np.array(g.MATS['Tower V7 '+name].diffuse_color[:3]);variation=noise+np.where(joints,-.06,0)+((x//256+y//128)%3-1)*.007
 def tex(suffix,rgb,noncolor=False):
  a=np.ones((n,n,4),np.float32);a[:,:,:3]=np.clip(rgb,0,1);im=bpy.data.images.new(name+' '+suffix,width=n,height=n);im.colorspace_settings.name='Non-Color'if noncolor else'sRGB';im.pixels.foreach_set(a.ravel());im.filepath_raw=str(SRC/(name+'-'+suffix+'.png'));im.file_format='PNG';im.save();return im
 m=g.MATS['Tower V7 '+name];nodes=m.node_tree.nodes;p=nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(1,1,1,1)
 t=nodes.new('ShaderNodeTexImage');t.image=tex('color',base[None,None,:]+variation[:,:,None]);m.node_tree.links.new(t.outputs['Color'],p.inputs['Base Color'])
 t=nodes.new('ShaderNodeTexImage');t.image=tex('roughness',np.repeat(np.clip(rough+noise*2+np.where(joints,.09,0),0,1)[:,:,None],3,2),True);m.node_tree.links.new(t.outputs['Color'],p.inputs['Roughness'])
 dy,dx=np.gradient(variation);normal=np.dstack((-dx*2,-dy*2,np.ones_like(dx)));normal/=np.linalg.norm(normal,axis=2)[:,:,None]
 t=nodes.new('ShaderNodeTexImage');t.image=tex('normal',normal*.5+.5,True);nm=nodes.new('ShaderNodeNormalMap');m.node_tree.links.new(t.outputs['Color'],nm.inputs['Color']);m.node_tree.links.new(nm.outputs[0],p.inputs['Normal'])
rooms=0;ledger=[];font=bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc')
for bi,b in enumerate(bs):
 rr=b['ring'][:-1];h=b['height'];home=bi!=1;R=random.Random(919+bi);cx=sum(p[0]for p in rr)/len(rr);cy=sum(p[1]for p in rr)/len(rr);area=sum(a[0]*c[1]-c[0]*a[1]for a,c in zip(rr,rr[1:]+rr[:1]));title='두산베어스텔'if home else'SEORIN TOWER';group='ArchitectureV7 '+str(bi)
 for ei,(a,c)in enumerate(zip(rr,rr[1:]+rr[:1])):
  dx,dy=c[0]-a[0],c[1]-a[1];L=math.hypot(dx,dy);ux,uy=dx/L,dy/L;nx,ny=(uy,-ux)if area>0 else(-uy,ux);angle=math.atan2(uy,ux);front=nx<-.5;near=front or ny>.5
  def P(u,v,z):return(a[0]+ux*u-nx*v,a[1]+uy*u-ny*v,z)
  def B(u,v,z,w,d,hh,mat):g.box(group,*P(u,v,z),w,d,hh,'Tower V7 '+mat,angle)
  def light(u,v,z,target,energy,size,color=(1,.76,.5)):
   ld=bpy.data.lights.new('V7 static illumination','AREA');ld.energy=energy;ld.color=color;ld.shape='DISK';ld.size=size;o=bpy.data.objects.new(ld.name,ld);bpy.context.collection.objects.link(o);o.location=P(u,v,z);o.rotation_euler=(Vector(P(*target))-o.location).to_track_quat('-Z','Y').to_euler()
  def lettering(body,u,v,z,size,maxwidth,mat='letter'):
   cv=bpy.data.curves.new('V7 building identity','FONT');cv.body=body;cv.font=font;cv.size=size;cv.space_character=1.15;cv.align_x='CENTER';cv.align_y='CENTER';cv.extrude=.018;cv.bevel_depth=.003;cv.resolution_u=3;o=bpy.data.objects.new('V7 sign '+body,cv);bpy.context.collection.objects.link(o);o.location=P(u,v,z);o.rotation_euler=(math.pi/2,0,angle+(0 if area>0 else math.pi));o.data.materials.append(g.MATS['Tower V7 '+mat]);bpy.context.view_layer.update();s=min(1,maxwidth/max(.1,o.dimensions.x));o.scale=(s,s,s);bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH');o.select_set(False)
  # Ground plinth, deep lobby glazing and a restrained cantilever canopy.
  B(L/2,.85,2.7,L,.15,5.4,'granite');B(L/2,.65,.22,L,.7,.30,'granite')
  cols=max(2,round(L/(4.3 if home else 3.2)));bay=L/cols
  for col in range(cols):
   u=(col+.5)*bay;B(u,.36,2.5,bay-.35,.08,4.1,'glass');B(col*bay,.05,2.8,.22,.60,5.5,'granite');B(u,.9,4.5,bay-.5,.6,.12,'lamp')
   if near:
    B(u,1.0,2.4,bay-.5,.08,3.9,'wood');B(u,.60,.5,bay-.5,1.0,.15,'granite');light(u,.55,4.35,(u,-.8,1),85,1.0)
  B(L/2,-.40,5.5,L+.2,1.4,.24,'bronze'if home else'panel');B(L/2,-.95,5.32,L-.5,.06,.04,'lamp')
  if front:
   lettering(title,L/2,-1.16,6.05,.7,L*.8);lettering('381'if home else'SEORIN',L*.18,-.37,1.6,.22,1.7,'silver')
   # Door double leaf and handles stay within the existing building collider.
   for side in [-1,1]:B(L/2+side*.8,.12,2.15,1.5,.09,3.7,'glass');B(L/2+side*.12,-.02,1.7,.035,.08,.7,'bronze')
  # Apartment bays alternate with a continuous glazed stair core; office has taller fins.
  floors=max(1,round((h-6)/3.7)) if home else 14;fh=(h-6)/floors
  for lev in range(floors):
   z0=6+lev*fh;sp=.85 if home else.63;wh=fh-sp;z=z0+sp+wh/2
   B(L/2,.23,z0+sp/2,L,.65,sp,'limestone'if home else'panel')
   if home:B(L/2,-.13,z0+.10,L+.12,.92,.16,'limestone')
   for col in range(cols):
    u=(col+.5)*bay;core=home and col==cols//2;ww=bay-(.8 if home else.24);lit=R.random()<(.32 if home else .43);close=near and lev<5
    B(col*bay,-.10,z,.38 if home else .08,.65,wh,'limestone'if home else'silver')
    B(u,.08,z-wh/2,ww,.45,.09,'bronze'if home else'silver');B(u,.08,z+wh/2,ww,.4,.09,'frame')
    if close and lit:
     rooms+=1;depth=1.6;B(u,depth,z,ww,.08,wh,'plaster');B(u,depth/2,z-wh/2,ww,depth,.08,'wood');B(u,depth/2,z+wh/2,ww,depth,.08,'ceiling')
     for side in [-1,1]:B(u+side*ww/2,depth/2,z,.07,depth,wh,'plaster')
     B(u,.9,z+wh/2-.10,ww*.5,.10,.04,'lamp');light(u,.8,z+wh/2-.2,(u,-.6,z-wh/2),60,ww*.5)
     for k in range(4):B(u-ww*.37+k*.10,.32,z,.065,.08,wh,'curtain')
     B(u+.2,1.1,z-wh/2+.7,ww*.48,.55,.10,'wood')
    else:
     B(u,.31,z,ww,.05,wh,'glass'if not lit else'cool'if core else'warm')
     if lit:B(u,.27,z+wh*.33,ww*.75,.05,.055,'lamp')
    B(u,.02,z,.06,.4,wh,'frame')
    if home and not core:
     B(u,-.36,z-wh/2-.03,ww+.2,1.05,.15,'limestone');B(u,-.77,z-wh/2+.72,ww,.06,.065,'bronze')
     for k in [-.45,0,.45]:B(u+k*ww,-.77,z-wh/2+.36,.045,.045,.70,'bronze')
    elif not home and col%2==0 and lev==0:B(col*bay,-.4,(h+6)/2,.14,1.05,h-6,'silver')
  for u in [0,L]:B(u,-.06,(h+6)/2,.65 if home else.22,.80,h-6,'limestone'if home else'silver')
  B(L/2,-.10,h-.18,L+.25,.95,.35,'limestone'if home else'panel')
  if near:
   light(L/2,-15,25,(L/2,0,26),4200,L,(.63,.75,1))
   for u in [1,L-1]:B(u,-.25,6.15,.24,.25,.22,'bronze');light(u,-.65,6.25,(u,.05,14),240,.65)
 # Flat roof closure inside original footprint, with inset mechanical louvres.
 from mathutils.geometry import tessellate_polygon
 vv=[Vector((x,y,h))for x,y in rr];g.add_geo(group,[tuple(v)for v in vv],[tuple(v if isinstance(v,int)else vv.index(v)for v in t)for t in tessellate_polygon([vv])],'Tower V7 granite')
 ledger.append(dict(id=b['id'],name=title,nameSource=('authored continuation of neighboring residential facade'if bi>1 else'address verified; authored lettering')if home else'fictional authored name',sourceName=b['tags'].get('name'),height=h,style='residential stone bays and recessed core'if home else'office metal fins and blue spandrels'))
g.flush();scene=bpy.context.scene
selected=[];clones={}
for ob in scene.objects:
 if ob.type!='MESH'or not ob.name.startswith('GEN_ArchitectureV7'):continue
 m=ob.data.materials[0]
 if m.name in ['Tower V7 glass','Tower V7 warm','Tower V7 cool','Tower V7 lamp']:continue
 # UV0 is metric planar mapping. UV1 exclusively irradiance.
 copy=clones.get(m.name)
 if copy is None:copy=m.copy();copy.name='ArchitectureBaked '+m.name;clones[m.name]=copy
 ob.data.materials[0]=copy;ob.data.uv_layers.new(name='ArchitectureLightUV');ob.data.uv_layers.active_index=1;selected.append(ob)
bpy.ops.object.select_all(action='DESELECT')
for ob in selected:ob.select_set(True)
bpy.context.view_layer.objects.active=selected[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.002,area_weight=.6,scale_to_bounds=True);bpy.ops.object.mode_set(mode='OBJECT')
baked=bpy.data.images.new('Architecture irradiance',width=2048,height=2048,alpha=True,float_buffer=True);baked.colorspace_settings.name='Non-Color'
for m in clones.values():t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=baked;m.node_tree.nodes.active=t
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=12;scene.cycles.max_bounces=3;scene.cycles.sample_clamp_indirect=3;scene.render.threads_mode='FIXED';scene.render.threads=6;scene.render.bake.margin=4
print('ARCHITECTURE_BAKE_START',len(selected),rooms,flush=True);bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
pix=np.array(baked.pixels[:],np.float32).reshape(-1,4);maximum=float(np.nanmax(pix[:,:3]));scale=max(1,math.ceil(maximum));pix[:,:3]=np.clip(np.nan_to_num(pix[:,:3])/scale,0,1);pix[:,3]=1;baked.pixels.foreach_set(pix.ravel());scene.view_settings.view_transform='Raw';scene.view_settings.exposure=0;scene.view_settings.gamma=1;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.image_settings.color_depth='16';baked.save_render(str(OUT/'irradiance.png'),scene=scene)
neutral=bpy.data.images.new('Architecture UV declaration',width=1,height=1,alpha=False);neutral.pixels[:]=[1,1,1,1];ng=bpy.data.node_groups.get('glTF Material Output')or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
if not ng.interface.items_tree:ng.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
for m in clones.values():
 uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='ArchitectureLightUV';t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=neutral;m.node_tree.links.new(uv.outputs[0],t.inputs['Vector']);hook=m.node_tree.nodes.new('ShaderNodeGroup');hook.node_tree=ng;m.node_tree.links.new(t.outputs[0],hook.inputs['Occlusion'])
for ob in selected:ob.data.uv_layers.active_index=0
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'gangnam-architecture-v7.blend'))
bpy.ops.export_scene.gltf(filepath=str(SRC/'uncompressed.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=False)
(OUT/'bake.json').write_text(json.dumps(dict(buildings=ledger,occupiedNearRooms=rooms,removedFaces=removed,scale=scale,maximumLinearValue=maximum,resolution=2048,notes=['Authored architectural treatment, not measured reconstruction','Existing v3 and v5 irradiance UVs preserved','Name verified against Aladin address listing: https://mall.aladin.co.kr/usedstore/wstoremain.aspx?offcode=Gangnam']),ensure_ascii=False,indent=2));print('ARCHITECTURE_READY',scale,flush=True)
