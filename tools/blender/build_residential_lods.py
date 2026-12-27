"""Four independently owned, deterministic residential assets. Retain surveyed/previous outlines."""
import bpy,bmesh,json,math,hashlib,importlib.util
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/blender/residential-v1';OUT=ROOT/'public/assets/life/residential-v1'
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());ids=['way/491095925','way/561457401','way/557469340'];bs=[]
for i,id in enumerate(ids):
 b=next(x for x in D['buildings']if x['id']==id);bs.append({'id':id,'slug':id.replace('/','-'),'name':b['tags'].get('name',''),'ring':b['ring'],'height':b['height'],'base':.14,'style':['balcony','notched_balcony','vertical_core'][i],'source':b['heightSource'],'shapeStatus':'existing v6 envelope retained; photographic reconstruction unverified'})
bs.append({'id':'authored-residence-0','slug':'authored-residence-0','name':'','ring':[[-14.5,18],[-5.5,18],[-5.5,26],[-14.5,26],[-14.5,18]],'base':-5.6,'height':11.8,'style':'courtyard','source':'existing authored six-storey 9m × 8m residence','shapeStatus':'existing authored envelope retained'})
def inside(x,y,r):
 ok=False
 for a,b in zip(r,r[1:]+r[:1]):
  if (a[1]>y)!=(b[1]>y)and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:ok=not ok
 return ok
# Remove only the three owned buildings from v9, including already batched window atlas faces.
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/windows-media-v9/gangnam-windows-media-v9.blend'))
bounds=[(b,min(x for x,y in b['ring'])-.85,max(x for x,y in b['ring'])+.85,min(y for x,y in b['ring'])-.85,max(y for x,y in b['ring'])+.85)for b in bs[:3]];removed=0
for o in list(bpy.context.scene.objects):
 if o.type!='MESH'or not any(s in o.name for s in ['GEN_Tower ','Building sector','Window room atlas sector','Sign text']):continue
 bm=bmesh.new();bm.from_mesh(o.data);faces=[]
 for f in bm.faces:
  c=o.matrix_world@f.calc_center_median()
  for b,x0,x1,y0,y1 in bounds:
   if not(x0<c.x<x1 and y0<c.y<y1 and -.1<c.z<b['height']+1):continue
   rr=b['ring'];distance=1e9
   for a,z in zip(rr,rr[1:]):
    dx,dy=z[0]-a[0],z[1]-a[1];t=max(0,min(1,((c.x-a[0])*dx+(c.y-a[1])*dy)/max(.001,dx*dx+dy*dy)));distance=min(distance,math.hypot(c.x-a[0]-t*dx,c.y-a[1]-t*dy))
   if inside(c.x,c.y,rr)or distance<.8:faces.append(f);break
 removed+=len(faces);bmesh.ops.delete(bm,geom=faces,context='FACES');bm.to_mesh(o.data);bm.free()
 if not len(o.data.polygons):bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'gangnam-context.blend'))
bpy.ops.export_scene.gltf(filepath=str(SRC/'gangnam-context.glb'),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True)
print('CONTEXT_STRIPPED',removed,flush=True)
entries=[]
for b in bs:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 spec=importlib.util.spec_from_file_location('g',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
 roles={};prefix='RV1 '+b['slug']+' '
 colors={'wall':(.49,.47,.42),'frame':(.055,.067,.075),'glass':(.027,.048,.068),'base':(.14,.16,.17),'shell':(.28,.235,.18),'fixture':(.8,.63,.38)}
 for key,c in colors.items():
  g.material(key,c,.78 if key in ['wall','base','shell']else .28,.55 if key=='frame'else .2 if key=='glass'else 0,emission=.55 if key=='fixture'else 0);m=g.MATS[key];m.name=prefix+key;roles[m.name]='fixture'if key=='fixture'else'frame'if key=='frame'else'glass'if key=='glass'else'wall'
 # All LODs share the exact same atlas, colour and seeded occupancy.
 for key,role in [('near-room','nearInterior'),('far-room','farInterior')]:
  g.material(key,(.025,.045,.065),.35,.1);m=g.MATS[key];m.name=prefix+key;roles[m.name]=role;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Emission Strength'].default_value=.85;t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(ROOT/'assets-src/blender/gangnam/windows-media-v9/room-light-atlas.png'),check_existing=True);m.node_tree.links.new(t.outputs['Color'],p.inputs['Emission Color'])
 for key in ['wall','base']:
  m=g.MATS[key];p=m.node_tree.nodes['Principled BSDF'];stem='limestone'if key=='wall'else'granite';folder=ROOT/'assets-src/blender/gangnam/architecture-v7'
  for suffix,socket in [('color','Base Color'),('roughness','Roughness')]:
   t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(folder/(stem+'-'+suffix+'.png')),check_existing=True)
   if suffix=='roughness':t.image.colorspace_settings.name='Non-Color'
   m.node_tree.links.new(t.outputs['Color'],p.inputs[socket])
  p.inputs['Base Color'].default_value=(1,1,1,1)
  t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(folder/(stem+'-normal.png')),check_existing=True);t.image.colorspace_settings.name='Non-Color';normal=m.node_tree.nodes.new('ShaderNodeNormalMap');m.node_tree.links.new(t.outputs['Color'],normal.inputs['Color']);m.node_tree.links.new(normal.outputs[0],p.inputs['Normal'])
 rr=b['ring'][:-1];area=sum(a[0]*c[1]-c[0]*a[1]for a,c in zip(rr,rr[1:]+rr[:1]));rr=rr if area>0 else list(reversed(rr));cx=sum(x for x,y in rr)/len(rr);cy=sum(y for x,y in rr)/len(rr);base=b['base'];top=b['height'];home=b['style']=='courtyard';nf=6 if home else max(1,round((top-6)/3.1));zstart=base if home else 6;fh=(top-zstart)/nf;tiles={};windowRecords=[]
 for lod in range(3):
  group=b['slug']+'_LOD'+str(lod)
  for edge,(a,c)in enumerate(zip(rr,rr[1:]+rr[:1])):
   dx,dy=c[0]-a[0],c[1]-a[1];L=math.hypot(dx,dy)
   if L<.5:continue
   ux,uy=dx/L,dy/L;nx,ny=uy,-ux;angle=math.atan2(uy,ux);front=(edge==0)if home else(nx*(-cx)+ny*(-cy))/max(1,math.hypot(cx,cy))>.4
   def P(u,v,z):return(a[0]+ux*u-nx*v,a[1]+uy*u-ny*v,z)
   def B(u,v,z,w,d,h,mat):g.box(group,*P(u,v,z),w,d,h,mat,angle)
   def pane(u,v,z,w,h,mat,tile=None):
    g.add_geo(group,[P(u-w/2,v,z-h/2),P(u+w/2,v,z-h/2),P(u+w/2,v,z+h/2),P(u-w/2,v,z+h/2)],[(0,1,2,3)],mat)
    if tile is not None:tiles.setdefault((group,mat),[]).append(tile)
   cols=3 if home else max(1,int(L/4.9));bay=L/cols
   if home and not front:B(L/2,.25,(base+top)/2,L,.5,top-base,'wall');continue
   # Continuous inner envelope; near rooms use true side/ceiling recesses in front of it.
   B(L/2,1.30,(zstart+top)/2,L,.08,top-zstart,'wall')
   if not home:
    B(L/2,.45,3,L,.9,6,'base')
    if lod<2:
     for col in range(cols):pane((col+.5)*bay,-.015,2.55,bay-.3,4.1,'glass')
     B(L/2,-.25,5.4,L,1.0,.2,'frame')
     if front:B(L/2,-.65,5.25,L*.75,.06,.06,'fixture')
   for level in range(nf):
    z0=zstart+level*fh;wh=fh-.75;zc=z0+.75+wh/2
    if lod<2:B(L/2,.15,z0+.34,L,.6,.68,'wall')
    for col in range(cols):
     u=(col+.5)*bay;ww=max(.25,bay-.72);seed=int(hashlib.sha256(f"{b['id']}:{edge}:{level}:{col}".encode()).hexdigest()[:8],16);lit=seed%100<27;tile=1+seed%14
     if tile%5==0:tile=2
     if lod==0:windowRecords.append({'id':f'{edge}:{level}:{col}','lit':lit,'tile':tile,'center':P(u,.25,zc)})
     if lit:pane(u,1.0 if lod==0 else .25,zc,ww,wh,'near-room'if lod==0 else'far-room',tile)
     elif lod<2:pane(u,.25,zc,ww,wh,'glass')
     if lod<2:
      for k in [-1,1]:B(u+k*ww/2,-.04,zc,.07,.4,wh,'frame')
      B(u,-.04,zc-wh/2,ww,.40,.08,'frame')
      B(u,0,zc,.055,.3,wh,'frame')
     if lod==0:
      for k in [-1,1]:B(u+k*ww/2,.65,zc,.07,.8,wh,'shell')
      B(u,.65,zc+wh/2-.035,ww,.8,.07,'shell');B(u,.65,zc-wh/2+.035,ww,.8,.07,'base')
      if b['style']in ['balcony','notched_balcony','courtyard']:
       B(u,-.2,z0+.62,ww+.2,.8,.14,'wall');B(u,-.55,z0+1.26,ww,.045,.045,'frame')
       for k in [-.45,0,.45]:B(u+k*ww,-.55,z0+.94,.04,.04,.60,'frame')
    if b['style']=='vertical_core'and L>12 and lod<2:B(L*.5,-.27,(zstart+top)/2,1.4,.75,top-zstart,'base')if level==0 else None
   for u in [0,L]:B(u,-.02,(base+top)/2,.34,.6,top-base,'wall')
   B(L/2,-.08,top-.15,L+.1,.65,.30,'frame')
  vv=[Vector((x,y,top))for x,y in rr];g.add_geo(group,[tuple(v)for v in vv],[tuple(v if isinstance(v,int)else vv.index(v)for v in tri)for tri in tessellate_polygon([vv])],'base')
 g.flush()
 for lod in range(3):
  group=b['slug']+'_LOD'+str(lod);root=bpy.data.objects.new(group,None);bpy.context.collection.objects.link(root)
  for o in list(bpy.context.scene.objects):
   if o.type!='MESH'or not o.name.startswith('GEN_'+group+'_'):continue
   o.parent=root
   for key in ['near-room','far-room']:
    if o.data.materials[0]!=g.MATS[key]:continue
    for face,tile in zip(o.data.polygons,tiles[(group,key)]):
     for loop,(u,v)in zip(face.loop_indices,[(0,0),(1,0),(1,1),(0,1)]):o.data.uv_layers[0].data[loop].uv=((tile%4+.005+u*.99)/4,(tile//4+.005+v*.99)/4)
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(b['slug']+'.blend')))
 bpy.ops.export_scene.gltf(filepath=str(SRC/(b['slug']+'.glb')),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True)
 xs=[x for x,y in rr];zs=[-y for x,y in rr];entry={**b,'url':'/assets/life/residential-v1/'+b['slug']+'.glb','bounds':[min(xs),max(xs),min(zs),max(zs)],'lodDistances':[25,140],'materialRoles':roles,'nightEmissionScale':1,'windows':windowRecords,'validation':'candidate awaiting game review'};entries.append(entry);print('RESIDENCE_READY',b['id'],len(windowRecords),flush=True)
(OUT/'manifest.json').write_text(json.dumps({'version':1,'buildings':entries,'removedBaseFaces':removed,'notes':['Three mapped buildings preserve existing footprints/heights and v6 silhouette types','Exterior photo evidence insufficient; no claim of surveyed reconstruction','Our-home context is authored, separate from Gangnam','All LOD occupancy generated from the same building/edge/floor/bay hash']},ensure_ascii=False,indent=2))
