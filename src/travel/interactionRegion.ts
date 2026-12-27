import {newMapPhotoSubjects} from './newMaps/content';
import type {TravelStep} from './story';

/** The compact observation room is one discoverable interaction area. */
export const observatoryInteractionRegion={minX:-3.7,maxX:3.7,minZ:-11.05,maxZ:-8.1} as const;
export function inObservatoryRegion(position:readonly number[]):boolean {
 return position.length>=3&&position.every(Number.isFinite)&&position[0]>=observatoryInteractionRegion.minX&&position[0]<=observatoryInteractionRegion.maxX&&position[2]>=observatoryInteractionRegion.minZ&&position[2]<=observatoryInteractionRegion.maxZ;
}
// Weaving ends 1.70 m from its existing marker; retain the parent walking step's 2 m area.
export const stepInteractionRadius=(step:TravelStep)=>Object.values(newMapPhotoSubjects).find(p=>p.place===step.place&&step.id.endsWith('_photo'))?.radius??(step.place==='observatory'?4.5:step.place.startsWith('eg_')?(step.kind==='mount'||step.observation==='eg_palm_weave'?2:step.kind==='dismount'?4:step.kind==='walk'||step.kind==='travel'?2:1.6):step.kind==='walk'||step.kind==='travel'?1.5:.95);
export function inStepInteractionRegion(step:TravelStep,position:readonly number[]):boolean {
 if(step.place==='observatory')return inObservatoryRegion(position);
 return position.length>=3&&position.every(Number.isFinite)&&Math.hypot(position[0]-step.at[0],position[2]-step.at[1])<=stepInteractionRadius(step);
}
