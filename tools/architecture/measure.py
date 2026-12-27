"""30-second fixed-camera cost sample (not a walking benchmark).

Run after capture.py in the same isolated Playwright session.
"""
import json
import argparse
from capture import command, ROOT

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output',default='output/playwright/architecture-b0/static-sample.json')
parser.add_argument('--duration-ms',type=int,default=30000)
args=parser.parse_args()
code = '''async (page) => {
  await page.waitForFunction(()=>window.lifeDebug?.review && lifeDebug.scene.isReady(),{},{timeout:120000});
  return await page.evaluate(async () => {
    const {sampleArchitecture}=await import('/src/life/architectureMetrics.ts');
    const d=lifeDebug;
    return {shot:d.review?.camera,url:location.href,crowd:d.crowd?.stats,
      sample:await sampleArchitecture(d.scene,DURATION)};
  });
}'''.replace('DURATION',str(args.duration_ms))
try:
    result = command('run-code', code)
except RuntimeError as error:
    # First Vite import may optimize the instrumentation dependency and reload.
    if 'Execution context was destroyed' not in str(error):
        raise
    result = command('run-code', code)
out = ROOT/args.output
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(json.dumps(result, indent=2)+'\n')
print(json.dumps({k:v for k,v in result['sample'].items() if k not in ['samples','largestActiveMeshes']},indent=2))
