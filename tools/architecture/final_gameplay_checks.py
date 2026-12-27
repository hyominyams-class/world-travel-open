import os,json
from pathlib import Path
from capture import command
os.environ['ARCHITECTURE_SESSION']='architecture-qa';out=Path('output/playwright/architecture-gameplay')
command('snapshot')
orbit=command('run-code','''async(page)=>{
 const before=await page.evaluate(()=>({position:lifeDebug.player.position.asArray(),camera:lifeDebug.camera.position.asArray()}));
 const box=await page.locator('canvas').first().boundingBox();
 await page.mouse.move(box.x+box.width*.72,box.y+box.height*.65);await page.mouse.down();await page.mouse.move(box.x+box.width*.59,box.y+box.height*.55,{steps:12});await page.mouse.up();await page.waitForTimeout(400);
 const after=await page.evaluate(()=>({position:lifeDebug.player.position.asArray(),camera:lifeDebug.camera.position.asArray()}));return {before,after};
}''')
assert max(abs(a-b) for a,b in zip(orbit['before']['position'],orbit['after']['position']))<.001
assert sum((a-b)**2 for a,b in zip(orbit['before']['camera'],orbit['after']['camera']))>.01
memory=command('run-code','''async(page)=>{const cdp=await page.context().newCDPSession(page);const before=await cdp.send('Runtime.getHeapUsage');await cdp.send('HeapProfiler.collectGarbage');const after=await cdp.send('Runtime.getHeapUsage');await cdp.detach();return {before,after,note:'Post-test retained JS memory diagnostic with explicit GC; not part of timed performance samples.'};}''')
profiles=['summer_shower','monsoon_day','autumn_cool','winter_cold']
saved=command('eval',"Object.fromEntries("+json.dumps(profiles)+".map(k=>[k,JSON.parse(localStorage.getItem('seoul.life.v2.'+k))]))")
checks=[]
for profile in profiles:
 command('goto','http://localhost:5173/play/'+profile)
 command('run-code',f'''async(page)=>{{await page.waitForFunction(()=>window.lifeDebug?.getState().scenario==={json.dumps(profile)}&&lifeDebug.scene.isReady(),{{}},{{timeout:120000}});return true;}}''')
 actual=command('eval','lifeDebug.getState()')
 for key in ['stage','pack','selectedBook','borrowedBook','photos']:
  assert actual[key]==saved[profile][key],(profile,key)
 assert actual['stage']=='home_end'
 checks.append({'profile':profile,'stage':actual['stage'],'savedProgress':'preserved','photos':len(actual['photos'])})
errors=command('run-code',"async(page)=>{return await page.evaluate(()=>({sceneReady:lifeDebug.scene.isReady(),engines:lifeDebug.scene.getEngine().constructor.Instances?.length??null}));}")
assert errors['sceneReady'] and errors['engines']==1
(out/'final-checks.json').write_text(json.dumps({'orbit':orbit,'retainedMemory':memory,'profiles':checks,'engine':errors},indent=2)+'\n')
print({'orbit':'pass','profiles':checks,'retainedMemory':memory,'engine':errors},flush=True)
