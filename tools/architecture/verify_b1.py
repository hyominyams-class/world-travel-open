"""Verify runtime weather/locale restoration on a ready C-profile cityhall preview."""
import json
from capture import command, ROOT

result=command('run-code', '''async (page) => {
  await page.waitForFunction(()=>window.lifeDebug?.outdoorEnvironment && lifeDebug.scene.isReady(), {}, {timeout:120000});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.getByRole('button',{name:'한국어',exact:true}).click();
  await page.evaluate(()=>{
    const d=lifeDebug;
    window.b1QA={scene:d.scene,canvas:d.scene.getEngine().getRenderingCanvas(),state:JSON.stringify(d.getState()),
      position:JSON.stringify(d.player.position.asArray()),textures:d.scene.textures.length,
      polynomial:JSON.stringify(d.outdoorEnvironment.polynomial)};
  });
  const read=()=>page.evaluate(()=>{
    const d=lifeDebug,q=window.b1QA;
    return {weights:d.outdoorEnvironment.weights.asArray(),tint:d.outdoorEnvironment.tint.asArray(),
      intensity:d.scene.environmentIntensity,textureCount:d.scene.textures.length,
      sameScene:q.scene===d.scene,sameCanvas:q.canvas===d.scene.getEngine().getRenderingCanvas(),
      sameState:q.state===JSON.stringify(d.getState()),samePosition:q.position===JSON.stringify(d.player.position.asArray()),
      locale:document.documentElement.lang,
      materials:d.scene.materials.filter(m=>['Facade glazing','Facade bronze','Facade limestone 0'].includes(m.name)).map(m=>({name:m.name,roughness:m.roughness,metallic:m.metallic,alpha:m.alpha})),
      missingWeatherPlugins:d.scene.materials.filter(m=>m.getClassName()==='PBRMaterial'&&!m.pluginManager?.getPlugin('Weather reflection')).map(m=>m.name)};
  });
  const steps=[{name:'clear',value:await read()}];
  for(const [button,weights] of [['비',[0,1,0]],['맑음',[1,0,0]],['밤',[0,0,1]],['낮',[1,0,0]]]){
    await page.getByRole('button',{name:button,exact:true}).click();
    await page.waitForFunction(w=>lifeDebug.outdoorEnvironment.weights.asArray().every((v,i)=>Math.abs(v-w[i])<1e-6),weights);
    steps.push({name:button,value:await read()});
  }
  await page.getByRole('button',{name:'겨울',exact:true}).click();
  await page.waitForFunction(()=>lifeDebug.outdoorEnvironment.tint.x>1.04);
  steps.push({name:'winter',value:await read()});
  await page.getByRole('button',{name:'여름',exact:true}).click();
  await page.waitForFunction(()=>lifeDebug.outdoorEnvironment.tint.x===1);
  await page.getByRole('button',{name:'노을',exact:true}).click();
  await page.waitForFunction(()=>lifeDebug.outdoorEnvironment.tint.x>1.05);
  steps.push({name:'dusk',value:await read()});
  await page.getByRole('button',{name:'낮',exact:true}).click();
  await page.waitForFunction(()=>lifeDebug.outdoorEnvironment.tint.x===1);
  for(const locale of ['English','Español','한국어']){
    await page.getByRole('button',{name:locale,exact:true}).click();steps.push({name:locale,value:await read()});
  }
  const restored=await page.evaluate(()=>({polynomial:window.b1QA.polynomial===JSON.stringify(lifeDebug.outdoorEnvironment.polynomial),
    textures:window.b1QA.textures===lifeDebug.scene.textures.length,
    clocks:lifeDebug.scenery.placements.filter(p=>p.asset==='wall-clock').length,
    oldClockVisible:lifeDebug.scene.meshes.some(m=>/20_Clock(Face|Hands|Marks)|^cityhall_quality_bronze$/.test(m.name)&&m.isEnabled())}));
  return {steps,restored,errors};
}''')
out=ROOT/'output/playwright/architecture-b1/transitions.json'
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
assert not result['errors'],result['errors']
assert result['restored']=={'polynomial':True,'textures':True,'clocks':0,'oldClockVisible':False},result['restored']
for step in result['steps']:
    v=step['value']
    assert all(v[k] for k in ['sameScene','sameCanvas','sameState','samePosition']),step
    assert not v['missingWeatherPlugins'],step
print('Weather, dusk, winter, ko/en/es, resource and state restoration: PASS')
