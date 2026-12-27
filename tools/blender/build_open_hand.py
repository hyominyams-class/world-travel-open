"""Extract the CC0 MakeHuman right hand from the first-person rig as a small touch-pose asset.

Usage: blender -b -P tools/blender/build_open_hand.py

Keeps only `Anatomical hand R` and its armature, removes the forearm skin past the wrist,
drops animation clips, and exports the bind pose (flat, open fingers). Runtime code parents
the hand to the avatar wrist while the palm rests on a surface; the avatar's own hand is a
closed fist with no finger joints.
"""
import bpy, bmesh, json, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'public/assets/first-person/first-person.glb'
OUT = ROOT / 'public/assets/travel/hands/open-hand-r-v1.glb'
KEEP_BONES = ('wrist.R', 'finger', 'metacarpal')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SOURCE))

hand = bpy.data.objects['Anatomical hand R']
arm = hand.find_armature() or hand.parent
assert arm and arm.type == 'ARMATURE', 'Right-hand armature missing'

# Bind pose only: clips belong to the first-person view, not to this asset.
for obj in bpy.data.objects:
    if obj.animation_data:
        obj.animation_data_clear()
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
for bone in arm.pose.bones:
    bone.location = (0, 0, 0)
    bone.rotation_quaternion = (1, 0, 0, 0)
    bone.rotation_euler = (0, 0, 0)
    bone.scale = (1, 1, 1)

for obj in list(bpy.data.objects):
    if obj not in (hand, arm):
        bpy.data.objects.remove(obj, do_unlink=True)

# Remove forearm skin: keep a vertex when most of its weight is on wrist, metacarpal or finger bones.
groups = {g.index: g.name for g in hand.vertex_groups}
bm = bmesh.new(); bm.from_mesh(hand.data)
deform = bm.verts.layers.deform.active
drop = []
for v in bm.verts:
    total = hand_weight = 0.0
    for index, weight in v[deform].items():
        total += weight
        if any(key in groups.get(index, '') for key in KEEP_BONES):
            hand_weight += weight
    if total <= 0 or hand_weight / total < .5:
        drop.append(v)
removed = len(drop)
bmesh.ops.delete(bm, geom=drop, context='VERTS')
kept = len(bm.verts)
bm.to_mesh(hand.data); bm.free()
assert kept > 2000, (kept, removed)

# Arm bones remain only as the parent chain of the wrist; the mesh no longer uses them.
for name in [g.name for g in hand.vertex_groups if not any(k in g.name for k in KEEP_BONES)]:
    hand.vertex_groups.remove(hand.vertex_groups[name])

# Web-sized skin maps.
for image in bpy.data.images:
    if image.size[0] > 1024:
        image.scale(1024, 1024)

OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_animations=False, export_skins=True,
                          export_image_format='JPEG', export_jpeg_quality=86, export_apply=False)
digest = hashlib.sha256(OUT.read_bytes()).hexdigest()
print(json.dumps({'out': str(OUT.relative_to(ROOT)), 'vertices': kept, 'removedForearmVertices': removed,
                  'bytes': OUT.stat().st_size, 'sha256': digest}))
