import type { CinematicId } from './journeyScenario';
import type { Place } from './state';
type Point=readonly [number,number,number];
export interface ScenicShot {position:Point;end:Point;target:Point;fov:number;}
export const scenicSequences:Record<CinematicId,{place:Place;shots:ScenicShot[]}>= {
  rain_arrival:{place:'library',shots:[
    {position:[-1.7,1.55,.8],end:[-1.9,1.55,.55],target:[-14,-.9,-.7],fov:.92},
    {position:[-30,7.2,33],end:[-28,7,31],target:[5,5,10],fov:1.02}]},
  rain_overlook:{place:'cafe',shots:[
    {position:[-.1,1.7,-1.75],end:[-.4,1.7,-1.75],target:[-6.5,1.1,-1.5],fov:.88},
    {position:[.25,1.8,3.7],end:[-.05,1.8,3.7],target:[-1.65,1.25,-1.3],fov:.88}]},
  autumn_arrival:{place:'namsan',shots:[
    {position:[18,42.7,120],end:[16,43,123],target:[9,43,150],fov:.86},
    {position:[16,46,164],end:[18,46,164],target:[0,92,245],fov:1}]},
  autumn_dusk:{place:'observatory',shots:[
    {position:[-.55,1.6,-10.5],end:[-.15,1.6,-10.5],target:[0,-85,-210],fov:.84},
    {position:[.68,1.45,-10.2],end:[1.1,1.45,-10.2],target:[-650,-220,-2300],fov:.81}]},
  autumn_overlook:{place:'observatory',shots:[
    {position:[-.55,1.6,-10.5],end:[-.15,1.6,-10.5],target:[0,-85,-210],fov:.84},
    {position:[.68,1.45,-10.2],end:[1.1,1.45,-10.2],target:[-650,-220,-2300],fov:.81}]},
};
export const CINEMATIC_SECONDS=10;
export const scenicDuration=(id:CinematicId)=>id==='autumn_dusk'?40:CINEMATIC_SECONDS;
export function duskMinute(seconds:number){const t=Math.max(0,Math.min(1,seconds/40));return 960+180*t*t*(3-2*t);}
export function sampleScenicShot(id:CinematicId,seconds:number,reducedMotion:boolean){
  const shots=scenicSequences[id].shots;
  const shotSeconds=scenicDuration(id)/shots.length;
  const index=Math.min(shots.length-1,Math.floor(Math.max(0,seconds)/shotSeconds));
  const shot=shots[index],t=reducedMotion?0:Math.min(1,(seconds-index*shotSeconds)/shotSeconds),s=t*t*(3-2*t);
  return {position:shot.position.map((v,i)=>v+(shot.end[i]-v)*s),target:[...shot.target],fov:shot.fov};
}
