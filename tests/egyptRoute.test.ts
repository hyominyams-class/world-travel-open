import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {thirdPersonWorld,validPlayerPoint,resolvePlayerSpawn} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {egyptStudies} from '../src/travel/egypt/observations';
import {egyptSteps} from '../src/travel/egypt/story';

const distance=(route:number[][])=>route.reduce((n,p,i)=>n+(i?Math.hypot(p[0]-route[i-1][0],p[2]-route[i-1][2]):0),0);

it('keeps the Giza arrival, touch tables, sun walk and shaded bench in one short loop',()=>{
 const meta=JSON.parse(readFileSync(new URL('../public/assets/egypt/giza.json',import.meta.url),'utf8'));
 const world=thirdPersonWorld('eg_giza',meta);
 const at=(id:string)=>{const p=egyptStudies.eg_sun_shade.find(v=>v.id===id)!.at;return [p[0],0,p[1]];};
 const arrival=egyptSteps.find(s=>s.id==='eg_giza_arrive')!.at;
 const stops=[[0,0,115],[arrival[0],0,arrival[1]],at('eg_sphinx'),at('eg_stone'),at('eg_sun'),at('eg_shade')];
 // The arrival walk is a real walk, not a few steps from the spawn.
 expect(distance(findRoute(world,stops[0],stops[1]))).toBeGreaterThan(25);
 let total=0;
 for(let i=1;i<stops.length;i++){
  expect(validPlayerPoint(world,stops[i][0],stops[i][2]),String(stops[i])).toBe(true);
  const route=findRoute(world,stops[i-1],stops[i]);expect(route.length).toBeGreaterThan(1);total+=distance(route);
 }
 // The previous layout sent the player about 290 m east to the Sphinx model and back.
 expect(total).toBeLessThan(120);
},30_000);

it('keeps the camel loop from the mount to the shelter short',()=>{
 const meta=JSON.parse(readFileSync(new URL('../public/assets/egypt/giza.json',import.meta.url),'utf8'));
 const world=thirdPersonWorld('eg_giza',meta);
 const ids=['eg_mount','eg_ride_view_a','eg_ride_view_b','eg_dust_approach'];
 const stops=ids.map(id=>{const s=egyptSteps.find(v=>v.id===id)!;return [s.at[0],0,s.at[1]];});
 let total=0;for(let i=1;i<stops.length;i++){const route=findRoute(world,stops[i-1],stops[i]);expect(route.length).toBeGreaterThan(1);total+=distance(route);}
 expect(total).toBeLessThan(260);
},30_000);

it('gives boarding 5.2 seconds and keeps dates beside the Siwa photo',()=>{
 expect(egyptSteps.find(s=>s.id==='eg_mount')!.seconds).toBe(5.2);
 const photo=egyptSteps.find(s=>s.id==='eg_oasis_photo')!.at,dates=egyptSteps.find(s=>s.id==='eg_dates')!.at;
 expect(Math.hypot(photo[0]-dates[0],photo[1]-dates[1])).toBeLessThanOrEqual(10);
 const meta=JSON.parse(readFileSync(new URL('../public/assets/egypt/siwa.json',import.meta.url),'utf8')),world=thirdPersonWorld('eg_siwa',meta);
 for(const z of[-45.82,-45.86])expect(validPlayerPoint(world,29.12,z)).toBe(true);
});
it('starts Cairo on a clear street within 65 metres of the order counter',()=>{
 const meta=JSON.parse(readFileSync(new URL('../public/assets/egypt/cairo.json',import.meta.url),'utf8')),world=thirdPersonWorld('eg_cairo',meta);
 expect(resolvePlayerSpawn(world,[0,0,72],meta.spawn)).toEqual([0,0,72]);
 expect(egyptStudies.eg_cairo_street[0].at).toEqual([-5,33]);
 const arrival=egyptSteps.find(s=>s.id==='eg_cairo_arrive')!.at,front=egyptStudies.eg_cairo_street[0].at,order=egyptSteps.find(s=>s.id==='eg_meal_order')!.at;
 const stops=[meta.spawn,...[arrival,front,order].map(p=>[p[0],0,p[1]])];
 expect(distance(stops)).toBeLessThanOrEqual(65);
});
