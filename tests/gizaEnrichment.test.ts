import {describe,it,expect}from'vitest';
import {missing} from './localSources';
import fs from'node:fs';
import {gizaPropLod,selectGizaProps}from'../src/travel/egypt/gizaPropPolicy';
import {findRoute}from'../src/life/navigation';
import {validPlayerPoint}from'../src/life/thirdPersonWorld';
const read=(p:string)=>JSON.parse(fs.readFileSync(p,'utf8'));
describe('Giza enrichment costs and protected route',()=>{
 it('shares three active three-level assets and leaves every authored mission and crowd route reachable',()=>{
  const meta=read('public/assets/egypt/giza.json');expect(meta.gizaPropAssets).toHaveLength(3);expect(new Set(meta.gizaProps.map((p:{id:string})=>p.id)).size).toBe(meta.gizaProps.length);expect(meta.gizaEnrichment.noNewMandatoryActivities).toBe(true);
  for(const asset of meta.gizaPropAssets)for(const url of asset.urls)expect(fs.existsSync('public'+url)).toBe(true);
  for(const p of meta.egyptResidents){if(p.behavior==='sit')continue;expect(validPlayerPoint(meta,p.at[0],p.at[1]),p.id).toBe(true);if(p.route)for(let i=1;i<p.route.length;i++){const a=p.route[i-1],b=p.route[i];expect(findRoute(meta,[a[0],0,a[1]],[b[0],0,b[1]]).length,p.id).toBeGreaterThan(1);}}
  const stops=[[0,0,115],[-18,0,91],[-13.2,0,82],[-9.7,0,82],[2,0,66],[22,0,71],[30,0,60],[38,0,44],[12,0,14],[26,0,-14],[112,0,118]];
  for(let i=1;i<stops.length;i++)expect(findRoute(meta,stops[i-1],stops[i]).length,String(stops[i])).toBeGreaterThan(1);
 });
 it('caps rock instances, culls remote small props and chooses cheaper geometry at distance',()=>{
  const all=Array.from({length:40},(_,i)=>({id:'r'+i,kind:'rubble'as const,distance:i+1,visible:false}));expect(selectGizaProps(all,'standard')).toHaveLength(12);expect(selectGizaProps(all,'high')).toHaveLength(16);expect(selectGizaProps([{id:'b',kind:'basket',distance:90,visible:true}],'standard')).toEqual([]);
  expect(gizaPropLod('basket',5)).toBe(0);expect(gizaPropLod('basket',25)).toBe(1);expect(gizaPropLod('basket',50)).toBe(2);expect(gizaPropLod('rubble',120)).toBe(2);
 });
 it.skipIf(missing('assets-src/meshy/giza-props-v1/rubble/task.json'))('uses the remaining 30 credits and retains the original task records',()=>{
  let credits=210;for(const slug of ['rubble','basket']){const task=read(`assets-src/meshy/giza-props-v1/${slug}/task.json`),r=read(`assets-src/meshy/giza-props-v1/${slug}/result.json`);expect(r.id).toBe(task.result);expect(r.status).toBe('SUCCEEDED');credits+=r.consumed_credits;}expect(credits).toBe(240);
 });
 it('keeps the authored prop and pyramid LODs within their geometry budgets',()=>{
  for(const asset of read('tests/fixtures/reports/GIZA_PROP_GEOMETRY.json')){expect(asset.triangles[0]).toBeGreaterThan(asset.triangles[1]);expect(asset.triangles[1]).toBeGreaterThan(asset.triangles[2]);expect(asset.triangles[0]).toBeLessThan(5000);}
  const lods=read('tests/fixtures/reports/KHUFU_LODS.json');expect(lods[0].triangles).toBeGreaterThan(22000);expect(lods[0].triangles).toBeLessThanOrEqual(25000);expect(lods[1].triangles).toBeGreaterThan(7500);expect(lods[1].triangles).toBeLessThanOrEqual(8500);
 });
});
