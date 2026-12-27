"""Import reviewed ko/en/es tables into typed runtime content; no runtime Markdown parsing."""
import json
import re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
copy=(ROOT/'docs/RWANDA_RUSSIA_CONTENT_SPEC.md').read_text()
plan=(ROOT/'docs/RWANDA_RUSSIA_IMPLEMENTATION_PLAN.md').read_text()
messages={};quizzes={};quiz=None;section=0
for line in copy.splitlines():
    heading=re.match(r'## (\d+)\.',line)
    if heading:section=int(heading[1]);quiz=None
    heading=re.match(r'### ((?:rw|ru)_\w+).*정답 [ABC]: (\w+)',line)
    if heading:
        quiz=heading[1];quizzes[quiz]={'options':[],'correct':heading[2]}
    if not line.startswith('|'):continue
    cells=[c.strip().strip('`') for c in line.strip('|').split('|')]
    if len(cells)==5 and cells[0].isdigit():
        messages['travel.step.'+cells[1]]=cells[2:];continue
    if len(cells)!=4:continue
    key,*translations=cells
    if key.startswith(('travel.','life.')):messages[key]=translations
    elif section==5 and key.startswith(('rw_','ru_')):
        prefix,name=key.split('_',1);messages[f'travel.{prefix}.guide.{name}.1']=translations
    elif quiz:
        if key=='question' or key.startswith('reply.'):
            messages[f'travel.quiz.{quiz}.{key}']=translations
        elif re.match(r'^[ABC] \w+$',key):
            option=key.split()[1];quizzes[quiz]['options'].append(option);messages[f'travel.quiz.{quiz}.{option}']=translations
assert len(quizzes)==10 and all(len(q['options'])==3 and q['correct'] in q['options'] for q in quizzes.values())
assert len([k for k in messages if k.startswith('travel.step.')])==60
for key, row in messages.items():
    assert len(row)==3 and all(row),key
    assert len({tuple(sorted(re.findall(r'\{\w+\}',s))) for s in row})==1,key
header='// Imported from docs/RWANDA_RUSSIA_CONTENT_SPEC.md; edit the source contract and re-run tools/content/import_new_map_content.py.\n'
out=ROOT/'src/travel/newMaps'
(out/'messages.ts').write_text(header+'export const newMapMessages = '+json.dumps(messages,ensure_ascii=False,indent=2)+' as const satisfies Record<string, readonly [string, string, string]>;\n')
(out/'quizzes.ts').write_text(header+'export const newMapQuizzes = '+json.dumps(quizzes,ensure_ascii=False,indent=2)+' as const;\n')
guides={
'rw_kigali_arrive':'rw_arrival','rw_city_view':'rw_highland','rw_musanze_arrive':'rw_musanze','rw_farm_view':'rw_farming','rw_meal_talk':'rw_meal','rw_kinigi_arrive':'rw_cool','rw_clouds':'rw_clouds','rw_shelter_view':'rw_rain','rw_volcano_view':'rw_landscape','rw_return':'rw_complete',
'ru_tiksi_arrive':'ru_arrival','ru_town_view':'ru_winter','ru_wind_warning':'ru_wind','ru_shelter_view':'ru_shelter','ru_to_station':'ru_meal','ru_station_arrive':'ru_station','ru_station_view':'ru_weather','ru_summer_arrive':'ru_summer','ru_tundra_view':'ru_tundra','ru_summary':'ru_complete'}
presentations={'rw_city_view','rw_farm_view','rw_shelter_view','rw_volcano_view','ru_town_view','ru_shelter_view','ru_station_view','ru_tundra_view'}
steps=[]
for line in plan.splitlines():
    m=re.match(r'\| \d+ \| ((?:rw|ru)_\w+) / (\w+) \| \[([^]]+)\] \| (\w+) / ([\d.]+) \|',line)
    if not m:continue
    id,place,at,kind,seconds=m.groups();step={'id':id,'place':place,'at':[float(n) for n in at.split(',')],'kind':kind,'seconds':float(seconds),'chapter':'winter' if id.startswith('ru_') and not (place=='ru_tiksi_tundra') else 'summer'}
    if id in guides:step['guide']=guides[id]
    if id in presentations:step['presentationPolicy']='actionThenGuide'
    steps.append(step)
assert len(steps)==60
for prefix,country in [('rw','rwanda'),('ru','russia')]:
    selected=[s for s in steps if s['id'].startswith(prefix+'_')];places=list(dict.fromkeys(s['place'] for s in selected))
    target=ROOT/'src/travel'/country/'story.ts'
    target.write_text('// Authored exploration anchors, not surveyed coordinates. See RWANDA_RUSSIA_IMPLEMENTATION_PLAN.md.\nimport type {TravelStep} from \'../story\';\nexport const '+country+'Places = '+json.dumps(places)+' as const;\nexport const '+country+'Steps:TravelStep[] = '+json.dumps(selected,ensure_ascii=False,indent=2)+';\n')
print(f'{len(messages)} message triples, {len(quizzes)} quizzes, {len(steps)} steps')
