"""Reduce only clothing derivatives, retaining original avatar files and semantic rigs."""
from pathlib import Path
import json,hashlib,shutil,subprocess,struct
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/travel/clothing';SRC=ROOT/'assets-src/travel/clothing';TEMP=ROOT/'output/travel-ten-minute'
rows=json.loads((OUT/'manifest.json').read_text())
for row in rows:
 path=ROOT/row['runtime'];raw=SRC/path.name
 if not raw.exists():shutil.copy2(path,raw)
 reduced=TEMP/('reduced-'+path.name)
 if path.stat().st_size>=raw.stat().st_size:
  data=raw.read_bytes();g=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
  triangles=sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives'])
  target=20000 if row['kind']=='coat' else 6000
  if triangles<=target:
   shutil.copy2(raw,reduced);report='Already below target: '+str(triangles)
  else:
   result=subprocess.run(['node','tools/assets/simplify_traffic.mjs',str(raw),str(reduced),str(target),'.006'],cwd=ROOT,capture_output=True,text=True,check=True);report=result.stdout.strip()
  print(report,flush=True)
  subprocess.run(['npx','--yes','--package=@gltf-transform/cli@4.5.0','gltf-transform','optimize',str(reduced),str(path),'--compress','meshopt','--flatten','false','--join','false','--instance','false','--palette','false','--simplify','false'],cwd=ROOT,check=True)
 else:report='Previously packaged output retained'
 row.update(raw=str(raw.relative_to(ROOT)),bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),optimization='Clothing only: meshoptimizer error-limited reduction (.006), target 20k coat / 6k gloves, then Meshopt packaging; avatar geometry untouched',reduction=report)
 data=path.read_bytes();g=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]]);row['triangles']=sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives'])
 print('PACKAGED_CLOTHING',path.name,row['bytes'],flush=True)
(OUT/'manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2));(SRC/'manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
