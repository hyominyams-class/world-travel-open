"""Actual HUD/keyboard regression in an isolated browser profile; checkpoint fixtures are labelled."""
import os,json,base64,time
from pathlib import Path
from capture import command
os.environ['ARCHITECTURE_SESSION']='architecture-qa';OUT=Path('output/playwright/architecture-gameplay');OUT.mkdir(parents=True,exist_ok=True)
records=[]
def wait_stage(stage):
 command('run-code',f'''async(page)=>{{await page.waitForFunction(()=>window.lifeDebug?.getState().stage==={json.dumps(stage)}&&lifeDebug.scene.isReady(),{{}},{{timeout:120000}});await page.waitForTimeout(500);return true;}}''')
def snapshot(name):
 command('snapshot');r=command('eval',"(()=>{const d=lifeDebug;return {png:d.scene.getEngine().getRenderingCanvas().toDataURL('image/png'),state:d.getState(),position:d.player.position.asArray(),camera:d.camera.position.asArray(),scene:d.scene.uid,resources:{meshes:d.scene.meshes.length,materials:d.scene.materials.length,textures:d.scene.textures.length,engines:d.scene.getEngine().constructor.Instances?.length??null,heapBytes:performance.memory?.usedJSHeapSize??null}}})()")
 (OUT/(name+'.png')).write_bytes(base64.b64decode(r.pop('png').split(',')[1]));(OUT/(name+'.json')).write_text(json.dumps(r,indent=2)+'\n');return r
def action():
 command('snapshot')
 command('run-code','''async(page)=>{if(await page.locator('.quest-hud-expand').isVisible())await page.locator('.quest-hud-expand').click();await page.locator('.quest-hud-action').click({timeout:20000});return true;}''')
def seed(scenario,stage='home_forecast',extra=None):
 command('goto','http://localhost:5173/scenarios')
 value={'stage':stage,'guideSeen':True,**(extra or {})}
 command('run-code',f'''async(page)=>{{await page.evaluate(async()=>{{const {{newTrip,saveTrip}}=await import('/src/life/state.ts');const s={{...newTrip({json.dumps(scenario)}),...{json.dumps(value)}}};saveTrip(s,localStorage);localStorage.setItem('seoul.locale','ko');}});return true;}}''')
 command('goto','http://localhost:5173/play/'+scenario);wait_stage(stage)
def walk_destination(name):
 command('run-code','''async(page)=>{return await page.evaluate(async()=>{const {getDestination}=await import('/src/life/navigation.ts');const {stagePlace}=await import('/src/life/state.ts');const {walkTo}=await import('/tools/architecture/walk_client.js');const d=lifeDebug,dest=getDestination(d.getState(),stagePlace[d.getState().stage]);if(!dest)throw Error('Missing destination');return walkTo(dest.position,{radius:.6,running:true});});}''')
 while True:
  time.sleep(3);r=command('eval','architectureWalk')
  if r['status']!='walking':break
 (OUT/(name+'-walk.json')).write_text(json.dumps(r,indent=2)+'\n')
 assert r['status'] in ['entered','arrived'] and not r['errors'],r
 print(name,r['status'],round(r['distanceM'],1),flush=True)
def locale_reload(name):
 before=command('eval',"(()=>{const d=lifeDebug;window.localeScene=d.scene;return {stage:d.getState().stage,pack:d.getState().pack,selectedBook:d.getState().selectedBook,borrowedBook:d.getState().borrowedBook,position:d.player.position.asArray()}})()")
 for locale,label in [('ko','한국어'),('en','English'),('es','Español')]:
  command('snapshot');command('run-code',f'''async(page)=>{{await page.getByRole('button',{{name:{json.dumps(label)},exact:true}}).last().click();return true;}}''')
  after=command('eval',"(()=>{const d=lifeDebug;return {sameScene:d.scene===window.localeScene,lang:document.documentElement.lang,stage:d.getState().stage,pack:d.getState().pack,selectedBook:d.getState().selectedBook,borrowedBook:d.getState().borrowedBook,position:d.player.position.asArray()}})()")
  assert after.pop('sameScene') and after.pop('lang')==locale;assert after==before,(before,after)
 command('resize','390','844');command('snapshot')
 overflow=command('eval','({width:innerWidth,scroll:document.documentElement.scrollWidth})');assert overflow['scroll']<=overflow['width']+1,overflow
 command('screenshot','--filename='+str(OUT/(name+'-spanish-mobile.png')))
 saved=snapshot(name+'-before-reload');command('reload');wait_stage(saved['state']['stage']);after=snapshot(name+'-after-reload')
 assert after['state']['stage']==saved['state']['stage'] and after['state']['selectedBook']==saved['state']['selectedBook'] and after['state']['pack']==saved['state']['pack'];assert after['state']['weather']['elapsedSeconds']>=saved['state']['weather']['elapsedSeconds'];assert after['state']['explanations']==saved['state']['explanations'];assert after['state']['photos']==saved['state']['photos'];assert max(abs(a-b) for a,b in zip(saved['position'],after['position']))<.1
 assert command('eval','document.documentElement.lang')=='es'
 command('resize','1280','900');command('snapshot');command('run-code',"async(page)=>{await page.getByRole('button',{name:'한국어',exact:true}).last().click();return true;}")
 records.append({'test':name,'localeSwitchAndReload':'pass','mobileOverflow':overflow});print('LOCALE',name,'pass',flush=True)

def quality_switch():
 before=command('eval',"(()=>{const d=lifeDebug;window.qualityScene=d.scene;return {position:d.player.position.asArray(),stage:d.getState().stage}})()")
 command('snapshot');command('run-code',"async(page)=>{await page.getByRole('button',{name:'게임 메뉴와 언어',exact:true}).click();return true;}")
 for quality in ['high','standard']:
  command('snapshot');command('run-code',f"async(page)=>{{await page.getByRole('combobox').selectOption('{quality}');await page.waitForFunction(()=>lifeDebug.graphicsQuality()==='{quality}');return true;}}")
  value=command('eval',"(()=>{const d=lifeDebug;return {sameScene:d.scene===qualityScene,position:d.player.position.asArray(),stage:d.getState().stage}})()")
  assert value.pop('sameScene') and value==before
 command('run-code',"async(page)=>{await page.locator('.game-pause-menu .game-button-primary').click();return true;}")
 records.append({'qualitySwitch':'pass','sceneAndPosition':'preserved'});print('QUALITY SWITCH pass',flush=True)

def library_roundtrip(index):
 print('START ROUNDTRIP',index,flush=True)
 if index==0:seed('summer_shower')
 else:
  command('snapshot');command('run-code',"async(page)=>{if(await page.locator('.quest-hud-expand').isVisible())await page.locator('.quest-hud-expand').click();await page.locator('.quest-hud-symbol').click();await page.getByRole('button',{name:'다시 외출하기',exact:true}).click();await page.locator('.life-introduction .life-primary').click();return true;}")
  wait_stage('home_forecast')
 action();wait_stage('home_pack');action();wait_stage('plaza_outbound')
 if index==0:quality_switch();locale_reload('outbound')
 walk_destination('library-'+str(index));wait_stage('library_lobby');action();wait_stage('library_select');action()
 command('snapshot');command('run-code',"async(page)=>{await page.locator('.life-books button').nth(3).click();await page.getByRole('button',{name:'이 책 고르기',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.hud-journal[open]'));return true;}")
 finish_library_roundtrip(index)

def finish_library_roundtrip(index):
 wait_stage('library_checkout');action();wait_stage('library_exit_rain')
 if index==0:snapshot('borrowed-book')
 command('run-code',"async(page)=>{await page.waitForFunction(()=>lifeDebug.getState().weather.phase==='shower',{},{timeout:30000});return true;}")
 if index==0:
  snapshot('shower-onset');locale_reload('during-shower')
  deadline=time.monotonic()+160
  while command('eval','lifeDebug.getState().weather.phase')!='after_shower':
   assert time.monotonic()<deadline,'Rain did not end';time.sleep(10)
  snapshot('shower-ended')
 action();wait_stage('return_point');walk_destination('home-'+str(index));action();wait_stage('home_end');r=snapshot('roundtrip-'+str(index));assert r['state']['borrowedBook']==3
 records.append({'roundtrip':index,'status':'pass','stage':r['state']['stage']});(OUT/'results.json').write_text(json.dumps(records,indent=2)+'\n');print('ROUNDTRIP',index,'pass',flush=True)

def weather_trip(scenario):
 seed(scenario);snapshot(scenario+'-departure');action();wait_stage('home_pack');action()
 if scenario=='monsoon_day':
  wait_stage('myeongdong_walk');locale_reload('monsoon-street');walk_destination('monsoon-cafe');action();wait_stage('cafe_entry')
  for stage in ['cafe_order','cafe_pickup','cafe_window','cafe_return','city_return']:
   action();wait_stage(stage)
  snapshot('monsoon-after-cafe');walk_destination('monsoon-home');action();wait_stage('home_end')
 else:
  wait_stage('namsan_walk');walk_destination(scenario+'-tower');action();wait_stage('observatory');snapshot(scenario+'-view')
  action();command('run-code',"async(page)=>{await page.waitForFunction(()=>lifeDebug.getState().photos.length>0,{},{timeout:30000});return true;}")
  if scenario=='winter_cold':
   locale_reload('winter-observatory')
   photo=command('run-code',"async(page)=>{return await page.evaluate(async()=>{const {loadPhoto}=await import('/src/life/photoStore.ts');const blob=await loadPhoto(lifeDebug.getState().photos[0].id);return {bytes:blob?.size,type:blob?.type};});}")
   assert photo['bytes']>1000;records.append({'persistedPhoto':photo})
  command('snapshot');command('run-code',"async(page)=>{await page.locator('.quest-hud-symbol').click();await page.getByRole('button',{name:'공원으로 내려가기',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.hud-journal[open]'));return true;}")
  wait_stage('namsan_walk')
  command('run-code',"async(page)=>{return await page.evaluate(async()=>{const {walkTo}=await import('/tools/architecture/walk_client.js');return walkTo([16,37.98,118],{radius:.6,running:true});});}")
  while True:
   time.sleep(3);r=command('eval','architectureWalk')
   if r['status']!='walking':break
  assert r['status']=='arrived' and not r['errors'];(OUT/(scenario+'-return-walk.json')).write_text(json.dumps(r,indent=2)+'\n')
  command('snapshot');command('run-code',"async(page)=>{if(await page.locator('.quest-hud-expand').isVisible())await page.locator('.quest-hud-expand').click();await page.locator('.quest-hud-symbol').click();await page.getByRole('button',{name:'집으로 돌아가기',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.hud-journal[open]'));return true;}")
  wait_stage('home_end')
 r=snapshot(scenario+'-home');assert r['state']['stage']=='home_end';assert r['state']['weather']['phase']=={'monsoon_day':'monsoon','autumn_cool':'cool','winter_cold':'cold'}[scenario];records.append({'scenario':scenario,'status':'pass','phase':r['state']['weather']['phase'],'photos':len(r['state']['photos'])});(OUT/'results.json').write_text(json.dumps(records,indent=2)+'\n');print('WEATHER',scenario,'pass',flush=True)

if __name__=='__main__':
 command('open','http://localhost:5173/scenarios');command('resize','1280','900')
 for i in range(5):library_roundtrip(i)
 for scenario in ['monsoon_day','autumn_cool','winter_cold']:weather_trip(scenario)
 (OUT/'results.json').write_text(json.dumps(records,indent=2)+'\n')
