import {countryDefinitions,countryOrder,type CountryId} from '../countries';
import {fieldDiscoveries} from '../fieldDiscoveries';
import {HOME_BED_APPROACH} from '../homeBed';
import type {Place} from '../../life/state';
import {placesByStop} from './index.generated';

export type StopId=keyof typeof placesByStop;
export const stopIds=Object.keys(placesByStop) as StopId[];
const resolve=(id:StopId)=>{
 const spec=placesByStop[id],country=id.slice(0,2) as CountryId;
 const at=spec.anchor==='house_model'?[-16.9,-10] as const:
  spec.anchor==='bed'?[HOME_BED_APPROACH.x,HOME_BED_APPROACH.z] as const:
  countryDefinitions[country].steps.find(step=>step.id===spec.anchor&&step.place===spec.place)?.at??
  fieldDiscoveries.find(clue=>clue.id===spec.anchor&&clue.place===spec.place)?.at;
 if(!at||!countryOrder.includes(country))throw Error('Unknown field stop '+id);
 return {...spec,id,country,at};
};
export type Stop=ReturnType<typeof resolve>;
export const stops=Object.fromEntries(stopIds.map(id=>[id,resolve(id)])) as Record<StopId,Stop>;
export const localStops=(country:CountryId)=>stopIds.filter(id=>stops[id].country===country);
export const isStop=(id:unknown):id is StopId=>typeof id==='string'&&Object.hasOwn(stops,id);
export function distanceTo(stop:Stop,position:readonly number[]){
 return Math.hypot(position[0]-stop.at[0],position[2]-stop.at[1]);
}
export function inReach(stop:Stop,place:Place,position:readonly number[]){
 return place===stop.place&&position.length===3&&position.every(Number.isFinite)&&distanceTo(stop,position)<=stop.radius;
}
const byPlace=new Map<Place,Stop[]>();
for(const id of stopIds){
 const stop=stops[id],group=byPlace.get(stop.place)??[];
 group.push(stop);byPlace.set(stop.place,group);
}
/** `skip` leaves out sites the visitor has already recorded, so a finished site never asks again. */
export function nearestStop(place:Place,position:readonly number[],skip:readonly StopId[]=[]){
 let closest:Stop|undefined;
 for(const stop of byPlace.get(place)??[]){
  if(!skip.includes(stop.id)&&inReach(stop,place,position)&&(!closest||distanceTo(stop,position)<distanceTo(closest,position)))closest=stop;
 }
 return closest;
}
