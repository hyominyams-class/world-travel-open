"""First model load in a fresh test profile, with a resource timing buffer large enough for Vite."""
import os,json
from pathlib import Path
from capture import command
os.environ['ARCHITECTURE_SESSION']='crowd'
command('eval',"(()=>{const e=lifeDebug.scene.getEngine(),p=window.__architectureBenchmarkPause;if(!p||p.engine!==e)window.__architectureBenchmarkPause={engine:e,loops:[...e._activeRenderLoops]};e.stopRenderLoop();return true})()")
os.environ['ARCHITECTURE_SESSION']='architecture-load'
try:
 command('open','http://localhost:5173/scenarios')
 command('run-code',"""async(page)=>{await page.addInitScript(()=>{performance.setResourceTimingBufferSize(4000);window.resourceTimingOverflow=false;performance.addEventListener('resourcetimingbufferfull',()=>window.resourceTimingOverflow=true);});await page.evaluate(async()=>{const {newTrip,saveTrip}=await import('/src/life/state.ts');saveTrip({...newTrip('summer_shower'),stage:'plaza_outbound',guideSeen:true},localStorage);});return true;}""")
 command('goto','http://localhost:5173/play/summer_shower')
 command('run-code',"async(page)=>{await page.waitForFunction(()=>window.lifeDebug?.meta.architectureAssets?.length===16&&lifeDebug.scene.isReady(),{},{timeout:120000});return true;}")
 result=command('eval',"(()=>{const d=lifeDebug;return {readyObservedMs:performance.now(),overflow:resourceTimingOverflow,glb:d.meta.glb,assets:d.meta.architectureAssets,resources:performance.getEntriesByType('resource').map(e=>({url:e.name,transferBytes:e.transferSize,encodedBytes:e.encodedBodySize,durationMs:e.duration})),counts:{meshes:d.scene.meshes.length,materials:d.scene.materials.length,textures:d.scene.textures.length},note:'Fresh browser profile, first GLB load from local Vite server; not a production-network timing. readyObservedMs includes automation polling latency.'}})()")
 assert not result['overflow']
 paths=[result['glb']]+[a['url'] for a in result['assets']]
 assert all(any(r['url'].endswith(p) for r in result['resources']) for p in paths)
 result['glbTransferBytes']=sum(r['transferBytes'] for r in result['resources'] if r['url'].endswith('.glb'))
 Path('output/architecture-b4/load-probe.json').write_text(json.dumps(result,indent=2)+'\n');print({k:result[k] for k in ['readyObservedMs','glbTransferBytes','counts']})
finally:
 command('close');os.environ['ARCHITECTURE_SESSION']='crowd'
 command('eval',"(()=>{const p=window.__architectureBenchmarkPause;if(p&&window.lifeDebug&&p.engine===lifeDebug.scene.getEngine())for(const f of p.loops)if(!p.engine._activeRenderLoops.includes(f))p.engine.runRenderLoop(f);delete window.__architectureBenchmarkPause;return {activeLoops:lifeDebug.scene.getEngine()._activeRenderLoops.length}})()")
