"""60-second input/camera smoke check on the ordinary third-person preview."""
import base64
import json
from capture import command, ROOT

command('goto','http://127.0.0.1:5173/studio?scene=life&place=cityhall&view=library&time=14&weather=clear')
result=command('run-code','''async(page)=>{
  await page.waitForFunction(()=>window.lifeDebug?.outdoorEnvironment && !lifeDebug.review && lifeDebug.scene.isReady(),{},{timeout:120000});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const start=Date.now(),samples=[],pictures=[];
  const scene=await page.evaluate(()=>{window.b1MotionScene=lifeDebug.scene;return true;});
  await page.locator('canvas[data-place="cityhall"]').focus();
  await page.keyboard.down('w');
  try {
    for(let i=0;i<60;i++){
      if(i===6)await page.keyboard.up('w');
      if(i>=6&&i<48)await page.evaluate(i=>lifeDebug.player.orbit(Math.cos((i-6)*Math.PI/21)*26,0),i);
      if(i===48)await page.keyboard.down('s');
      if(i===54)await page.keyboard.up('s');
      await page.waitForTimeout(1000);
      samples.push(await page.evaluate(()=>({position:lifeDebug.player.position.asArray(),camera:lifeDebug.camera.position.asArray(),
        sameScene:window.b1MotionScene===lifeDebug.scene,weights:lifeDebug.outdoorEnvironment.weights.asArray()})));
      if([5,26,59].includes(i))pictures.push(await page.evaluate(()=>lifeDebug.scene.getEngine().getRenderingCanvas().toDataURL('image/png')));
    }
  }finally{await page.keyboard.up('w');await page.keyboard.up('s');}
  return {elapsedMs:Date.now()-start,samples,pictures,errors,note:'Third-person preview input smoke check; not the 3-minute gameplay performance benchmark.'};
}''')
out=ROOT/'output/playwright/architecture-b1'
for index,picture in enumerate(result.pop('pictures')):
    (out/f'motion-{index+1}.png').write_bytes(base64.b64decode(picture.split(',')[1]))
(out/'motion.json').write_text(json.dumps(result,indent=2)+'\n')
assert not result['errors'],result['errors']
assert all(s['sameScene'] for s in result['samples'])
assert result['elapsedMs']>=60000
print('60-second third-person movement/camera smoke check: PASS')
