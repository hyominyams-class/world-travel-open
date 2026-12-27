import type {LifeWeatherFrame} from '../life/weather';
export type WindCharacter='urban'|'arctic'|'coast'|'highland'|'humid'|'dry';
/** Authored sound/exposure profiles, independent of the weather readings and stamina. */
export const mapClimate:Readonly<Record<string,{wind:WindCharacter;exposure:number}>>={
 cityhall:{wind:'urban',exposure:.25},myeongdong:{wind:'urban',exposure:.2},namsan:{wind:'highland',exposure:.65},observatory:{wind:'urban',exposure:.08},gangnam:{wind:'urban',exposure:.4},
 sg_marina:{wind:'coast',exposure:.8},sg_kampong:{wind:'humid',exposure:.45},sg_rainforest:{wind:'humid',exposure:.3},
 eg_giza:{wind:'dry',exposure:1},eg_siwa:{wind:'dry',exposure:.3},eg_cairo:{wind:'urban',exposure:.35},
 rw_kigali:{wind:'highland',exposure:.6},rw_musanze:{wind:'highland',exposure:.4},rw_kinigi:{wind:'highland',exposure:.8},
 ru_tiksi_town:{wind:'arctic',exposure:1},ru_tiksi_station:{wind:'arctic',exposure:1.15},ru_tiksi_tundra:{wind:'coast',exposure:.65},
};
export function climateWind(place:string,weather:LifeWeatherFrame){
 const p=mapClimate[place];
 if(!p)return {character:'urban' as WindCharacter,strength:0};
 const strength=Math.min(1,Math.max(0,weather.windSpeedMps/12*p.exposure+(weather.gustStrength??0)*.45));
 return {character:p.wind,strength};
}
export interface ColdExposure {place:string;seconds:number;}
export function advanceColdExposure(previous:ColdExposure,place:string,seconds:number,temperature:number,indoors:boolean,paused:boolean):ColdExposure{
 const elapsed=previous.place===place?previous.seconds:0;
 if(paused)return {place,seconds:elapsed};
 const dt=Math.max(0,Math.min(.5,seconds));
 return {place,seconds:Math.max(0,Math.min(90,elapsed+(temperature<5&&!indoors?dt:-dt*4)))};
}
export function coldReaction(exposure:ColdExposure,temperature:number,indoors:boolean,coat:boolean,gloves:boolean){
 if(indoors||temperature>=5)return 0;
 const onset=coat?32:16;
 const buildup=Math.max(0,Math.min(1,(exposure.seconds-onset)/24));
 return buildup*(temperature< -15?.8:.4)*(coat?.7:1)*(gloves?.85:1);
}
