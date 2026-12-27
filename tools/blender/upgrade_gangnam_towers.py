"""Differentiate mapped high-rises; preserve footprint/height and v5 near-facade lightmap."""
import bpy,bmesh,json,math,random,hashlib,importlib.util
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-facade-v5'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-facade-v5.blend'))
spec=importlib.util.spec_from_file_location('g',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());hero={'way/555228273','way/555228277','way/504508984'}
def center(b):return [sum(p[i]for p in b['ring'][:-1])/(len(b['ring'])-1)for i in (0,1)]
bs=[b for b in D['buildings']if b['id']not in hero and b['height']>=32 and math.hypot(*center(b))<270 and b['tags'].get('building')!='roof']
def inside(x,y,ring):
 ok=False
 for a,b in zip(ring,ring[1:]+ring[:1]):
  if (a[1]>y)!=(b[1]>y)and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:ok=not ok
 return ok
bounds=[]
for b in bs:
 ring=b['ring'][:-1];bounds.append((b,min(p[0]for p in ring)-1,max(p[0]for p in ring)+1,min(p[1]for p in ring)-1,max(p[1]for p in ring)+1))
removed=0
for ob in list(bpy.data.objects):
 if ob.type!='MESH' or 'Building sector'not in ob.name:continue
 bm=bmesh.new();bm.from_mesh(ob.data);delete=[]
 for f in bm.faces:
  c=ob.matrix_world@f.calc_center_median()
  if c.z<5.9:continue
  for b,x0,x1,y0,y1 in bounds:
   if not(x0<c.x<x1 and y0<c.y<y1):continue
   cx,cy=center(b);dx,dy=cx-c.x,cy-c.y;ll=max(.001,math.hypot(dx,dy))
   if inside(c.x+.7*dx/ll,c.y+.7*dy/ll,b['ring'][:-1]):delete.append(f);break
 removed+=len(delete);bmesh.ops.delete(bm,geom=delete,context='FACES');bm.to_mesh(ob.data);bm.free()
 if not len(ob.data.polygons):bpy.data.objects.remove(ob,do_unlink=True)
# Restrained distant indirect-light proxy; occupancy lamps are separate materials.
for n,c,rough,metal,e in [
 ('ivory',(.52,.50,.44),.8,0,.018),('concrete',(.33,.36,.37),.8,0,.022),('blue',(.035,.075,.11),.28,.35,.025),('slate',(.08,.10,.12),.48,.15,.021),('sandstone',(.36,.29,.20),.78,0,.018),('brick',(.24,.12,.075),.88,0,.018),('metal',(.075,.085,.085),.36,.5,.015),('glazing',(.022,.042,.055),.24,.32,.035),('warm',(.80,.53,.24),.7,0,.45),('soft',(.53,.41,.26),.7,0,.25),('cool',(.34,.49,.60),.65,0,.34),('shade',(.12,.12,.10),.9,0,.025)]:g.material('Tower '+n,c,rough,metal,emission=e)
ledger=[];windows=0
for b in bs:
 seed=int(hashlib.sha256(b['id'].encode()).hexdigest()[:8],16);r=random.Random(seed);cx,cy=center(b);kind=b['tags'].get('building');name=b['tags'].get('name','');h=b['height'];ring=b['ring'][:-1]
 residential=kind in ['apartments','residential']
 styles=['glass_grid','vertical_fins','stone_punched','setback_office','brick_commercial']
 style=('residential_balcony'if seed%2 else'residential_core')if residential else styles[seed%len(styles)]
 if h>80 and style=='brick_commercial':style='vertical_fins'
 wall='ivory'if residential else'blue'if style in ['glass_grid','setback_office']else'slate'if style=='vertical_fins'else'brick'if style=='brick_commercial'else'sandstone'
 group=f'Tower zone {int(cx//120)} {int(cy//120)}'
 def box(p,dim,mat,angle=0):g.box(group,*p,*dim,'Tower '+mat,angle)
 def cap(rr,z):
  vv=[Vector((x,y,z))for x,y in rr];g.add_geo(group,[tuple(v)for v in vv],[tuple(v if isinstance(v,int)else vv.index(v)for v in t)for t in tessellate_polygon([vv])],'Tower '+wall)
 tiers=[(ring,6,h)]
 if style=='setback_office':
  inset=[(cx+(x-cx)*.84,cy+(y-cy)*.84)for x,y in ring];split=6+(h-6)*.78;tiers=[(ring,6,split),(inset,split,h)];cap(ring,split)
 for rr,zmin,zmax in tiers:
  area=sum(a[0]*c[1]-c[0]*a[1]for a,c in zip(rr,rr[1:]+rr[:1]));fh0=3.1 if residential else 3.65;nf=max(1,round((zmax-zmin)/fh0));fh=(zmax-zmin)/nf
  for edge,(a,c)in enumerate(zip(rr,rr[1:]+rr[:1])):
   dx,dy=c[0]-a[0],c[1]-a[1];L=math.hypot(dx,dy)
   if L<.7:continue
   ux,uy=dx/L,dy/L;nx,ny=(uy,-ux)if area>0 else(-uy,ux);angle=math.atan2(uy,ux)
   def P(u,v,z):return (a[0]+ux*u-nx*v,a[1]+uy*u-ny*v,z)
   def B(u,v,z,w,d,hh,m):box(P(u,v,z),(w,d,hh),m,angle)
   def pane(u,v,z,w,hh,m):g.add_geo(group,[P(u-w/2,v,z-hh/2),P(u+w/2,v,z-hh/2),P(u+w/2,v,z+hh/2),P(u-w/2,v,z+hh/2)],[(0,1,2,3)if area>0 else(0,3,2,1)],'Tower '+m)
   bay0=4.9 if residential else 2.8 if style in ['glass_grid','setback_office']else 3.5;cols=max(1,int(L/bay0));bay=L/cols
   # Inner backing and continuous piers create real recesses without per-window draw calls.
   B(L/2,.70,(zmin+zmax)/2,L,.10,zmax-zmin,wall)
   for col in range(cols+1):
    width=.48 if residential else .32 if style=='vertical_fins'else .38 if style in ['stone_punched','brick_commercial']else .075
    B(col*bay,-.10,(zmin+zmax)/2,width,.65 if style=='vertical_fins'else .43,zmax-zmin,wall if residential or style in ['stone_punched','brick_commercial']else'metal')
   if style=='residential_core'and L>12:B(L*.5,-.30,(zmin+zmax)/2,1.4,.72,zmax-zmin,'concrete')
   for level in range(nf):
    z0=zmin+level*fh;sp=.66 if residential else .86 if style in ['stone_punched','brick_commercial']else .78;wh=fh-sp;z=z0+sp+wh/2
    B(L/2,.05,z0+sp/2,L,.38,sp,wall)
    if style in ['stone_punched','brick_commercial']and level%3==0:B(L/2,-.22,z0+.10,L+.12,.52,.20,wall)
    # Offices have contiguous occupied floor sections, homes have independent units.
    officeOn=r.random()<.26;first=r.randrange(cols);run=r.randint(1,max(1,cols//2))
    for col in range(cols):
     u=(col+.5)*bay;ww=bay-(.7 if residential else .50 if style in ['stone_punched','brick_commercial']else .16)
     occupied=r.random()<.24 if residential else officeOn and first<=col<first+run
     mat=r.choice(['warm','soft','cool'])if occupied else'glazing';pane(u,.19,z,ww,wh,mat);windows+=1
     if residential:
      B(u,-.05,z,.055,.30,wh,'metal');B(u+ww*.24,-.03,z,.05,.27,wh,'metal')
      if style=='residential_balcony':
       B(u,-.20,z0+sp-.05,ww+.30,.80,.14,'ivory');B(u,-.55,z0+sp+.55,ww,.055,.035,'metal')
       for rail in [-.45,0,.45]:B(u+ww*rail,-.55,z0+sp+.27,.03,.05,.55,'metal')
     elif style=='vertical_fins'and col%2==0:B(col*bay,-.35,(zmin+zmax)/2,.18,.90,zmax-zmin,'concrete')if level==0 else None
     if occupied:
      # Ceiling strip and partial blind give the lit pane a room hierarchy at distance.
      pane(u,.16,z+wh*.32,ww,.08,'cool'if mat=='cool'else'warm')
      if (seed+level+col)%3==0:pane(u-ww*.33,.14,z,ww*.25,wh,'shade')
   B(L/2,-.08,zmax+.03,L+.10,.48,.13,'metal')
  cap(rr,zmax)
 # Different rooftop massing stays at the original maximum height.
 if residential:box((cx,cy,h-.7),(max(2,min(5,math.sqrt(b['area'])*.18)),3,1.4),'concrete')
 ledger.append(dict(id=b['id'],height=h,sourceBuilding=kind,sourceName=name,style=style,typeBasis='OSM residential/apartments tag'if residential else'authored architectural treatment; not verified facade',centroid=[cx,cy]))
g.flush();added=sum(len(o.data.polygons)for o in bpy.context.scene.objects if o.type=='MESH'and o.name.startswith('GEN_Tower '))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-towers-v6.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=False)
(OUT/'towers.json').write_text(json.dumps(dict(buildings=ledger,count=len(ledger),windows=windows,removedFaces=removed,addedFaces=added),ensure_ascii=False,indent=2));print('TOWERS_READY',len(ledger),windows,removed,added,flush=True)
