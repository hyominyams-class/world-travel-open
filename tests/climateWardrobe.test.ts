import {describe,it,expect}from'vitest';
import fs from'node:fs';
import {crowdWardrobe,crowdModelUrl,backgroundLayout,selectBackgroundResidents,backgroundCaps}from'../src/life/climateWardrobe';
import {thirdPersonWorld,validPlayerPoint}from'../src/life/thirdPersonWorld';
import {findRoute}from'../src/life/navigation';
import type {Place}from'../src/life/state';
describe('Background climate wardrobes',()=>{
 it('selects clothing by place and Seoul season rather than saved Egypt progress',()=>{
  for(const season of ['summer','autumn','winter']as const){
   expect(crowdWardrobe('eg_giza',season)).toBe('egypt');expect(crowdWardrobe('sg_kampong',season)).toBe('tropical');expect(crowdWardrobe('cityhall',season)).toBe(`seoul-${season}`);
  }
  const manifest=JSON.parse(fs.readFileSync('public/assets/characters/climate-crowd-v1/manifest.json','utf8'));
  expect(manifest.models).toHaveLength(30);expect(manifest.newMeshyRequests).toBe(0);
  for(const model of manifest.models){expect(model.triangles).toBeGreaterThan(3500);expect(model.triangles).toBeLessThanOrEqual(7500);expect(model.textureSize).toBeLessThanOrEqual(1024);expect(fs.existsSync('public'+model.url)).toBe(true);}
  expect(crowdModelUrl('seoul-winter',2)).toContain('/seoul-winter/');expect(crowdModelUrl('tropical',5)).toContain('/tropical/');
 });
 for(const place of ['cityhall','myeongdong','namsan','sg_marina','sg_kampong','sg_rainforest']as Place[])it(`${place}: background routes respect existing walking areas`,()=>{
  const file=place.startsWith('sg_')?`public/assets/singapore/${place.slice(3)}.json`:`public/assets/life/${place}.json`;
  const meta=JSON.parse(fs.readFileSync(file,'utf8')),world=thirdPersonWorld(place,meta),people=backgroundLayout(place,world);
  expect(people).toHaveLength(backgroundCaps[place]!.total);
  for(const p of people){expect(validPlayerPoint(world,p.at[0],p.at[1]),p.id).toBe(true);if(p.route)for(let i=1;i<p.route.length;i++)expect(findRoute(world,[p.route[i-1][0],0,p.route[i-1][1]],[p.route[i][0],0,p.route[i][1]]).length,p.id).toBeGreaterThan(1);}
 });
 it('caps nearby clothed people and keeps a visible group through a small distance change',()=>{
  const specs=Array.from({length:14},(_,i)=>({id:`visitor-${i}`,distance:10+i,visible:i<6}));
  expect(selectBackgroundResidents(specs,'sg_kampong','standard')).toHaveLength(6);
  expect(selectBackgroundResidents(specs.map(p=>({...p,distance:p.distance+.2})),'sg_kampong','standard')).toEqual(selectBackgroundResidents(specs,'sg_kampong','standard'));
  expect(selectBackgroundResidents(specs.map(p=>({...p,distance:200})),'sg_kampong','high')).toEqual([]);
 });
});
