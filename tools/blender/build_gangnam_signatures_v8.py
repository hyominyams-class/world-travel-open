"""Photo-guided landmarks on cached OSM locations. New file; v7 source preserved."""
import bpy,bmesh,json,math,random,importlib.util,numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-signatures-v8';SRC=ROOT/'assets-src/blender/gangnam/signatures-v8'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/architecture-v7/gangnam-architecture-v7.blend'))
spec=importlib.util.spec_from_file_location('g',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
DATA=json.loads((ROOT/'data/processed/geo/gangnam/signature-input-v8.json').read_text());buildings=DATA['buildings']
def inside(x,y,rr):
 ok=False
 for a,b in zip(rr,rr[1:]+rr[:1]):
  if (a[1]>y)!=(b[1]>y)and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:ok=not ok
 return ok
bounds=[]
for b in buildings[:4]:
 for rr in b['rings']:bounds.append((rr,min(p[0]for p in rr)-1,max(p[0]for p in rr)+1,min(p[1]for p in rr)-1,max(p[1]for p in rr)+1,b['height']))
removed=0
for ob in list(bpy.data.objects):
 if ob.type!='MESH'or not any(s in ob.name for s in ['Building sector','GEN_Tower ','Sign text','ART_sign']):continue
 bm=bmesh.new();bm.from_mesh(ob.data);ff=[]
 for f in bm.faces:
  c=ob.matrix_world@f.calc_center_median()
  for rr,x0,x1,y0,y1,h in bounds:
   if not(x0<c.x<x1 and y0<c.y<y1 and c.z<h+2):continue
   distance=1e9
   for a,b in zip(rr,rr[1:]+rr[:1]):
    dx,dy=b[0]-a[0],b[1]-a[1];t=max(0,min(1,((c.x-a[0])*dx+(c.y-a[1])*dy)/max(.001,dx*dx+dy*dy)));distance=min(distance,math.hypot(c.x-a[0]-t*dx,c.y-a[1]-t*dy))
   if inside(c.x,c.y,rr)or distance<.85:ff.append(f);break
 removed+=len(ff);bmesh.ops.delete(bm,geom=ff,context='FACES');bm.to_mesh(ob.data);bm.free()
 if not len(ob.data.polygons):bpy.data.objects.remove(ob,do_unlink=True)
# Reuse the v7 portable PBR surface maps, without its irradiance hooks.
for n,original in [('stone','limestone'),('base','granite'),('metal','silver'),('panel','panel'),('bronze','bronze'),('frame','frame'),('room','plaster'),('ceiling','ceiling'),('floor','wood'),('curtain','curtain')]:
 source=bpy.data.materials.get('Tower V7 '+original)or bpy.data.materials['ArchitectureBaked Tower V7 '+original]
 m=source.copy();m.name='Tower Signature '+n
 for node in list(m.node_tree.nodes):
  if node.type=='UVMAP'or(node.type=='GROUP'and node.node_tree.name=='glTF Material Output')or(node.type=='TEX_IMAGE'and node.image and ('irradiance'in node.image.name.lower()or'UV declaration'in node.image.name)):m.node_tree.nodes.remove(node)
 g.MATS[n]=m
for n,c,r,mt,e in [('blue',(.04,.095,.15),.18,.55,.018),('teal',(.07,.19,.19),.22,.45,.012),('silverglass',(.10,.16,.19),.24,.48,.014),('warm',(.63,.48,.29),.6,0,.45),('cool',(.34,.48,.57),.6,0,.3),('lamp',(1,.76,.47),.5,0,2),('ink',(.02,.07,.065),.9,0,.6),('paper',(.68,.72,.62),.9,0,1.1),('accent',(.23,.48,.40),.9,0,.9)]:
 g.material(n,c,r,mt,emission=e);g.MATS[n].name='Tower Signature '+n
font=bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc');rooms=0;windows=0;ledger=[]
def orient(rr):
 rr=rr[:-1]if rr[0]==rr[-1]else rr
 return rr if sum(a[0]*b[1]-b[0]*a[1]for a,b in zip(rr,rr[1:]+rr[:1]))>0 else list(reversed(rr))
def cap(group,rr,z,mat):
 vv=[Vector((x,y,z))for x,y in rr];g.add_geo(group,[tuple(v)for v in vv],[tuple(v if isinstance(v,int)else vv.index(v)for v in tri)for tri in tessellate_polygon([vv])],mat)
def sign(body,p,angle,width,size=.65):
 cv=bpy.data.curves.new('Landmark identity','FONT');cv.body=body;cv.font=font;cv.size=size;cv.space_character=1.12;cv.align_x='CENTER';cv.align_y='CENTER';cv.extrude=.012;cv.resolution_u=2;o=bpy.data.objects.new('Signature sign '+body,cv);bpy.context.collection.objects.link(o);o.location=p;o.rotation_euler=(math.pi/2,0,angle);o.data.materials.append(g.MATS['paper']);bpy.context.view_layer.update();s=min(1,width/max(.1,o.dimensions.x));o.scale=(s,s,s);bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH');o.select_set(False)
def area_light(p,target,power,size,color):
 d=bpy.data.lights.new('Signature baked light','AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size;o=bpy.data.objects.new(d.name,d);bpy.context.collection.objects.link(o);o.location=p;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def poster(group,P,angle,u,z,w,h):
 # Original flat-colour graphic: crescent above a stylised skyline; not copied advertising.
 g.box(group,*P(u,-.55,z),w,.45,h,'frame',angle);g.box(group,*P(u,-.80,z),w-.3,.05,h-.3,'ink',angle)
 for k in range(7):
  ww=w*.095;hh=h*(.12+(.13*(k*3%5)));g.box(group,*P(u-w*.36+k*w*.12,-.86,z-h*.46+hh/2),ww,.025,hh,'accent',angle)
 # Crescent cutout silhouette, kept as geometry in the sign plane.
 for k in range(18):
  a0=k*math.pi/18;a1=(k+1)*math.pi/18;cx=u+w*.27;cz=z+h*.20;r=h*.22
  vs=[P(cx+r*math.cos(a0),-.90,cz+r*math.sin(a0)),P(cx+r*math.cos(a1),-.90,cz+r*math.sin(a1)),P(cx+r*.65*math.cos(a1),-.90,cz+r*.65*math.sin(a1)),P(cx+r*.65*math.cos(a0),-.90,cz+r*.65*math.sin(a0))];g.add_geo(group,vs,[(0,1,2,3)],'paper')
 sign('SEOUL',P(u-w*.19,-.94,z+h*.23),angle,w*.5,h*.18)

def envelope(b,rr,zbase,top,style,tag):
 global rooms,windows
 rr=orient(rr);group='SignatureFar '+tag;R=random.Random(tag);cx,cy=b['centroid'];nearBuilding=b['id'].startswith('way/')
 skin='stone'if style in ['stone_frame','corner_media','carved_residential']else'panel';glass='teal'if style=='corner_media'else'silverglass'if style.startswith('interlocking')else'blue'
 for ei,(a,c)in enumerate(zip(rr,rr[1:]+rr[:1])):
  dx,dy=c[0]-a[0],c[1]-a[1];L=math.hypot(dx,dy)
  if L<.5:continue
  ux,uy=dx/L,dy/L;nx,ny=uy,-ux;angle=math.atan2(uy,ux);prominent=(nx*(-cx)+ny*(-cy))/max(1,math.hypot(cx,cy))>.25
  def P(u,v,z):return(a[0]+ux*u-nx*v,a[1]+uy*u-ny*v,z)
  def B(u,v,z,w,d,h,mat,near=False):
   target=('SignatureNear '+tag)if near else group
   if d<=.05 and mat in ['blue','teal','silverglass','warm','cool']:
    g.add_geo(target,[P(u-w/2,v-d/2,z-h/2),P(u+w/2,v-d/2,z-h/2),P(u+w/2,v-d/2,z+h/2),P(u-w/2,v-d/2,z+h/2)],[(0,1,2,3)],mat)
   else:g.box(target,*P(u,v,z),w,d,h,mat,angle)
  floor=max(1,round((top-zbase)/3.7));fh=(top-zbase)/floor;cols=max(1,round(L/(3.6 if skin=='stone'else 2.8)));bay=L/cols
  for f in range(floor):
   z0=zbase+f*fh;close=nearBuilding and prominent and z0<18;sp=.72 if skin=='stone'else .35 if style=='horizontal_glass'else .55;wh=fh-sp;z=z0+sp+wh/2
   B(L/2,.2,z0+sp/2,L,.42,sp,skin,close)
   if style in ['horizontal_glass','interlocking_horizontal','interlocking_tall']:B(L/2,-.08,z0+.1,L,.20,.10,'metal',close)
   litfloor=R.random()<(.40 if style.startswith('interlocking')else .30);run=R.randrange(max(1,cols));runend=run+R.randint(1,max(1,cols//2))
   for col in range(cols):
    u=(col+.5)*bay;ww=bay-(.5 if skin=='stone'else .14);lit=litfloor and run<=col<runend;windows+=1
    # Broad quiet stone flank is particular to ARA, not copied to the other towers.
    solid=style=='stone_frame'and L>18 and .30<col/max(1,cols-1)<.82
    if solid:B(u,.12,z,bay,.5,wh,'stone',close);continue
    B(col*bay,0,z,.26 if skin=='stone'else .06,.42,wh,skin if skin=='stone'else'metal',close)
    if close and lit and rooms<75:
     rooms+=1;dep=1.45;B(u,dep,z,ww,.07,wh,'room',True);B(u,dep/2,z-wh/2,ww,dep,.08,'floor',True);B(u,dep/2,z+wh/2,ww,dep,.08,'ceiling',True)
     for side in [-1,1]:B(u+side*ww/2,dep/2,z,.06,dep,wh,'room',True)
     B(u,.7,z+wh/2-.13,ww*.6,.1,.035,'lamp');area_light(P(u,.7,z+wh/2-.2),P(u,-.3,z-wh/2),50,ww*.6,(1,.77,.48))
     if col%2==0:
      for k in range(3):B(u-ww*.33+k*.1,.28,z,.06,.09,wh,'curtain',True)
    else:
     B(u,.15,z,ww,.035,wh,('warm'if col%3 else'cool')if lit else glass)
     if lit and (col+f)%3==0:B(u,.11,z+wh*.29,ww*.8,.035,.055,'lamp')
    if style in ['interlocking_vertical','interlocking_tall']and col%2==0:B(col*bay,-.16,z,.1,.40,wh,'metal')
  for u in [0,L]:B(u,-.05,(zbase+top)/2,.28 if skin=='stone'else .1,.55,top-zbase,skin)
  B(L/2,-.06,top-.12,L+.05,.4,.24,skin)
  if zbase<1:
   B(L/2,.2,2.5,L,.5,5,'base',prominent and nearBuilding)
   for col in range(cols):
    u=(col+.5)*bay;B(u,-.09,2.3,bay-.25,.05,3.6,glass);B(col*bay,-.20,2.5,.14,.45,4.9,'metal')
   B(L/2,-.5,5,L,1.25,.22,'metal',prominent and nearBuilding)
   if prominent:
    sign(b['name'],P(L/2,-1.18,5.6),angle,L*.72,.65)
    B(L/2,-1.02,4.86,L*.85,.06,.05,'lamp');area_light(P(L/2,-1,4.7),P(L/2,0,1),170,L*.65,(1,.8,.55))
  if prominent and nearBuilding:
   area_light(P(L/2,-15,16),P(L/2,0,14),3000,L,(.62,.77,1))
  if style=='horizontal_glass'and prominent and L>22:poster(group,P,angle,L*.64,top*.47,min(16,L*.48),7)
  if style=='corner_media'and prominent and L>7:poster(group,P,angle,L/2,top+4.4,L-.3,8.8)
 cap(group,rr,top,skin)

for bi,b in enumerate(buildings):
 style=b['style'];h=b['height'];cx,cy=b['centroid']
 if style=='wave_glass':
  rr=orient(b['rings'][0]);a,c=max(zip(rr,rr[1:]+rr[:1]),key=lambda q:math.dist(q[0],q[1]));ux,uy=(c[0]-a[0])/math.dist(a,c),(c[1]-a[1])/math.dist(a,c);vx,vy=-uy,ux
  coords=[((x-cx)*ux+(y-cy)*uy,(x-cx)*vx+(y-cy)*vy)for x,y in rr];hx=(max(x for x,y in coords)-min(x for x,y in coords))/2;hy=(max(y for x,y in coords)-min(y for x,y in coords))/2
  def pos(u,v,z):
   t=z/h;fade=min(1,max(0,z/12));sx=3.2*math.sin(t*math.tau*1.25)*fade;sy=2.5*math.sin(t*math.tau*1.25+.8)*fade
   return(cx+ux*(u+sx)+vx*(v+sy),cy+uy*(u+sx)+vy*(v+sy),z)
  # Shifted contours produce real waves; the base remains on the mapped footprint.
  corners=[(-hx,-hy),(hx,-hy),(hx,hy),(-hx,hy)];nz=72
  for edge,(a,c)in enumerate(zip(corners,corners[1:]+corners[:1])):
   L=math.dist(a,c);n=max(3,round(L/1.35))
   for k in range(n):
    aa=(a[0]+(c[0]-a[0])*k/n,a[1]+(c[1]-a[1])*k/n);bb=(a[0]+(c[0]-a[0])*(k+1)/n,a[1]+(c[1]-a[1])*(k+1)/n)
    for j in range(nz):
     z0=j*h/nz;z1=(j+1)*h/nz;vs=[pos(*aa,z0),pos(*bb,z0),pos(*bb,z1),pos(*aa,z1)];mat='warm'if j%2==0 and (j*13+edge*19)%31<6 and 2<k<n*.55 else'blue';g.add_geo('SignatureFar GT',vs,[(0,1,2,3)],mat);windows+=1
     if k%1==0:g.rod('SignatureFar GT frame',pos(*aa,z0),pos(*aa,z1),.045,'metal',4)
     if j%2==0:g.rod('SignatureFar GT floor',pos(*aa,z0),pos(*bb,z0),.028,'frame',4)
  cap('SignatureFar GT roof',[(pos(x,y,h)[0],pos(x,y,h)[1])for x,y in corners],h,'panel')
  envelope(b,b['rings'][0],.1,7,'horizontal_glass','GT base')
 elif style.startswith('interlocking'):
  for part,ring in enumerate(b['rings']):
   rr=orient(ring);pcx=sum(x for x,y in rr)/len(rr);pcy=sum(y for x,y in rr)/len(rr)
   # Two inset heights and a deep joint create readable interlocking volumes.
   envelope(b,rr,.1,9,'horizontal_glass',f'{bi} podium {part}')
   top=h if part==0 else min(h,32)
   lower=[(pcx+(x-pcx)*.94,pcy+(y-pcy)*.94)for x,y in rr];upper=[(pcx+(x-pcx)*.79,pcy+(y-pcy)*.84)for x,y in rr]
   envelope(b,lower,9,top*.73,style,f'{bi} lower {part}');envelope(b,upper,top*.73,top,('interlocking_vertical'if style!='interlocking_vertical'else'interlocking_horizontal'),f'{bi} upper {part}')
 elif style=='carved_residential':
  # Footprint restoration with authored upper setbacks; void locations remain provisional.
  for part,ring in enumerate(b['rings']):
   rr=orient(ring);envelope(b,rr,.1,8,'horizontal_glass',f'{bi} podium')
   for tier in range(4):
    factor=[.93,.82,.90,.78][tier];r=[(cx+(x-cx)*factor,cy+(y-cy)*factor)for x,y in rr];envelope(b,r,8+(h-8)*tier/4,8+(h-8)*(tier+1)/4,'carved_residential',f'{bi} tier{tier}')
 else:
  for part,rr in enumerate(b['rings']):envelope(b,rr,.1,h-9 if style=='corner_media'else h,style,f'{bi} part{part}')
 ledger.append({'id':b['id'],'name':b['name'],'height':h,'style':style,'basis':b['geometryBasis'],'limitation':'upper massing provisional; exact voids not reconstructed'if style=='carved_residential'else b['heightStatus']})
g.flush()
bspec=importlib.util.spec_from_file_location('batch_signature',Path(__file__).with_name('batch_signature_background.py'));batcher=importlib.util.module_from_spec(bspec);bspec.loader.exec_module(batcher);batchReport=batcher.batch()
scene=bpy.context.scene;selected=[];clones={}
for ob in scene.objects:
 if ob.type!='MESH'or not ob.name.startswith('GEN_SignatureNear'):continue
 m=ob.data.materials[0]
 if m.name not in clones:
  cp=m.copy();cp.name='SignatureBaked '+m.name;clones[m.name]=cp
 ob.data.materials[0]=clones[m.name];ob.data.uv_layers.new(name='SignatureLightUV');ob.data.uv_layers.active_index=1;selected.append(ob)
bpy.ops.object.select_all(action='DESELECT')
for ob in selected:ob.select_set(True)
bpy.context.view_layer.objects.active=selected[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.002,area_weight=.5,scale_to_bounds=True);bpy.ops.object.mode_set(mode='OBJECT')
im=bpy.data.images.new('Signature irradiance',width=2048,height=2048,alpha=True,float_buffer=True);im.colorspace_settings.name='Non-Color'
for m in clones.values():t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;m.node_tree.nodes.active=t
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=32;scene.cycles.max_bounces=3;scene.cycles.sample_clamp_indirect=3;scene.render.threads_mode='FIXED';scene.render.threads=6;scene.render.bake.margin=4
print('SIGNATURE_BAKE',len(selected),rooms,flush=True);bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
pix=np.array(im.pixels[:],np.float32).reshape(-1,4);maximum=float(np.nanmax(pix[:,:3]));scale=max(1,math.ceil(maximum));pix[:,:3]=np.clip(np.nan_to_num(pix[:,:3])/scale,0,1);pix[:,3]=1;im.pixels.foreach_set(pix.ravel());scene.view_settings.view_transform='Raw';scene.view_settings.exposure=0;scene.view_settings.gamma=1;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.image_settings.color_depth='16';im.save_render(str(OUT/'irradiance.png'),scene=scene)
neutral=bpy.data.images.new('Signature UV declaration',width=1,height=1,alpha=False);neutral.pixels[:]=[1,1,1,1];ng=bpy.data.node_groups.get('glTF Material Output')
for m in clones.values():
 uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='SignatureLightUV';t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=neutral;m.node_tree.links.new(uv.outputs[0],t.inputs['Vector']);hook=m.node_tree.nodes.new('ShaderNodeGroup');hook.node_tree=ng;m.node_tree.links.new(t.outputs[0],hook.inputs['Occlusion'])
for ob in selected:ob.data.uv_layers.active_index=0
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'gangnam-signatures-v8.blend'))
bpy.ops.export_scene.gltf(filepath=str(SRC/'uncompressed.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True)
(OUT/'bake.json').write_text(json.dumps({'buildings':ledger,'scale':scale,'maximumLinearValue':maximum,'rooms':rooms,'windows':windows,'removedFaces':removed,'resolution':2048,'batching':batchReport},ensure_ascii=False,indent=2));print('SIGNATURE_READY',scale,flush=True)
