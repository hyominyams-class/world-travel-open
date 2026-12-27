"""Capture authored cameras as actual Babylon canvas pixels, with QA metadata."""
import argparse,base64,json,os
from pathlib import Path
from capture import command
os.environ['ARCHITECTURE_SESSION']='myeongdong-v3'
p=argparse.ArgumentParser()
p.add_argument('--phase',default='after')
p.add_argument('--weather',default='clear',choices=['clear','rain','night'])
p.add_argument('--shots',default='entrance,reverse,shops,cafe,upper')
args=p.parse_args()
out=Path('output/playwright/myeongdong-v3');out.mkdir(parents=True,exist_ok=True)
command('run-code','async page=>{await page.setViewportSize({width:1200,height:751});return true;}')
for shot in args.shots.split(','):
 url=f"http://127.0.0.1:5173/studio?scene=life&place=myeongdong&time={19 if args.weather=='night' else 14}&weather={'rain' if args.weather=='rain' else 'clear'}&streetShot={shot}"
 command('goto',url)
 command('run-code',"""async page=>{
   await page.waitForFunction(()=>window.lifeDebug?.scene.isReady(),{},{timeout:120000});
   await page.waitForTimeout(1500);
   return true;
 }""")
 data=command('eval',"""(()=>{
   const d=lifeDebug,s=d.scene,e=s.getEngine(),c=e.getRenderingCanvas();
   return {png:c.toDataURL('image/png'),meta:{url:location.href,glb:d.meta.glb,revision:d.meta.frontageRevision,
   camera:d.camera.position.asArray(),target:d.camera.getTarget().asArray(),fov:d.camera.fov,
   renderSize:[e.getRenderWidth(),e.getRenderHeight()],gpu:e.getGlInfo(),fps:e.getFps(),
   activeMeshes:s.getActiveMeshes().length,meshes:s.meshes.length,materials:s.materials.length,signs:d.meta.signs.length}};
 })()""")
 name=f'{args.phase}-{args.weather}-{shot}'
 (out/(name+'.png')).write_bytes(base64.b64decode(data['png'].split(',')[1]))
 (out/(name+'.json')).write_text(json.dumps(data['meta'],indent=2))
 print(name,data['meta'],flush=True)
