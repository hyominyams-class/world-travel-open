"""Model Seoul Plaza / old and new City Hall, then render and export the SAME scene.

Run: blender --background --python tools/blender/build_cityhall.py -- --render
Source positions: cached OSM, EPSG:32652 relative east/north, metres.
Architectural detail is authored from dated reference photographs, not a survey.
"""
import bpy, math, random, json, sys, hashlib, importlib.util
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/cityhall'; OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/cityhall'; SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('mesh_primitives',Path(__file__).with_name('build_seoul.py'))
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
g.setup() # Reuse mesh primitives/material construction only, never the archived small map.
R=random.Random(942)
DATA=json.loads((ROOT/'data/processed/geo/cityhall/scene-input.json').read_text())
PROVENANCE=[]
COLLISIONS=[]

def col(name,rgba,rough=.8,metal=0):return g.material(name,rgba,rough,metal)
col('limestone',(.62,.58,.48));col('stoneTrim',(.74,.71,.62));col('mortar',(.37,.39,.36))
col('oldWindow',(.105,.17,.18),.31,.25);col('bronze',(.20,.24,.20),.36,.65)
col('waveFrame',(.29,.35,.33),.3,.65);col('waveGlass',(.13,.25,.25),.24,.48)
col('waveGlassLight',(.16,.28,.28),.24,.48);col('waveGlassDark',(.11,.22,.22),.26,.45)
col('windowCool',(.30,.40,.42),.28,.48);col('windowWarm',(.29,.33,.30),.30,.32)
col('officeStone',(.62,.64,.61));col('officeDark',(.40,.45,.46));col('roofMetal',(.31,.38,.34),.38,.4)
col('lawn',(.20,.33,.075));col('lawnLight',(.23,.36,.10));col('sand',(.58,.59,.52))
col('leafA',(.10,.245,.045));col('leafB',(.24,.40,.08));col('leafC',(.32,.46,.12));col('bark',(.28,.21,.13))
col('streetSign',(.10,.33,.32));col('tactile',(.68,.51,.19));col('water',(.19,.37,.39),.2,.48)
col('slab',(.66,.68,.63))
# Sample one unobstructed stone interior from the original candidate via UVs.
# The original bitmap is untouched; actual slab joints are geometry, not its unverified tile edges.
slabmat=g.MATS['slab'];tex=slabmat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image=bpy.data.images.load(str(ROOT/'assets-src/textures/generated/granite-paving-v1.png'))
slabmat.node_tree.links.new(tex.outputs['Color'],slabmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])

def box(name,x,y,z,w,d,h,mat,angle=0):g.box(name,x,y,z,w,d,h,mat,angle)
def rod(name,a,b,r,mat,n=6):g.rod(name,a,b,r,mat,n)
def cylinder(name,x,y,z,r,h,mat,n=24,r2=None):g.cylinder(name,x,y,z,r,h,mat,n,r2)
def collider(x,y,w,d):COLLISIONS.append({'x':x,'z':-y,'width':w,'depth':d})
def point_in_ring(x,y,ring):
    inside=False;j=len(ring)-1
    for i in range(len(ring)):
        a,b=ring[i],ring[j]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:inside=not inside
        j=i
    return inside

def extrusion(name,ring,height,mat,base=0):
    if ring[0]==ring[-1]:ring=ring[:-1]
    n=len(ring);verts=[(x,y,z) for z in (base,base+height) for x,y in ring]
    faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    vectors=[Vector((x,y,base+height)) for x,y in ring]
    lookup={tuple(v):i+n for i,v in enumerate(vectors)}
    faces.extend(tuple(v+n if isinstance(v,int) else lookup[tuple(v)] for v in tri) for tri in tessellate_polygon([vectors]))
    g.add_geo(name,verts,faces,mat)

def ribbon(name,points,width,mat,z=.02):
    for a,b in zip(points,points[1:]):
        v=Vector((b[0]-a[0],b[1]-a[1]));l=v.length
        if l<.1:continue
        v.normalize();n=Vector((-v.y,v.x))*width/2
        verts=[(a[0]-n.x,a[1]-n.y,z),(b[0]-n.x,b[1]-n.y,z),(b[0]+n.x,b[1]+n.y,z),(a[0]+n.x,a[1]+n.y,z)]
        g.add_geo(name,verts,[(0,1,2,3)],mat)

def oriented_panel(name,center,along,width,height,mat,thick=.1):
    angle=math.atan2(along[1],along[0]);box(name,*center,width,thick,height,mat,angle)

library=DATA['landmarks']['library']['rings'][0]
plaza=DATA['landmarks']['plaza']['rings'][0]

def make_ground():
    # Context extends beyond the finite walking boundary to avoid a floating diorama.
    box('10_Site',0,0,-.52,1100,1100,.6,'stone')
    for tri in DATA['roadSurfaceTriangles']:
        area=(tri[1][0]-tri[0][0])*(tri[2][1]-tri[0][1])-(tri[1][1]-tri[0][1])*(tri[2][0]-tri[0][0])
        g.add_geo('10_Streets',[(p[0],p[1],.04) for p in tri],[(0,1,2) if area>0 else (2,1,0)],'asphalt')
    # Deliberately walkable immediate plaza and civic forecourt; referenced polygon stays visible.
    forecourt=[(-52,-149),(68,-149),(82,-23),(109,12),(110,72),(-48,72),(-59,12)]
    extrusion('10_Forecourt',forecourt,.09,'mortar',0)
    # Paving strips with intentional geometric joints; one mesh after batching.
    y=-147.0;row=0
    while y<69:
        x=-58+(row%2)*.6
        while x<109:
            if point_in_ring(x,y,forecourt) and not point_in_ring(x,y,plaza) and not point_in_ring(x,y,library) and not (-10<x<106 and 18<y<70):
                verts=[(x-.58,y-.39,.14),(x+.58,y-.39,.14),(x+.58,y+.39,.14),(x-.58,y+.39,.14)]
                if all(point_in_ring(v[0],v[1],forecourt) for v in verts):
                    g.add_geo('10_GraniteSlabs',verts,[(0,1,2,3)],'slab')
            x+=1.2
        y+=.8;row+=1
    extrusion('10_SeoulLawn',plaza,.12,'lawn',.05)
    ribbon('10_LawnEdge',plaza,.32,'stoneTrim',.19)
    # Individual fine grass blades along the edge; broad lawn stays inexpensive.
    for _ in range(1800):
        x=R.uniform(-27,40);y=R.uniform(-118,-34)
        if not point_in_ring(x,y,plaza):continue
        hh=R.uniform(.06,.13);a=R.random()*math.tau
        g.add_geo('10_LawnBlades',[(x-.015*math.cos(a),y-.015*math.sin(a),.17),(x+.015*math.cos(a),y+.015*math.sin(a),.17),(x+.03,y,.17+hh)],[(0,1,2)],'lawnLight')
    # Tactile bands guide the edge of the plaza, with actual raised parallel ribs.
    for x in (-42,57):
        box('10_Tactile',x,-83,.12,.58,114,.02,'tactile')
        for d in [-.18,-.06,.06,.18]:box('10_TactileRibs',x+d,-83,.145,.025,114,.025,'tactile')
    for yy in (-149,-8):
        for i in range(10):box('10_Crosswalk',-69+i*2.0,yy,.083,1.15,10,.02,'white')
    for yy in range(-190,170,10):box('10_RoadMarkings',-80,yy,.081,.16,4,.02,'yellow')

def old_hall():
    extrusion('20_OldHall',library,18.5,'limestone',.10)
    # Facade quoin blocks, recessed dark windows, stone lintels and distinct cornices.
    ring=library[:-1]
    center=Vector((-7,5))
    for a,b in zip(ring,ring[1:]+ring[:1]):
        va,vb=Vector(a),Vector(b);delta=vb-va;length=delta.length
        if length<3:continue
        direction=delta.normalized();normal=Vector((direction.y,-direction.x))
        if normal.dot((va+vb)/2-center)<0:normal=-normal
        angle=math.atan2(delta.y,delta.x)
        for z,h,offset in [(1.15,.7,.16),(4.15,.32,.22),(16.3,.36,.3),(17.65,.38,.43),(18.55,.38,.48)]:
            mid=(va+vb)/2+normal*offset;box('20_LibraryCornice',mid.x,mid.y,z,length+.15,.45,h,'stoneTrim',angle)
        count=max(1,round(length/3.4))
        for i in range(count):
            v=va+direction*(i+.5)*length/count+normal*.04
            for level in range(3):
                z=6.0+level*3.7;w=1.55;hh=2.5
                oriented_panel('20_LibraryWindows',(v.x,v.y,z),direction,w,hh,'oldWindow',.05)
                # Four raised frame sides and cross mullion.
                for off in [-w/2-.10,w/2+.10]:
                    q=v+direction*off+normal*.12
                    oriented_panel('20_LibraryStoneFrames',(q.x,q.y,z),direction,.16,hh+.35,'stoneTrim',.16)
                for zz in [z-hh/2-.1,z+hh/2+.15]:
                    q=v+normal*.16;oriented_panel('20_LibraryStoneFrames',(q.x,q.y,zz),direction,w+.36,.2,'stoneTrim',.3)
                q=v+normal*.06
                oriented_panel('20_LibraryMullions',(q.x,q.y,z),direction,.08,hh,'bronze',.07)
                oriented_panel('20_LibraryMullions',(q.x,q.y,z-.35),direction,w,.07,'bronze',.07)
        for z in [2.3,3.3]:
            for i in range(max(1,int(length/1.7))):
                v=va+direction*(i+.5)*length/max(1,int(length/1.7))+normal*.02
                box('20_RusticatedBase',v.x,v.y,z,1.61,.14,.86,'stoneTrim',angle)
    # Central clock tower and shallow pyramidal cap. Dimensions are authored/photo estimates.
    box('20_ClockTower',-4,-3.9,21.05,14,12.6,6.2,'limestone')
    box('20_ClockCornice',-4,-3.9,24.1,14.8,13.3,.45,'stoneTrim')
    vs=[(-11.3,-10.6,24.3),(3.3,-10.6,24.3),(3.3,2.8,24.3),(-11.3,2.8,24.3),(-8,-7.2,27),(0,-7.2,27),(0,-.6,27),(-8,-.6,27)]
    g.add_geo('20_LibraryRoof',vs,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],'roofMetal')
    for x in [-9,-6.5,-4,-1.5,1]:box('20_ClockTowerWindows',x,-10.27,21.1,1.15,.08,2.3,'oldWindow')
    # Clock disc in the facade plane, hands and ticks are real geometry.
    cx,cy,cz=-4,-14.45,18.0
    n=64;verts=[(cx,cy,cz)]+[(cx+1.15*math.cos(i*math.tau/n),cy,cz+1.15*math.sin(i*math.tau/n)) for i in range(n)]
    g.add_geo('20_ClockFace',verts,[(0,i+1,(i+1)%n+1) for i in range(n)],'dark')
    for i in range(12):
        a=i*math.tau/12;rod('20_ClockMarks',(cx+.83*math.cos(a),cy-.015,cz+.83*math.sin(a)),(cx+1.02*math.cos(a),cy-.015,cz+1.02*math.sin(a)),.025,'ivory',5)
    rod('20_ClockHands',(cx,cy-.04,cz),(cx-.6,cy-.04,cz+.48),.045,'ivory')
    rod('20_ClockHands',(cx,cy-.04,cz),(cx+.28,cy-.04,cz+.68),.055,'ivory')
    # Central entry and welcoming terrace; no interior traversal in this scope.
    for x in [-9,-4,1]:
        box('20_Entry',x,-14.24,2.0,2.9,.1,3.6,'oldWindow')
        box('20_Entry',x,-14.32,2.0,.10,.08,3.6,'bronze')
    for i in range(5):box('20_LibrarySteps',-4,-17+i*.56,.11+i*.16,22,5-i*.56,.2+i*.16,'stoneTrim')
    g.text_label('서울도서관',-4,-14.34,4.15,.56,'bronze')
    # Collision respects the actual concave outline, not the whole courtyard bbox.
    PROVENANCE.append({'id':'old-hall','sourceOsmRelation':10757525,'heightM':18.5,'heightSource':'OSM height tag; not survey verification','detail':'photo-derived windows, clock, roof, stone; authored component dimensions'})

def new_hall():
    # A gridded glass skin on a hooked cross-section, reflecting the new hall's bowed frontage.
    profile=[(20.8,.3),(20.5,5),(18.6,10),(15.4,15),(12.2,20),(10.4,25),(11.6,29),(16.5,33),(24.0,36.1),(34.0,38.4),(46,39.0),(58,36.5),(64,31)]
    # x across OSM footprint. Surface is divided into physical curtain-wall panels.
    xs=[-6.0+i*2.22 for i in range(49)]
    def pt(x,section):
        yy,zz=section; edge=abs((x-47.28)/53.28)
        return (x,yy+edge**4*4,zz*(1-.035*edge**2))
    for i in range(len(xs)-1):
        for j in range(len(profile)-1):
            a,b,c,d=pt(xs[i],profile[j]),pt(xs[i+1],profile[j]),pt(xs[i+1],profile[j+1]),pt(xs[i],profile[j+1])
            m=['waveGlass','waveGlassLight','waveGlass','waveGlassDark'][(i*7+j*3)%4]
            g.add_geo('21_NewHallGlass',[a,b,c,d],[(0,1,2,3)],m)
            rod('21_CurtainWallFrames',a,b,.045,'waveFrame',5)
            rod('21_CurtainWallFrames',a,d,.045,'waveFrame',5)
            if j in (3,5,7,9):
                rod('21_Diagrid',a,c if i%2 else d,.035,'waveFrame',5)
    # Close ends with tessellated cross-section, with their own visibly curved grids.
    for xx in (xs[0],xs[-1]):
        ring=[pt(xx,s) for s in profile]+[(xx,64,.3)]
        g.add_geo('21_NewHallEnds',ring,[tuple(range(len(ring)))],'waveGlassLight')
        for j in range(len(ring)-1):rod('21_EndRim',ring[j],ring[j+1],.13,'waveFrame',8)
        for y in range(25,61,4):rod('21_EndFrames',(xx,y,1),(xx,y,34),.065,'waveFrame',5)
        for z in range(4,34,4):rod('21_EndFrames',(xx,22,z),(xx,61,z),.065,'waveFrame',5)
    box('21_RearWall',47,63,15.5,106,1,31,'windowCool')
    # Interior visible vocabulary rendered as opaque tinted facade layers for web reliability.
    for z in [4,8,12,16,20,24,28,32]:
        box('21_FloorLines',47,60,z,104,.2,.14,'waveFrame')
    box('21_Rooftop',49,47,39.35,70,18,1.25,'roofMetal')
    box('21_Rooftop',49,46,40.3,38,9,.8,'stoneTrim')
    # Entry side canopy and terrace.
    box('21_Canopy',90,12.0,4.0,19,13,.32,'waveGlassLight')
    for x in (82,98):cylinder('21_CanopySupports',x,8,2,.14,4,'waveFrame',10)
    g.text_label('서울특별시청',91,5.4,3.45,.54,'white')
    collider(46,41.5,111,57)
    PROVENANCE.append({'id':'new-hall','sourceOsmWay':198561926,'footprintBasis':'local bounding outline','roofHeightM':40.7,'heightSource':'authored estimate from photo and OSM 12-level estimate; not official measured elevation','glass':'opaque metallic-tinted glTF PBR, no costly layered transparency'})

def background_buildings():
    chosen=[]
    for b in DATA['contextBuildings']:
        ring=b['ringsLocalXY'][0]
        if len(ring)<4:continue
        xs=[p[0] for p in ring];ys=[p[1] for p in ring]
        x=(min(xs)+max(xs))/2;y=(min(ys)+max(ys))/2
        if max(abs(x),abs(y))>340:continue
        if (-59<x<111 and -145<y<76):continue
        if b['id']=='osm-way-768398467':continue
        if (max(xs)-min(xs))*(max(ys)-min(ys))<45:continue
        # Remove duplicate building-parts fully contained in a larger outer shell.
        if any(min(xs)>=a[0] and max(xs)<=a[1] and min(ys)>=a[2] and max(ys)<=a[3] for a in chosen):continue
        chosen.append((min(xs),max(xs),min(ys),max(ys)))
        hh=float(b['heightM']);material='officeStone' if len(chosen)%3 else 'officeDark'
        extrusion('30_OSM_Context',ring,hh,material)
        PROVENANCE.append({'id':b['id'],'heightM':hh,'heightSource':b['heightSource']})
        # Long facades receive window arrays and parapets, short decorative segments stay simple.
        rr=ring[:-1] if ring[0]==ring[-1] else ring
        center=Vector((x,y))
        for a,bp in zip(rr,rr[1:]+rr[:1]):
            v=Vector(bp)-Vector(a);length=v.length
            if length<3:continue
            along=v/length;normal=Vector((along.y,-along.x));mid=(Vector(a)+Vector(bp))/2
            if normal.dot(mid-center)<0:normal=-normal
            angle=math.atan2(along.y,along.x)
            pos=mid+normal*.04
            box('30_Parapets',pos.x,pos.y,hh-.1,length,.22,.6,'stoneTrim',angle)
            cols=max(1,int(length/3.2));rows=max(1,int((hh-3)/3.5))
            # Far context uses wider strip windows to limit geometry.
            if math.hypot(x,y)>230:
                for k in range(rows):
                    oriented_panel('30_BackgroundGlazing',(pos.x,pos.y,3.6+k*3.5),along,length-.5,2.4,'windowCool',.025)
                continue
            for j in range(cols):
                vv=Vector(a)+along*(j+.5)*length/cols+normal*.035
                for k in range(rows):
                    z=3.8+k*3.5
                    oriented_panel('30_OfficeWindows',(vv.x,vv.y,z),along,min(2.25,length/cols-.25),2.35,'windowCool' if (j+k)%7 else 'windowWarm',.025)
                # Slim vertical ribs establish the recognizable office-building scale.
                if j%2==0:
                    rib=vv-along*(length/cols/2)+normal*.11
                    oriented_panel('30_OfficeRibs',(rib.x,rib.y,hh/2),along,.17,hh,'stoneTrim',.15)
        if -140<x<160 and -185<y<145:collider(x,y,max(xs)-min(xs),max(ys)-min(ys))

def civic_props():
    for y in range(-130,-16,20):
        for x in (-38,53):g.bench(x,y,.15,math.pi/2 if x<0 else -math.pi/2)
    for x,y in [(-48,-136),(61,-134),(-47,-78),(57,-51),(74,-8),(-57,26),(92,76)]:g.lamp(x,y,.12)
    for yy in range(-150,75,9):
        for xx in (-57,73):
            cylinder('40_Bollards',xx,yy,.58,.105,.92,'metal',10)
            cylinder('40_Bollards',xx,yy,.94,.11,.065,'ivory',10)
    for x,y in [(-35,-25),(58,-29),(-39,-132),(51,-132)]:
        box('40_Planters',x,y,.56,3.5,2.8,.9,'stoneTrim')
        box('40_PlanterSoil',x,y,1.025,3.2,2.5,.04,'soil')
        for k in range(7):g.ellipsoid('40_Shrubs',x+R.uniform(-1.4,1.4),y+R.uniform(-.9,.9),1.25,(.65,.6,.5),'leafA',8,5)
        collider(x,y,3.5,2.8)
    for x in [-38,-31,-24]:
        cylinder('40_Flagpoles',x,-27,8.2,.075,16.4,'metal',10)
        # White flags with authored non-national civic accent avoid inaccurate flag reproduction.
        verts=[(x,-27,14.3),(x+2.5,-26.7,14.5),(x+2.5,-26.7,16),(x,-27,15.8)]
        g.add_geo('40_Flags',verts,[(0,1,2,3)],'white')
    # Compact kiosk standing at the plaza edge, not a new commercial building.
    box('40_Info',62,-117,1.45,1.55,.3,2.9,'dark')
    box('40_Info',62,-117.17,1.65,1.25,.03,1.95,'streetSign')
    g.text_label('서울광장',62,-117.195,2.15,.20,'white')
    g.text_label('시청  ↑',62,-117.197,1.62,.17,'white')
    collider(62,-117,1.55,.3)
    # Metropolitan details: drain grilles, manholes, gutters and a sheltered entry.
    for x,y in [(-49,-140),(67,-72),(68,-17),(-50,-14)]:
        box('40_Drains',x,y,.108,1.1,.48,.02,'dark')
        for k in range(10):box('40_DrainBars',x-.45+k*.1,y,.123,.035,.47,.018,'metal')
    for x,y in [(-33,-140),(62,-90),(55,-17)]:
        cylinder('40_Manholes',x,y,.115,.45,.016,'metal',24)
        for dx in [-.24,-.12,0,.12,.24]:box('40_ManholeLines',x+dx,y,.13,.035,.52,.01,'dark')

def trees():
    # Build three linked mesh prototypes; no spherical polygon canopies or image billboards.
    tree_materials=['bark','leafA','leafB','leafC']
    prototypes=[]
    for seed in range(3):
        rr=random.Random(500+seed);buff={m:[[],[]] for m in tree_materials}
        def geo(m,vs,fs):
            outv,outf=buff[m];idx=len(outv);outv.extend(vs);outf.extend(tuple(i+idx for i in f) for f in fs)
        def branch(a,b,r0,r1):
            a,b=Vector(a),Vector(b);d=(b-a).normalized();u=d.cross(Vector((0,1,0))).normalized();v=d.cross(u);n=7
            vs=[tuple(p+rad*(math.cos(i*math.tau/n)*u+math.sin(i*math.tau/n)*v)) for p,rad in [(a,r0),(b,r1)] for i in range(n)]
            geo('bark',vs,[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
        branch((0,0,0),(.17,.1,5.7),.22,.07)
        clumps=[]
        for i in range(12):
            a=i*2.3999;zz=3.4+(i%4)*.55;end=(math.cos(a)*2,math.sin(a)*2,zz+1.8)
            branch((.05,0,zz),end,.095,.025);clumps.append(Vector(end))
        for _ in range(1050):
            c=rr.choice(clumps);a=rr.random()*math.tau;z=rr.uniform(-1,1);rad=rr.random()**(1/3);s=math.sqrt(1-z*z)
            center=c+Vector((math.cos(a)*s*1.5*rad,math.sin(a)*s*1.5*rad,z*1.25*rad))
            aa=rr.random()*math.tau;long=Vector((math.cos(aa),math.sin(aa),rr.uniform(-.65,.65))).normalized()*rr.uniform(.20,.34)
            side=Vector((-math.sin(aa),math.cos(aa),rr.uniform(-.4,.4)))*.11
            verts=[tuple(center-long),tuple(center-side),tuple(center+long),tuple(center+side),tuple(center+Vector((0,0,.045)))]
            geo(rr.choices(['leafA','leafB','leafC'],[3,5,2])[0],verts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)])
        group=[]
        for material,(vs,fs) in buff.items():
            mesh=bpy.data.meshes.new(f'Tree_{seed}_{material}');mesh.from_pydata(vs,[],fs);mesh.materials.append(g.MATS[material]);mesh.update()
            for p in mesh.polygons:p.use_smooth=(material=='bark')
            group.append(mesh)
        prototypes.append(group)
    positions=[(x,y) for x in [-47,64] for y in range(-135,-30,21)]+[(-64,y) for y in range(-160,151,26)]+[(112,y) for y in range(-150,120,30)]+[(x,78) for x in range(-60,121,26)]
    for i,(x,y) in enumerate(positions):
        scale=R.uniform(.83,1.18);angle=R.uniform(0,math.tau)
        for mesh in prototypes[i%3]:
            ob=bpy.data.objects.new(f'TREE_{i:02}_{mesh.name}',mesh);bpy.context.collection.objects.link(ob);ob.location=(x,y,.17);ob.rotation_euler.z=angle;ob.scale=(scale,scale,scale)
        collider(x,y,.6,.6)
    return len(positions)

make_ground();old_hall();new_hall();background_buildings();civic_props();tree_count=trees();g.flush()

# Assign stone-interior UVs independently per slab to eliminate the candidate's broken tile edges.
for ob in bpy.context.scene.objects:
    if ob.type!='MESH':continue
    if 'GraniteSlabs' in ob.name:
        uv=ob.data.uv_layers.active
        for poly in ob.data.polygons:
            corners=[(.16,.64),(.46,.64),(.46,.77),(.16,.77)]
            for j,li in enumerate(poly.loop_indices):uv.data[li].uv=corners[j%4]
    if any(m and m.name.startswith('leaf') for m in ob.data.materials):
        for m in ob.data.materials:m.surface_render_method='DITHERED';m.use_backface_culling=False
    ob['production_status']='first modeled Seoul Plaza scene; authored architectural details'

# Clean, editable collections for the scene source, with linked tree geometry.
for ob in list(bpy.context.scene.objects):
    if ob.type!='MESH':continue
    key='50_TREES' if ob.name.startswith('TREE') else '20_LANDMARKS' if any(w in ob.name for w in ['20_','21_']) else '30_CONTEXT' if '30_'in ob.name else '10_SITE' if '10_'in ob.name else '40_PROPS'
    collection=bpy.data.collections.get(key)
    if not collection:collection=bpy.data.collections.new(key);bpy.context.scene.collection.children.link(collection)
    for c in list(ob.users_collection):c.objects.unlink(ob)
    collection.objects.link(ob)

scene=bpy.context.scene;scene.world=bpy.data.worlds.new('Seoul daylight');scene.world.use_nodes=True
world_nodes=scene.world.node_tree.nodes;world_nodes.clear();out=world_nodes.new('ShaderNodeOutputWorld');bg=world_nodes.new('ShaderNodeBackground');sky=world_nodes.new('ShaderNodeTexSky')
world_nodes.remove(sky)
bg.inputs['Color'].default_value=(.55,.70,.85,1);bg.inputs['Strength'].default_value=.55;scene.world.node_tree.links.new(bg.outputs[0],out.inputs[0])
sun_data=bpy.data.lights.new('Afternoon sun','SUN');sun_data.energy=2.5;sun_data.angle=.07
sun=bpy.data.objects.new('Afternoon sun',sun_data);scene.collection.objects.link(sun);sun.rotation_euler=Vector((.35,.65,-1)).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=True
scene.cycles.max_bounces=6;scene.cycles.diffuse_bounces=3;scene.cycles.glossy_bounces=3
scene.render.resolution_x=1680;scene.render.resolution_y=1050;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=92
scene.view_settings.view_transform='AgX';scene.view_settings.exposure=.25
camera_data=bpy.data.cameras.new('City camera');camera=bpy.data.objects.new('City camera',camera_data);scene.collection.objects.link(camera);scene.camera=camera

def pose(position,target,lens):
    camera.location=position;camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler();camera_data.lens=lens

pose((65,-151,105),(14,-27,10),32)
metadata={'schemaVersion':1,'id':'cityhall-plaza','name':'서울광장 · 시청','glb':'/assets/cityhall/cityhall.glb','coordinates':'glTF right-handed, Y-up, metres','projection':DATA['projection'],
          'walkBounds':{'minX':-130,'maxX':170,'minZ':-130,'maxZ':200},'floorY':.22,'spawn':[55,1.87,121],
          'viewTarget':[10,15,0],'orbit':{'target':[15,10,38],'alpha':1.19,'beta':.85,'radius':165},
          'collisionPolygons':[{'id':'library','ring':[[x,-y] for x,y in library]}], 'colliders':COLLISIONS,
          'poi':[{'id':'library','label':'서울도서관','position':[-4,12,14]},{'id':'hall','label':'서울시청','position':[66,24,-36]},{'id':'plaza','label':'서울광장','position':[5,.3,76]}],
          'viewpoints':[{'id':'plaza','label':'광장 앞','position':[55,1.87,121],'target':[-4,15,0]},{'id':'library','label':'구청사 앞','position':[-11,1.87,39],'target':[-4,14,4]},{'id':'hall','label':'신청사 옆','position':[116,1.87,12],'target':[47,23,-36]}],
          'scope':'one local plaza/civic scene; no Myeongdong, Namsan or portals','treeInstances':tree_count,
          'source':'OpenStreetMap contributors ODbL 1.0, local dated City Hall reference photo; authored facade/streetscape detail'}
(OUT/'cityhall.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2))
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'seoul_plaza.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'cityhall.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_gpu_instances=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
args=sys.argv[sys.argv.index('--')+1:] if '--'in sys.argv else []
if '--render' in args:
    scene.render.filepath=str(OUT/'cityhall-overview.jpg');bpy.ops.render.render(write_still=True)
    pose((54,-125,2.0),(18,15,16),23)
    scene.render.filepath=str(OUT/'cityhall-plaza.jpg');bpy.ops.render.render(write_still=True)
    pose((112,-42,9),(36,29,20),27)
    scene.render.filepath=str(OUT/'cityhall-facade.jpg');bpy.ops.render.render(write_still=True)
report={'blenderVersion':bpy.app.version_string,'seed':942,'glbBytes':(OUT/'cityhall.glb').stat().st_size,'sha256':hashlib.sha256((OUT/'cityhall.glb').read_bytes()).hexdigest(),
        'uniqueMeshCount':len(set(ob.data.name for ob in scene.objects if ob.type=='MESH')),'meshObjectCount':len([ob for ob in scene.objects if ob.type=='MESH']),
        'instancedTriangleCount':sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in scene.objects if ob.type=='MESH'),
        'treeInstances':tree_count,'walkSizeM':[300,330],'sourceRecords':PROVENANCE,'textures':'original generated granite sampled within single slab, unmodified PNG; geometry joints; no measured normal maps',
        'rendersAre':'Blender Cycles renders of this exact exported scene, not Imagegen','limitations':['first authored architectural model, not a survey reconstruction','interiors not modeled','flat civic ground, no DEM','context OSM roofs omit interior holes and very small parts']}
(ROOT/'reports/CITYHALL_MODEL.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print('CITYHALL_RESULT '+json.dumps({k:v for k,v in report.items() if k!='sourceRecords'}))
