"""Isolated browser QA: a saved mid-quest, movement, locale and narrow UI."""
import json,os
from pathlib import Path
from capture import command
os.environ['ARCHITECTURE_SESSION']='myeongdong-v3'
out=Path('output/playwright/myeongdong-v3');out.mkdir(parents=True,exist_ok=True)
command('goto','http://127.0.0.1:5173/studio?scene=life&place=myeongdong')
command('run-code',"""async page=>{
 await page.evaluate(async()=>{
  const m=await import('/src/life/state.ts');
  const s=m.newTrip('monsoon_day');s.stage='myeongdong_walk';s.guideSeen=true;s.pack.umbrella=true;
  s.poses.myeongdong={position:[0,.015,36],target:[0,1.65,0]};
  m.saveTrip(s,localStorage);localStorage.setItem('seoul.locale','ko');
 });
 return true;
}""")
command('goto','http://127.0.0.1:5173/play/monsoon_day')
command('run-code',"""async page=>{
 await page.waitForFunction(()=>window.lifeDebug?.scene.isReady(),{},{timeout:120000});
 await page.waitForTimeout(2000);
 await page.locator('canvas').click();
 await page.keyboard.down('w');await page.waitForTimeout(3500);await page.keyboard.up('w');
 return true;
}""")
command('snapshot')
result=command('run-code',"""async page=>{
 await page.evaluate(()=>{
  const d=lifeDebug;
  window.mdQA={scene:d.scene,canvas:d.scene.getEngine().getRenderingCanvas(),position:d.player.position.asArray(),stage:d.getState().stage,pack:JSON.stringify(d.getState().pack)};
 });
 const results=[];
 for(const [label,locale] of [['Español','es'],['English','en'],['한국어','ko']]){
  await page.getByRole('button',{name:label,exact:true}).click();
  await page.waitForTimeout(400);
  results.push(await page.evaluate(locale=>{
   const d=lifeDebug,b=window.mdQA;
   return {locale,language:document.documentElement.lang,saved:localStorage.getItem('seoul.locale'),sameScene:d.scene===b.scene,sameCanvas:d.scene.getEngine().getRenderingCanvas()===b.canvas,
    samePosition:JSON.stringify(d.player.position.asArray())===JSON.stringify(b.position),sameStage:d.getState().stage===b.stage,samePack:JSON.stringify(d.getState().pack)===b.pack};
  },locale));
 }
 await page.getByRole('button',{name:'Español',exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 await page.waitForTimeout(500);
 const narrow=await page.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,stage:lifeDebug.getState().stage,position:lifeDebug.player.position.asArray()}));
 await page.screenshot({path:'output/playwright/myeongdong-v3/game-es-narrow.png'});
 await page.reload();
 await page.waitForFunction(()=>window.lifeDebug?.scene.isReady(),{},{timeout:120000});
 const restored=await page.evaluate(()=>({lang:document.documentElement.lang,stage:lifeDebug.getState().stage,position:lifeDebug.player.position.asArray()}));
 await page.getByRole('button',{name:'한국어',exact:true}).click();
 await page.setViewportSize({width:1200,height:900});
 await page.waitForTimeout(500);
 await page.screenshot({path:'output/playwright/myeongdong-v3/game-ko.png'});
 return {results,narrow,restored};
}""")
(out/'locale-and-game.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
print(json.dumps(result,ensure_ascii=False),flush=True)
