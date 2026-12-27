"""Detailed library shell, keeping the compact map footprint and all other assets.

Blender -b --python-exit-code 1 --python tools/blender/refine_library_facade.py
Source is always cityhall-quality.blend; this is an idempotent derivative.
Architectural dimensions are authored, not a surveyed restoration.
"""
import bpy, json, math, importlib.util, hashlib
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('parts', Path(__file__).with_name('build_life_places.py'))
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/life/cityhall-quality.blend'))
p.M = {m.name:m for m in bpy.data.materials}
baseline = set(bpy.context.scene.objects)

# Batch primitives directly: stone courses must not create thousands of draw calls.
batches = {}
def block(name, origin, dims, mat, along=Vector((1,0)), bevel=.008, facing=None):
    verts, faces = batches.setdefault((name,mat,bevel), ([],[]))
    x,y,z = origin; w,d,h = dims; start=len(verts)
    if name=='Facade ashlar':
        # Only the exposed stone face needs a chamfer. A full rounded cube
        # wastes most triangles on hidden backs and doubles the city payload.
        sign=1 if facing.dot(Vector((-along.y,along.x)))>0 else -1
        corners=[(-1,-1),(1,-1),(1,1),(-1,1)]
        if sign>0:corners.reverse()
        for depth,inset in [(-d/2,0),(d/2-bevel,0),(d/2,bevel)]:
            for aa,cc in corners:
                xx=aa*(w/2-inset);yy=sign*depth
                verts.append((x+xx*along.x-yy*along.y,y+xx*along.y+yy*along.x,z+cc*(h/2-inset)))
        faces.append(tuple(start+8+i for i in range(4)))
        for ring_i in [0,4]:
            for i in range(4):faces.append(tuple(start+j for j in [ring_i+i,ring_i+(i+1)%4,ring_i+4+(i+1)%4,ring_i+4+i]))
        return
    for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
        verts.append((x+a*w/2*along.x-b*d/2*along.y,y+a*w/2*along.y+b*d/2*along.x,z+c*h/2))
    faces.extend(tuple(start+i for i in f) for f in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])

stone_path=ROOT/'assets-src/textures/cc0/cafe-v2/light-microcement'
for i,c in enumerate([(.57,.55,.49),(.59,.565,.505),(.555,.535,.48),(.58,.56,.50)]):
    m=p.material(f'Facade limestone {i}',c,.83)
    bs=m.node_tree.nodes.get('Principled BSDF')
    # Existing CC0 Concrete048 supplies only fine surface relief/roughness;
    # actual limestone courses and edge relief are geometry, not painted shadows.
    for suffix,slot in [('NormalGL','Normal'),('Roughness','Roughness')]:
        tex=m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(stone_path/f'Concrete048_1K-JPG_{suffix}.jpg'),check_existing=True)
        tex.image.colorspace_settings.name='Non-Color'
        if suffix=='NormalGL':
            normal=m.node_tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.18
            m.node_tree.links.new(tex.outputs['Color'],normal.inputs['Color']);m.node_tree.links.new(normal.outputs[0],bs.inputs[slot])
        else:m.node_tree.links.new(tex.outputs['Color'],bs.inputs[slot])
p.material('Facade cut stone',(.66,.635,.57),.72)
p.material('Facade joint',(.34,.335,.30),.95)
p.material('Facade bronze',(.16,.19,.17),.32,.72)
p.material('Facade brass',(.40,.28,.12),.28,.8)
p.material('Facade seal',(.025,.033,.031),.92)
p.material('Facade recess',(.055,.063,.06),.96)
p.material('Facade blind',(.35,.32,.25),.93)
p.material('Facade oak',(.20,.105,.045),.5)
glass=p.material('Facade glazing',(.30,.40,.41),.16,.12)
bs=glass.node_tree.nodes.get('Principled BSDF');bs.inputs['Alpha'].default_value=.30
glass.diffuse_color=(.30,.40,.41,.30);glass.surface_render_method='DITHERED'

# Keep original roof/top faces and remove the opaque side walls. New panels have
# real openings. No boolean robustness dependency and no invisible wall behind glass.
body=bpy.data.objects['GEN_20_OldHall_limestone']
verts=[tuple(body.matrix_world@v.co) for v in body.data.vertices]
faces=[tuple(f.vertices) for f in body.data.polygons if abs(f.normal.z)>.8]
p.mesh('Facade original roof cap',verts,faces,'limestone')
for ob in list(bpy.context.scene.objects):
    if any(s in ob.name for s in ['GEN_20_OldHall_', 'GEN_20_LibraryWindows_', 'GEN_20_LibraryStoneFrames_', 'GEN_20_LibraryMullions_', 'GEN_20_RusticatedBase_', 'GEN_20_Entry_']):
        bpy.data.objects.remove(ob,do_unlink=True)

ring=json.loads((ROOT/'data/processed/geo/cityhall/scene-input.json').read_text())['landmarks']['library']['rings'][0][:-1]
ring=[Vector((5+(x-5)*.78,y)) for x,y in ring]
centre=Vector((5+(-7-5)*.78,5))
door_x=[5+(x-5)*.78 for x in [-9,-4,1]]
stats={'windows':0,'doors':0,'stoneBlocks':0}

def subtract(rect, opening):
    x0,x1,z0,z1=rect; a,b,c,d=opening
    a=max(x0,a);b=min(x1,b);c=max(z0,c);d=min(z1,d)
    if a>=b or c>=d:return [rect]
    return [r for r in [(x0,a,z0,z1),(b,x1,z0,z1),(a,b,z0,c),(a,b,d,z1)] if r[1]-r[0]>.002 and r[3]-r[2]>.002]

for edge,(a,b) in enumerate(zip(ring,ring[1:]+ring[:1])):
    delta=b-a; length=delta.length; along=delta.normalized();out=Vector((along.y,-along.x))
    if out.dot((a+b)/2-centre)<0:out=-out
    def pt(u,depth,z):
        v=a+along*u+out*depth;return (v.x,v.y,z)
    def panel(name,u,z,w,h,depth,thick,mat,bevel=.008):
        block(name,pt(u,depth,z),(w,thick,h),mat,along,bevel,out)
    openings=[];windows=[];doors=[]
    if length>2.5:
        # Same bay count as the source before compact X transform.
        raw_a=Vector(((a.x-5)/.78+5,a.y));raw_b=Vector(((b.x-5)/.78+5,b.y))
        count=max(1,round((raw_b-raw_a).length/3.4))
        w=min(1.34,length/count-.5)
        for col in range(count):
            u=(col+.5)*length/count
            for floor in range(3):
                z=6+floor*3.7
                openings.append((u-w/2,u+w/2,z-1.25,z+1.25));windows.append((u,z,w,col,floor))
    if a.y<-11 and b.y<-11 and abs(along.x)>.9:
        for dx in door_x:
            u=(dx-a.x)/along.x
            if 1.2<u<length-1.2:
                openings.append((u-1.14,u+1.14,1.1,3.78));doors.append(u)
    # Structural shell with rectangular apertures and stone thickness.
    pieces=[(0,length,.1,18.6)]
    for opening in openings:pieces=[part for rect in pieces for part in subtract(rect,opening)]
    for x0,x1,z0,z1 in pieces:panel('Facade structural wall',(x0+x1)/2,(z0+z1)/2,x1-x0,z1-z0,-.25,.50,'Facade joint',.004)
    # Individual ashlar on exposed street facades; quieter large panels at rear.
    front=(a.y+b.y)/2<2
    course=.52 if front else 1.04
    rows=math.ceil(18.5/course)
    for row in range(rows):
        z0=.1+row*course;z1=min(18.6,z0+course)
        width=1.12 if row<8 and front else 1.42 if front else 2.4
        offset=width*.5 if row%2 else 0
        for col in range(-1,math.ceil(length/width)+1):
            x0=max(0,col*width+offset);x1=min(length,(col+1)*width+offset)
            if x1-x0<.03:continue
            pieces=[(x0,x1,z0,z1)]
            for opening in openings:pieces=[part for rect in pieces for part in subtract(rect,opening)]
            for q0,q1,r0,r1 in pieces:
                if min(q1-q0,r1-r0)<.035:continue
                stats['stoneBlocks']+=1
                panel('Facade ashlar',(q0+q1)/2,(r0+r1)/2,q1-q0-.014,r1-r0-.013,.035,.09,f'Facade limestone {(row*7+col*3+edge)%4}',.008)
    for u,z,w,col,floor in windows:
        stats['windows']+=1
        # Deep stone reveals; glazing and seals sit 22 cm behind the outer face.
        for side in [-1,1]:
            panel('Facade stone jamb',u+side*(w/2+.085),z,.17,2.70,.02,.36,'Facade cut stone',.012)
            panel('Facade inner stile',u+side*(w/2-.04),z,.065,2.46,-.22,.085,'Facade bronze',.006)
            panel('Facade gasket',u+side*(w/2-.08),z,.013,2.42,-.235,.02,'Facade seal',.002)
        for zz in [z-1.25,z+1.25]:panel('Facade inner rail',u,zz,w,.065,-.22,.085,'Facade bronze',.006)
        panel('Facade lintel',u,z+1.35,w+.42,.19,.055,.41,'Facade cut stone',.014)
        panel('Facade sill',u,z-1.29,w+.43,.13,.15,.59,'Facade cut stone',.014)
        panel('Facade sill drip',u,z-1.37,w+.29,.045,.12,.37,'Facade cut stone',.005)
        panel('Facade window darkness',u,z,w,2.5,-.58,.025,'Facade recess',0)
        # Separate panes; the recessed blind gives a restrained sense of interior.
        blind_h=[.42,.72,.26,.54][(col+floor+edge)%4]
        panel('Facade roller shade',u,z+1.20-blind_h/2,w-.10,blind_h,-.48,.023,'Facade blind',.002)
        for xx in [-1,1]:
            for zz in [-1,1]:panel('Facade window glass',u+xx*w/4,z+zz*.60,w/2-.08,1.13,-.235,.012,'Facade glazing',0)
        panel('Facade centre mullion',u,z,.055,2.46,-.20,.08,'Facade bronze',.004)
        panel('Facade transom',u,z,w,.055,-.20,.08,'Facade bronze',.004)
    for u in doors:
        stats['doors']+=1
        # Landing remains at the original upper stair level (1.17 m).
        # The portal projects to the stair; a real vestibule runs back through the shell.
        for side in [-1,1]:
            panel('Facade portal pier',u+side*1.32,2.40,.35,2.46,.32,.98,'Facade cut stone',.025)
            panel('Facade portal plinth',u+side*1.32,1.34,.42,.34,.36,1.06,'Facade cut stone',.018)
            panel('Facade portal capital',u+side*1.32,3.57,.44,.18,.36,1.06,'Facade cut stone',.012)
            panel('Facade entry reveal',u+side*1.13,2.44,.09,2.53,-.24,.95,'Facade cut stone',.01)
        panel('Facade portal architrave',u,3.78,3.12,.26,.36,1.10,'Facade cut stone',.018)
        panel('Facade portal crown',u,3.94,3.28,.085,.40,1.19,'Facade cut stone',.012)
        panel('Facade entrance threshold',u,1.19,2.45,.06,.22,1.30,'Facade cut stone',.012)
        panel('Facade vestibule back',u,2.45,2.27,2.6,-1.5,.10,'Facade recess',0)
        panel('Facade vestibule floor',u,1.18,2.27,.06,-.75,1.5,'Facade limestone 0',.006)
        for side in [-1,1]:
            c=u+side*.555
            for dx in [-.51,.51]:panel('Facade door stile',c+dx,2.43,.074,2.45,-.12,.12,'Facade bronze',.007)
            for zz in [1.25,1.89,3.19,3.64]:panel('Facade door rail',c,zz,1.06,.09,-.12,.12,'Facade bronze',.007)
            panel('Facade door lower oak',c,1.56,.95,.54,-.14,.065,'Facade oak',.01)
            panel('Facade kick plate',c,1.37,.83,.17,-.098,.014,'Facade brass',.003)
            panel('Facade door glass',c,2.54,.94,1.20,-.14,.014,'Facade glazing',0)
            panel('Facade door fanlight',c,3.42,.94,.34,-.14,.014,'Facade glazing',0)
            handle=u+side*.15
            p.tube('Facade door pull',[pt(handle,-.045,2.05),pt(handle,.08,2.10),pt(handle,.08,2.47),pt(handle,-.045,2.52)],.018,'Facade brass')
            for zz in [2.07,2.5]:panel('Facade handle plate',handle,zz,.065,.12,-.034,.02,'Facade brass',.005)
            for zz in [1.65,2.95]:panel('Facade hinge',c+side*.515,zz,.045,.12,-.055,.05,'Facade brass',.006)

assert stats['doors']==3,stats
for (name,mat,bevel),(verts,faces) in batches.items():
    ob=p.mesh(name,verts,faces,mat);p.uv(ob,.7)
    if bevel and name not in ('Facade ashlar','Facade structural wall','Facade gasket','Facade roller shade'):
        mod=ob.modifiers.new('Architectural edge highlights','BEVEL');mod.width=bevel;mod.segments=1
        mod=ob.modifiers.new('Planar weighted normals','WEIGHTED_NORMAL');mod.keep_sharp=True

# Preserve all old scenery, grass, collision metadata and runtime naming contracts.
source=ROOT/'assets-src/blender/life/cityhall-facade.blend'
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(source))
new=[o for o in bpy.context.scene.objects if o.type in ('MESH','CURVE') and (o not in baseline or o.name.startswith(('Quality ', 'Return shelter')))]
bpy.ops.object.select_all(action='DESELECT')
for ob in new:ob.select_set(True)
bpy.context.view_layer.objects.active=new[0];bpy.ops.object.convert(target='MESH')
groups={}
for ob in new:
    prefix='cityhall_quality_' if ob.name.startswith(('Quality ', 'Return shelter')) else 'LibraryFacade_'
    groups.setdefault((prefix,ob.data.materials[0].name),[]).append(ob)
for (prefix,mat),objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:ob.select_set(True)
    bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name=prefix+mat
target=ROOT/'output/facade-v1/cityhall-facade.glb';target.parent.mkdir(parents=True,exist_ok=True)
old=meshopt.EXP_FILTER_BITS
try:
    meshopt.EXP_FILTER_BITS=20
    bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=old
stats.update(source=str(source.relative_to(ROOT)),output=str(target.relative_to(ROOT)),bytes=target.stat().st_size,sha256=hashlib.sha256(target.read_bytes()).hexdigest(),materials=len(groups),note='Authored facade; existing CC0 Concrete048 microdetail, no external downloads. Original footprint and stair retained.')
(ROOT/'reports/LIBRARY_FACADE_BUILD.json').write_text(json.dumps(stats,indent=2)+'\n')
print('FACADE_READY',json.dumps(stats),flush=True)
