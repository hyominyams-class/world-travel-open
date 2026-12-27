import type {LifeWeatherFrame} from '../../life/weather';
import type {MessageKey} from '../../i18n/catalog';
import {protectionAt} from '../../life/roomVolumes';
import {countryDefinitions} from '../countries';
import {currentPlace,type CountryProgress,type TravelState} from '../state';
import {newMapRooms} from './rooms';
import {rwandaWeather,russiaWeather} from './weather';
import type {NewMapCountry} from './types';

/** How clothing meets each climate (2026-12-09). Authored game rates, not a physiological model.
 * Tiksi, −26°C with wind: thick polar clothing is what makes being outside possible, so the coat
 * and gloves remove most of the cold drain. Fully dressed, the drain equals the rate the walk was tuned for.
 * Kinigi highland, about 16°C with wind: short sleeves are a little cold; a light jacket keeps the wind off. */
export const climateClothing={arcticCoatCut:.70,arcticGlovesCut:.30,highlandJacketCut:.60,highlandChillBelowC:17,
 /** Tiksi before the coat is on: the cold tires the traveller quickly but never past this, so a slow reader still arrives able to act. */
 arcticCoatFloor:35} as const;
/** Share of the Tiksi cold that the coat and gloves remove together. */
export const arcticKitCut=1-(1-climateClothing.arcticCoatCut)*(1-climateClothing.arcticGlovesCut);

export type ClimateFeel='indoors'|'ru_no_coat'|'ru_no_gloves'|'ru_dressed'|'ru_summer'|'rw_mild'|'rw_cool'|'rw_chilly'|'rw_jacket'|'rw_rain';
export interface ClimateInput {
 country:NewMapCountry;weather:Pick<LifeWeatherFrame,'temperatureC'|'windSpeedMps'|'rainIntensity'>;
 protection:{indoors:boolean;blocksRain:boolean;windMultiplier:number};
 /** Tiksi winter visit. */ winter:boolean;
 /** Tiksi: the cold counts from the moment the coat can be put on, not during the arrival scene. */ exposed:boolean;
 coat:boolean;gloves:boolean;jacket:boolean;
}
export function newMapClimate(input:ClimateInput):{drain:number;feel:ClimateFeel} {
 const {weather,protection}=input,wind=Math.max(0,weather.windSpeedMps);
 if(protection.indoors)return {drain:0,feel:'indoors'};
 if(input.country==='ru'){
  if(!input.winter)return {drain:0,feel:'ru_summer'};
  const dressed=Math.min(.2,.06+wind*.02),bare=dressed/((1-climateClothing.arcticCoatCut)*(1-climateClothing.arcticGlovesCut));
  const drain=input.exposed?bare*(input.coat?1-climateClothing.arcticCoatCut:1)*(input.gloves?1-climateClothing.arcticGlovesCut:1)*protection.windMultiplier:0;
  return {drain,feel:!input.coat?'ru_no_coat':!input.gloves?'ru_no_gloves':'ru_dressed'};
 }
 const rain=protection.blocksRain?0:Math.min(.1,weather.rainIntensity*.125);
 const cold=weather.temperatureC<climateClothing.highlandChillBelowC;
 const chill=cold?Math.min(.12,(climateClothing.highlandChillBelowC-weather.temperatureC)*.03+wind*.015)*protection.windMultiplier*(input.jacket?1-climateClothing.highlandJacketCut:1):0;
 return {drain:rain+chill,feel:rain>0?'rw_rain':cold?(input.jacket?'rw_jacket':'rw_chilly'):weather.temperatureC<20?'rw_cool':'rw_mild'};
}

let coatStep:number|undefined;
/** The climate at a position of the active Rwanda or Russia visit. */
export function newMapClimateAt(country:NewMapCountry,r:CountryProgress,place:string,position:readonly number[]){
 const protection=protectionAt(newMapRooms[place as keyof typeof newMapRooms]??[],position as number[]),weather=country==='rw'?rwandaWeather(r.rwanda!):russiaWeather(r.russia!,place);
 return newMapClimate({country,weather,protection,winter:country==='ru'&&r.russia!.visit==='ru_winter_twilight',exposed:r.index>=(coatStep??=countryDefinitions.ru.steps.findIndex(step=>step.id==='ru_coat'))||r.complete,
  coat:!!r.russia?.winterKit.coat,gloves:!!r.russia?.winterKit.gloves,jacket:!!r.rwanda?.lightJacket});
}

const feelStatus:Readonly<Record<ClimateFeel,MessageKey|undefined>>={
 indoors:undefined,ru_no_coat:'travel.climate.ru.noCoat',ru_no_gloves:'travel.climate.ru.noGloves',ru_dressed:'travel.climate.ru.dressed',ru_summer:'travel.climate.ru.summer',
 rw_mild:'travel.climate.rw.mild',rw_cool:'travel.climate.rw.cool',rw_chilly:'travel.climate.rw.chilly',rw_jacket:'travel.climate.rw.jacket',rw_rain:'travel.climate.rw.rain',
};
/** One-time notices when the traveller is out in weather their clothes do not suit. */
const feelNotice:Readonly<Partial<Record<ClimateFeel,MessageKey>>>={ru_no_coat:'travel.climate.ru.noCoatNotice',rw_chilly:'travel.climate.rw.chillyNotice'};
/** Short status under the stamina meter, and the notice to raise when the feel changes to it. */
export function newMapClimateStatus(state:TravelState,position:readonly number[]):{feel:ClimateFeel;status?:MessageKey;notice?:MessageKey;/** Door of the warm room to walk to while this weather drains stamina. */shelter?:readonly number[]}|undefined {
 if(state.mode==='hub'||state.activeCountry!=='rw'&&state.activeCountry!=='ru'||position.length<3||!position.every(Number.isFinite))return undefined;
 const r=state[state.activeCountry],place=currentPlace(state),{feel,drain}=newMapClimateAt(state.activeCountry,r,place,position);
 const door=drain>0?(newMapRooms[place as keyof typeof newMapRooms]??[]).find(room=>room.kind==='interior')?.entryAnchors?.[0]:undefined;
 return {feel,status:feelStatus[feel],notice:drain>0?feelNotice[feel]:undefined,shelter:door};
}
/** Where a point lies from the traveller: metres away and the angle clockwise from straight ahead (radians, −π…π). */
export function bearingTo(position:readonly number[],yaw:number,target:readonly number[]):{distance:number;angle:number} {
 const dx=target[0]-position[0],dz=target[2]-position[2],turn=Math.atan2(dx,-dz)-yaw;
 return {distance:Math.hypot(dx,dz),angle:Math.atan2(Math.sin(turn),Math.cos(turn))};
}

/** Defer weather advice until it can be seen without displacing important notices. */
export function shouldShowClimateNotice(candidate:MessageKey|undefined,last:MessageKey|undefined,canShow:boolean,occupied:boolean):boolean {
 return !!candidate&&candidate!==last&&canShow&&!occupied;
}
