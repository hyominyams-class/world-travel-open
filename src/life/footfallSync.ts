import type { PlayerAvatarId } from './playerAvatar';

export type FootSide='left'|'right';
export interface Footfall {foot:FootSide;frame:number;motion:'walk'|'run';}
/** Measured foot-down frames on the supplied rigs, after animation evaluation.
 * The male walking clip contains three strides. Distance timers drift when the
 * clip speed changes for running, fatigue, turning, or an interaction approach. */
export const footfallFrames:Record<PlayerAvatarId,Record<'walk'|'run',readonly (readonly [number,FootSide])[]>>={
 woman:{walk:[[20,'left'],[51,'right']],run:[[14,'left'],[34,'right']]},
 man:{walk:[[10,'left'],[59,'right'],[104,'left'],[144,'right'],[179,'left'],[227,'right']],run:[[10,'left'],[33,'right']]},
};
export class FootfallSync {
 private previous?:{key:string;frame:number};
 reset(){this.previous=undefined;}
 sample(avatar:PlayerAvatarId,motion:'walk'|'run',frame:number,end:number,active:boolean):Footfall[]{
  if(!active||!Number.isFinite(frame)||end<=0){this.reset();return [];}
  const key=avatar+':'+motion,previous=this.previous;this.previous={key,frame};
  if(!previous||previous.key!==key)return [];
  const wrapped=frame<previous.frame;
  const crossed=footfallFrames[avatar][motion].filter(([at])=>wrapped?at>previous.frame||at<=frame:at>previous.frame&&at<=frame);
  // A throttled frame must never replay several old steps in a burst.
  return crossed.length===1?[{frame:crossed[0][0],foot:crossed[0][1],motion}]:[];
 }
}
