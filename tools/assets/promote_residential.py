"""Promote only a reviewed candidate. No bypass flag: missing acceptance keeps live models intact."""
import json,math
from pathlib import Path
R=Path(__file__).resolve().parents[2];O=R/'output/residential-v1';P=R/'public/assets/life/residential-v1'
qa=json.loads((O/'acceptance.json').read_text())
assert qa.get('visualReviewedIds')==['way/491095925','way/561457401','way/557469340','authored-residence-0'],'Four building reviews required'
assert qa.get('fullTestSuitePassed')and qa.get('buildPassed')and qa.get('roundTrips')==5,'Regression and round-trip checks incomplete'
bench=json.loads((O/'candidate-final.json').read_text());assert bench['status']=='complete'and bench['elapsedSeconds']>=1200 and not bench['errors'],'Endurance incomplete'
assert len(bench['runs'])==3
for run in bench['runs']:
 assert math.isfinite(run['meanFps'])and run['meanFps']>=30 and run['p95ms']<=50 and run['distance']>50,'Performance gate failed'
for r in json.loads((O/'validation.json').read_text()):assert r['errors']==0 and r['warnings']==0
changes=[]
for place in ['gangnam','apartment']:
 path=R/f'public/assets/life/{place}.json';live=json.loads(path.read_text());old=json.loads((O/(place+'-before.json')).read_text());candidate=json.loads((P/(place+'.json')).read_text())
 assert live['glb']==old['glb'],'Live base changed after candidate extraction; rebase candidate first'
 owned=[a for a in candidate['architectureAssets']if a.get('materialRoles')];ownedIds={a['id']for a in owned}
 live['architectureAssets']=[a for a in live.get('architectureAssets',[])if a['id']not in ownedIds]+owned
 for key in ['glb','residentialRevision','architectureManifest']:
  if key in candidate:live[key]=candidate[key]
 if 'cameraBuildingHeights'in candidate:live['cameraBuildingHeights']={**candidate['cameraBuildingHeights'],**live.get('cameraBuildingHeights',{})}
 changes.append((path,path.read_text(),json.dumps(live,ensure_ascii=False,indent=2)))
try:
 for path,old,new in changes:path.with_suffix('.json.next').write_text(new)
 for path,old,new in changes:path.with_suffix('.json.next').replace(path)
except Exception:
 for path,old,new in changes:path.write_text(old)
 raise
print('Residential candidate promoted after acceptance checks')
