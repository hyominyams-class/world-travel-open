import {egyptVisitClock} from './visitClock';
import type {LifeWeatherFrame} from '../../life/weather';
import type {TravelState} from '../state';
import {currentPlace} from '../state';
export const DUST_TIMING={warning:40,approach:65,peak:115,clear:145} as const;
export function dustIntensity(seconds:number,started:boolean):number{if(!started)return 0;if(seconds<40)return .10+.24*seconds/40;if(seconds<65)return .34+.55*(seconds-40)/25;if(seconds<115)return .89;if(seconds<145)return .89*(1-(seconds-115)/30);return 0;}
export function egyptWeather(s:TravelState):LifeWeatherFrame{
 const r=s.eg.egypt!;
 const {place,day:d,minute}=egyptVisitClock(currentPlace(s),r.secondsByPlace);
 const hour=minute/60,lo=Math.floor(hour),hi=Math.min(23,lo+1),fraction=hour-lo;
 const value=(values:number[])=>values[lo]+(values[hi]-values[lo])*fraction;
 const intensity=place==='eg_giza'?dustIntensity(r?.dust.seconds??0,!!r?.dust.started):0;
 const dateTime=`${d.date}T${String(Math.floor(hour)).padStart(2,'0')}:${String(Math.floor(minute%60)).padStart(2,'0')}:00+03:00`;
 return {temperatureC:value(d.hourly.temperature_2m),humidityPct:value(d.hourly.relative_humidity_2m),rainIntensity:0,cloudCover:value(d.hourly.cloud_cover)/100,windSpeedMps:value(d.hourly.wind_speed_10m),minute,season:'summer',phase:'heat',sourceKind:'reanalysis',sourceId:'egypt-authored-dust-v1',climateCode:'BWh',timezone:'Africa/Cairo',wetness:0,dustIntensity:intensity,gustStrength:intensity*.45,dateTime};
}
