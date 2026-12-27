import {describe,it,expect}from'vitest';
import {missing} from './localSources';
import fs from'node:fs';
import {createHash} from 'node:crypto';
import {egyptPlaces,egyptSteps}from'../src/travel/egypt/story';
import {egyptResidentCaps,selectEgyptResidents,egyptSceneryProfiles}from'../src/travel/egypt/sceneryProfile';
import {findRoute}from'../src/life/navigation';
const read=(path:string)=>JSON.parse(fs.readFileSync(path,'utf8'));
describe('Egypt scenery v3 delivery',()=>{
 it('keeps background people separate from the unchanged mandatory journey and caps display costs',()=>{
  expect(egyptSteps).toHaveLength(24);
  for(const place of egyptPlaces){
   const meta=read(`public/assets/egypt/${place.slice(3)}.json`),caps=egyptResidentCaps[place]!;
   expect(meta.sceneryVersion).toBe(place==='eg_giza'?4:3);expect(meta.egyptResidents).toHaveLength(caps.total);
   expect(new Set(meta.egyptResidents.map((p:{id:string})=>p.id)).size).toBe(caps.total);
   for(const quality of ['standard','high']as const){
    const all=meta.egyptResidents.map((p:{id:string},i:number)=>({id:p.id,distance:i+1,visible:false}));
    expect(selectEgyptResidents(all,place,quality)).toHaveLength(caps[quality]);
    expect(selectEgyptResidents(all.map((p:{id:string;distance:number})=>({...p,distance:150})),place,quality)).toEqual([]);
   }
   expect(fs.existsSync('public'+egyptSceneryProfiles[place]!.environment)).toBe(true);
   for(const p of meta.egyptResidents.filter((p:{behavior:string})=>p.behavior==='walk')){
    for(let i=0;i<p.route.length-1;i++){const a=p.route[i],b=p.route[i+1];expect(findRoute(meta,[a[0],0,a[1]],[b[0],0,b[1]]).length,p.id).toBeGreaterThan(1);}
   }
  }
 });
 it('delivers six original lightweight visitor models',()=>{
  const manifest=read('public/assets/egypt/visitors/manifest.json');expect(manifest.models).toHaveLength(6);expect(manifest.newMeshyRequests).toBe(0);
  for(const model of manifest.models){expect(model.triangles).toBeLessThanOrEqual(7500);expect(model.triangles).toBeGreaterThan(3500);expect(model.textureSize).toBeLessThanOrEqual(1024);expect(fs.existsSync('public'+model.url)).toBe(true);}
 });
 it.skipIf(missing('assets-src/references/egypt/scenery-v3/targets/giza-arrival-v3.png'))('keeps the original camera-bound ImageGen outputs',()=>{
  const targets=read('data/sources/egypt-scenery-imagegen-v3.json'),cameras=read('data/sources/egypt-scenery-cameras-v3.json');
  expect(targets.items).toHaveLength(9);expect(targets.generator).toBe('built-in imagegen');
  expect(new Set(targets.items.map((r:{id:string})=>r.id))).toEqual(new Set(cameras.cameras.map((r:{id:string})=>r.id)));
  for(const target of targets.items)expect(createHash('sha256').update(fs.readFileSync(target.file)).digest('hex'),target.file).toBe(target.sha256);
 });
 it.skipIf(missing('output/playwright/egypt-upgrade-v3/baseline/giza-arrival.png'))('keeps the screenshots used as original ImageGen inputs',()=>{
  const targets=read('data/sources/egypt-scenery-imagegen-v3.json');
  for(const target of targets.items)expect(fs.existsSync(target.inputScreenshot),target.inputScreenshot).toBe(true);
 });
 it.skipIf(missing('assets-src/references/egypt/scenery-v3/photos/siwa-06.jpg'))('keeps the attributed Egyptian photographs and their source files',()=>{
  const photos=read('data/sources/egypt-scenery-photos-v3.json');
  for(const zone of ['giza','siwa','cairo'])expect(photos.photos.filter((p:{zone:string})=>p.zone===zone)).toHaveLength(6);
  for(const p of photos.photos){
   expect(p.aiGenerated).toBe(false);expect(p.creator).toBeTruthy();expect(p.license).toMatch(/^CC BY/);expect(p.date).toBeTruthy();
   expect(createHash('sha256').update(fs.readFileSync(p.sourcePath)).digest('hex'),p.sourcePath).toBe(p.sha256);
  }
 });
 it('uses recorded Sphinx and temple footprints and protects the farm photo subject',()=>{
  const giza=read('public/assets/egypt/giza.json'),geo=read('data/processed/geo/egypt/giza.json');
  for(const landmark of giza.landmarks){const source=geo.features.find((f:{id:string})=>f.id===landmark.osmId);expect(source.outer[0]).toEqual(landmark.footprint);}
  expect(giza.landmarks.map((l:{name:string})=>l.name)).toContain('The Great Sphinx');
  const siwa=read('public/assets/egypt/siwa.json');expect(siwa.egyptTrees.find((t:{prefix:string})=>t.prefix==='EG Oasis Palm Photo').position).toEqual([18,0,-74]);
  expect(siwa.egyptTrees.filter((t:{detail?:string})=>t.detail==='background').length).toBeGreaterThan(80);
 });
});
