import sys,os,json,base64
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent));from capture import command
from pathlib import Path
os.environ['ARCHITECTURE_SESSION']='architecture-full'
out=Path('output/playwright/interior-surfaces');out.mkdir(parents=True,exist_ok=True)
for place in ['apartment','convenience','library','cafe']:
 command('goto',f'http://localhost:5173/studio?scene=life&place={place}&time=14&weather=clear')
 command('run-code','''async(page)=>{await page.waitForFunction(()=>window.lifeDebug?.scene.isReady(),{},{timeout:120000});await page.waitForTimeout(1200);return true;}''')
 result=command('eval',"(()=>{const d=lifeDebug;d.scene.render();return {png:d.scene.getEngine().getRenderingCanvas().toDataURL('image/png'),materials:d.scene.materials.filter(m=>m.name.startsWith('Architecture')).map(m=>({name:m.name,texturesReady:m.getActiveTextures().every(t=>t.isReady())}))};})()")
 (out/(place+'.png')).write_bytes(base64.b64decode(result['png'].split(',')[1]));(out/(place+'.json')).write_text(json.dumps({'place':place,'materials':result['materials']},indent=2)+'\n');print(place,result['materials'],flush=True)
