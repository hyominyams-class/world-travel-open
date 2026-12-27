import {describe,it,expect} from 'vitest';
import {radarPoint,radarPath,gizaRadarLandmarks} from '../src/travel/egypt/radarGeometry';
import fs from 'node:fs';
import {backgroundActivity} from '../src/life/backgroundActivity';
import {findRoute} from '../src/life/navigation';
import {validPlayerPoint} from '../src/life/thirdPersonWorld';
import giza from '../public/assets/egypt/giza.json';

describe('Giza navigation and sightseeing',()=>{
 it('keeps north up, ignores rider height and clamps distant goals in the correct direction',()=>{
  expect(radarPoint([10,20,-90],[10,1.6,10],100)).toMatchObject({x:90,y:10});
  expect(radarPoint([110,0,10],[10,0,10],100)).toMatchObject({x:170,y:90});
  const edge=radarPoint([1010,0,-990],[10,1.6,10],100,true);
  expect(Math.hypot(edge.x-90,edge.y-90)).toBeCloseTo(73);expect(edge.x).toBeGreaterThan(90);expect(edge.y).toBeLessThan(90);
  expect(radarPath([],[],140)).toBe('');
 });
 it('stops touring walkers for looking and photos, staggers groups, and leaves other cities alone',()=>{
  const activities=new Set(Array.from({length:30},(_,time)=>backgroundActivity('walk',time,0,true)));
  expect(activities).toEqual(new Set(['walk','look','photo']));
  expect(new Set(Array.from({length:12},(_,seed)=>backgroundActivity('walk',0,seed,true))).size).toBeGreaterThan(1);
  for(const behavior of ['sit','work','serve','walk','photo']as const)expect(backgroundActivity(behavior,20,0,false)).toBe(behavior);
  expect(backgroundActivity('sit',20,0,true)).toBe('sit');
 });
 it('keeps all touring anchors walkable and their routes connected',()=>{
  for(const person of giza.egyptResidents){
   if(person.behavior==='sit')continue;
   expect(validPlayerPoint(giza,person.at[0],person.at[1]),person.id).toBe(true);
   if(person.behavior==='walk')for(let i=0;i<person.route!.length-1;i++){
    const a=person.route![i],b=person.route![i+1];expect(findRoute(giza,[a[0],0,a[1]],[b[0],0,b[1]]).length,person.id).toBeGreaterThan(1);
   }
  }
  expect(giza.egyptResidents.filter(p=>p.behavior==='walk').length).toBeGreaterThan(20);
 });
 it('uses the same recorded pyramid footprint centres as the scenery',()=>{
  const geo=JSON.parse(fs.readFileSync('data/processed/geo/egypt/giza.json','utf8'));
  for(const [i,id]of ['osm-way-4420397','osm-way-4420396','osm-way-4420398'].entries()){
   const ring=geo.features.find((f:{id:string})=>f.id===id).outer[0],xs=ring.map((p:number[])=>p[0]),zs=ring.map((p:number[])=>p[1]);
   expect(gizaRadarLandmarks[i].at[0]).toBeCloseTo((Math.min(...xs)+Math.max(...xs))/2,3);
   expect(gizaRadarLandmarks[i].at[2]).toBeCloseTo((Math.min(...zs)+Math.max(...zs))/2,3);
  }
 });
});
