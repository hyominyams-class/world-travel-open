import { Vector3 } from '@babylonjs/core/Maths/math.vector';
export const smoothStep=(value:number)=>{const t=Math.min(1,Math.max(0,value));return t*t*(3-2*t);};
export const contactPhase=(elapsed:number,alignment:number,duration:number)=>Math.max(0,Math.min(1,(elapsed-alignment)/Math.max(.001,duration)));
export function liftPath(from:Vector3,to:Vector3,t:number,arc=.07):Vector3 {
 const u=smoothStep(t),p=Vector3.Lerp(from,to,u);p.y+=Math.sin(Math.PI*u)*arc;return p;
}
/** Object stays on the surface until contact, then moves with the palm. */
export function pickPath(from:Vector3,to:Vector3,phase:number):Vector3 {return phase<=.42?from.clone():liftPath(from,to,(phase-.42)/.48);}
/** A held object leaves its surface only once the palm is on it (grab phase, measured after IK).
 * If the hand never settles, it still lifts from `latest` so the action can finish. */
export function graspedLift(phase:number,grab:number|undefined,latest=.6):number {
 const start=grab??(phase>=latest?latest:undefined);
 return start===undefined?0:smoothStep((phase-start)/Math.max(.2,1-start));
}
/** Placement is complete at .72; the hand withdraws afterwards. */
export function placePath(from:Vector3,to:Vector3,phase:number):Vector3 {const u=smoothStep((phase-.10)/.62);return Vector3.Lerp(from,to,u);}

/** Peak forward waist bend (radians) when the hands meet a book on a counter-height surface. */
export const BOOK_REACH_LEAN=.30;
/** Bend into the reach, hold through grip or release, then straighten while carrying. */
export function bookReachLean(kind:'pick'|'place',phase:number):number {
 const amount=kind==='pick'?smoothStep(phase/.38)*(1-smoothStep((phase-.48)/.40)):smoothStep((phase-.12)/.52)*(1-smoothStep((phase-.74)/.26));
 return BOOK_REACH_LEAN*amount;
}

export const BOOK_OPEN_ANGLE=2.85;
export interface BookOpenMotion {angle:number;coverContact:number;spineContact:number;crouch:0;}
/** Standing book-open gesture: reach, turn the cover, then withdraw both hands. */
export function bookOpenMotion(phase:number):BookOpenMotion {
 const reach=smoothStep(phase/.20),open=smoothStep((phase-.20)/.55);
 const coverWithdraw=smoothStep((phase-.72)/.28),spineWithdraw=smoothStep((phase-.82)/.18);
 return {angle:BOOK_OPEN_ANGLE*open,coverContact:reach*(1-coverWithdraw),spineContact:reach*(1-spineWithdraw),crouch:0};
}
