"""Re-render the existing city mesh with facade-facing daylight; no geometry replacement."""
import bpy
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/cityhall'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cityhall/seoul_plaza.blend'))
s=bpy.context.scene;c=s.camera
bpy.data.objects['Afternoon sun'].rotation_euler=Vector((.35,.65,-1)).to_track_quat('-Z','Y').to_euler()
s.view_settings.exposure=.25
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':area.spaces.active.region_3d.view_perspective='CAMERA'
bpy.ops.wm.save_mainfile()
for name,pos,target,lens in [('overview',(65,-151,105),(14,-27,10),32),('plaza',(54,-125,2),(18,15,16),23),('facade',(112,-42,9),(36,29,20),27)]:
    c.location=pos;c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=lens
    s.render.filepath=str(OUT/f'cityhall-{name}.jpg');bpy.ops.render.render(write_still=True)
