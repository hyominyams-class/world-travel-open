import {rwandaWeather,russiaWeather} from './newMaps/weather';
import {seoulRainSeconds} from './seoulRain';
import {egyptWeather} from './egypt/weather';
import { countryDefinitions } from './countries';
import { singaporeWeather } from './singapore/weather';
import { lifeWeather, JOURNEY_SUMMER_CLEAR_C } from '../life/weather';
import { lifeAdapter, currentPlace, type TravelState } from './state';
/** Authored game weather, shared by the scene and the HUD; not a live observation. */
export function travelWeather(s:TravelState,freeVisitSeconds?:number){
 if(s.activeCountry==='rw'&&s.mode!=='hub')return rwandaWeather(s.mode==='free'?{...s.rw.rwanda!,visit:s.freePlace==='rw_kigali'?'rw_city_dry':s.freePlace==='rw_musanze'?'rw_highland_morning':'rw_highland_shower'}:s.rw.rwanda!);
 if(s.activeCountry==='ru'&&s.mode!=='hub')return russiaWeather(s.mode==='free'?{...s.ru.russia!,visit:s.freePlace==='ru_tiksi_tundra'?'ru_summer_light':'ru_winter_twilight'}:s.ru.russia!,currentPlace(s));
 if(s.activeCountry==='eg'&&s.mode!=='hub')return egyptWeather(s);
 if(countryDefinitions[s.activeCountry].weatherProfile==='singapore-authored-squall-v1'&&s.mode!=='hub')return singaporeWeather(s.sg,currentPlace(s),s.mode==='free'?freeVisitSeconds:undefined);
 const frame=lifeWeather(lifeAdapter(s));
 if(s.mode==='hub')return {...frame,temperatureC:22,humidityPct:50,rainIntensity:0,cloudCover:.25,wetness:0};
 if(frame.season!=='summer')return {...frame,wetness:0};
 if(!s.kr.rainStarted)return {...frame,cloudCover:.15+.65*s.kr.cloudSeconds/8,wetness:0};
 const t=seoulRainSeconds(s.kr),wet=t<8?.2+.8*t/8:t<190?1:t<240?1-(t-190)/50:0;
 return {...frame,phase:(t>=240?'after_shower':t>=190?'easing':'shower') as typeof frame.phase,temperatureC:JOURNEY_SUMMER_CLEAR_C-4.2*Math.min(1,(t+2)/10),humidityPct:65+23*Math.min(1,(t+2)/10),rainIntensity:wet*.8,cloudCover:t<190?.95:.95-.5*Math.min(1,(t-190)/50),wetness:s.kr.wetness};
}
