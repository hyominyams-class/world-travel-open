"""Render selected existing .blend assets without changing mesh/catalog data."""
import bpy,json,sys,importlib.util
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('kit',Path(__file__).with_name('build_scenery_kit.py'));kit=importlib.util.module_from_spec(spec);spec.loader.exec_module(kit)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
cpu='--cpu' in args;eevee='--eevee' in args;args=[arg for arg in args if arg not in ['--cpu','--eevee']]
catalog=json.loads((ROOT/'public/assets/scenery-kit-v1/catalog.json').read_text())
for asset in catalog['assets']:
    if args and asset['id'] not in args:continue
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/asset['blend']))
    if eevee:
        try:bpy.context.scene.render.engine='BLENDER_EEVEE_NEXT'
        except TypeError:bpy.context.scene.render.engine='BLENDER_EEVEE'
        if hasattr(bpy.context.scene.eevee,'taa_render_samples'):bpy.context.scene.eevee.taa_render_samples=64
    elif cpu:
        bpy.context.scene.cycles.device='CPU';bpy.context.scene.render.threads_mode='FIXED';bpy.context.scene.render.threads=4
    else:kit.configure_cycles(bpy.context.scene)
    bpy.context.scene.render.filepath=str(ROOT/('public'+asset['preview']))
    print('RENDER_START',asset['id'],bpy.context.scene.cycles.device,flush=True)
    bpy.ops.render.render(write_still=True)
    print('RENDER_READY',asset['id'],flush=True)
