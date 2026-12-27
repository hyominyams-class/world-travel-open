"""Re-export authored animation changes without rebaking the anatomical skin atlas."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/first-person';OUT=ROOT/'public/assets/first-person'
bpy.ops.wm.open_mainfile(filepath=str(SRC/'first-person-rig.blend'));S=bpy.context.scene
names=['HandRig_R','HandRig_L','WaterBottle','WaterCap','HeldBook','HeldCamera','HeldUmbrella','UmbrellaRunner','UmbrellaCanopy']
OBJECTS={name:bpy.data.objects[name] for name in names};RIGS={side:OBJECTS['HandRig_'+side] for side in ['R','L']}
for o in OBJECTS.values():
 o.animation_data_clear()
 if '_clips' in o:del o['_clips']
for action in list(bpy.data.actions):bpy.data.actions.remove(action)
for rig in RIGS.values():
 for bone in rig.pose.bones:bone.matrix_basis=Matrix.Identity(4)
exec(compile((ROOT/'tools/blender/first_person_armature.py').read_text(),'connected first person arms','exec'))
connect_arm_chains(RIGS)
exec(compile((ROOT/'tools/blender/first_person_clothing.py').read_text(),'first person clothing','exec'))
exec(compile((ROOT/'tools/blender/first_person_umbrella_style.py').read_text(),'umbrella target styling','exec'))
exec(compile((ROOT/'tools/blender/first_person_umbrella_surface.py').read_text(),'umbrella cloth surface','exec'))
source=(ROOT/'tools/blender/build_first_person.py').read_text()
section=source[source.index('# Rigged pose presets.'):source.index('# Apply surface modifiers')]
exec(compile(section,'first-person authored poses','exec'))
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'first-person-rig.blend'))
for o in OBJECTS.values():
 for track in o.animation_data.nla_tracks:track.mute=False
temporary=OUT/'first-person-next.glb'
bpy.ops.export_scene.gltf(filepath=str(temporary),export_format='GLB',export_yup=True,export_apply=False,export_animations=True,export_animation_mode='NLA_TRACKS',export_skins=True,export_all_influences=False,export_force_sampling=True,export_optimize_animation_keep_anim_object=True,export_anim_slide_to_zero=True,export_lights=False,export_cameras=False)
temporary.replace(OUT/'first-person.glb');print('FIRST_PERSON_POSES_READY', (OUT/'first-person.glb').stat().st_size,flush=True)

metadata=json.loads((OUT/'first-person.json').read_text());metadata['clips']=CLIPS;metadata['boneCount']=sum(len(r.data.bones) for r in RIGS.values())
(OUT/'first-person.json').write_text(json.dumps(metadata,indent=2)+'\n')
