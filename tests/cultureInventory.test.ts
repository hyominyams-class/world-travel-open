import {it,expect} from 'vitest';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {countryOrder,countryDefinitions,placeAssetUrl} from '../src/travel/countries';
import {foods,placePhotos,guideMedia} from '../src/travel/fieldGuide';
import {fieldDiscoveries} from '../src/travel/fieldDiscoveries';
import {actionNarration,actionStories} from '../src/travel/actionNarrations';
import {hubSteps} from '../src/travel/story';
import {travelModel} from '../src/life/travelLite';
import {egyptStudies} from '../src/travel/egypt/observations';
import type {Place} from '../src/life/state';

function model(url:string){
 const file=readFileSync('public'+url);
 expect(file.toString('ascii',0,4),url).toBe('glTF');
 expect(file.readUInt32LE(8)).toBe(file.length);
 const gltf=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
 const nodes:string[]=gltf.nodes.map((n:{name?:string})=>n.name??'');
 return {url,bytes:file.length,sha256:createHash('sha256').update(file).digest('hex'),nodes:nodes.length,meshes:gltf.meshes.length,
  sample:[...new Set(nodes.map(n=>n.replace(/[-_ .]?\d+.*$/,'')).filter(Boolean))].slice(0,14)};
}
it('checks main geometry candidates and teaching media across 21 places',()=>{
 const records=[];
 const extras:Partial<Record<Place,string[]>>={
  apartment:['homeRest'],cafe:['water_pick','water_place','water_fill','water_drink','water_return'],
  gangnam:['hotDrinkPick','hotDrinkDrink','hotDrinkReturn'],eg_giza:['egyptWater'],
 };
 for(const country of countryOrder){
  const definition=countryDefinitions[country];
  const places:Place[]=country==='kr'?['library','apartment',...definition.places]:[...definition.places];
  for(const place of places){
   const file=placeAssetUrl(place),meta=JSON.parse(readFileSync('public'+file,'utf8'));
   const candidates=new Set<string>([meta.glb]);
   for(const variant of [meta.farArchitecture,meta.roomLod,meta.windowLod,meta.restExteriorLod,meta.khufuTextureLod,meta.exactTopology,meta.gravelWebp]){
    if(variant?.sourceUrl===meta.glb&&variant.url&&variant.strategy!=='image-alias')candidates.add(variant.url);
   }
   if(meta.cityGlb)candidates.add(meta.cityGlb);
   for(const url of [...candidates])candidates.add(travelModel(url));
   const steps=[...hubSteps,...definition.steps].filter(s=>s.place===place);
   const actions=[...steps,...steps.flatMap(s=>egyptStudies[s.id as keyof typeof egyptStudies]??[])];
   const baseGuides=steps.flatMap(s=>s.guide?[s.guide]:[]);
   const guides=baseGuides.filter(g=>g!=='sg_arrival');
   const auxiliary=extras[place]??[];
   records.push({place,country:place==='library'?null:country,file,models:[...candidates].map(model),
    hasTerrainMetadata:!!(meta.heightField||meta.terrain),stepIds:steps.map(s=>s.id),baseGuides,fieldGuideCandidates:guides,auxiliary,
    guideMedia:guides.map(g=>guideMedia(g,place)).flatMap(m=>m?.photo?[m.photo.id]:m?.food?[m.food]:[]),
    stories:[...new Set([...actions.map(a=>a.id),...auxiliary].map(id=>actionNarration(country,{id})?.id).filter(Boolean))],
    photos:placePhotos.filter(p=>p.place===place).map(p=>p.id),clues:fieldDiscoveries.filter(c=>c.place===place).map(c=>c.id)});
  }
 }
 expect(new Set(records.map(r=>r.place)).size).toBe(21);
 expect(new Set(records.flatMap(r=>r.stories))).toEqual(new Set(Object.values(actionStories).map(a=>a.id)));
 const media=[...Object.values(foods).map(f=>({country:f.country,id:f.id,url:f.image})),...placePhotos.map(({id,country,url,creator,sourcePage,license})=>({id,country,url,creator,sourcePage,license}))];
 for(const m of media)expect(statSync('public'+m.url).size,m.id).toBeGreaterThan(0);
 if(process.env.CULTURE_BASELINE)writeFileSync(process.env.CULTURE_BASELINE,JSON.stringify({records,media},null,2)+'\n');
},30000);

it('keeps the Tiksi field media consistent after skipping soup',()=>{
 expect(guideMedia('ru_meal','ru_tiksi_town','water')?.food).toBe('ru_warm_water');
 expect(guideMedia('ru_meal','ru_tiksi_town','meal')?.food).toBe('ru_fish_soup');
 for(const id of ['ru_meal_tidy','ru_meal_stand','ru_to_station']){
  expect(actionNarration('ru',{id},'water')?.food).toBe('ru_warm_water');
  expect(actionNarration('ru',{id})?.food).toBe('ru_fish_soup');
 }
});
