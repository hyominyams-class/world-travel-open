"""Capture unmodified Babylon canvas pixels through an isolated Playwright CLI session.

Start Vite first. Uses existing preview weather controls, never a live saved game.
python3 tools/architecture/capture.py --weather clear
The PNG is the actual 1600x900 render buffer, not a cropped/resized screenshot.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
CLI = Path.home()/'.codex/skills/playwright/scripts/playwright_cli.sh'


def command(*args):
    result = subprocess.run([str(CLI), '-s='+os.environ.get('ARCHITECTURE_SESSION','architecture'), *args], cwd=ROOT,
                            capture_output=True, text=True, timeout=150)
    if result.returncode or '### Error' in result.stdout:
        raise RuntimeError(result.stdout + result.stderr)
    if args[0] not in ('eval','run-code'):
        return None
    marker = '### Result\n'
    if marker not in result.stdout:
        return None
    value=result.stdout.split(marker,1)[1].lstrip()
    return None if value.startswith('undefined') else json.JSONDecoder().raw_decode(value)[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--weather', choices=['clear', 'rain', 'night'], default='clear')
    parser.add_argument('--base-url', default='http://127.0.0.1:5173')
    parser.add_argument('--quality', choices=['standard','high'],default='standard')
    parser.add_argument('--lighting', choices=['A','B','C','D'],default='A')
    parser.add_argument('--output', default='output/playwright/architecture-b0')
    args = parser.parse_args()
    out = ROOT/args.output
    out.mkdir(parents=True, exist_ok=True)
    time = 19 if args.weather == 'night' else 14
    rain = 'rain' if args.weather == 'rain' else 'clear'
    url = f'{args.base_url}/studio?scene=life&place=cityhall&time={time}&weather={rain}&architecture=C1&lighting={args.lighting}&quality={args.quality}'
    command('goto', url)
    command('run-code', '''async (page) => {
      await page.waitForFunction(()=>window.lifeDebug?.review && window.lifeDebug.scene.isReady(),{},{timeout:120000});
      return await page.evaluate(()=>{
        const d=window.lifeDebug;
        d.architectureFrames=0;
        d.scene.onAfterRenderObservable.add(()=>d.architectureFrames++);
        return true;
      });
    }''')
    for shot in ['C1', 'C2', 'C3', 'C4', 'C5']:
        command('eval', f'lifeDebug.review.camera={json.dumps(shot)}')
        command('run-code', '''async (page) => {
          const start=await page.evaluate(()=>lifeDebug.architectureFrames);
          await page.waitForFunction(start=>lifeDebug.architectureFrames>=start+4,start,{timeout:120000});
          return true;
        }''')
        result = command('eval', '''(() => {
          const d=lifeDebug,s=d.scene,e=s.getEngine(),c=e.getRenderingCanvas();
          const active=s.getActiveMeshes().data.slice(0,s.getActiveMeshes().length);
          return {png:c.toDataURL('image/png'),metadata:{
            url:location.href,lighting:d.review.lighting,quality:d.graphicsQuality?.(),environmentWeights:d.outdoorEnvironment?.weights.asArray(),shot:d.review.camera,camera:d.camera.position.asArray(),
            target:d.camera.getTarget().asArray(),fov:d.camera.fov,
            renderSize:[e.getRenderWidth(),e.getRenderHeight()],
            cssSize:[c.clientWidth,c.clientHeight],devicePixelRatio,
            gpu:e.getGlInfo(),userAgent:navigator.userAgent,
            crowd:d.crowd.stats,frozenSimulationSeconds:d.review.fixedSeconds,
            activeMeshes:active.length,
            activeMeshTriangles:active.reduce((n,m)=>n+m.getTotalIndices()/3,0),
            textureCount:s.textures.length,
            materials:s.materials.length,
            sun:s.lights.filter(l=>l.name==='Sun through windows').map(l=>({intensity:l.intensity,direction:l.direction.asArray()})),
            environmentIntensity:s.environmentIntensity,
            exposure:s.imageProcessingConfiguration.exposure,
            performanceNote:'Fixed crowd pose; active mesh triangles exclude shadow/additional passes. Not a moving gameplay benchmark.'
          }};
        })()''')
        name = f'{args.weather}-{shot}'
        (out/f'{name}.png').write_bytes(base64.b64decode(result['png'].split(',', 1)[1]))
        (out/f'{name}.json').write_text(json.dumps(result['metadata'], indent=2)+'\n')
        print(name, result['metadata']['renderSize'], flush=True)


if __name__ == '__main__':
    main()
