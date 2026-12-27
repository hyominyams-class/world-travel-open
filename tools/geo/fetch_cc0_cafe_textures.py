#!/usr/bin/env python3
"""Fetch a bounded set of 1K ambientCG CC0 PBR maps for cafe reference work."""
from __future__ import annotations
import hashlib,json,shutil,zipfile
from datetime import datetime,timezone
from pathlib import Path
from urllib.request import Request,urlopen

ROOT=Path(__file__).resolve().parents[2]; OUT=ROOT/'assets-src/textures/cc0/cafe-v2'; LEDGER=ROOT/'data/processed/cc0-cafe-texture-ledger.json'
HEADERS={'User-Agent':'CodexCafeMaterialResearch/1.0'}
ASSETS={'bright-oak':'Wood049','light-plaster':'Plaster004','light-microcement':'Concrete048'}
def request(url):return urlopen(Request(url,headers=HEADERS),timeout=60).read()
def main():
 OUT.mkdir(parents=True,exist_ok=True); items=[]
 for usage,aid in ASSETS.items():
  api=f'https://ambientcg.com/api/v2/full_json?id={aid}&include=downloadData'; asset=json.loads(request(api))['foundAssets'][0]
  download=next(x for x in asset['downloadFolders']['default']['downloadFiletypeCategories']['zip']['downloads'] if x['attribute']=='1K-JPG')
  body=request(download['downloadLink']); archive=OUT/f'{aid}_1K-JPG.zip';archive.write_bytes(body)
  target=OUT/usage;target.mkdir(exist_ok=True); kept=[]
  with zipfile.ZipFile(archive) as z:
   for member in z.namelist():
    base=Path(member).name
    if base and any(k in base for k in ('Color','Roughness','NormalGL')):
     destination=target/base
     with z.open(member) as source,destination.open('wb') as dest:shutil.copyfileobj(source,dest)
     kept.append({'kind':'baseColor' if 'Color' in base else 'roughness' if 'Roughness' in base else 'normalGL','path':str(destination.relative_to(ROOT)),'sha256':hashlib.sha256(destination.read_bytes()).hexdigest(),'bytes':destination.stat().st_size})
  archive.unlink()
  if {x['kind'] for x in kept}!={'baseColor','roughness','normalGL'}:raise RuntimeError(f'missing selected PBR maps for {aid}: {kept}')
  items.append({'usage':'reference only: '+usage,'assetId':aid,'assetPage':asset['shortLink'],'apiUrl':api,'sourceArchive':download['downloadLink'],'resolution':'1K JPG','declaredDimensionsCm':[asset.get('dimensionX'),asset.get('dimensionY')],'maps':kept,'license':'CC0 1.0 Universal','licenseUrl':'https://docs.ambientcg.com/license/','retrievedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z')})
 LEDGER.write_text(json.dumps({'schemaVersion':1,'purpose':'CC0 reference materials retained as BaseColor, Roughness and NormalGL only. They are source/reference assets, not automatically bound to runtime materials.','provider':'ambientCG','licenseStatement':'ambientCG documents its downloadable assets as CC0 1.0 Universal.','assets':items,'totalBytes':sum(m['bytes'] for x in items for m in x['maps'])},indent=2)+'\n')
 print('kept bytes',sum(m['bytes'] for x in items for m in x['maps']))
if __name__=='__main__':main()
