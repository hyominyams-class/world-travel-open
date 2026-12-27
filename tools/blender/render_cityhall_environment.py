"""Bake a small, local LDR reflection environment from the actual city scene."""
import bpy, math
from mathutils import Vector
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/cityhall/environment';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cityhall/seoul_plaza.blend'))
scene=bpy.context.scene;camera=scene.camera
bpy.ops.file.pack_all()
bpy.ops.wm.save_mainfile()
scene.render.resolution_x=256;scene.render.resolution_y=256;scene.render.resolution_percentage=100
scene.cycles.samples=12;scene.render.image_settings.quality=90
camera.data.type='PERSP';camera.data.lens=18;camera.data.sensor_width=36
camera.location=(15,-70,12)
# Order expected by Babylon CubeTexture: +X,+Y,+Z,-X,-Y,-Z in the web's RH Y-up world.
for name,d in [('px',(1,0,0)),('py',(0,0,1)),('pz',(0,-1,0)),('nx',(-1,0,0)),('ny',(0,0,-1)),('nz',(0,1,0))]:
    camera.rotation_euler=Vector(d).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(OUT/f'sky_{name}.jpg');bpy.ops.render.render(write_still=True)
