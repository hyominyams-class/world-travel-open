import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import {ResidentWalkQuery} from '../src/life/ResidentWalkQuery';
import {validPlayerPoint} from '../src/life/thirdPersonWorld';
import type {NavWorld} from '../src/life/navigation';

const world=():NavWorld=>({floorY:0,walkBounds:{minX:-100,maxX:100,minZ:-100,maxZ:100},colliders:[{x:20,z:-20,width:3,depth:4}],collisionPolygons:[{id:'corner',ring:[[-21,-21],[-19,-21],[-19,-19],[-20,-20],[-21,-19]]}],navObstacles:[{ring:[[39,1],[41,1],[41,4],[39,4]]},{x:0,z:30,width:2,depth:2}]});
describe('resident spatial collision queries',()=>{
 it('matches the exact predicate at cell edges, vertices, clearance and degenerate rings',()=>{
  const w=world();w.collisionPolygons.push({id:'empty',ring:[]},{id:'point',ring:[[0,0]]},{id:'line',ring:[[2,2],[2,2],[4,4]]});
  const q=new ResidentWalkQuery(w);
  for(const x of [-100,-99.62,-21.38,-21,-20,-19,-18.62,-.38,0,.38,2,4,18.12,20,21.88,38.62,40,41.38,99.62,100])for(const z of [-100,-21.38,-20,-19,0,2,4,30,99.62,100])expect(q.valid(x,z),`${x},${z}`).toBe(validPlayerPoint(w,x,z));
 });
 it('detects in-place edits, equal-length replacements, added solids and live bounds',()=>{
  const w=world(),q=new ResidentWalkQuery(w);
  const compare=()=>{q.beginUpdate();for(let x=-40;x<=45;x+=.7)for(let z=-30;z<=35;z+=1.3)expect(q.valid(x,z)).toBe(validPlayerPoint(w,x,z));};
  compare();w.colliders[0].x=-30;w.collisionPolygons[0].ring[1][0]=-10;compare();
  const old=w.colliders[0];w.colliders[0]={...old};compare();old.x=40;compare();
  const oldRing=w.collisionPolygons[0].ring;w.collisionPolygons[0].ring=oldRing.map(p=>[...p]);compare();oldRing[0][0]=80;compare();
  w.navObstacles![0]={x:10,z:10,width:20,depth:1};compare();w.colliders.push({x:5,z:5,width:3,depth:1});compare();
  w.walkBounds.minX=-12;compare();w.colliders=[];w.collisionPolygons=[];w.navObstacles=[];compare();
 });
 it('retains exact fallback for very large, non-finite or unusual authored geometry',()=>{
  const w=world();w.colliders.push({x:0,z:0,width:1e10,depth:.01},{x:1e30,z:1e30,width:1,depth:1},{x:0,z:0,width:-1,depth:2});w.collisionPolygons.push({id:'invalid',ring:[[NaN,0],[0,3],[3,0]]});
  const q=new ResidentWalkQuery(w);for(const[x,z]of [[0,0],[10,10],[NaN,3],[Infinity,0],[1e30,1e30]])expect(q.valid(x,z)).toBe(validPlayerPoint(w,x,z));
 });
 it('matches 10,000 deterministic samples from all five countries actual metadata',()=>{
  let seed=17;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const file of ['life/gangnam','singapore/kampong','egypt/giza','rwanda/kigali','russia/tiksi_town']){
   const meta=JSON.parse(fs.readFileSync(`public/assets/${file}.json`,'utf8'));
   const w:NavWorld={...world(),...meta,colliders:meta.colliders??[],collisionPolygons:meta.collisionPolygons??[],walkBounds:meta.walkBounds??world().walkBounds};
   const q=new ResidentWalkQuery(w),b=w.walkBounds;q.beginUpdate();
   for(let i=0;i<2000;i++){const x=b.minX+(b.maxX-b.minX)*random(),z=b.minZ+(b.maxZ-b.minZ)*random();expect(q.valid(x,z),`${file}: ${x},${z}`).toBe(validPlayerPoint(w,x,z));}
  }
 });
});
