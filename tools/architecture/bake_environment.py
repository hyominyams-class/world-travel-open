"""Bake the three authored, GGX-prefiltered environment files with the installed Babylon.

Requires a ready Vite life preview in the ARCHITECTURE_SESSION Playwright session.
"""
import base64
import hashlib
import json
from capture import command, ROOT

records=[]
for kind in ['clear','overcast','night']:
    code='''async (page) => {
      await page.waitForFunction(()=>window.lifeDebug && lifeDebug.scene.isReady(), {}, {timeout:120000});
      return await page.evaluate(async kind=>{
        const {bakeOutdoorEnvironment}=await import('/src/life/bakeOutdoorEnvironment.ts');
        return await bakeOutdoorEnvironment(lifeDebug.scene.getEngine(),kind);
      },KIND);
    }'''.replace('KIND',json.dumps(kind))
    try:
        result=command('run-code',code)
    except RuntimeError as error:
        if 'Execution context was destroyed' not in str(error):
            raise
        result=command('run-code',code)
    data=base64.b64decode(result.pop('base64'))
    path=ROOT/f'public/assets/environment/architecture/{kind}.env'
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(data)
    result.update(path=str(path.relative_to(ROOT)),sha256=hashlib.sha256(data).hexdigest())
    records.append(result)
    print(kind,len(data),flush=True)
(ROOT/'public/assets/environment/architecture/manifest.json').write_text(json.dumps({
    'generator':'src/life/bakeOutdoorEnvironment.ts','attribution':'Project-authored procedural atmosphere; no external media',
    'maps':records},indent=2)+'\n')
