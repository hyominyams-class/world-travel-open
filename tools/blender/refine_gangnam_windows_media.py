"""Restore restrained room-lit distant windows and replace schematic media graphics."""
import bpy,bmesh,numpy as np,json,math,re,hashlib,importlib.util
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/blender/gangnam/windows-media-v9';OUT=ROOT/'public/assets/life/gangnam-windows-media-v9'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/signatures-v8/gangnam-signatures-v8.blend'))
# Atlas: shaded back/side walls, ceiling fixture and partial curtains, not a solid lit square.
N=1024;cell=256;atlas=np.ones((N,N,4),np.float32);atlas[:,:,:3]=(.004,.008,.012)
y,x=np.mgrid[0:cell,0:cell];u=x/cell;v=y/cell
for i in range(16):
 a=np.zeros((cell,cell,3),np.float32);a[:]=(.003,.007,.011)
 if i%5:
  warm=i%3!=0;tint=np.array((1,.77,.49)if warm else(.65,.80,1))
  # The back wall occupies only the centre; side walls and floor are much darker.
  interior=(u>.09)&(u<.91)&(v>.1)&(v<.9);a[interior]=tint*.16
  back=(u>.22)&(u<.79)&(v>.25)&(v<.76);a[back]=tint*(.34 if i%2 else .27)
  ceiling=(v>.76)&(v<.90)&(u>.09+(v-.76)*.7)&(u<.91-(v-.76)*.6);a[ceiling]=tint*.44
  fixture=(u>.30)&(u<.68)&(v>.815)&(v<.831);a[fixture]=tint*.95
  curtain=(u>.09)&(u<(.20 if i%2 else .35))&interior;a[curtain]=tint*.11
  furniture=(u>.48)&(u<.80)&(v>.24)&(v<.36);a[furniture]=(.006,.009,.011)
  # A narrow mullion interrupts room light without brightening the complete pane.
  a[(abs(u-.5)<.012)&interior]=(.003,.006,.009)
 atlas[(i//4)*cell:(i//4+1)*cell,(i%4)*cell:(i%4+1)*cell,:3]=a
im=bpy.data.images.new('Distant rooms atlas',width=N,height=N,alpha=False);im.pixels.foreach_set(atlas.ravel());im.filepath_raw=str(SRC/'room-light-atlas.png');im.file_format='PNG';im.save()
mat=bpy.data.materials.new('Tower WindowRoom atlas');mat.use_nodes=True;p=mat.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(.025,.045,.065,1);p.inputs['Roughness'].default_value=.25;p.inputs['Metallic'].default_value=.25;p.inputs['Emission Strength'].default_value=.85;t=mat.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;mat.node_tree.links.new(t.outputs['Color'],p.inputs['Emission Color'])
count=0;meshes=0
for ob in bpy.context.scene.objects:
 if ob.type!='MESH'or len(ob.data.materials)!=1:continue
 name=ob.data.materials[0].name
 match=re.fullmatch(r'Tower (?:(?:V7|Signature) )?(?:warm|soft|cool)|Facade far (?:warm|cool)',name)
 legacy='windows'in ob.name.lower()and name in ['GN warm','GN office']
 if not(match or legacy):continue
 ob.data.materials[0]=mat;uv=ob.data.uv_layers[0]if ob.data.uv_layers else ob.data.uv_layers.new(name='UVMap');meshes+=1
 for face in ob.data.polygons:
  coords=[ob.data.vertices[ob.data.loops[l].vertex_index].co for l in face.loop_indices];normal=face.normal;front=abs(normal.z)<.5 and face.area>.25
  c=face.center;i=int(hashlib.sha256(f'{c.x:.1f},{c.y:.1f},{c.z:.1f}'.encode()).hexdigest()[:8],16)%16 if front else 0
  horizontal=Vector((-normal.y,normal.x,0)).normalized()if abs(normal.z)<.5 else Vector((1,0,0));xx=[q.dot(horizontal)for q in coords];yy=[q.z for q in coords];xmin,xmax=min(xx),max(xx);ymin,ymax=min(yy),max(yy)
  for loop,px,py in zip(face.loop_indices,xx,yy):uv.data[loop].uv=((i%4+.005+.99*(px-xmin)/max(.001,xmax-xmin))/4,(i//4+.005+.99*(py-ymin)/max(.001,ymax-ymin))/4)
  if front:count+=1
# Shared atlas allows the former warm/cool batches to share draw calls per sector.
roomGroups={}
for ob in list(bpy.context.scene.objects):
 if ob.type!='MESH'or not ob.data.materials or ob.data.materials[0]!=mat:continue
 corners=[ob.matrix_world@Vector(c)for c in ob.bound_box];cx=(min(c.x for c in corners)+max(c.x for c in corners))/2;cy=(min(c.y for c in corners)+max(c.y for c in corners))/2;roomGroups.setdefault((math.floor(cx/200),math.floor(cy/200)),[]).append(ob)
for (cx,cy),objects in roomGroups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for ob in objects:ob.select_set(True)
 bpy.context.view_layer.objects.active=objects[0]
 if len(objects)>1:bpy.ops.object.join()
 objects[0].name=f'Window room atlas sector {cx} {cy}'
# Remove diagram-style media and the separate SEOUL lettering; keep building identity signs.
removed=0
for ob in list(bpy.context.scene.objects):
 if ob.type!='MESH':continue
 name=ob.data.materials[0].name if ob.data.materials else''
 if (ob.name.startswith('GEN_SignatureFar')and name in ['Tower Signature ink','Tower Signature accent','Tower Signature paper'])or ob.name.startswith('Signature sign SEOUL'):
  bpy.data.objects.remove(ob,do_unlink=True);removed+=1
spec=importlib.util.spec_from_file_location('g',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
g.material('screenFrame',(.018,.022,.027),.40,.3);g.MATS['screenFrame'].name='Tower Media frame'
photo=bpy.data.images.load(str(SRC/'nuit-seoul.png'));screen=bpy.data.materials.new('Tower Billboard NUIT');screen.use_nodes=True;sp=screen.node_tree.nodes['Principled BSDF'];sp.inputs['Base Color'].default_value=(.012,.014,.02,1);sp.inputs['Roughness'].default_value=.6;sp.inputs['Emission Strength'].default_value=.9;tex=screen.node_tree.nodes.new('ShaderNodeTexImage');tex.image=photo;screen.node_tree.links.new(tex.outputs['Color'],sp.inputs['Emission Color'])
D=json.loads((ROOT/'data/processed/geo/gangnam/signature-input-v8.json').read_text());lights=[];panels=[]
for b in D['buildings']:
 if b['id']not in ['way/504506979','way/194455125']:continue
 rr=b['rings'][0][:-1]
 if sum(a[0]*c[1]-c[0]*a[1]for a,c in zip(rr,rr[1:]+rr[:1]))<0:rr.reverse()
 cx,cy=b['centroid'];edges=[]
 for a,c in zip(rr,rr[1:]+rr[:1]):
  dx,dy=c[0]-a[0],c[1]-a[1];L=math.hypot(dx,dy);ux,uy=dx/L,dy/L;nx,ny=uy,-ux;prom=(nx*(-cx)+ny*(-cy))/max(1,math.hypot(cx,cy))
  if L>7 and prom>.25:edges.append((prom,L,a,ux,uy,nx,ny))
 for index,(_,L,a,ux,uy,nx,ny)in enumerate(sorted(edges,reverse=True)[:2 if b['id']=='way/504506979'else 1]):
  def P(u,v,z):return(a[0]+ux*u-nx*v,a[1]+uy*u-ny*v,z)
  monte=b['id']=='way/504506979';w=L-.3 if monte else min(16,L*.48);h=8.8 if monte else 7;u=L/2 if monte else L*.64;z=b['height']-4.6 if monte else b['height']*.47;angle=math.atan2(uy,ux)
  g.box('MediaFrame',*P(u,-.55,z),w,.50,h,'screenFrame',angle)
  verts=[P(u-w/2+.12,-.83,z-h/2+.12),P(u+w/2-.12,-.83,z-h/2+.12),P(u+w/2-.12,-.83,z+h/2-.12),P(u-w/2+.12,-.83,z+h/2-.12)]
  mesh=bpy.data.meshes.new('Media display');mesh.from_pydata(verts,[],[(0,1,2,3)]);mesh.materials.append(screen);uv=mesh.uv_layers.new(name='UVMap')
  for i,q in enumerate([(0,0),(1,0),(1,1),(0,1)]):uv.data[i].uv=q
  ob=bpy.data.objects.new('Media display '+b['id']+' '+str(index),mesh);bpy.context.collection.objects.link(ob)
  lp=P(u,-3.0,z-h*.2);target=P(u,.15,z-h*.75);lights.append({'position':[lp[0],lp[2],-lp[1]],'target':[target[0],target[2],-target[1]],'intensity':36,'range':18,'color':[.80,.83,.91]});panels.append({'building':b['id'],'width':w,'height':h,'position':P(u,-.83,z)})
g.flush()
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'gangnam-windows-media-v9.blend'))
bpy.ops.export_scene.gltf(filepath=str(SRC/'uncompressed.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True)
(OUT/'media.json').write_text(json.dumps({'panels':panels,'lights':lights,'windowFaces':count,'windowMeshes':meshes,'windowBatches':len(roomGroups),'removedGraphicMeshes':removed,'notes':['Distant room atlas is a lighting/depth approximation, not new modeled rooms','Original game-use advertising generated with built-in imagegen','Bounded nearby-wall light proxies; no new shadow pass']},ensure_ascii=False,indent=2));print('WINDOWS_MEDIA_READY',count,meshes,len(panels),flush=True)
