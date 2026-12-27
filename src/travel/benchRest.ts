import {sceneryLayout} from '../life/sceneryLayout';
import type {Place} from '../life/state';
/** Positions come from the visible scenery, so no invisible resting zones exist. */
export const plazaBenches=sceneryLayout('cityhall').filter(p=>p.asset==='park-bench'||p.asset==='backless-bench').map((p,index)=>({
 id:`cityhall-bench-${index}`,x:p.x,z:p.z,faceX:p.x<0?1:-1,seatHeight:.46,
}));
export function nearbyBench(place:Place,position:readonly number[]){
 if(place!=='cityhall')return undefined;
 return plazaBenches.find(b=>(position[0]-b.x)*b.faceX>.35&&Math.hypot(position[0]-(b.x+b.faceX*.8),position[2]-b.z)<1.35);
}
