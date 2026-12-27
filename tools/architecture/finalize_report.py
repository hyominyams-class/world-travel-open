"""Assemble completed evidence, leaving unavailable hardware/human gates explicit."""
from pathlib import Path
import json,hashlib
ROOT=Path('.');out=ROOT/'output/architecture-b4';read=lambda p:json.loads(Path(p).read_text())
perf=read(out/'benchmark-long.json');assets=read(out/'deployed.json');checks=read('output/playwright/architecture-gameplay/results.json');final=read('output/playwright/architecture-gameplay/final-checks.json')
assert perf['status']=='complete' and perf['durationMs']>=1200000 and not perf['errors']
assert len(perf['runs'])==3 and all(r['durationMs']>=180000 and r['distanceM']>800 and r['p95Ms']<=33.3 for r in perf['runs'])
assert sorted(r['roundtrip'] for r in checks if 'roundtrip' in r)==list(range(5))
assert all(r.get('status','pass')=='pass' for r in checks)
assert {r['scenario'] for r in checks if 'scenario' in r}=={'monsoon_day','autumn_cool','winter_cold'}
assert len(final['profiles'])==4 and final['engine']['engines']==1
assert read('output/playwright/architecture-gameplay/shower-onset.json')['state']['weather']['phase']=='shower'
assert read('output/playwright/architecture-gameplay/shower-ended.json')['state']['weather']['phase']=='after_shower'
assert all(r['validation']['numErrors']==0 for r in assets['records'])
city=read('public/assets/life/cityhall.json');paths=[city['glb']]+[a['url'] for a in city['architectureAssets']]
observed=[l['url'] for l in perf['loads'] if '/assets/life/architecture/' in l['url'] and l['url'].endswith('.glb')]
assert all(any(url.endswith(p) for p in paths) for url in observed)
assert {a['id'] for a in city['architectureAssets']}=={a['id'] for a in perf['trace'][0]['lods']}
load=read(out/'load-probe.json');assert not load['overflow']
assert all(any(r['url'].endswith(p) for r in load['resources']) for p in paths)
assert load['counts']=={k:perf['trace'][0][k] for k in ['meshes','materials','textures']}
shots=[]
for weather in ['clear','rain','night']:
 for camera in ['C1','C2','C3','C4','C5']:
  p=Path(f'output/playwright/architecture-b4/{weather}-{camera}.png');assert p.exists();meta=read(p.with_suffix('.json'));assert meta['renderSize']==[1600,900] and meta['quality']=='standard';shots.append(str(p))
for camera in ['C1','C2','C3','C4','C5']:
 p=Path(f'output/playwright/architecture-b4-high/clear-{camera}.png');assert p.exists();shots.append(str(p))
for area in ['residential','residential-entry','shops']:
 for weather in ['clear','rain','night']:
  p=Path(f'output/playwright/architecture-b4/{area}-{weather}.png');assert p.exists();shots.append(str(p))
resources=[read(f'output/playwright/architecture-gameplay/roundtrip-{i}.json')['resources'] for i in range(5)]
assert all(r['engines']==1 for r in resources)
assert all(len({r[k] for r in resources})==1 for k in ['meshes','materials','textures'])
windows=read(out/'myeongdong-three-shops.json')['upperWindows'];assert len(windows)==22 and all(w['top']<w['roof'] for w in windows)
report={'status':'requested_B4_B6_scope_implemented_and_desktop_verified','date':'2026-09-13','scope':{'modernBuildings':14,'newModernBuildings':13,'newModernWindows':10258,'civicCurvePanels':576,'residentialPrototype':1,'residentialWindows':18,'adjacentMyeongdongShops':3,'shopUpperWindows':22,'background':'existing silhouettes and floor divisions retained; surface properties normalized','trees':'deferred by user'},'performance':read(out/'performance-summary.json'),'loading':load,'timingCoverageNote':'The moving benchmark hit the browser default resource-timing buffer limit; its asset IDs and scene counts were checked, and a separate fresh-profile load probe recorded all final asset URLs with a 4000-entry buffer.','gameplay':checks,'finalChecks':final,'roundtripResources':resources,'visualShots':shots,'visualReview':'assistant inspected actual renderer captures; not human acceptance or a reference-image parity score','assets':assets['records'],'preservation':read(out/'preservation.json'),'limitations':['Actual tablet and browsers other than tested Chrome were not measured','Intermittent >100ms frame intervals: 13 / 22 / 7 per three-minute run; p95 target passed','Initial GLB transfer is 193.6 MB in the fresh local probe, above the original provisional 15–25 MB first-zone budget; transfer optimization remains','Texture resident memory not directly measured; JS/engine counts are recorded separately','Fine distant-frame aliasing remains in standard raster output','Endurance includes documented concurrent-renderer contention and recovery']}
Path('reports/ARCHITECTURE_B4_B6_RESULT.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
p=Path('reports/ARCHITECTURE_QUALITY_V1.json');d=read(p)
d['status']='B4_B6_requested_scope_desktop_verified';d['currentExecution']={'status':'complete_for_requested_scope','report':'reports/ARCHITECTURE_B4_B6_RESULT.json'}
for r in d['requirements']:
 if r['id'].startswith(('B4.','B5.','B6.')):r.update(status='desktop_verified_with_documented_limits',evidence=['reports/ARCHITECTURE_B4_B6_RESULT.json'])
d['gates']['initialTransferBudget']='above_provisional_budget_193_6_MB';
d['gates'].update(desktopPerformance='passed_p95_with_recorded_spikes',movement3x180s='passed',longRun20to30min='completed_with_documented_contention',fiveRoundTrips='passed_actual_UI_restarts',fullLocaleQuestRegression='passed_four_weather_profiles',tablet='unmeasured',humanVisualAcceptance='not_performed_assistant_visual_review_recorded')
d['scope'].update(representativeScene='applied_and_desktop_verified',seoulPlaza='14_modern_buildings_and_landmark_surface_work_verified',residential='one_prototype_verified',myeongdong='three_adjacent_shops_verified')
d['latestImplementation']['remaining']=['Actual tablet verification','Human visual acceptance/reference-image parity','Recorded intermittent frame spikes and distant-frame aliasing','Initial transfer reduction: current GLB transfer 193.6 MB exceeds provisional budget']
p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
files=[Path('tools/blender/build_district_details.py'),Path('src/life/LifeScene.tsx'),Path('src/life/ArchitectureKit.ts')]+list(Path('assets-src/blender/architecture-quality-v1').glob('*office.blend'))+[Path('assets-src/blender/architecture-quality-v1')/(n+'.blend') for n in ['civic-curve','residential-prototype','myeongdong-three-shops']]
(out/'source-hashes.json').write_text(json.dumps([{'path':str(p),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in files],indent=2)+'\n')
print({'status':report['status'],'shots':len(shots),'roundtrips':5,'weatherProfiles':4,'p95':[round(r['p95Ms'],1) for r in perf['runs']]})
