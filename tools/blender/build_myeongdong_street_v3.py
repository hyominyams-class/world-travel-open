"""Photo/target-led exterior rebuild. Named, authored properties; no cyclic shops.

Uses the editable v2 room shells, retaining the gameplay street/cafe coordinates.
Writes a candidate first; tools/assets/finalize_myeongdong_v3.mjs activates it.
"""
import bpy, json, math, random, importlib.util
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'assets-src/blender/myeongdong-street-v3'
OUT=ROOT/'public/assets/life/myeongdong-street-v3'
OUT.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('parts',Path(__file__).with_name('build_life_places.py'))
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/myeongdong-frontage-v2/myeongdong-frontages.blend'))
p.M={m.name:m for m in bpy.data.materials}
design=json.loads((SRC/'design.json').read_text())
rooms=json.loads((ROOT/'public/assets/life/myeongdong-frontage-v2/production.json').read_text())['rooms']
remove=('upper ','window ','curtain','roof trim','facade seam','storey cornice','fascia ','blade ','awning')
for o in list(bpy.context.scene.objects):
 parts=o.name.split(' ',3)
 if (o.name.startswith('MD ') and len(parts)>3 and parts[3].startswith(remove)) or o.name.startswith(('Paving joint','Quality paving')):
  bpy.data.objects.remove(o,do_unlink=True)

def material(n,c,rough=.65,metal=0,emit=0,source=None):
 m=p.M[source].copy() if source else bpy.data.materials.new(n)
 m.name=n;m.use_nodes=True;m.diffuse_color=(*c,1)
 b=m.node_tree.nodes.get('Principled BSDF')
 b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough
 b.inputs['Metallic'].default_value=metal
 b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=emit
 p.M[n]=m;return n
walls={'stone':(.48,.47,.43),'plaster':(.57,.55,.49),'brick':(.28,.105,.062),'ivory':(.72,.69,.60),'charcoal':(.045,.055,.060),'sage':(.25,.30,.27)}
accents={'olive':(.035,.10,.075),'wine':(.18,.028,.037),'navy':(.026,.052,.090),'ivory':(.72,.68,.56),'charcoal':(.018,.023,.027),'ochre':(.35,.21,.061),'cobalt':(.030,.088,.18),'rose':(.31,.15,.16),'terracotta':(.32,.10,.050)}
hexes={'olive':'#17392d','wine':'#642530','navy':'#1f344c','ivory':'#ded5ba','charcoal':'#20272b','ochre':'#8b622a','cobalt':'#244b7a','rose':'#88565c','terracotta':'#914a32'}
for n,c in walls.items():material('V3 wall '+n,c,.82,source='stone' if n in ('stone','brick') else 'wall')
for n,c in accents.items():material('V3 sign '+n,c,.37,.16)
material('V3 champagne',(.40,.32,.20),.30,.72)
material('V3 steel',(.20,.23,.25),.30,.80)
material('V3 mortar',(.15,.13,.105),.96)
material('V3 cornice',(.52,.49,.43),.72,source='stone')
material('V3 interior shade',(.025,.036,.044),.86)
material('V3 blinds',(.37,.37,.32),.9)
material('V3 warm window',(.22,.17,.115),.75,emit=.24)
material('V3 lamp',(1,.77,.40),.25,emit=3)
material('V3 glass',(.32,.42,.46),.20,.14)
g=p.M['V3 glass'];g.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.27;g.surface_render_method='DITHERED'
signs=[];lights=[];colliders=[]
for r,d in zip(rooms,design['shops']):
 i=r['id'];side=r['side'];front=r['front'];z=r['z'];w=r['width'];h=r['height'];y=-z
 rng=random.Random(23000+i)
 prefix=f"MD {i:02d} exterior"
 wall='V3 wall '+d['wall'];accent='V3 sign '+d['accent']
 key=d.get('key',f'life.md.shop.{i:02d}')
 def box(label,depth,u,height,dx,du,dh,mat=wall,bevel=.006):
  if min(dx,du,dh)<=0:return None
  return p.box(prefix+' '+label,(side*(front+depth),y+u,height),(dx,du,dh),mat,bevel)
 def label(depth,u,height,width,tall,key=key,accent_name=d['accent'],**extra):
  signs.append(dict(position=[side*(front+depth),height,z-u],key=key,side=side,width=width,height=tall,
   color='#26302f' if accent_name=='ivory' else '#f4ebd6',background=hexes[accent_name],
   font='serif' if r['kind'] in ('bakery','books') else 'sans',weight=500 if d['sign']=='letters' else 650,**extra))
 # Unique, physically layered fascia and shop-front jamb treatment.
 sign_height={'letters':.76,'framed':.90,'slim':.53}[d['sign']]
 sign_y=3.35+(.08 if d['sign']=='letters' else -.04)
 box('sign housing',-.16,0,sign_y,.30,w-.14,sign_height,accent,.025)
 if d['sign']=='framed':
  for zz in [sign_y-sign_height/2+.055,sign_y+sign_height/2-.055]:box('brass frame',-.322,0,zz,.045,w-.23,.025,'V3 champagne')
  for uu in [-w/2+.13,w/2-.13]:box('brass frame',-.322,uu,sign_y,.045,.028,sign_height-.10,'V3 champagne')
 label(-.329,0,sign_y,w-.52,sign_height-.20)
 for u in [-w/2+.12,w/2-.12]:
  box('portal surround',-.19,u,1.55,.32,.23,3.1,wall,.018)
 if d['sign']=='letters':
  box('under sign light',-.28,0,2.97,.09,w-.35,.026,'V3 lamp',0)
 elif d['sign']=='framed':
  # Sloped fabric canopy rather than identical horizontal slabs.
  canopy=box('fabric canopy',-.52,0,2.92,1.0,w-.18,.065,accent)
  canopy.rotation_euler[1]=side*-.14
  box('canopy valance',-.98,0,2.83,.055,w-.18,.15,accent)
  for uu in [-w*.43,w*.43]:box('canopy bracket',-.43,uu,2.73,.68,.035,.038,'V3 steel')
 # Shop uplights, differentiated interior colour and ceiling height trims.
 for uu in [-w*.33,w*.33]:
  box('spot bracket',-.34,uu,3.92,.44,.045,.045,'V3 steel')
  box('spot hood',-.53,uu,3.86,.20,.17,.13,'V3 steel')
  box('spot aperture',-.53,uu,3.79,.15,.12,.018,'V3 lamp',0)
 if d['blade']:
  bh=1.65+(i%4)*.30;bw=.64+(i%3)*.10;by=4.5+bh*.35
  u=(-w*.37 if i%2 else w*.37)
  for zz in [by-bh*.35,by+bh*.35]:box('blade standoff',-.43,u,zz,.85,.055,.055,'V3 steel')
  box('blade enclosure',-.96,u,by,bw,.19,bh,accent,.024)
  signs.append(dict(position=[side*(front-.96),by,z-u-.103],side=0,key=key,width=bw-.10,height=bh-.16,color='#27382f' if d['accent']=='ivory' else '#f1e6d3',background=hexes[d['accent']],font='serif' if r['kind']=='bakery' else 'sans'))
 # Distinct upper facade: real holes, deep returns, varied bays/floor height.
 base=3.94;roof=h+[-.12,.26,.08,-.18,.34][i%5]
 box('rear mass',4.35,0,(roof+base)/2,5.6,w-.08,roof-base,wall)
 box('base ledge',.02,0,3.89,.42,w-.02,.16,'V3 cornice')
 bay=w/d['bays'];opening=bay*d['window'];cursor=-w/2+.03
 centers=[-w/2+bay*(j+.5) for j in range(d['bays'])]
 step=d['storey'];rowcount=max(1,int((roof-base-.22)/step))
 for col,u in enumerate(centers):
  lo=u-opening/2;hi=u+opening/2
  box('pier',.27,(cursor+lo)/2,(roof+base)/2,.66,lo-cursor,roof-base,wall);cursor=hi
  last=base
  for row in range(rowcount):
   cy=base+step*(row+.52);wh=min(step-.70,2.35 if d['style'] in ('ribbon','fins') else 1.84)
   bottom=cy-wh/2;top=cy+wh/2
   if top>roof-.25:continue
   box('spandrel',.27,u,(last+bottom)/2,.66,opening,bottom-last,wall);last=top
   warm=(row==0 or (i*7+col*3+row)%7==0)
   box('window inner back',1.28,u,cy,.05,opening,wh,'V3 warm window' if warm else 'V3 interior shade')
   box('window inner floor',.66,u,bottom,1.24,opening,.06,'V3 interior shade')
   box('window inner ceiling',.66,u,top,1.24,opening,.05,'V3 interior shade')
   for du in [-opening/2,opening/2]:box('window side return',.53,u+du,cy,1.35,.065,wh,wall)
   box('upper glazing',-.085,u,cy,.016,opening-.09,wh-.09,'V3 glass',0)
   frame='V3 champagne' if d['style']=='fins' else 'MD charcoal'
   for du in [-opening/2+.035,opening/2-.035]:box('window frame',-.13,u+du,cy,.12,.055,wh+.03,frame)
   for hh in [bottom,top]:box('window sill',-.17,u,hh,.25,opening+.12,.065,frame)
   divisions=3 if d['style']=='ribbon' else 2 if opening>1.65 else 1
   for j in range(1,divisions):box('mullion',-.145,u-opening/2+opening*j/divisions,cy,.10,.038,wh,frame)
   if d['style']=='brick':box('brick lintel',-.11,u,top+.12,.20,opening+.32,.20,wall)
   if (col+i+row)%3==0:
    bh=wh*(.25+.13*((row+i)%3))
    box('roller blind',.25,u,top-bh/2,.025,opening-.08,bh,'V3 blinds')
    for j in range(int(bh/.13)):box('blind slat',.228,u,top-j*.13,.014,opening-.10,.014,'MD charcoal',0)
   elif warm:
    box('office desk',.72,u,bottom+.73,.50,opening*.68,.07,'oak')
    if opening>1:box('desk screen',.84,u,bottom+1.0,.055,.40,.29,'MD charcoal')
   if row==0 and i in [1,5,18,23]:
    box('window planter',-.28,u,bottom+.07,.40,opening*.68,.20,accent)
    p.plant(side*(front-.26),y+u,bottom+.18,.43)
  box('upper head',.27,u,(last+roof)/2,.66,opening,roof-last,wall)
 box('end pier',.27,(cursor+w/2-.03)/2,(roof+base)/2,.66,w/2-.03-cursor,roof-base,wall)
 if d['style']=='fins':
  for j in range(d['bays']+1):box('vertical fin',-.25,-w/2+.12+j*(w-.24)/d['bays'],(base+roof)/2,.42,.09,roof-base,'V3 champagne')
 elif d['style']=='pilaster':
  for uu in [-w/2+.18,w/2-.18]:box('pilaster',-.20,uu,(base+roof)/2,.24,.22,roof-base,'V3 cornice')
  for row in range(1,rowcount+1):box('stone band',-.15,0,min(base+step*row,roof-.15),.23,w-.03,.11,'V3 cornice')
 elif d['style']=='ribbon':
  for row in range(rowcount):box('metal storey ribbon',-.17,0,base+step*(row+1)-.12,.23,w-.05,.12,'V3 steel')
 # Brick joints occupy masonry only; no dark grid drawn across window holes.
 if d['style']=='brick':
  zz=base+.13
  while zz<roof:
   for u in [-w/2+.11,w/2-.11]:box('brick bed joint',-.071,u,zz,.008,.20,.012,'V3 mortar',0)
   for row in range(rowcount):
    cy=base+step*(row+.52)
    if cy+.95<zz<base+step*(row+1)+.3:
     box('brick bed joint',-.071,0,zz,.008,w-.07,.012,'V3 mortar',0)
     for j in range(int(w/.28)):
      uu=-w/2+.14+j*.28+(.14 if int(zz/.09)%2 else 0)
      if abs(uu)<w/2-.04:box('brick head joint',-.077,uu,zz+.042,.009,.008,.078,'V3 mortar',0)
     break
   zz+=.095
 else:
  for zz in [base+j*.85 for j in range(1,int((roof-base)/.85))]:
   for uu in [-w/2+.13,w/2-.13]:box('cladding joint',-.069,uu,zz,.008,.23,.009,'V3 mortar',0)
 # Roof silhouettes, flashings and concealed services vary by property.
 box('parapet',.12,0,roof+.17,.55,w,.34,wall)
 box('parapet flashing',-.03,0,roof+.37,.78,w+.13,.065,'V3 steel')
 if i in [1,4,10,17,23,29]:
  box('roof stair head',2.8,w*.19,roof+1.06,2.2,w*.40,1.5,'V3 wall plaster')
  box('stair roof',2.8,w*.19,roof+1.85,2.36,w*.43,.10,'V3 steel')
 if i%3==0:
  box('service pipe',-.12,w*.47,(roof+3.8)/2,.075,.07,roof-3.8,'V3 steel')
 for tenant in [t for t in design['tenants'] if t['shop']==i]:
  u=w*.35;hh=2.5;ww=.79;cy=tenant['y'];an=tenant['accent'];tm='V3 sign '+an
  for zz in [cy-.92,cy+.92]:box('tenant bracket',-.47,u,zz,.94,.06,.055,'V3 steel')
  box('tenant blade',-1.06,u,cy,ww,.21,hh,tm,.025)
  signs.append(dict(position=[side*(front-1.06),cy,z-u-.112],side=0,key='life.md.tenant.'+tenant['id'],width=ww-.12,height=hh-.16,color='#303d35' if an=='ivory' else '#f6eddb',background=hexes[an],font='sans'))
  box('tenant fascia',-.105,0,base+.26,.22,w-.18,.53,tm)
  label(-.226,0,base+.26,w-.45,.35,key='life.md.tenant.'+tenant['id'],accent_name=an)
 r.update(name=d['name'][0],messageKey=key,design=d)

# Small-format paving: shared mesh per tone, deterministic staggering and scale.
for j,c in enumerate([(.16,.175,.18),(.19,.20,.20),(.22,.23,.225),(.18,.19,.185),(.24,.245,.23)]):
 material('V3 paving '+str(j),c,.72,source='stone')
groups={j:([],[]) for j in range(5)}
rng=random.Random(90220)
for row in range(262):
 yy=-47+row*.30
 for col in range(24):
  xx=-5.2+col*.45+(row%2)*.225
  if xx>5.25:continue
  vs,faces=groups[rng.randrange(5)];n=len(vs)
  vs.extend([(xx,yy,.024),(xx+.44,yy,.024),(xx+.44,yy+.288,.024),(xx,yy+.288,.024)])
  faces.append((n,n+1,n+2,n+3))
for j,(vs,faces) in groups.items():
 o=p.mesh('V3 street paving '+str(j),vs,faces,'V3 paving '+str(j));p.uv(o,1)
for x in [-3.78,3.78]:
 p.box('V3 drainage stone',(x,-7.5,.026),(.16,79,.027),'V3 cornice',0)
 for j in range(79):
  p.box('V3 drainage slot',(x,-46.5+j,.042),(.055,.91,.008),'MD charcoal',0)
# Stainless service carts sit outside the navigation corridor and cafe entrance.
for index,(x,z) in enumerate([(-4.10,30.8),(4.12,-9.0),(-4.08,-19.6)]):
 y=-z;colour='V3 sign '+['wine','olive','navy'][index]
 p.box('V3 cart cabinet',(x,y,.57),(.72,1.40,.91),'V3 steel',.03)
 p.box('V3 cart counter',(x,y,1.06),(.86,1.55,.07),'V3 steel',.02)
 for dx in [-.31,.31]:
  for dy in [-.56,.56]:
   p.cyl('V3 cart wheel',(x+dx,y+dy,.14),.09,.10,'MD charcoal',12)
   p.box('V3 cart canopy post',(x+dx,y+dy,1.59),(.035,.035,1.15),'V3 steel')
 p.box('V3 cart canopy',(x,y,2.20),(.92,1.69,.13),colour,.025)
 p.box('V3 cart warm diffuser',(x,y,2.10),(.55,1.2,.025),'V3 lamp',0)
 for j in range(4):
  p.box('V3 food tray',(x,y-.49+j*.32,1.12),(.47,.26,.055),'V3 steel')
  for k in range(3):p.sphere('V3 bread on tray',(x-.13+k*.13,y-.49+j*.32,1.19),(.054,.09,.04),'MD bread')
 colliders.append(dict(x=x,z=z,width=.94,depth=1.72))

bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'myeongdong-street.blend'))
spec=importlib.util.spec_from_file_location('fast_export',Path(__file__).with_name('export_myeongdong_fast.py'))
exporter=importlib.util.module_from_spec(spec);spec.loader.exec_module(exporter);exporter.batch_scene()
bpy.ops.export_scene.gltf(filepath=str(SRC/'uncompressed.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False)
for sign in list(signs):
 if sign['side']==0:
  offset=.112 if sign['key'].startswith('life.md.tenant.') else .103
  signs.append(dict(sign,position=[sign['position'][0],sign['position'][1],sign['position'][2]+2*offset]))
meta=json.loads((ROOT/'public/assets/life/myeongdong.json').read_text())
meta.update(glb='/assets/life/myeongdong-street-v3/myeongdong.glb',architectureAssets=[],signs=signs,frontageRevision='myeongdong-street-v3')
meta['colliders']=[c for c in meta.get('colliders',[]) if c.get('tag')!='v3-cart']+[dict(c,tag='v3-cart') for c in colliders]
(SRC/'candidate.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
(OUT/'production.json').write_text(json.dumps(dict(rooms=rooms,signs=len(signs),uniqueShopNames=30,upperTenants=design['tenants'],scope='Photo-informed authored street, not surveyed reconstruction',target='assets-src/references/myeongdong-2026-09-20/target-v1.png',source='assets-src/blender/myeongdong-frontage-v2/myeongdong-frontages.blend'),ensure_ascii=False,indent=2))
print('MYEONGDONG_V3_READY',len(rooms),len(signs),flush=True)
