import {validOutdoorSample} from '../life/playerSpeed';
export const plazaCircuit=[[-2.02,23],[-18,30],[-18,70],[-14,78],[27,78],[30,32],[-2.02,23]] as const;
export const PLAZA_ARRIVAL_RADIUS=1.5;
export interface PlazaLap {segment:number; progress:number}
export const freshLap=():PlazaLap=>({segment:0,progress:0});
export const lapFinished=(lap:PlazaLap)=>lap.segment===6;
export function lapTarget(lap:PlazaLap):readonly [number,number]{return plazaCircuit[Math.min(6,lap.segment+1)];}
/** Follow the visible checkpoints in order; ordinary detours must not strand a saved walk. */
export function advanceLap(lap:PlazaLap,from:readonly number[],to:readonly number[],seconds:number):PlazaLap{
 if(lapFinished(lap)||seconds<=0||seconds>.25||![...from,...to,seconds].every(Number.isFinite))return lap;
 const moved=Math.hypot(to[0]-from[0],to[2]-from[2]);if(!validOutdoorSample(moved,seconds))return lap;
 const b=plazaCircuit[lap.segment+1];
 if(Math.hypot(to[0]-b[0],to[2]-b[1])<=PLAZA_ARRIVAL_RADIUS)return {segment:lap.segment+1,progress:0};
 const progress=Math.min(60,lap.progress+moved);
 return progress===lap.progress?lap:{...lap,progress};
}
