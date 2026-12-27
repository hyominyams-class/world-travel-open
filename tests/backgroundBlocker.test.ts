import {it,expect} from 'vitest';
import {nearestBackgroundBlocker} from '../src/life/backgroundActivity';
it('preserves player-first and input-order ties without changing peer order',()=>{
 const at={x:0,y:0,z:0},player={x:1,y:0,z:0},a={x:-1,y:0,z:0},b={x:0,y:0,z:1},peers=[a,b];
 expect(nearestBackgroundBlocker(at,player,peers)).toBe(player);
 expect(nearestBackgroundBlocker(at,undefined,peers)).toBe(a);expect(peers).toEqual([a,b]);
 expect(nearestBackgroundBlocker(at,undefined,[])).toBeUndefined();
});
it('keeps the existing 3D distance policy on slopes and matches a stable-sort oracle',()=>{
 const at={x:0,y:0,z:0},high={x:0,y:5,z:0},near={x:2,y:0,z:0};expect(nearestBackgroundBlocker(at,high,[near])).toBe(near);
 let seed=17;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)*200-100;
 for(let n=0;n<500;n++){
  const p={x:random(),y:random(),z:random()},player=n%2?{x:random(),y:random(),z:random()}:undefined,peers=Array.from({length:n%60},()=>({x:random(),y:random(),z:random()}));
  const distance=(a:typeof p)=>(a.x-p.x)**2+(a.y-p.y)**2+(a.z-p.z)**2;
  const expected=[...(player?[player,...peers]:peers)].sort((a,b)=>distance(a)-distance(b))[0];
  expect(nearestBackgroundBlocker(p,player,peers)).toBe(expected);
 }
});
