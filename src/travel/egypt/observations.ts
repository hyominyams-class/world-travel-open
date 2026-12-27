import type {TravelStep} from '../story';
import type {CountryProgress} from '../state';
type EgyptStudyPoint={id:string;at:[number,number];kind?:TravelStep['kind'];seconds?:number};
export const egyptStudies={
 // Retain observation IDs for existing saves. The touch tables sit beside the arrival viewpoint,
 // then a short walk in the sun leads to the shaded bench.
 eg_sun_shade:[{id:'eg_sphinx',at:[-13.2,82] as [number,number],kind:'inspect' as const,seconds:14},{id:'eg_stone',at:[-9.7,82] as [number,number],kind:'inspect' as const,seconds:8},{id:'eg_sun',at:[2,66] as [number,number],kind:'walk' as const,seconds:0},{id:'eg_shade',at:[22,71] as [number,number],kind:'sit' as const,seconds:12}],
 eg_water_source:[{id:'eg_well',at:[-12,46] as [number,number]}],
 eg_crop_layers:[{id:'eg_palm_weave',at:[24,-36] as [number,number],kind:'inspect' as const,seconds:12}],
 eg_cairo_street:[{id:'eg_city_front',at:[-5,33] as [number,number]}],
} as const;
export const egyptObservationIds:readonly string[]=Object.values(egyptStudies).flat().map(p=>p.id);
/** Look-arounds merged into one view per place; saved trips may still list them. */
export const egyptLegacyObservationIds:readonly string[]=['eg_channel','eg_palm_canopy','eg_low_crops','eg_city_shade'];
export function egyptObservationStep(step:TravelStep,r:CountryProgress):TravelStep{
 if(step.id==='eg_prepare')return {...step,guide:r.egypt?.equipment.outfit?'eg_ready':undefined,kind:r.egypt?.equipment.outfit?'inspect':'clothe',seconds:r.egypt?.equipment.outfit?0:7};
 if(step.id==='eg_dates')return {...step,guide:r.egypt?.food.datesEaten?'eg_dates':undefined,kind:r.egypt?.food.datesEaten?'inspect':'eat',seconds:r.egypt?.food.datesEaten?0:step.seconds};
 const point:EgyptStudyPoint|undefined=egyptStudies[step.id as keyof typeof egyptStudies]?.find(p=>!r.observations?.includes(p.id)&&!(step.id==='eg_sun_shade'&&r.observations?.includes('eg_sun')&&['eg_sphinx','eg_stone'].includes(p.id)));
 if(point)return {...step,at:[...point.at],kind:point.kind??step.kind,seconds:point.seconds??step.seconds,observation:point.id,guide:step.id==='eg_water_source'?step.guide:undefined};
 if(step.id==='eg_shelter'&&r.egypt?.mount.mode==='onFoot')return {...step,at:[100,107],kind:'walk',seconds:0};
 return step;
}
