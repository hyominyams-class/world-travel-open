"""Project-authored service cast. MakeHuman CC0 topology/rig; non-destructive outputs.
Run: Blender --background --python tools/blender/build_service_actors.py
"""
import bpy, json, math, sys
from pathlib import Path
from mathutils import Vector, Quaternion

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'assets-src/characters/sources/makehuman-v1.3.0'
OUT = ROOT / 'public/assets/travel/characters'
SRC = ROOT / 'assets-src/characters/service-cast'
OUT.mkdir(parents=True, exist_ok=True)
SRC.mkdir(parents=True, exist_ok=True)
verts, uvs, faces, face_uv, groups = [], [], [], [], []
group = ''
for line in (SOURCE / 'base.obj').read_text().splitlines():
    a = line.split()
    if not a: continue
    if a[0] == 'v': verts.append(Vector(tuple(map(float, a[1:4]))))
    if a[0] == 'vt': uvs.append(tuple(map(float, a[1:3])))
    if a[0] == 'g': group = a[1]
    if a[0] == 'f' and group == 'body':
        faces.append([int(t.split('/')[0])-1 for t in a[1:]])
        face_uv.append([uvs[int(t.split('/')[1])-1] for t in a[1:]])
        groups.append(group)
floor = min(verts[i].y for f,g in zip(faces,groups) if g == 'body' for i in f)
skel = json.loads((SOURCE/'default.mhskel').read_text())
weights = json.loads((SOURCE/'default_weights.mhw').read_text())['weights']
by_vertex = {}
for bone, items in weights.items():
    for i,w in items:
        if w > .0001: by_vertex.setdefault(i,{})[bone] = w

CAST = {
 'barista': dict(height=1.65, width=.96, shirt=(.81,.76,.64), apron=(.21,.28,.13), hair=(.035,.022,.016)),
 'clerk': dict(height=1.75, width=1.06, shirt=(.34,.38,.40), apron=(.035,.065,.11), hair=(.017,.019,.022)),
 'vendor': dict(height=1.59, width=1.10, shirt=(.27,.15,.085), apron=(.68,.55,.36), hair=(.075,.058,.047)),
}
report = {}
for role,cfg in CAST.items():
    if '--' in sys.argv and role not in sys.argv[sys.argv.index('--')+1:]: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1100
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.19,.22,.25,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .5
    scene.view_settings.view_transform = 'AgX'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.fps = 30
    def convert(v):
        p=Vector((v.x*.1, -v.z*.1, (v.y-floor)*.1))
        # Different adult silhouettes, not uniform scaling of the same person.
        taper=cfg['width'] if p.z<1.48 else (.97 if role=='barista' else 1.04 if role=='vendor' else 1)
        p.x*=taper
        if role=='vendor' and .8<p.z<1.4: p.y*=1.10
        if role=='clerk' and 1.10<p.z<1.34 and p.y<0:p.y*=.88
        if role=='barista' and 1.43<p.z<1.51:p.x*=.96
        return p
    def joint(name): return convert(sum((verts[i] for i in skel['joints'][name]),Vector()) / len(skel['joints'][name]))
    rigdata=bpy.data.armatures.new(role+' skeleton')
    rig=bpy.data.objects.new(role+' rig',rigdata)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,s in skel['bones'].items():
        b=rigdata.edit_bones.new(name);b.head=joint(s['head']);b.tail=joint(s['tail']);b.align_roll(Vector((0,-1,0)))
    for name,s in skel['bones'].items():
        if s['parent'] and s['parent'] in rigdata.edit_bones: rigdata.edit_bones[name].parent=rigdata.edit_bones[s['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.select_set(False)
    for b in rig.pose.bones: b.rotation_mode='QUATERNION'
    def material(name):
        m=bpy.data.materials.new(name);m.use_nodes=True
        m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.78
        return m
    cloth=material('Woven clothing and details')
    col=cloth.node_tree.nodes.new('ShaderNodeVertexColor');col.layer_name='Tint'
    cloth.node_tree.links.new(col.outputs['Color'],cloth.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    skin=material('Skin')
    skin.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.63
    image=bpy.data.images.load(str(ROOT/'assets-src/characters/sources/skin/mindfront_aksel_skin/Aksel_Skin_diffuse.png'))
    image.scale(2048,2048)
    image.filepath_raw=str(SRC/(role+'-skin-2k.png'));image.file_format='PNG';image.save()
    tex=skin.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
    skin.node_tree.links.new(tex.outputs['Color'],skin.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    objects=[]
    def tint(ob,color):
        ob.data.materials.append(cloth)
        layer=ob.data.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='CORNER')
        for d in layer.data:d.color=(*color,1)
        for p in ob.data.polygons:p.use_smooth=True
    def bind(ob,bone):
        bpy.context.view_layer.objects.active=ob
        ob.select_set(True);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);ob.select_set(False)
        ob.parent=rig
        vg=ob.vertex_groups.new(name=bone);vg.add(list(range(len(ob.data.vertices))),1,'REPLACE')
        mod=ob.modifiers.new('Skin','ARMATURE');mod.object=rig
        objects.append(ob)
    def ellipsoid(name,at,size,color,bone='head',segments=16,rings=8):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,radius=1,location=at)
        ob=bpy.context.object;ob.name=name;ob.scale=size;tint(ob,color);bind(ob,bone);return ob
    ids=sorted({i for f in faces for i in f});mapping={old:new for new,old in enumerate(ids)}
    mesh=bpy.data.meshes.new(role+' tailored body')
    mesh.from_pydata([convert(verts[i]) for i in ids],[],[[mapping[i] for i in f] for f in faces]);mesh.update()
    body=bpy.data.objects.new(role+' body',mesh);scene.collection.objects.link(body);body.parent=rig;objects.append(body)
    mesh.materials.append(skin);mesh.materials.append(cloth)
    uv=mesh.uv_layers.new(name='UVMap');colors=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='CORNER')
    for p,f,coords,g in zip(mesh.polygons,faces,face_uv,groups):
        h=sum(convert(verts[i]).z for i in f)/len(f)
        hand=sum(sum(w for b,w in by_vertex.get(i,{}).items() if b.startswith(('wrist','finger','metacarpal'))) for i in f)/len(f)>.45
        x=sum(abs(convert(verts[i]).x) for i in f)/len(f)
        skinface=g=='body' and (h>1.425 or h>1.345 and x<.066 or hand)
        p.material_index=0 if skinface else 1;p.use_smooth=True
        color=cfg['hair'] if g=='helper-hair' else cfg['shirt'] if h>.89 else (.045,.049,.055) if h>.12 else (.022,.019,.017)
        for li,coord in zip(p.loop_indices,coords):uv.data[li].uv=coord;colors.data[li].color=(*color,1)
    for name in skel['bones']:
        vg=body.vertex_groups.new(name=name)
        for old,index in mapping.items():
            ws=by_vertex.get(old,{})
            if name in ws:vg.add([index],ws[name]/sum(ws.values()),'REPLACE')
    for p,g in zip(mesh.polygons,groups):
        if g!='body':
            for i in p.vertices:
                for vg in body.vertex_groups:vg.remove([i])
                body.vertex_groups['head'].add([i],1,'REPLACE')
    arm=body.modifiers.new('Body skin','ARMATURE');arm.object=rig
    # Draped front panel with curved cross-section and pocket, no text baked in.
    def panel(name,z0,z1,width,depth,color,bone='spine02'):
        vs=[]
        for z,w,y in [(z0,width,depth),(z1,width*.75,depth*.91)]:
            for i in range(9):
                x=(i/8*2-1)*w
                vs.append((x,y+.025*(x/w)**2,z))
        fs=[(i,i+1,i+10,i+9) for i in range(8)]
        me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update()
        ob=bpy.data.objects.new(name,me);scene.collection.objects.link(ob);tint(ob,color);bind(ob,bone)
        solid=ob.modifiers.new('Fabric thickness','SOLIDIFY');solid.thickness=.004
        bevel=ob.modifiers.new('Soft hem','BEVEL');bevel.width=.007;bevel.segments=2
        return ob
    panel('Apron skirt' if role!='clerk' else 'Vest front',.65 if role!='clerk' else .91,1.12,.23,-.20,cfg['apron'])
    panel('Apron bib' if role!='clerk' else 'Vest upper',1.08,1.31,.19,-.205,cfg['apron'],'spine01')
    panel('Double stitched pocket',1.02 if role=='clerk' else .84,1.11 if role=='clerk' else .95,.085,-.224,tuple(v*.86 for v in cfg['apron']))
    for side in [-1,1]:
        ellipsoid('Collar',(.057*side,-.087,1.35),(.046,.018,.027),cfg['shirt'],'spine01')
        if role!='clerk':ellipsoid('Apron shoulder strap',(.11*side,-.108,1.30),(.016,.02,.045),cfg['apron'],'spine01')
        foot=[convert(verts[i]) for f,g in zip(faces,groups) if g=='body' for i in f if convert(verts[i]).z<.095 and convert(verts[i]).x*side>0]
        lo=Vector(tuple(min(v[k] for v in foot) for k in range(3)));hi=Vector(tuple(max(v[k] for v in foot) for k in range(3)))
        bpy.ops.mesh.primitive_cube_add(size=1,location=((lo.x+hi.x)/2,(lo.y+hi.y)/2,.057))
        shoe=bpy.context.object;shoe.name='Closed work shoe';shoe.scale=(hi.x-lo.x+.028,hi.y-lo.y+.034,.125)
        tint(shoe,(.025,.023,.020));bind(shoe,'foot.'+('L' if side>0 else 'R'))
        bevel=shoe.modifiers.new('Rounded leather upper','BEVEL');bevel.width=.025;bevel.segments=3
    for z in [1.14,1.23]:ellipsoid('Button',(.008,-.205,z),(.005,.005,.005),(.64,.59,.45),'spine01',8,4)
    head=joint(skel['bones']['head']['tail'])
    # Scalp cap authored as a dome: forehead remains visible.
    top=max(convert(v).z for v in verts if abs(v.x)<1)
    # Helper geometry may be taller than skin; derive crown from body mesh instead.
    top=max(v.co.z for v in mesh.vertices)
    crown=top-.08
    haircol=cfg['hair']
    # Fitted scalp dome with a high forehead line and a lower nape, not a full sphere.
    hv=[];hf=[]
    for row in range(11):
        for col in range(32):
            a=col*math.tau/32
            rim=1.48 if math.sin(a)<-.35 else 2.15 if math.sin(a)>.35 else 1.87
            theta=.02+(rim-.02)*row/10
            hv.append((.094*math.sin(theta)*math.cos(a),-.049+.104*math.sin(theta)*math.sin(a),1.572+.105*math.cos(theta)))
    for row in range(10):
        for col in range(32):
            a=row*32+col;b=row*32+(col+1)%32;hf.append((a,b,b+32,a+32))
    hm=bpy.data.meshes.new('Fitted hair');hm.from_pydata(hv,[],hf);hm.update()
    ho=bpy.data.objects.new('Fitted hair',hm);scene.collection.objects.link(ho);tint(ho,haircol);bind(ho,'head')
    if role=='barista':
        ellipsoid('Swept left',(-.053,-.022,crown+.024),(.054,.072,.025),haircol)
        ellipsoid('Low tied bun',(0,.073,crown-.11),(.055,.045,.048),haircol)
        ellipsoid('Hair tie',(0,.063,crown-.11),(.057,.009,.018),(.11,.13,.08))
    elif role=='vendor':
        for i in range(12):
            a=i*math.tau/12
            ellipsoid('Soft wave %02d'%i,(math.sin(a)*.083,math.cos(a)*.085-.035,crown-.026+(.012 if i%2 else 0)),(.032,.031,.035),tuple(v*(1+.15*(i%3)) for v in haircol),segments=12,rings=6)
    else:
        for i in range(5):ellipsoid('Short side part',(-.07+i*.033,-.056,crown+.015),(.032,.077,.039),haircol,segments=12,rings=6)
    for side in ['L','R']:
        center=joint(skel['bones']['eye.'+side]['head'])
        ellipsoid('Eye white '+side,center,(.012,.013,.011),(.48,.46,.40))
        ellipsoid('Iris '+side,center+Vector((0,-.013,0)),(.0045,.0015,.0045),(.047,.026,.016))
        lid=ellipsoid('Eyelid '+side,center+Vector((0,-.010,.008)),(.011,.002,.003),(.49,.32,.23))
        lid.shape_key_add(name='Basis');blink=lid.shape_key_add(name='Blink')
        for v in blink.data:v.co.z-=.01
        # Blink is exported as a separate morph channel within each clip.
    # Rigged service clips, with relaxed shoulders rather than the source A-pose.
    def pose(frame,kind,t):
        for b in rig.pose.bones:b.rotation_quaternion=Quaternion()
        for side,sign in [('L',1),('R',-1)]:
            b=rig.pose.bones.get('upperarm01.'+side)
            if b:b.rotation_quaternion=Quaternion((0,1,0),sign*math.radians(68))
        wave=math.sin(math.pi*t)**2
        for name,axis,angle in [('spine03',(1,0,0),.018*math.sin(t*math.tau)),('head',(0,0,1),.025*math.sin(t*math.tau))]:
            if name in rig.pose.bones:rig.pose.bones[name].rotation_quaternion=Quaternion(axis,angle)
        if kind!='Idle':
            for name,axis,angle in [('upperarm01.R',(1,0,0),-.55 if kind=='Greet' else -.65),('lowerarm01.R',(1,0,0),-.9 if kind=='Greet' else -.55),('head',(1,0,0),.10)]:
                if name in rig.pose.bones:rig.pose.bones[name].rotation_quaternion @= Quaternion(axis,angle*wave)
            if kind=='Greet' and 'wrist.R' in rig.pose.bones:rig.pose.bones['wrist.R'].rotation_quaternion=Quaternion((0,0,1),.25*math.sin(t*math.pi*6)*wave)
            if kind=='Serve' and 'upperarm01.L' in rig.pose.bones:rig.pose.bones['upperarm01.L'].rotation_quaternion @= Quaternion((1,0,0),-.4*wave)
        for b in rig.pose.bones:b.keyframe_insert('rotation_quaternion',frame=frame,group=b.name)
    for name,duration in [('Idle',120),('Greet',66),('Scan',54),('Serve',78)]:
        rig.animation_data_create();action=bpy.data.actions.new(name);rig.animation_data.action=action
        for f in range(0,duration+1,6):pose(f,name,f/duration)
        track=rig.animation_data.nla_tracks.new();track.name=name;track.strips.new(name,0,action);track.mute=True
    rig.animation_data.action=None
    for ob in objects:
        if ob.data.shape_keys:
            keys=ob.data.shape_keys;keys.animation_data_create()
            for name,duration in [('Idle',120),('Greet',66),('Scan',54),('Serve',78)]:
                act=bpy.data.actions.new(name+' blink '+ob.name);keys.animation_data.action=act
                for f,value in [(0,0),(24,0),(27,1),(30,0),(duration,0)]:
                    keys.key_blocks['Blink'].value=value;keys.key_blocks['Blink'].keyframe_insert('value',frame=f)
                track=keys.animation_data.nla_tracks.new();track.name=name;track.strips.new(name,0,act);track.mute=True
            keys.animation_data.action=None
    pose(0,'Idle',0)
    rig.animation_data.action=None
    # Non-exported studio setup for repeatable inspection.
    bpy.ops.object.camera_add(location=(2.7,-4.5,2.05));camera=bpy.context.object
    camera.rotation_euler=(Vector((0,0,.98))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.type='ORTHO';camera.data.ortho_scale=2.15;scene.camera=camera
    for loc,power,size in [((2,-3,4),450,4),((-3,-1,2),300,3),((0,3,3),400,2)]:
        bpy.ops.object.light_add(type='AREA',location=loc);lamp=bpy.context.object;lamp.data.energy=power;lamp.data.shape='DISK';lamp.data.size=size;lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()
    rig.animation_data.nla_tracks['Idle'].mute=False
    scene.frame_set(0)
    scene.render.filepath=str(SRC/(role+'-preview.png'))
    bpy.ops.render.render(write_still=True)
    rig.animation_data.nla_tracks['Idle'].mute=True
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(role+'.blend')))
    # Collapse only delivery copies. Keep source topology, original weights and clips in blend.
    report[role]={}
    for tier,budget,res in [('high',20000,2048),('standard',8000,1024)]:
        copies=[]
        for ob in objects:
            cp=ob.copy();cp.data=ob.data.copy();scene.collection.objects.link(cp);copies.append(cp)
            if cp.data.shape_keys is None:
                tri=cp.modifiers.new('Delivery triangles','TRIANGULATE')
                dec=cp.modifiers.new('Delivery LOD','DECIMATE');dec.ratio=.61 if tier=='high' else .21
        bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
        for ob in copies:ob.select_set(True)
        image.scale(res,res);image.filepath_raw=str(SRC/(role+'-skin-'+tier+'.png'));image.save()
        # Reload each delivery texture: the packed source otherwise exports its old 2K bytes.
        tex.image=bpy.data.images.load(image.filepath_raw,check_existing=False)
        bpy.ops.export_scene.gltf(filepath=str(OUT/(role+'-'+tier+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_skins=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_nla_strips=True,export_force_sampling=False,export_frame_step=3,export_apply=True,export_lights=False,export_cameras=False)
        deps=bpy.context.evaluated_depsgraph_get()
        triangles=sum(sum(len(p.vertices)-2 for p in ob.evaluated_get(deps).data.polygons) for ob in copies)
        report[role][tier]={'triangles':triangles,'budget':budget,'texture':res,'materials':2,'bytes':(OUT/(role+'-'+tier+'.glb')).stat().st_size}
        for ob in copies:bpy.data.objects.remove(ob,do_unlink=True)
    image.scale(2048,2048)
    # Unmute idle for pose render; animation tracks remain editable in source file.
    rig.animation_data.nla_tracks['Idle'].mute=False
    scene.frame_set(0)
    scene.render.filepath=str(SRC/(role+'-preview.png'))
    bpy.ops.render.render(write_still=True)
    print('SERVICE_ACTOR',role,report[role],flush=True)
(SRC/'build-report.json').write_text(json.dumps(report,indent=2)+'\n')
