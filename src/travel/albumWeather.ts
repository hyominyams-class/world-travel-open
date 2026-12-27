import type {Locale,MessageKey} from '../i18n/catalog';
import type {TravelWeatherSnapshot} from './state';

export function albumWeather(shot:TravelWeatherSnapshot|undefined,locale:Locale){
 if(!shot||!Number.isFinite(shot.temperatureC)||!Number.isFinite(shot.humidityPct)||shot.humidityPct<0||shot.humidityPct>100)return;
 let date='';
 if(typeof shot.dateTime==='string'&&Number.isFinite(Date.parse(shot.dateTime))&&typeof shot.timezone==='string'&&shot.timezone){
  try{
   date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:shot.timezone}).format(new Date(shot.dateTime));
  }catch{/* A legacy photo may have a zone unknown to the device. Keep the measurements. */}
 }
 const temperature=new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(shot.temperatureC);
 const humidity=new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(shot.humidityPct);
 const source:MessageKey=shot.sourceKind==='reanalysis'?'travel.eg.source.reanalysis':'travel.weather.authored';
 return {text:[date,temperature+'°C',humidity+'%'].filter(Boolean).join(' · '),source};
}
