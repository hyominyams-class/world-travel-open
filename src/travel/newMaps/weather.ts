import type {LifeWeatherFrame} from '../../life/weather';
import type {RwandaProgress,RussiaProgress} from './types';
import {eventPhase,rainTiming,driftTiming} from './authoredEvent';
export const visitProfiles={
 rw_city_dry:{dateTime:'2025-07-15T13:30:00+02:00',timezone:'Africa/Kigali',minute:810,temperatureC:24,humidityPct:55,windSpeedMps:2,longitude:30.0619,latitude:-1.9441,climateCode:'Aw'},
 rw_highland_morning:{dateTime:'2025-07-16T09:00:00+02:00',timezone:'Africa/Kigali',minute:540,temperatureC:18,humidityPct:72,windSpeedMps:2,longitude:29.635,latitude:-1.4998,climateCode:'Csb'},
 rw_highland_shower:{dateTime:'2025-07-16T14:30:00+02:00',timezone:'Africa/Kigali',minute:870,temperatureC:16,humidityPct:78,windSpeedMps:3,longitude:29.5925,latitude:-1.4333,climateCode:'Csb'},
 ru_winter_twilight:{dateTime:'2024-12-15T12:00:00+09:00',timezone:'Asia/Yakutsk',minute:720,temperatureC:-26,humidityPct:75,windSpeedMps:4,longitude:128.867,latitude:71.637,climateCode:'ET'},
 ru_summer_light:{dateTime:'2025-07-15T22:00:00+09:00',timezone:'Asia/Yakutsk',minute:1320,temperatureC:7,humidityPct:80,windSpeedMps:3,longitude:128.92,latitude:71.58,climateCode:'ET'},
} as const;
/** These are explicitly authored conditions, with separately cached ERA5 source days. */
export function rwandaWeather(progress:RwandaProgress):LifeWeatherFrame {
 const profile=visitProfiles[progress.visit],event=progress.rain,phase=eventPhase(event,rainTiming),seconds=event.elapsedActiveSeconds;
 const active=progress.visit==='rw_highland_shower';
 const rain=active&&(phase==='peak'||phase==='easing')?(phase==='peak'?.8:.8*Math.max(0,(rainTiming.end-seconds)/(rainTiming.end-rainTiming.easing))):0;
 return {...profile,visitId:progress.visit,temperatureC:profile.temperatureC-rain/.8,humidityPct:profile.humidityPct+rain/.8*12,windSpeedMps:profile.windSpeedMps+rain/.8,
  rainIntensity:rain,snowIntensity:0,cloudCover:active?(phase==='warning'?.35+.55*Math.min(1,seconds/rainTiming.warning):phase==='easing'?.45+.45*rain/.8:rain>0?.9:.35):.2,wetness:active?.7*Math.max(0,Math.min(1,(seconds-rainTiming.warning)/8)):0,gustStrength:rain*.5,
  season:'summer',phase:phase==='easing'?'easing':rain>0?'shower':phase==='warning'?'clouding':event.completed?'after_shower':'cool',sourceKind:'authored',sourceId:'rwanda-authored-rain-v1'};
}
export function russiaWeather(progress:RussiaProgress,place='ru_tiksi_town'):LifeWeatherFrame {
 const profile=visitProfiles[progress.visit],summer=progress.visit==='ru_summer_light',phase=eventPhase(progress.drift,driftTiming),seconds=progress.drift.elapsedActiveSeconds;
 const station=!summer&&place==='ru_tiksi_station';
 // The ground drift belongs to the town route. Its incoming wind is felt
 // before crossing the threshold. Sheltering affects exposure, not outdoor air.
 const warning=Math.min(1,seconds/driftTiming.warning);
 const drift=summer||station?0:phase==='warning'?.15+.3*warning:phase==='peak'?.8:phase==='easing'?.8*Math.max(0,(driftTiming.end-seconds)/(driftTiming.end-driftTiming.easing)):0;
 const force=drift/.8;
 return {...profile,visitId:progress.visit,rainIntensity:0,snowIntensity:0,groundSnowDrift:drift,
  temperatureC:station?-27:profile.temperatureC,humidityPct:station?79:profile.humidityPct+force*7,
  cloudCover:summer?.25:.35+.42*force,wetness:summer?.4:0,
  windSpeedMps:station?8:profile.windSpeedMps+force*8,gustStrength:station?.48:drift,
  season:summer?'summer':'winter',phase:summer?'cool':'cold',sourceKind:'authored',sourceId:'russia-authored-drift-v1'};
}
