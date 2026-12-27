"""Texture/geometry delivery optimization; retain names, material boundaries and baked UVs."""
from pathlib import Path
import concurrent.futures,json,shutil,subprocess
ROOT=Path(__file__).resolve().parents[2]
BACKUP=ROOT/'assets-src/runtime-originals/interior-upgrade-v1';BACKUP.mkdir(parents=True,exist_ok=True)
files=list((ROOT/'public/assets/korea-props-v1').glob('*.glb'))+list((ROOT/'public/assets/life/interior-upgrade-v1').glob('*.glb'))
def process(path):
 backup=BACKUP/path.name
 if not backup.exists():shutil.copy2(path,backup)
 out=path.with_suffix('.optimized.glb')
 cmd=['npx','--yes','--package=@gltf-transform/cli@4.5.0','gltf-transform','optimize',str(backup),str(out),'--compress','meshopt','--flatten','false','--join','false','--instance','false','--palette','false','--prune','false','--simplify','false','--texture-compress','webp','--texture-size','1024']
 result=subprocess.run(cmd,capture_output=True,text=True)
 if result.returncode:raise RuntimeError(path.name+': '+result.stderr[-1500:])
 before=backup.stat().st_size;after=out.stat().st_size;out.replace(path)
 row={'file':str(path.relative_to(ROOT)),'beforeBytes':before,'afterBytes':after};print(json.dumps(row),flush=True);return row
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
 rows=list(pool.map(process,files))
(BACKUP/'optimization-report.json').write_text(json.dumps(rows,indent=2))
