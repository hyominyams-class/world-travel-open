import {describe,it,expect}from'vitest';
import {missing} from './localSources';
import fs from'node:fs';
const read=(file:string)=>JSON.parse(fs.readFileSync(file,'utf8'));
describe('Meshy Khufu candidate and placement',()=>{
 it.skipIf(missing('assets-src/meshy/giza-khufu-v1/result.json'))('spends the approved 30 credits within the shared Egypt cap and retains a single resolved task',()=>{
  const task=read('assets-src/meshy/giza-khufu-v1/task.json'),result=read('assets-src/meshy/giza-khufu-v1/result.json'),request=read('assets-src/meshy/giza-khufu-v1/request.json');
  expect(result.id).toBe(task.result);expect(result.status).toBe('SUCCEEDED');expect(result.consumed_credits).toBe(30);expect(request.geometry_resolution).toBe('standard');expect(request.texture_resolution).toBe('4k');
  const initial=fs.readdirSync('assets-src/meshy/egypt-v1',{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(`assets-src/meshy/egypt-v1/${e.name}/task.json`)).map(e=>read(`assets-src/meshy/egypt-v1/${e.name}/result.json`).consumed_credits);
  expect(initial.reduce((a,b)=>a+b,0)+result.consumed_credits).toBeLessThanOrEqual(240);
 });
 it('matches the existing geographic centre/footprint without changing the main avatar or country journey',()=>{
  const geo=read('data/processed/geo/egypt/giza.json'),r=read('tests/fixtures/reports/KHUFU_MESHY_NORMALIZATION.json'),f=geo.features.find((f:{id:string})=>f.id===r.osmId);const ring=f.outer[0],xs=ring.map((p:number[])=>p[0]),zs=ring.map((p:number[])=>p[1]);
  expect(r.centre[0]).toBeCloseTo((Math.min(...xs)+Math.max(...xs))/2,3);expect(r.centre[2]).toBeCloseTo((Math.min(...zs)+Math.max(...zs))/2,3);
  expect(r.maximumBlender[0]-r.minimumBlender[0]).toBeCloseTo(Math.max(...xs)-Math.min(...xs),2);expect(r.maximumBlender[1]-r.minimumBlender[1]).toBeCloseTo(Math.max(...zs)-Math.min(...zs),2);expect(r.minimumBlender[2]).toBe(0);expect(r.maximumBlender[2]).toBeCloseTo(138.8,2);expect(r.triangles).toBeLessThan(70000);expect(r.mainCharacterOrRoutesChanged).toBe(false);
 });
});
