import {describe,it,expect}from'vitest';
import fs from'node:fs';
import {egyptSteps,egyptPlaces,egyptFurniture}from'../src/travel/egypt/story';
import {egyptStudies}from'../src/travel/egypt/observations';
import {validWalkPoint}from'../src/world/cityhallGeometry';
import {sceneryLayout}from'../src/life/sceneryLayout';
import {thirdPersonWorld}from'../src/life/thirdPersonWorld';
import {findRoute,type NavWorld}from'../src/life/navigation';
import {polishColliders}from'../src/travel/worldPolishLayout';

/** Validate delivered geography against authored gameplay centres. In particular,
 * a target radius must not hide a centre embedded in a counter or facade. */
describe('Egypt delivered scenery and navigation',()=>{
 it('uses Egypt scenery and authored prop footprints instead of the Seoul observation-room fallback',()=>{for(const place of egyptPlaces){expect(sceneryLayout(place)).toEqual([]);const meta=JSON.parse(fs.readFileSync(`public/assets/egypt/${place.slice(3)}.json`,'utf8'));expect(thirdPersonWorld(place,meta).colliders).toEqual([...meta.colliders,...polishColliders(place)]);}});
 for(const place of egyptPlaces)it(`${place}: every mandatory centre is walkable and connected`,()=>{
  const meta=JSON.parse(fs.readFileSync(`public/assets/egypt/${place.replace('eg_','')}.json`,'utf8')) as NavWorld&{spawn:number[]};
  const points=egyptSteps.filter(s=>s.place===place).flatMap(s=>{
   const studies=egyptStudies[s.id as keyof typeof egyptStudies];return studies?studies.map(p=>({id:p.id,x:p.at[0],z:p.at[1]})):[{id:s.id,x:s.at[0],z:s.at[1]}];
  });
  // The shelter moved to the east edge (shelterRevision edge-v2); check its real interior.
  if(place==='eg_giza')points.push({id:'shelter-interior',x:egyptFurniture.shelter[0],z:egyptFurniture.shelter[1]});
  let from=meta.spawn;
  for(const p of points){
   expect(validWalkPoint(p,meta.walkBounds,meta.colliders,meta.collisionPolygons.map(v=>v.ring)),p.id).toBe(true);
   const target=[p.x,meta.floorY,p.z],route=findRoute(meta,from,target);
   expect(route.length,p.id).toBeGreaterThan(1);expect(Math.hypot(route.at(-1)![0]-p.x,route.at(-1)![2]-p.z),p.id).toBeLessThan(.4);from=target;
  }
 });
 it('keeps the farm photo palm and three LOD assets in the delivered kit',()=>{
  const meta=JSON.parse(fs.readFileSync('public/assets/egypt/siwa.json','utf8'));
  const palm=meta.egyptTrees.filter((t:{prefix:string})=>t.prefix==='EG Oasis Palm Photo');expect(palm).toHaveLength(1);expect(palm[0].position).toEqual([18,0,-74]);
  const manifest=JSON.parse(fs.readFileSync('public/assets/egypt/models/manifest.json','utf8'));
  for(const species of['date-palm','olive-tree']){
   const levels=['v1','lod1','lod2'].map(s=>manifest[`${species}-${s}`]);expect(levels[0].triangles).toBeGreaterThan(levels[1].triangles);expect(levels[1].triangles).toBeGreaterThan(levels[2].triangles);
   expect(levels[0].textures).toEqual(levels[1].textures);expect(levels[0].textures).toEqual(levels[2].textures);
  }
 });
});
