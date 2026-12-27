"""Inspect the supplied female avatar's rest coordinates before fitting garments."""
import bpy, json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/assets/characters/player-cardigan-hair-v2.glb'))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
rig.animation_data_clear()
for p in rig.pose.bones:
 p.location=(0,0,0);p.rotation_mode='QUATERNION';p.rotation_quaternion=(1,0,0,0);p.scale=(1,1,1)
bpy.context.view_layer.update()
mesh=max((o for o in bpy.context.scene.objects if o.type=='MESH'),key=lambda o:len(o.data.vertices))
groups={}
for v in mesh.data.vertices:
 g=max(v.groups,key=lambda g:g.weight,default=None)
 name=mesh.vertex_groups[g.group].name if g else 'none'
 groups.setdefault(name,[]).append(mesh.matrix_world@v.co)
report={'mesh':mesh.name,'matrix':[list(r) for r in mesh.matrix_world],'bones':{b.name:{'head':list(rig.matrix_world@b.head_local),'tail':list(rig.matrix_world@b.tail_local)} for b in rig.data.bones},'groups':{n:{'count':len(vs),'min':[min(v[i] for v in vs) for i in range(3)],'max':[max(v[i] for v in vs) for i in range(3)]} for n,vs in groups.items()}}
out=ROOT/'output/egypt/clothing';out.mkdir(parents=True,exist_ok=True)
(out/'original-inspection.json').write_text(json.dumps(report,indent=2)+'\n')
print('OUTFIT_INSPECTION',json.dumps(report))
