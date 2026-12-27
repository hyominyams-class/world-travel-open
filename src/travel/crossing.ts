/** Authored crossing across the two mapped Gangnam-daero carriageways. */
export const crossingStart={x:1,z:-57},crossingEnd={x:-44,z:-41};
const length=Math.hypot(crossingEnd.x-crossingStart.x,crossingEnd.z-crossingStart.z);
const across={x:(crossingEnd.x-crossingStart.x)/length,z:(crossingEnd.z-crossingStart.z)/length};
const normal={x:-across.z,z:across.x};
export function crossingCoordinates(p:{x:number;z:number}){const x=p.x-crossingStart.x,z=p.z-crossingStart.z;return {across:x*across.x+z*across.z,normal:x*normal.x+z*normal.z};}
export function vehicleOnCrossing(p:{x:number;z:number},vehicleLength:number){const q=crossingCoordinates(p);return q.across>-2&&q.across<length+2&&Math.abs(q.normal)<2.5+vehicleLength/2;}
export function mustYieldAtCrossing(p:{x:number;z:number;yaw:number},vehicleLength:number){const q=crossingCoordinates(p),heading=Math.sin(p.yaw)*normal.x+Math.cos(p.yaw)*normal.z;return q.across>-2&&q.across<length+2&&q.normal*heading<0&&Math.abs(q.normal)>2.6+vehicleLength/2&&Math.abs(q.normal)<12+vehicleLength/2;}
export function inCrossing(p:{x:number;z:number}){const q=crossingCoordinates(p);return q.across>1.4&&q.across<length-1.4&&Math.abs(q.normal)<2.2;}

export const CROSSING_STOP_SECONDS=3,CROSSING_WAIT_SECONDS=5;
export function pedestrianGreen(step:string,seconds:number,started:boolean,clear:boolean){
 return started||step==='crossing'||step==='crossing_wait'&&seconds>=CROSSING_WAIT_SECONDS&&clear;
}
export function crossingTrafficStop(step:string,seconds:number,started:boolean){
 return started||step==='crossing'||step==='crossing_wait'&&seconds>=CROSSING_STOP_SECONDS;
}
