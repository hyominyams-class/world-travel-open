"""Photo-informed authored surroundings, preserving every existing activity anchor.
Landmarks use recorded OSM footprints; farm/visitor/shop layouts are authored.
"""
import bpy,math,random,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]

def stone_pyramid(name,x,z,width,height,base,casing,materials):
 rng=random.Random(2601001+sum(ord(c)for c in name));vertices=[];faces=[];indices=[]
 heights=[rng.uniform(.70,.99)for _ in range(int(height/.83))];scale=height/sum(heights);heights=[h*scale for h in heights];yy=0
 def face(points,material):
  a=len(vertices);vertices.extend((x+px,-(z+pz),base+py)for px,py,pz in points);faces.append(tuple(range(a,a+len(points))));indices.append(material)
 for course,dh in enumerate(heights):
  lo=yy;hi=yy+dh;yy=hi;w0=width*(1-lo/height)/2;w1=max(.01,width*(1-hi/height)/2)
  if casing and lo>height*.81:
   for side in range(4):
    def rotate(a,b):
     return [(a,b),(-b,a),(-a,-b),(b,-a)][side]
    p=[rotate(-w0,w0),rotate(w0,w0),rotate(w1,w1),rotate(-w1,w1)];face([(px,lo if i<2 else hi,pz)for i,(px,pz)in enumerate(p)],8)
   continue
  for side in range(4):
   cursor=-w0
   def rot(a,b):return [(a,b),(-b,a),(-a,-b),(b,-a)][side]
   while cursor<w0-.01:
    end=min(w0,cursor+rng.uniform(1.8,3.25));gap=.018;start=cursor+gap;stop=end-gap;cursor=end
    if stop<=start:continue
    depth=w0+rng.uniform(-.075,.075);h1=hi-rng.uniform(.015,.065);material=rng.randrange(8)
    # A stone's nearly vertical face and its receding course ledge, rather than
    # a tiled flat triangle. Small gaps and uneven relief remain game-scale.
    p=[rot(start,depth),rot(stop,depth),rot(stop,depth),rot(start,depth)]
    face([(px,lo+.015 if i<2 else h1,pz)for i,(px,pz)in enumerate(p)],material)
    inset=max(w1,depth-.55);a0=max(-w1,min(w1,start));a1=max(-w1,min(w1,stop))
    p=[rot(start,depth),rot(stop,depth),rot(a1,inset),rot(a0,inset)]
    face([(px,h1 if i<2 else hi,pz)for i,(px,pz)in enumerate(p)],material)
    for edge in [start,stop]:
     p=[rot(edge,depth),rot(edge,inset),rot(edge,inset),rot(edge,depth)]
     face([(px,lo if i<2 else h1,pz)for i,(px,pz)in enumerate(p)],material)
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],faces);mesh.update();o=bpy.data.objects.new('EG Pyramid '+name,mesh);bpy.context.collection.objects.link(o)
 o['stone_course_m']=.83;o['photographic_detail']='Individual uneven courses; retained OSM footprint, no invented landmark relocation'
 for m in materials:mesh.materials.append(m)
 for p,i in zip(mesh.polygons,indices):p.material_index=i
 return o

def upgrade(zone,e,meta):
 rng=random.Random(2601003+len(zone));cube=e['cube'];solid=e['solid'];cylinder=e['cylinder'];curve=e['curve'];sphere=e['sphere'];bench=e['bench'];table=e['table'];chair=e['chair'];plant=e['plant'];mat=e['mat']
 wood=e['wood'];stone=e['limestone'];brick=e['brick'];canvas=e['canvas'];iron=e['iron'];leaf=e['leaf'];soil=e['soil'];paving=e['paving'];sand=e['sand']
 def mesh(name,vertices,faces,m):
  if not any(k in name for k in ['track','path','lane']):faces=[tuple(reversed(f))for f in faces]
  data=bpy.data.meshes.new(name);data.from_pydata([(x,-z,y)for x,y,z in vertices],[],faces);data.update();o=bpy.data.objects.new('EG '+name,data);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
 def patch(name,x,z,rx,rz,m,height=.008):
  vs=[(x,height,z)]+[(x+math.cos(i*math.tau/18)*rx*rng.uniform(.83,1.08),height+rng.uniform(-.003,.003),z+math.sin(i*math.tau/18)*rz*rng.uniform(.84,1.08))for i in range(18)]
  return mesh(name,vs,[(0,i+1,(i+1)%18+1)for i in range(18)],m)
 def rubble(name,positions,size=.45):
  vs=[];fs=[]
  for x,z in positions:
   a=len(vs);r=size*rng.uniform(.45,1.35);h=r*rng.uniform(.28,.65)
   ring=[(x+math.cos(i*math.tau/6)*r*rng.uniform(.75,1.1),.006,z+math.sin(i*math.tau/6)*r*.70)for i in range(6)]
   vs.extend(ring);vs.extend([(xx+(x-xx)*.35,h+rng.uniform(-h*.13,h*.13),zz+(z-zz)*.35)for xx,_,zz in ring])
   fs.extend([(a+i,a+(i+1)%6,a+(i+1)%6+6,a+i+6)for i in range(6)]);fs.append(tuple(range(a+6,a+12)))
  return mesh(name,vs,fs,stone)
 def track(name,points,width=4,m=None):
  vs=[]
  for i,(x,z)in enumerate(points):
   prev=points[max(0,i-1)];nex=points[min(len(points)-1,i+1)];dx=nex[0]-prev[0];dz=nex[1]-prev[1];l=max(.1,math.hypot(dx,dz));nx=-dz/l; nz=dx/l
   for sign in [-1,1]:vs.append((x+sign*nx*width/2,.004,z+sign*nz*width/2))
  return mesh(name,vs,[(i*2,i*2+1,i*2+3,i*2+2)for i in range(len(points)-1)],m or sand)
 def hut(x,z,w=8,d=9,h=3.8):
  solid('village earth house',x,0,z,w,d,h,brick)
  side=-1 if x>0 else 1;front=x+side*(w/2+.015)
  cube('village door recess',front,.01,z,.045,1.16,2.1,e['dark']);cube('village timber door',front+side*.025,.02,z,.07,1.03,2.0,wood)
  for yy in [1,1.5]:cube('village door rail',front+side*.08,yy,z,.04,1.02,.07,wood)
  for zz in [z-d*.30,z+d*.30]:
   cube('village recessed window',front,1.6,zz,.03,.82,.84,e['dark']);cube('village wooden shutters',front+side*.035,1.64,zz,.055,.72,.72,wood)
  for zz in [z-d*.42,z,z+d*.42]:curve('palm trunk roof beam',[(x-w*.55,h-.13,zz),(x+w*.55,h-.13,zz)],wood,.07)
  cube('earth roof coping',x,h,z,w+.16,d+.16,.18,brick)
  for dx in [-w*.48,w*.48]:cube('earth parapet',x+dx,h+.18,z,.20,d,.4,brick)
  cylinder('house water jar',front+side*.6,0,z+d*.34,.28,.65,wood)
 def ridge(name,cx,cz,rx,rz,h):
  vs=[];fs=[];n=24
  for j,(y,scale)in enumerate([(0,1),(h*.22,1.0),(h*.24,.93),(h*.48,.91),(h*.50,.79),(h*.73,.74),(h*.76,.59),(h,.55)]):
   for k in range(n):a=k*math.tau/n;rough=1+.07*math.sin(k*3+j*.9);vs.append((cx+math.cos(a)*rx*scale*rough,y+math.sin(k*2+.5)*h*.018,cz+math.sin(a)*rz*scale*rough))
  for j in range(7):
   for k in range(n):a=j*n+k;b=j*n+(k+1)%n;fs.append((a,b,b+n,a+n))
  fs.append(tuple(range(n*7,n*8)));return mesh(name,vs,fs,stone)
 def jar(x,y,z,r=.22):
  vs=[];fs=[];n=16
  for yy,rr in [(0,r*.55),(.08,r*.82),(.22,r),(.36,r*.91),(.44,r*.62),(.53,r*.48),(.57,r*.53)]:
   for k in range(n):a=k*math.tau/n;vs.append((x+math.cos(a)*rr,y+yy,z+math.sin(a)*rr))
  for j in range(6):
   for k in range(n):a=j*n+k;b=j*n+(k+1)%n;fs.append((a,b,b+n,a+n))
  fs.append(tuple(range(n-1,-1,-1)));mesh('formed earthenware jar',vs,fs,wood)
 if zone=='giza':
  route=[[-20,110],[-20,88],[22,71],[38,44],[-62,20],[-145,-40],[-10,-53]]
  compact=mat('compacted sand visitor path',(.68,.62,.49));track('compacted visitor track',route,4.4,compact)
  for i in range(32):
   x=rng.uniform(-235,130);z=rng.uniform(-125,125)
   if any(math.hypot(x-a,z-b)<6 for a,b in route):continue
   patch('exposed limestone patch',x,z,rng.uniform(2,8),rng.uniform(1.5,5),stone)
   rubble('ground stone cluster',[(x+rng.uniform(-7,7),z+rng.uniform(-5,5))for _ in range(22)],.22)
  for x,z in [(-8,103),(10,102),(-35,91),(-30,72),(3,81),(-58,28),(-73,28),(-128,-22),(-155,-28)]:
   patch('near exposed limestone',x,z,4,2.7,stone);rubble('near weathered stones',[(x+rng.uniform(-4,4),z+rng.uniform(-2.7,2.7))for _ in range(28)],.36)
  rubble('plateau peripheral gravel',[(rng.uniform(-270,180),rng.uniform(-180,145))for _ in range(700)],.13)
  geo=json.loads((ROOT/'data/processed/geo/egypt/giza.json').read_text());landmarks=[]
  for f in geo['features']:
   title=f['tags'].get('name:en','');points=f.get('outer',[[]])[0]
   if not points:continue
   xs=[p[0]for p in points];zs=[p[1]for p in points];cx=(max(xs)+min(xs))/2;cz=(max(zs)+min(zs))/2
   if title in ["Queen's Pyramid, G III-A","Queen's Pyramid, G III-B","Queen's Pyramid, G III-C",'Pyramid of Meritites I']:
    e['pyramid'](title,cx,cz,max(max(xs)-min(xs),max(zs)-min(zs)),27 if 'III'in title else 29)
   if title=='Funerary Temple of Khafre':
    w=max(xs)-min(xs);d=max(zs)-min(zs)
    for xx in [cx-w/2,cx+w/2]:solid('Khafre temple remaining wall',xx,0,cz,1.6,d,2.1,stone)
    for zz in [cz-d/2,cz+d/2]:solid('Khafre temple remaining wall',cx,0,zz,w,1.6,1.3,stone)
    rubble('Khafre temple eroded masonry',[(rng.uniform(min(xs),max(xs)),rng.uniform(min(zs),max(zs)))for _ in range(70)],1.1)
   if title=='The Great Sphinx':
    # Bounding extent and east-facing axis come from the recorded footprint.
    # Authored low-detail distant sculpture, never claimed as a measured scan.
    body=sphere('Great Sphinx body',cx-7,7,cz,1,stone,24,12);body.scale=(23,7,7.5)
    for dz in [-3.8,3.8]:cube('Great Sphinx forepaw',cx+15,.15,cz+dz,25,4.1,2.4,stone)
    head=sphere('Great Sphinx head',cx+13,15.7,cz,1,stone,20,12);head.scale=(4.2,4.3,5.6)
    headdress=sphere('Great Sphinx nemes',cx+11.5,15.5,cz,1,stone,16,10);headdress.scale=(4.1,6.1,6.4)
    cube('Great Sphinx face',cx+17.2,13.2,cz,1.4,4.5,4.7,stone)
    cube('Great Sphinx enclosure south',cx,0,cz+13,85,2.0,2.0,stone);cube('Great Sphinx enclosure north',cx,0,cz-13,85,2.0,2.0,stone)
   if title in ['The Great Sphinx','Funerary Temple of Khafre']:
    landmarks.append({'name':title,'osmId':f['id'],'centre':[cx,cz],'footprint':points,'detail':'Authored background interpretation on recorded footprint'})
  # Block courses and base rubble are subordinate to the true pyramid footprint.
  bases=[]
  for f in geo['features']:
   if f['tags'].get('name:en')in ['Great Pyramid of Giza','Pyramid of Khafre','Pyramid of Menkaure']:
    p=f['outer'][0];xs=[v[0]for v in p];zs=[v[1]for v in p];bases.append(((max(xs)+min(xs))/2,(max(zs)+min(zs))/2,max(max(xs)-min(xs),max(zs)-min(zs))))
  for px,pz,w in bases:
   rubble('pyramid base fallen stone',[(px+rng.uniform(-w*.53,w*.53),pz+sign*w*.52+rng.uniform(-3,3))for sign in [-1,1]for _ in range(90)],1.1)
  for x in [27.2,29.0]:solid('saddle stand leg',x,0,66.2,.09,.09,.95,wood)
  curve('saddle stand rail',[(27.2,1.0,66.2),(29,1.0,66.2)],wood,.11);cube('folded saddle blanket',28,.98,66.2,1.2,.75,.05,canvas)
  bench(18,70.7);table(33,59);table(16.9,67)
  # Contemporary bottled water, grouped at service tables. The kit layout is
  # authored; the recorded Giza vendor photo is evidence for bottles, not a
  # surveyed location, and does not justify unattended earthenware jars.
  plastic=mat('bottle plastic',(.64,.81,.86),.28);cap=mat('bottle cap',(.10,.28,.47),.48)
  label=mat('bottle label',(.89,.91,.89));case=mat('water crate plastic',(.13,.22,.24),.65)
  cooler=mat('cooler body',(.22,.34,.36),.60);lid=mat('cooler lid',(.85,.85,.79),.60)
  supply=[]
  for x,y,z in [(33,.815,59),(16.9,.815,67),(-23,.87,-62)]:
   cube('water crate base',x,y,z,.64,.42,.035,case)
   for dx in [-.31,.31]:cube('water crate end',x+dx,y,z,.025,.42,.14,case)
   for dz in [-.20,.20]:
    for yy in [.025,.09]:cube('water crate rail',x,y+yy,z+dz,.64,.025,.03,case)
   for dx in [-.20,0,.20]:
    for dz in [-.095,.095]:
     cylinder('sealed water bottle',x+dx,y+.035,z+dz,.042,.16,plastic)
     cylinder('water bottle shoulder',x+dx,y+.195,z+dz,.033,.025,plastic)
     cylinder('sealed water bottle cap',x+dx,y+.22,z+dz,.022,.026,cap)
     cylinder('water bottle label',x+dx,y+.09,z+dz,.043,.055,label)
   if x!=-23:
    cube('closed water cooler',x,.015,z,.55,.36,.43,cooler)
    cube('water cooler closed lid',x,.445,z,.575,.385,.035,lid)
    for dx in [-.278,.278]:cube('water cooler handle',x+dx,.30,z,.025,.17,.07,lid)
   supply.append({'kind':'bottledWater','at':[x,y,z],'bottles':6,'storage':'existingCounter'if x==-23 else'closedCoolerBelowCounter'})
  # Table footprints protect the supplies without moving a mission anchor.
  for x,z in [(33,59),(16.9,67)]:meta['colliders'].append({'x':x,'z':z,'width':1.4,'depth':.75})
  cube('folded preparation cloth',31.1,1.02,59,.30,.27,.06,canvas)
  meta['visitorSupplyStations']=supply
  for x,z in [(16,64),(25,64),(16,73),(25,73)]:
   for y in [2.70,2.83,2.96]:curve('canopy rope binding',[(x-.13,y,z-.13),(x+.13,y,z-.13),(x+.13,y,z+.13),(x-.13,y,z+.13),(x-.13,y,z-.13)],wood,.013)
  # City only east of the plateau, deliberately simple distant massing.
  for i in range(52):
   x=650+(i%8)*35;z=-340+(i//8)*100+rng.uniform(-15,15);cube('east city distant mass',x,0,z,20+rng.random()*8,22,8+rng.random()*19,e['plaster'])
  ridge('western plateau low outcrop',-350,-110,95,36,8);meta['landmarks']=landmarks
 elif zone=='siwa':
  # Open farm wall segments allow optional village-side walking without moving
  # source, gate, photo palm, bridge or date-table activity coordinates.
  for o in list(bpy.context.scene.objects):
   if o.name.startswith('EG farm boundary')or o.name.startswith('EG oasis limestone ridge'):bpy.data.objects.remove(o,do_unlink=True)
  meta['colliders'][:]=[c for c in meta['colliders']if not(abs(abs(c['x'])-48)<.01 and c['depth']>200)]
  for side in [-1,1]:
   for a,b in [(-138,-63),(-57,54),(66,160)]:solid('garden earth wall',side*48,0,(a+b)/2,.55,b-a,1.25,brick)
   for i,z in enumerate([132,84,21,-26,-88,-126]):hut(side*(57+(i%2)*2),z,7+(i%3),8+(i%2)*2,3.3+(i%3)*.7)
  meta['walkBounds']['minX']=-65;meta['walkBounds']['maxX']=65
  for x,z,w,d,h in [(-16,143,8,9,3.7),(21,146,8.5,8,4.1),(-28,108,8,9,3.3),(33,99,8,8,3.6),(-27,61,7,7,3.2),(-31,-75,7,8,3.5),(37,-89,7,8,3.6)]:hut(x,z,w,d,h)
  for x in [-5,5]:solid('farm entry earth pier',x,0,133,.7,.8,2.7,brick)
  curve('farm entry timber lintel',[(-5,2.7,133),(5,2.7,133)],wood,.11)
  for x,z in [(-22,124),(22,119),(-33,58),(33,-94)]:jar(x,0,z,.32)
  for i,(cx,cz,rx,rz,h)in enumerate([(-95,-251,100,51,27),(62,-271,100,65,35),(211,-260,66,48,24)]):ridge('oasis stratified butte '+str(i),cx,cz,rx,rz,h)
  # Wet banks remain decorative; the actual water front is still reducer-owned.
  wet=mat('damp channel earth',(.22,.23,.14))
  for z in range(-46,43,3):
   for x in [-15.9,-14.1]:patch('damp irrigation bank',x,z,.27,1.7,wet,.010)
  for x,z in [(-26,5),(-34,-24),(4,-12),(35,-19),(37,-85),(-27,80)]:
   for k in range(16):plant('farm verge plants',x+rng.uniform(-2,2),z+rng.uniform(-2,2),.18+rng.random()*.22)
  trees=meta['egyptTrees']
  for tree in trees:
   if tree['prefix']=='EG Oasis Palm Photo':continue
   tree['position'][0]+=rng.uniform(-1.8,1.8);tree['position'][2]+=rng.uniform(-2.2,2.2);tree['yaw']+=rng.uniform(-.4,.4)
  for i in range(30):
   x=(-1 if i%2 else 1)*rng.uniform(26,42);z=rng.uniform(80,116)
   trees.append({'slug':'date-palm','position':[x,0,z],'height':rng.uniform(.82,1.06),'yaw':rng.random()*math.tau,'prefix':'EG Oasis Village Grove'})
  for i in range(108):
   side=-1 if i%2 else 1;x=side*rng.uniform(70,145);z=rng.uniform(-210,145)
   trees.append({'slug':'date-palm','position':[x,0,z],'height':rng.uniform(.80,1.05),'yaw':rng.random()*math.tau,'prefix':'EG Oasis Deep Grove','detail':'background'})
  track('oasis main worn path',[[0,160],[0,128],[-2,78],[0,38],[0,-5],[-7,-50],[0,-115]],4.5,sand)
  for side in [-1,1]:track('village edge sandy lane',[[side*50,160],[side*50,70],[side*50,-60],[side*50,-135]],3,sand)
 else:
  # Construct genuine recessed window openings rather than colored planes on
  # an opaque box. Existing overall lots/colliders and balcony anchors remain.
  glass=mat('recessed window glass',(.075,.11,.13),.32,.10)
  curtain=mat('window linen curtain',(.49,.42,.31))
  for obj in list(bpy.context.scene.objects):
   if any(obj.name.startswith('EG '+n)for n in ['window recess','window stone trim','window shutter','shutter slat','breakfast upper frontage']):bpy.data.objects.remove(obj,do_unlink=True)
  for body in [o for o in bpy.context.scene.objects if o.name.startswith('EG neighbourhood building')]:
   side=-1 if body.location.x<0 else 1;zz=-body.location.y;record=min([f for f in meta['frontages']if f['side']==side],key=lambda f:abs(f['z']-zz));front=record['x'];h=record['height'];depth=body.dimensions.y;wall=body.data.materials[0]
   verts=[v.co[:]for v in body.data.vertices];faces=[list(f.vertices)for f in body.data.polygons if f.normal.x*side>-.9];body.data.clear_geometry();body.data.from_pydata(verts,[],faces);body.data.update()
   if not(side<0 and -35<zz<60):
    for a,b in [(-depth/2,-2.65),(2.65,depth/2)]:cube('shop solid flank',front,0,zz+(a+b)/2,.22,b-a,3.1,wall)
   else:
    # The breakfast room is continuous: structural piers at lot edges, not
    # solid facade panels hiding the table, prep worktop and serving space.
    for edge in [-depth/2,depth/2]:cube('breakfast open arcade pier',front,0,zz+edge,.35,.38,3.1,stone)
   previous=3.1
   for level in range(1,int(h/3)):
    bottom=level*3+.3;top=bottom+1.7
    if bottom>previous:cube('facade horizontal wall',front,previous,zz,.22,depth,bottom-previous,wall)
    windows=[(-5,1.25),(0,1.55),(5,1.25)];cursor=-depth/2
    for column,(dz,w)in enumerate(windows):
     a=dz-w/2;b=dz+w/2
     if a>cursor:cube('facade vertical wall',front,bottom,zz+(cursor+a)/2,.22,a-cursor,1.7,wall)
     for offset in [-w/2,w/2]:cube('window deep side jamb',front+side*.20,bottom,zz+dz+offset,.50,.12,1.7,stone)
     for yy in [bottom-.08,top]:cube('window deep sill lintel',front+side*.20,yy,zz+dz,.50,w+.20,.12,stone)
     cube('window interior back',front+side*.54,bottom,zz+dz,.04,w,1.7,e['dark'])
     cube('window recessed glass',front+side*.44,bottom+.08,zz+dz,.025,w-.10,1.54,glass)
     if (level+column)%3==1:cube('partial linen curtain',front+side*.47,bottom+.08,zz+dz-w*.22,.03,w*.42,1.50,curtain)
     else:
      cube('window timber centre mullion',front+side*.38,bottom+.08,zz+dz,.08,.055,1.55,wood)
      cube('window timber cross rail',front+side*.38,bottom+.86,zz+dz,.08,w-.08,.055,wood)
     if (level+column)%4==0:
      for sign in [-1,1]:
       shutter=cube('opened wooden window shutter',front-side*.14,bottom,zz+dz+sign*(w/2+.19),.09,.35,1.7,wood);shutter.rotation_euler.z=side*sign*.24
     cursor=b
    if cursor<depth/2:cube('facade vertical wall',front,bottom,zz+(cursor+depth/2)/2,.22,depth/2-cursor,1.7,wall)
    previous=top
   if previous<h:cube('facade upper solid wall',front,previous,zz,.22,depth,h-previous,wall)
  # The actual breakfast pocket has an open serving room, not a striped shop
  # proxy covering the dishes, counter and fitted shelves behind the player.
  for obj in list(bpy.context.scene.objects):
   if obj.location.x<-11 and -34<-obj.location.y<31 and obj.location.z<3 and any(obj.name.startswith('EG '+n)for n in ['shop recess','hanging textiles','shop shelf','market pottery','shop display bench','copper cookware','shop shutter']):bpy.data.objects.remove(obj,do_unlink=True)
  # Bring working storefront details forward while keeping the meal alcove and
  # every existing activity/observation coordinate unobstructed.
  terracotta=mat('terracotta pottery',(.53,.29,.18));green=mat('produce green',(.24,.35,.08));red=mat('produce red',(.49,.16,.095));cloth_colors=[mat('woven shop cloth '+str(i),c)for i,c in enumerate([(.45,.20,.18),(.25,.36,.35),(.59,.46,.24),(.51,.44,.34)])]
  for side in [-1,1]:
   for i,z in enumerate(range(-126,142,18)):
    # Source builder records actual authored building fronts by z/side.
    fronts=meta.get('frontages',[]);nearest=min([f for f in fronts if f['side']==side],key=lambda f:abs(f['z']-z));front=nearest['x']
    x=front-side*.45
    for level in [0,1]:
     if i%3==0:
      cube('working produce crate',x,.02+level*.48,z+2,1.0,1.6,.43,wood)
      for k in range(18):sphere('working produce',x+(k%3-1)*.22,.47+level*.48,z+2+(k//3-2.5)*.23,.11,green if k%3 else red,8,4)
     elif i%3==1:
      for j in range(3):cube('woven fabric display',front-side*.10,.2,z+(j-1)*.75,.06,.60,2.1,cloth_colors[(j+i)%4])
     else:
      for j in range(3):jar(x,.1+level*.62,z+(j-1)*.62,.17)
    for dz in [-2.5,2.5]:
     cube('shop timber door frame',front-side*.045,0,z+dz,.12,.12,2.95,wood)
    if i%4==1:
     for yy in [3.6,6.6]:
      cube('external shutter',front-side*.06,yy,z-3,.09,1.5,1.5,wood)
      for offset in [-.55,-.28,0,.28,.55]:cube('shutter slat',front-side*.10,yy+.10,z-3+offset,.055,.06,1.25,wood)
    if i%3==0:
     cube('recessed shop canopy fascia',front-side*.15,3.05,z,.24,5.5,.2,wood)
    if i%4==0:
     cube('planter box',front-side*.95,0,z-4,.6,1.1,.42,terracotta)
     for k in range(6):plant('shop potted leaves',front-side*.95+rng.uniform(-.2,.2),z-4+rng.uniform(-.4,.4),.38)
  # Breakfast frontage opens into a simple fitted room; original table and
  # interaction counter remain in place with real food assets loaded at runtime.
  cube('breakfast recessed back wall',-14,0,2,.25,24,3.35,e['plaster']);cube('breakfast room floor',-12,.008,2,5,24,.018,paving)
  for z in [-7,1,9]:
   cube('breakfast wall shelf',-13.8,1.55,z,.7,2.7,.09,wood)
   for i in range(5):cylinder('breakfast stacked bowl',-13.45,1.64+i*.045,z,.16,.042,e['limestone'])
  cube('breakfast preparation cabinet',-13.05,0,-8.5,.95,3.2,.88,wood);cube('breakfast preparation stone top',-13.05,.88,-8.5,1.02,3.3,.065,stone)
  cylinder('breakfast preparation ful pot',-12.96,.95,-8.15,.23,.34,iron);cylinder('breakfast preparation pot lid',-12.96,1.29,-8.15,.24,.035,iron)
  for z in [-9.5,-8.9,-7.5]:cylinder('breakfast preparation bowls',-12.65,.96,z,.14,.07,stone)
  for i in range(5):
   loaf=sphere('breakfast baladi basket bread',-12.88+(i%2)*.15,.96+(i//2)*.035,-9.4,1,canvas,16,6);loaf.scale=(.16,.14,.027)
  cube('breakfast bread basket',-12.86,.91,-9.4,.55,.42,.12,wood)
  cube('breakfast serving worktop',-12.0,.88,12,2.0,3.1,.08,stone)
  for x,z in [(-11.2,10.9),(-12.5,13)]:jar(x,.96,z,.17)
  chair(-9,-17)
  for x,z,angle in [(-7,-6,math.pi/2),(-9,-6,-math.pi/2),(-7,-17,math.pi/2),(-9,-17,-math.pi/2)]:
   for obj in bpy.context.scene.objects:
    if obj.name.startswith('EG chair ')and abs(obj.location.x-x)<.65 and abs(obj.location.y+z)<.65:
     dx=obj.location.x-x;dy=obj.location.y+z;obj.location.x=x+math.cos(angle)*dx-math.sin(angle)*dy;obj.location.y=-z+math.sin(angle)*dx+math.cos(angle)*dy;obj.rotation_euler.z+=angle
  for z in [-17,0]:
   cylinder('guest ceramic plate',-8,.82,z,.18,.025,stone);cylinder('guest water tumbler',-8.4,.80,z,.045,.12,iron)
  # A courtyard termination, rather than a road disappearing into a blank plane.
  for x in [-8,8]:cube('distant courtyard wall',x,0,-171,9,2,7,e['plaster'])
  cube('courtyard recessed arch top',0,5.2,-171,8,2,1.8,stone)
  for x in [-4.3,4.3]:cube('courtyard gate pier',x,0,-171,.7,2,5.3,stone)
  meta['walkBounds']['minX']=-13.0;meta['walkBounds']['maxX']=13.0
  for tree in meta['egyptTrees']:
   old=tree['position'][0];side=1 if old>0 else-1;z=tree['position'][2];nearest=min([f for f in meta['frontages']if f['side']==side],key=lambda f:abs(f['z']-z));new=nearest['x']-side*1.55;tree['position'][0]=new
   for obj in bpy.context.scene.objects:
    if obj.name.startswith('EG street planter')and abs(obj.location.x-old)<.1 and abs(obj.location.y+z)<.1:obj.location.x=new
  # Side alleys are optional art spaces between the authored building lots.
  meta['authoredStreet']='Contemporary everyday Cairo lane inspired by photographic material; not a measured Al-Muizz reconstruction'
 meta['revision']='egypt-scenery-v3'
 meta['egyptResidents']=residents(zone)
 meta['sceneryVersion']=3;meta['referenceLedger']='data/sources/egypt-scenery-photos-v3.json';meta['targetLedger']='data/sources/egypt-scenery-imagegen-v3.json';meta['newMeshyRequests']=0
 return meta

def residents(zone):
 def spec(i,x,z,behavior='look',model=0,yaw=math.pi,route=None,role='tourist'):
  d={'id':f'{zone}-{i:02}','model':model,'role':role,'at':[x,z],'yaw':yaw,'behavior':behavior}
  if behavior=='sit':d['seatHeight']=.49 if zone=='cairo'else .54
  if route:d['route']=route
  return d
 if zone=='giza':
  points=[(-8,98,'photo',0),(2,96,'look',1),(4,97,'look',2),(-8,106,'walk',0),(18,70.7,'sit',1),(27.5,71,'look',2),(28,77,'photo',0),(45,48,'look',3),(44,40,'work',5),(34,47,'walk',1),(-68,18,'photo',0),(-71,17,'look',1),(-66,12,'look',2),(-152,-36,'photo',0),(-156,-42,'look',1),(-149,-48,'photo',2),(-24,-66,'sit',3),(-25,-61,'look',4)]
  out=[spec(i,x,z,b,m,route=[[x,z],[x+6,z-3]]if b=='walk'else None,role='worker'if b=='work'else'tourist')for i,(x,z,b,m)in enumerate(points)]
  # Compact groups across the existing sightseeing route, outside contact anchors.
  groups=[(-15,102,4),(36,76,4),(53,42,4),(30,5,8),(-12,25,8),(-80,24,6),(-111,-10,4),(-165,-38,8)]
  for cx,cz,count in groups:
   for j in range(count):
    x=cx+(j%4)*2.8;z=cz+(j//4)*3.2;i=len(out)
    b='walk'if j%2==0 else'photo'if j%3==0 else'look'
    out.append(spec(i,x,z,b,i%6,route=[[x,z],[x+7,z-7],[x+12,z-2]]if b=='walk'else None))
 elif zone=='siwa':
  points=[(-8,122,'look',3),(11,120,'look',4),(-19,43,'work',5),(-9,53,'look',2),(34,40,'walk',3),(39,-31,'work',4),(12,-40,'work',5),(31,-104,'look',3),(34,-116,'sit',4),(-37,-84,'walk',1)]
  out=[spec(i,x,z,b,m,route=[[x,z],[x,z+12]]if b=='walk'else None,role='worker'if b=='work'else'resident')for i,(x,z,b,m)in enumerate(points)]
 else:
  points=[(-6,102,'look',4),(6,101,'look',3),(4,113,'walk',0),(-4,88,'walk',1),(-6,73,'look',2),(5,75,'look',5),(-7,55,'serve',3),(5,54,'look',4),(-8,32,'look',1),(-13.7,-8.5,'serve',3),(4,41,'walk',5),(5,24,'look',2),(-11.8,12,'serve',3),(-7,-17,'sit',5),(-9,-17,'sit',4),(4,-8,'walk',0),(6,-25,'look',1),(-5,-37,'look',2),(5,-54,'serve',3),(-4,-70,'walk',4),(4,-84,'look',5),(-6,-97,'look',1),(4,-114,'walk',0),(-5,-118,'look',2)]
  out=[spec(i,x,z,b,m,yaw=(-math.pi/2 if x==-7 else math.pi/2)if b=='sit'else math.pi/2 if b=='serve'and x<0 else math.pi,route=[[x,z],[x,z+8]]if b=='walk'else None,role='worker'if b=='serve'else'resident')for i,(x,z,b,m)in enumerate(points)]
 return out
