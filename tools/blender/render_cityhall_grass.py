"""Render updated lawn in the unchanged city views, plus one close grass view."""
import bpy,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/cityhall'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cityhall/seoul_plaza.blend'))
s=bpy.context.scene;c=s.camera;s.render.resolution_x=1680;s.render.resolution_y=1050;s.render.resolution_percentage=100;s.cycles.samples=32
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
views=[('overview',(65,-151,105),(14,-27,10),32),('plaza',(54,-125,2),(18,15,16),23),('facade',(112,-42,9),(36,29,20),27),('grass',(40,-100,1.87),(28,-90,.23),28)]
for name,pos,target,lens in views:
    if args and name not in args:continue
    c.location=pos;c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=lens
    s.render.filepath=str(OUT/f'cityhall-{name}.jpg');bpy.ops.render.render(write_still=True)
