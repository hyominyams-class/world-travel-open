"""Isolated real-game movement benchmark, with bounded polling and restoration."""
import os,json,time,sys
from pathlib import Path
from capture import command
os.environ['ARCHITECTURE_SESSION']='architecture-full'
out=Path('output/architecture-b4');short='--smoke' in sys.argv
# Pause only the other automated renderer for this exact project during timed samples.
try:
 os.environ['ARCHITECTURE_SESSION']='crowd'
 paused=command('eval',"(()=>{if(!location.href.includes('5174/studio')||!window.lifeDebug)return false;const e=lifeDebug.scene.getEngine();window.__architectureBenchmarkPause={engine:e,loops:[...e._activeRenderLoops]};e.stopRenderLoop();return true})()")
except Exception:paused=False
os.environ['ARCHITECTURE_SESSION']='architecture-full'
try:
 command('goto','http://localhost:5173/scenarios')
 command('run-code',"""async(page)=>{await page.evaluate(async()=>{const {newTrip,saveTrip}=await import('/src/life/state.ts');const state={...newTrip('summer_shower'),stage:'plaza_outbound',guideSeen:true,minute:840};saveTrip(state,localStorage);localStorage.setItem('seoul.graphics.quality','standard');});return true;}""")
 command('goto','http://localhost:5173/play/summer_shower')
 command('resize','1600','900')
 command('run-code',"""async(page)=>{await page.waitForFunction(()=>window.lifeDebug?.meta.architectureAssets?.length===16&&lifeDebug.scene.isReady(),{},{timeout:120000});return true;}""")
 code="""async(page)=>{return await page.evaluate(async()=>{const {startBenchmark}=await import('/tools/architecture/benchmark_client.js');return await startBenchmark(OPTIONS);});}""".replace('OPTIONS',json.dumps({'runs':1,'durationMs':30000,'warmupMs':1000,'longRunMs':40000} if short else {'runs':3,'durationMs':180000,'warmupMs':60000,'longRunMs':1200000}))
 command('run-code',code)
 while True:
  time.sleep(10 if short else 30)
  result=command('eval',"(()=>{const b=architectureBenchmark;return {status:b.status,phase:b.phase,seconds:(performance.now()-b.startMs)/1000,distanceM:b.distanceM,routeLoops:b.routeLoops,runs:b.runs.map(r=>({run:r.run,p95:r.p95Ms,distance:r.distanceM})),errors:b.errors}})()")
  print(json.dumps(result),flush=True)
  if result['status']!='running':break
  if result['seconds']>1400:raise RuntimeError('Benchmark exceeded timeout')
  if result['phase']=='endurance' and paused:
   os.environ['ARCHITECTURE_SESSION']='crowd'
   command('eval',"(()=>{const p=window.__architectureBenchmarkPause;if(p&&window.lifeDebug&&p.engine===lifeDebug.scene.getEngine())for(const f of p.loops)if(!p.engine._activeRenderLoops.includes(f))p.engine.runRenderLoop(f);delete window.__architectureBenchmarkPause;return true})()")
   paused=False;os.environ['ARCHITECTURE_SESSION']='architecture-full'
 full=command('eval',"JSON.parse(JSON.stringify(architectureBenchmark,(key,value)=>key==='task'?undefined:value))")
 (out/('benchmark-smoke.json' if short else 'benchmark-long.json')).write_text(json.dumps(full,indent=2)+'\n')
finally:
 if paused:
  os.environ['ARCHITECTURE_SESSION']='crowd'
  command('eval',"(()=>{const p=window.__architectureBenchmarkPause;if(p&&window.lifeDebug&&p.engine===lifeDebug.scene.getEngine())for(const f of p.loops)if(!p.engine._activeRenderLoops.includes(f))p.engine.runRenderLoop(f);delete window.__architectureBenchmarkPause;return true})()")
 os.environ['ARCHITECTURE_SESSION']='architecture-full'
