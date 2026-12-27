"""Reproducible female fatigue control rig, baked actions, original-glTF tracks.
Blender --background --factory-startup --python tools/blender/build_woman_fatigue.py
Original mesh, skin, rest matrices and textures are never exported/overwritten.
"""
import bpy, json, math, struct, hashlib
from pathlib import Path
from mathutils import Matrix, Vector, Quaternion
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/fatigue-v2'; OUT.mkdir(parents=True, exist_ok=True)
SRC = ROOT / 'public/assets/characters/player-cardigan-hair-v2.glb'
raw = SRC.read_bytes(); gltf = json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
nodes = gltf['nodes']; parents = {c:i for i,n in enumerate(nodes) for c in n.get('children',[])}
def local(n):
    if 'matrix' in n: return Matrix([n['matrix'][i::4] for i in range(4)])
    q=n.get('rotation',[0,0,0,1]); return Matrix.LocRotScale(Vector(n.get('translation',[0,0,0])),Quaternion((q[3],*q[:3])),Vector(n.get('scale',[1,1,1])))
world={}
def W(i):
    if i not in world: world[i]=(W(parents[i]) if i in parents else Matrix.Identity(4)) @ local(nodes[i])
    return world[i]
for i in range(len(nodes)): W(i)
joints=gltf['skins'][0]['joints']; names=[nodes[i]['name'] for i in joints]; ids={n['name']:i for i,n in enumerate(nodes) if 'name' in n}
assert len(names)==23 and len(set(names))==23
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SRC))
a=next(o for o in bpy.data.objects if o.type=='ARMATURE'); a.name='Woman_Deform_Preserved'
mesh=next(o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('char1'))
# The source uses centimetre joint coordinates and a 0.01 scene scale.
# Blender's importer produces oversized display tails. Lengths on the control
# COPY only are shortened; the deformation skeleton's rest matrices stay exact.
a.animation_data_clear()
for p in a.pose.bones: p.matrix_basis=Matrix.Identity(4)
bpy.context.view_layer.update()
rest={p.name:p.bone.matrix_local.copy() for p in a.pose.bones}
C=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1))); A=C@a.matrix_world
rest_error=max(((A@a.pose.bones[n].matrix.translation)-W(ids[n]).translation).length for n in names)
assert rest_error<.0001,rest_error
source_actions=[{'name':act.name,'frames':list(act.frame_range)} for act in bpy.data.actions]
for act in bpy.data.actions: act.use_fake_user=True
ctrl=a.copy(); ctrl.data=a.data.copy(); ctrl.name='Fatigue_Control_Rig'; bpy.context.collection.objects.link(ctrl); ctrl.animation_data_clear(); ctrl.show_in_front=True
bpy.context.view_layer.objects.active=ctrl; ctrl.select_set(True); a.select_set(False)
bpy.ops.object.mode_set(mode='EDIT')
for b in ctrl.data.edit_bones: b.length/=100
bpy.ops.object.mode_set(mode='OBJECT')
for p in a.pose.bones:
    c=p.constraints.new('COPY_TRANSFORMS'); c.name='Fatigue control (mute for baked action)'; c.target=ctrl; c.subtarget=p.name; c.target_space='POSE'; c.owner_space='POSE'
foot_targets={}; poles={}; calibration={}; initial={n:(ctrl.matrix_world@ctrl.pose.bones[n].head) for n in names}
def empty(name,position):
    ob=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(ob); ob.location=position; ob.empty_display_type='SPHERE'; ob.empty_display_size=.045; return ob
for side in ['Left','Right']:
    n='mixamorig:'+side
    foot=ctrl.pose.bones[n+'Foot']; target=empty('CTRL_'+side+'_Foot',initial[n+'Foot']); pole=empty('CTRL_'+side+'_Knee',initial[n+'Leg']+Vector((0,-.6,0)))
    foot_targets[side]=target; poles[side]=pole
    ik=ctrl.pose.bones[n+'Leg'].constraints.new('IK'); ik.name='Foot plant'; ik.target=target; ik.pole_target=pole; ik.chain_count=2; ik.use_stretch=False
    # Calibrate with a BENT knee, not the almost-straight source pose. The latter
    # is ill-conditioned and can pick a sideways knee plane (visible from behind).
    hp=ctrl.pose.bones['mixamorig:Hips']; hp.location=hp.bone.matrix_local.to_quaternion().inverted()@Vector((0,1.5,-5.5))
    bpy.context.view_layer.update()
    hip=ctrl.matrix_world@ctrl.pose.bones[n+'UpLeg'].head
    end=target.location.copy(); delta=end-hip; distance=delta.length; direction=delta.normalized()
    l1=ctrl.data.bones[n+'UpLeg'].length*.01; l2=ctrl.data.bones[n+'Leg'].length*.01
    along=(l1*l1-l2*l2+distance*distance)/(2*distance)
    plane=Vector((0,-1,0)); plane=(plane-direction*plane.dot(direction)).normalized()
    desired=hip+direction*along+plane*math.sqrt(max(0,l1*l1-along*along))
    best=(1e9,0)
    for k in range(360):
        ik.pole_angle=-math.pi+k*math.tau/360; bpy.context.view_layer.update()
        err=(ctrl.matrix_world@ctrl.pose.bones[n+'Leg'].head-desired).length
        if err<best[0]: best=(err,ik.pole_angle)
    ik.pole_angle=best[1]
    print('KNEE_PLANE',side,best,flush=True)
    assert best[0]<.005,(side,best)
    calibration[side]={'poleAngle':best[1],'kneePlaneErrorM':best[0]}
    target.rotation_mode='QUATERNION'; target.rotation_quaternion=(ctrl.matrix_world@rest[n+'Foot']).to_quaternion()
    c=foot.constraints.new('COPY_ROTATION'); c.name='Level ankle'; c.target=target; c.target_space='WORLD'; c.owner_space='WORLD'
# Useful editable rig labels instead of opaque control handles.
ctrl['instructions']='Select a Fatigue_*_Controls action and matching foot target actions. Deform constraints follow this rig. Baked actions work with constraints muted.'
ctrl['source_sha256']=hashlib.sha256(raw).hexdigest()
scene=bpy.context.scene; scene.render.fps=30
X=Vector((1,0,0)); Y=Vector((0,1,0)); Z=Vector((0,0,1))
def rotate(name,angle,axis=X):
    p=ctrl.pose.bones[name]; q=p.bone.matrix_local.to_quaternion(); p.rotation_mode='QUATERNION'; p.rotation_quaternion=q.inverted()@Quaternion(axis,angle)@q

def author(t,kind):
    for p in ctrl.pose.bones: p.matrix_basis=Matrix.Identity(4)
    w=1
    if kind=='enter': w=(t/.6); w=w*w*(3-2*w)
    if kind=='recover': w=1-t/.9; w=w*w*(3-2*w)
    walk=kind=='walk'; phase=t/1.6
    # The walk's subtle breath is separate from its contact trajectory at runtime.
    breath=0 if walk else (1-math.cos(math.tau*t/3))*.5
    lean=math.radians((32 if walk else 42)+1.8*breath)*w
    for name,share in [('Hips',.35),('Spine',.30),('Spine1',.22),('Spine2',.13)]: rotate('mixamorig:'+name,lean*share)
    rotate('mixamorig:Neck',math.radians(5)*w); rotate('mixamorig:Head',math.radians(9)*w)
    hp=ctrl.pose.bones['mixamorig:Hips']; offset=Vector((.006*math.sin(math.tau*phase) if walk else 0,.015*w,-(.125 if walk else .055)*w+(.004*math.cos(phase*math.tau*2) if walk else .002*breath*w)))
    hp.location=hp.bone.matrix_local.to_quaternion().inverted()@(offset*100)
    for side,shift in [('Left',0),('Right',.5)]:
        ph=(phase+shift)%1
        # stance occupies 50%: a constant backward foot speed; swing clears floor.
        if ph<.5: forward=.34-.68*ph/.5; lift=0
        else:
            u=(ph-.5)/.5; smooth=u*u*(3-2*u); forward=-.34+.68*smooth; lift=.065*math.sin(math.pi*u)**2
        target=foot_targets[side]; target.location=initial['mixamorig:'+side+'Foot']+Vector((0,-forward if walk else 0,lift if walk else 0))
        swing=math.radians(17)*math.sin(ph*math.tau) if walk else 0
        # Counter torso lean so heavy arms point down, not behind the character.
        rotate('mixamorig:'+side+'Arm',-lean*.92+swing)
        rotate('mixamorig:'+side+'ForeArm',math.radians(-12-5*math.sin(ph*math.tau) if walk else -6)*w)
        # Small outward shoulder clearance keeps the cardigan sleeve off the torso.
        arm=ctrl.pose.bones['mixamorig:'+side+'Arm']; q=arm.bone.matrix_local.to_quaternion()
        arm.rotation_quaternion = (q.inverted()@Quaternion(Y,math.radians(7)*w*(1 if side=='Left' else -1))@q) @ arm.rotation_quaternion
        rotate('mixamorig:'+side+'Shoulder',math.radians(2)*w*(1 if side=='Left' else -1),Y)
    bpy.context.view_layer.update()

clips={}; metrics={}; saved_controls={}
for kind,duration in [('enter',.6),('idle',3),('walk',1.6),('recover',.9)]:
    label='Fatigue_'+kind.capitalize(); frames=round(duration*30)
    ctrl.animation_data_clear()
    for ob in foot_targets.values(): ob.animation_data_clear()
    for f in range(frames+1):
        scene.frame_set(f); author(f/30,kind)
        for p in ctrl.pose.bones:
            p.keyframe_insert('rotation_quaternion',frame=f,group=p.name); p.keyframe_insert('location',frame=f,group=p.name)
        for ob in foot_targets.values(): ob.keyframe_insert('location',frame=f); ob.keyframe_insert('rotation_quaternion',frame=f)
    ctrl.animation_data.action.name=label+'_Controls'; ctrl.animation_data.action.use_fake_user=True
    saved_controls[kind]=(ctrl.animation_data.action,{s:o.animation_data.action for s,o in foot_targets.items()})
    for s,o in foot_targets.items(): o.animation_data.action.name=label+'_'+s+'_Foot'; o.animation_data.action.use_fake_user=True
    # Bake visual result into preserved deformation bones, retaining editable rig.
    bpy.ops.object.select_all(action='DESELECT'); a.select_set(True); bpy.context.view_layer.objects.active=a
    bpy.ops.nla.bake(frame_start=0,frame_end=frames,step=1,only_selected=False,visual_keying=True,clear_constraints=False,use_current_action=False,bake_types={'POSE'})
    a.animation_data.action.name=label+'_Baked'; a.animation_data.action.use_fake_user=True
    tracks={n.replace('mixamorig:',''):{'position':[],'rotation':[]} for n in names}; prev={}; samples=[]
    # Disable constraints to explicitly verify/sample the bake rather than live IK.
    for p in a.pose.bones:
        for c in p.constraints: c.mute=True
    for f in range(frames+1):
        scene.frame_set(f); bpy.context.view_layer.update(); posed={}
        for n in names: posed[n]=A@a.pose.bones[n].matrix@rest[n].inverted()@A.inverted()@W(ids[n])
        feet=[]
        for n in names:
            i=ids[n]; pn=nodes[parents[i]].get('name'); parent=posed.get(pn,W(parents[i])); L=parent.inverted()@posed[n]; pos,q,scale=L.decompose()
            assert all(math.isfinite(v) for v in (*pos,*q))
            if n in prev and q.dot(prev[n])<0:q.negate()
            prev[n]=q.copy(); track=tracks[n.replace('mixamorig:','')]; track['position'].append([round(v,7) for v in pos]); track['rotation'].append([round(v,8) for v in (q.x,q.y,q.z,q.w)])
        for side in ['Left','Right']:
            n='mixamorig:'+side+'Foot'; footpos=C.inverted()@posed[n].translation
            expected=foot_targets[side].location; feet.append((footpos-expected).length)
            if feet[-1]>.003: print('IK_ERROR',kind,f,side,list(footpos),list(expected),flush=True)
        samples.append(max(feet))
    metrics[kind]={'maxAnkleTargetErrorM':max(samples),'frames':frames+1}
    assert max(samples)<.003,(kind,max(samples))
    clips[kind]={'duration':duration,'loop':kind in ['idle','walk'],'tracks':tracks,'contacts':[[0,'left'],[.8,'right']] if kind=='walk' else []}
    for p in a.pose.bones:
        for c in p.constraints: c.mute=False
    a.animation_data_clear()
# Export track values in original node space; current GLB remains bit-identical.
data={'version':2,'fps':30,'source':'woman-fatigue-v2.blend','sourceSha256':hashlib.sha256(raw).hexdigest(),'walkSpeed':.68/(1.6*.5),'rest':{nodes[i]['name'].replace('mixamorig:',''):{'position':nodes[i].get('translation',[0,0,0]),'rotation':nodes[i].get('rotation',[0,0,0,1])} for i in joints},'clips':clips}
(ROOT/'src/life/animations/womanFatigue.generated.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
report={'source':str(SRC.relative_to(ROOT)),'sourceSha256':data['sourceSha256'],'blender':bpy.app.version_string,'jointCount':len(names),'restPositionErrorM':rest_error,'sourceActions':source_actions,'deformRestPreserved':all(max(abs(v) for row in (a.data.bones[n].matrix_local-rest[n]) for v in row)<1e-6 for n in names),'metrics':metrics,'poleCalibration':calibration,'runtimeDataSha256':hashlib.sha256((ROOT/'src/life/animations/womanFatigue.generated.json').read_bytes()).hexdigest(),'editableBlend':'output/fatigue-v2/woman-fatigue-v2.blend','buildScript':'tools/blender/build_woman_fatigue.py'}
(ROOT/'reports/WOMAN_FATIGUE_RIG.json').write_text(json.dumps(report,indent=2)+'\n')
# Save ready to edit stationary controls. Original imported actions remain available.
ctrl.animation_data_create(); ctrl.animation_data.action=saved_controls['idle'][0]
for s,o in foot_targets.items(): o.animation_data_create(); o.animation_data.action=saved_controls['idle'][1][s]
scene.frame_start=0; scene.frame_end=90; scene.frame_set(0); bpy.context.view_layer.update()
# Studio previews are separate objects and never part of exported data.
for ob in list(bpy.data.objects):
    if ob.type=='MESH' and ob!=mesh: bpy.data.objects.remove(ob,do_unlink=True)
for mat in mesh.data.materials:
    if mat.use_nodes:
        bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if bs: bs.inputs['Metallic'].default_value=0; bs.inputs['Roughness'].default_value=.82; bs.inputs['Emission Strength'].default_value=.06
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.015)); floor=bpy.context.object; floor.name='Preview floor'
mat=bpy.data.materials.new('Preview gray'); mat.diffuse_color=(.24,.26,.28,1); floor.data.materials.append(mat)
scene.world=bpy.data.worlds.new('Preview World'); scene.world.use_nodes=True; scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.35,.35,.35,1)
for loc,power,size in [((2,-3,4),450,4),((-2,1,3),300,3)]:
    bpy.ops.object.light_add(type='AREA',location=loc); l=bpy.context.object; l.data.energy=power;l.data.shape='DISK';l.data.size=size;l.rotation_euler=(Vector((0,0,.9))-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(); camera=bpy.context.object; scene.camera=camera; camera.data.type='ORTHO';camera.data.ortho_scale=2.05
scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
scene.render.resolution_x=600;scene.render.resolution_y=700;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
camera.location=(-1,4,1.9);camera.rotation_euler=(Vector((0,-.06,.82))-camera.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'woman-fatigue-v2.blend'))
for kind,frame,view in [('idle',0,'front'),('idle',0,'side'),('idle',0,'back'),('walk',0,'side'),('walk',12,'side'),('walk',24,'side')]:
    ctrl.animation_data.action=saved_controls[kind][0]
    for s,o in foot_targets.items():o.animation_data.action=saved_controls[kind][1][s]
    scene.frame_set(frame)
    camera.location={'front':(2,-4,1.9),'side':(4,0,1.3),'back':(-1,4,1.9)}[view];camera.rotation_euler=(Vector((0,-.06,.82))-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(OUT/f'{kind}-{frame}-{view}.png');bpy.ops.render.render(write_still=True)
print('FATIGUE_DONE',json.dumps(report))
