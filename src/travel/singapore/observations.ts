import type { TravelStep } from '../story';
import type { CountryProgress } from '../state';
import type { MessageKey } from '../../i18n/catalog';

/** Historical discovery IDs remain valid for saved trips; only the storm uses a scenic sequence. */
export const fieldStudies = {
 sg_shade: [
  {id:'bay_sun',at:[12,18],look:[20,.3,6]},
  {id:'bay_shade',at:[18,26.8],look:[15,.3,18]},
 ],
 sg_arcade: [
  {id:'shopfront',at:[0,44],look:[-12,6,36]},
  {id:'covered_path',at:[-8,32],look:[-8,1.5,20]},
 ],
 sg_squall: [
  {id:'slanting_rain',at:[-8,-4],look:[0,2,-24],after:14},
  {id:'roof_runoff',at:[-8,-8],look:[-5.6,1.7,-10],after:38},
 ],
 sg_wet_walk: [
  {id:'wet_sun',at:[0,-32],look:[1,.3,-45]},
  {id:'after_shade',at:[-8,-45],look:[0,1,-48]},
 ],
 sg_canopy: [
  {id:'canopy_layers',at:[0,45],look:[0,15,32]},
  {id:'forest_floor',at:[-1,33],look:[-3.8,.7,30]},
 ],
} as const;
export type ObservationId = typeof fieldStudies[keyof typeof fieldStudies][number]['id'];
export const observationIds:readonly string[]=Object.values(fieldStudies).flat().map(point=>point.id);
export function pendingObservation(stepId:string, progress:Pick<CountryProgress,'observations'>) {
 if(stepId!=='sg_squall'||fieldStudies.sg_squall.some(point=>progress.observations?.includes(point.id)))return undefined;
 return fieldStudies.sg_squall[0];
}
export function observationStep(step:TravelStep, progress:CountryProgress):TravelStep {
 const point=pendingObservation(step.id,progress);
 if(!point)return step;
 return {...step,at:[...point.at],kind:'inspect',seconds:18,observation:point.id,guide:undefined};
}
export const singaporeScenicIds = ['sg_shade','sg_arcade','sg_squall','sg_roots'] as const;
export const isSingaporeScenicStep = (id:string) => (singaporeScenicIds as readonly string[]).includes(id);
export const observationKey=(id:string)=>`travel.sg.observe.${id}` as MessageKey;
export function observationLook(id:string):readonly [number,number,number]|undefined {
 return Object.values(fieldStudies).flat().find(point=>point.id===id)?.look;
}
