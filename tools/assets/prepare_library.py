"""Package exact, unmodified reference/generated files for the local production library."""
import json, shutil, hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/library';OUT.mkdir(parents=True,exist_ok=True)
ledger=json.loads((ROOT/'data/sources/namsan-reference-ledger.json').read_text())
seoul_ledger=ROOT/'data/sources/seoul-reference-ledger.json'
if seoul_ledger.exists():
    extra=json.loads(seoul_ledger.read_text())
    ledger['assets']=extra['assets']+ledger['assets']
for item in ledger['assets']:
    src=ROOT/item['localPath'];dest=OUT/'references'/src.name;dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(src,dest);item['displayUrl']='/library/references/'+src.name
    assert hashlib.sha256(dest.read_bytes()).hexdigest()==item['sha256']
(OUT/'references.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2))
generated=[]
for f in [ROOT/'data/sources/generated-assets.json',ROOT/'data/sources/concept-keyart.json',ROOT/'data/sources/concept-weather-directions.json',ROOT/'data/sources/concept-cityhall.json']:
    record=json.loads(f.read_text());generated.extend(record['assets'] if 'assets' in record else [record])
for item in generated:
    src=ROOT/item['path'];dest=OUT/'generated'/src.name;dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(src,dest);item['displayUrl']='/library/generated/'+src.name;item['sha256']=hashlib.sha256(src.read_bytes()).hexdigest()
(OUT/'generated.json').write_text(json.dumps(generated,ensure_ascii=False,indent=2))
geo=json.loads((ROOT/'data/processed/geo/seoul-buildings.json').read_text())
display={'zones':[{'id':z['id'],'originEN':z['projection']['originENM'],'quality':z['quality'],'buildings':[{'id':b['id'],'ringsLocalXY':b['ringsLocalXY'],'heightM':b['heightM'],'heightSource':b['heightSource']} for b in z['buildings']], 'roads':z.get('roads',[])} for z in geo['zones']]}
(OUT/'seoul-map.json').write_text(json.dumps(display,ensure_ascii=False,separators=(',',':')))
print(json.dumps({'references':len(ledger['assets']),'generated':len(generated),'geoBuildings':sum(len(z['buildings']) for z in geo['zones']),'libraryBytes':sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())}))
