"""Repair authored bench assemblies, circular clock and open storefront display bays.

blender --background --python-exit-code 1 --python tools/blender/refine_life_exteriors.py
Reads prior editable sources and writes separate quality derivatives. No downloads.
"""
import bpy, importlib.util, json, math, sys
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'assets-src/blender/life'
OUT = ROOT / 'public/assets/life'
spec = importlib.util.spec_from_file_location('life_parts', Path(__file__).with_name('build_life_places.py'))
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


def bench(x, y, angle):
    base = .22
    def point(a, b, z):
        return (x + a*math.cos(angle)-b*math.sin(angle), y+a*math.sin(angle)+b*math.cos(angle), base+z)
    def box(name, a, b, z, dims, mat, bevel=.008):
        ob = p.box(name, point(a,b,z), dims, mat, bevel)
        ob.rotation_euler.z = angle
        return ob
    for k in range(5):
        box('Quality bench seat',0,-.20+k*.10,.46,(1.82,.086,.042),'wood')
    for k in range(4):
        ob=box('Quality bench back',0,.22+k*.016,.63+k*.10,(1.82,.04,.078),'wood')
        ob.rotation_euler.x = -.16
    for a in [-.70,.70]:
        # Two joined U frames carry the seat, back and armrest at their real joints.
        p.tube('Quality bench frame',[point(a,-.20,.015),point(a,-.20,.421),point(a,.22,.421),point(a,.22,.015)],.026,'metal')
        p.tube('Quality bench back support',[point(a,.22,.36),point(a,.22,.58),point(a,.29,.97)],.021,'metal')
        p.tube('Quality bench armrest',[point(a,-.19,.45),point(a,-.19,.66),point(a,.24,.66)],.022,'metal')
        for b in [-.20,.22]:
            box('Quality bench foot',a,b,.018,(.14,.13,.036),'metal',.004)
        for z in [.63,.73,.83,.93]:
            ob=p.cyl('Quality bench bolt',point(a,.197+(z-.63)*.16,z),.012,.02,'metal',10)
            ob.rotation_euler=(math.pi/2,0,angle)
    box('Quality bench cross brace',0,.02,.27,(1.45,.035,.055),'metal')


def cityhall():
    bpy.ops.wm.open_mainfile(filepath=str(SRC/'cityhall-scenery.blend'))
    p.M={m.name:m for m in bpy.data.materials}
    existing=set(bpy.context.scene.objects)
    for ob in list(existing):
        if ob.type=='MESH' and '40_bench' in ob.name:
            bpy.data.objects.remove(ob,do_unlink=True)
    for y in range(-130,-16,20):
        for x in [-38,53]:
            bench(5+(x-5)*.78, -(20+(-y-20)*.48), math.pi/2 if x<0 else -math.pi/2)
    # Undo only the clock assembly's X compression, around its shared centre.
    cx=5+(-4-5)*.78
    for ob in bpy.context.scene.objects:
        if ob.type=='MESH' and any(s in ob.name for s in ['ClockFace','ClockHands','ClockMarks']):
            inv=ob.matrix_world.inverted()
            for v in ob.data.vertices:
                q=ob.matrix_world@v.co;q.x=cx+(q.x-cx)/.78;v.co=inv@q
            ob.data.update()
            if 'ClockFace' in ob.name:
                points=[ob.matrix_world@v.co for v in ob.data.vertices]
                width=max(v.x for v in points)-min(v.x for v in points)
                height=max(v.z for v in points)-min(v.z for v in points)
                assert abs(width/height-1)<.001, 'Clock face must remain circular'
                print('CLOCK_ASPECT',width/height,flush=True)
    for radius,depth,yy in [(1.185,.04,-14.43),(1.15,.018,-14.48)]:
        points=[(cx+radius*math.cos(i*math.tau/96),yy,18+radius*math.sin(i*math.tau/96)) for i in range(97)]
        p.tube('Quality clock bezel',points,depth,'bronze')
    # The editable scenery source has individual shelter pieces. Consolidate
    # them as its original exporter did, instead of adding dozens of draw calls.
    return (set(bpy.context.scene.objects)-existing) | {o for o in bpy.context.scene.objects if o.name.startswith('Return shelter')}


def myeongdong():
    bpy.ops.wm.open_mainfile(filepath=str(SRC/'myeongdong.blend'))
    p.M={m.name:m for m in bpy.data.materials}
    for ob in bpy.context.scene.objects:
        side=1 if ob.location.x>0 else -1
        if ob.name.startswith('Street masonry'):
            # Lift the solid building mass above shopfronts; a glass pane cannot
            # reveal a display while an opaque full-height block sits behind it.
            for v in ob.data.vertices:
                if v.co.z < 0:v.co.z+=3.25
            ob.data.update()
            x,y=ob.location.x,ob.location.y
            front=x-side*3.52
            width=max(v.co.y for v in ob.data.vertices)-min(v.co.y for v in ob.data.vertices)
            for yy in [y-width/2+.1,y+width/2-.1]:
                p.box('Quality shop pier',(front+side*.28,yy,1.62),(.7,.20,3.24),ob.data.materials[0].name,.015)
            p.box('Quality display shelf',(front+side*.22,y-width*.18,.78),(.48,width*.53,.065),'oak',.009)
        elif ob.name.startswith('Shop recessed interior'):
            ob.location.x+=side*.85
    return None


def export(place, new_objects):
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(place+'-quality.blend')))
    # Myeongdong has per-object sources; cityhall keeps its existing batches and
    # only consolidates the new bench/clock pieces to preserve legacy node names.
    targets=[o for o in bpy.context.scene.objects if o.type in ('MESH','CURVE') and (new_objects is None or o in new_objects)]
    bpy.ops.object.select_all(action='DESELECT')
    for ob in targets:ob.select_set(True)
    bpy.context.view_layer.objects.active=targets[0]
    bpy.ops.object.convert(target='MESH')
    groups={}
    for ob in targets:
        if ob.type=='MESH' and ob.data.materials:groups.setdefault(ob.data.materials[0].name,[]).append(ob)
    for name,objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects:ob.select_set(True)
        bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join()
        bpy.context.object.name=f'{place}_quality_{name}'
    old=meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS=20
        target=OUT/(place+'-quality-next.glb')
        bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
        target.replace(OUT/(place+'.glb'))
    finally:meshopt.EXP_FILTER_BITS=old
    meta_path=OUT/(place+'.json');meta=json.loads(meta_path.read_text())
    if place=='myeongdong':
        # Four modest display lights: fit the six-light material budget including
        # daylight and sky bounce, concentrated on arrival and cafe approach.
        meta['lights']=[{'position':[x,2.65,z],'intensity':2.4,'color':[1,.82,.62]} for z in [12,36] for x in [-4.65,4.65]]
    meta.setdefault('source',{})['quality']={'script':'tools/blender/refine_life_exteriors.py','editable':f'assets-src/blender/life/{place}-quality.blend','authored':'2026-09-12','scope':'Bench assemblies and clock aspect' if place=='cityhall' else 'Fictional open storefront bays'}
    meta_path.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
    print('QUALITY_READY',place,(OUT/(place+'.glb')).stat().st_size,flush=True)


if __name__=='__main__':
    for place in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['cityhall','myeongdong']):
        export(place,globals()[place]())
