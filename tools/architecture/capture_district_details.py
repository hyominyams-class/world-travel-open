"""Additional architectural inspection views in the actual renderer; no saved poses."""
import json,base64,os
from pathlib import Path
from capture import command
out=Path('output/playwright/architecture-b4');out.mkdir(parents=True,exist_ok=True)
views=[('apartment','residential',[-10,4.25,9],[-10,4.25,-18]),('apartment','residential-entry',[-10,-3.9,-12],[-10,-4.15,-18]),('myeongdong','shops',[0,1.65,25],[5,3.5,14])]
for place,name,position,target in views:
 for weather,hour in [('clear',14),('rain',14),('night',19)]:
  command('goto',f'http://localhost:5173/studio?scene=life&place={place}&time={hour}&weather={"rain" if weather=="rain" else "clear"}')
  command('run-code','''async(page)=>{await page.waitForFunction(()=>window.lifeDebug?.scene.isReady(),{},{timeout:120000});return true;}''')
  command('eval',f'''(()=>{{const d=lifeDebug;d.scene.onBeforeRenderObservable.add(()=>{{d.camera.position.copyFromFloats(...{json.dumps(position)});d.camera.setTarget(d.camera.getTarget().clone().copyFromFloats(...{json.dumps(target)}));}});return true}})()''')
  command('run-code','async(page)=>{await page.waitForTimeout(800);return true;}')
  result=command('eval',"(()=>{const d=lifeDebug;return {png:d.scene.getEngine().getRenderingCanvas().toDataURL('image/png'),meta:{camera:d.camera.position.asArray(),target:d.camera.getTarget().asArray(),assets:d.architecture.stats,url:location.href}}})()")
  (out/f'{name}-{weather}.png').write_bytes(base64.b64decode(result['png'].split(',')[1]));(out/f'{name}-{weather}.json').write_text(json.dumps(result['meta'],indent=2)+'\n');print(name,weather,flush=True)
