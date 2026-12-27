import json
from pathlib import Path
R=Path(__file__).resolve().parents[2];out=R/'public/assets/life/residential-v1';manifest=json.loads((out/'manifest.json').read_text())
for place in ['gangnam','apartment']:
 m=json.loads((R/f'public/assets/life/{place}.json').read_text());entries=[b for b in manifest['buildings']if (b['id'].startswith('way/'))==(place=='gangnam')]
 prior=[a for a in m.get('architectureAssets',[])if a['id']not in {b['id']for b in entries}]
 m['architectureAssets']=prior+[{k:b[k]for k in ['id','url','bounds','lodDistances','materialRoles','nightEmissionScale']}for b in entries]
 m['glb']=f'/assets/life/residential-v1/{place}-context.glb';m['residentialRevision']=1;m['architectureManifest']='/assets/life/residential-v1/manifest.json'
 if place=='gangnam':
  d=json.loads((R/'data/processed/geo/gangnam/scene-input.json').read_text());heights={b['id']:b['height']for b in d['buildings']}
  for b in json.loads((R/'data/processed/geo/gangnam/signature-input-v8.json').read_text())['buildings']:
   for i,_ in enumerate(b['rings']):heights[b['id']+(f'/part-{i}'if len(b['rings'])>1 else'')]=b['height']
  m['cameraBuildingHeights']=heights
 (out/(place+'.json')).write_text(json.dumps(m,ensure_ascii=False,indent=2))
print('Staged candidate metadata; live versions unchanged')
