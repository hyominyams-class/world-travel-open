"""Build each independently owned building without rebuilding the base city."""
import json,subprocess,concurrent.futures
from pathlib import Path
buildings=json.loads(Path('output/architecture-b4/buildings.json').read_text())['buildings']
def run(b):
 with open('output/architecture-b4/'+b['id']+'.log','w') as log:
  result=subprocess.run(['/opt/homebrew/bin/blender','--background','--python-exit-code','1','--python','tools/blender/build_architecture_office.py','--','--id',b['id']],stdout=log,stderr=subprocess.STDOUT)
 if result.returncode:raise RuntimeError(b['id'])
 print(b['id'],'ready',flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:list(pool.map(run,buildings))
