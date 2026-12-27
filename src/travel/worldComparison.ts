import type {MessageKey} from '../i18n/catalog';
import {countryActivityIds,isQuiz} from './activities';
import {countryOrder,type CountryId} from './countries';
import {countryDiscoveries} from './fieldDiscoveries';
import type {TravelState} from './state';

/** Earned memories refer to existing completed steps, including older journeys. */
export const countryMilestones:Record<CountryId,readonly string[]>={
 kr:['heat_walk','coffee_drink','rain_rest','view','gangnam_view','snack_clean'],
 sg:['sg_shade','sg_eat','sg_squall','sg_roots'],
 eg:['eg_mount','eg_dust_clear','eg_irrigate','eg_meal'],
 rw:['rw_city_view','rw_meal_eat','rw_shelter_view','rw_volcano_view'],
 ru:['ru_town_view','ru_shelter_view','ru_station_view','ru_tundra_view'],
};
export type CountryStamp='master'|'complete'|'in_progress'|'unvisited';
export const passportStampKeys:Record<CountryStamp,MessageKey>={
 master:'travel.passport.master',complete:'travel.passport.complete',
 in_progress:'travel.passport.in_progress',unvisited:'travel.passport.unvisited',
};

/** Derive collection totals without changing saves, steps or activity results. */
export function countryProgressSummary(state:TravelState,id:CountryId){
 const progress=state[id],clues=countryDiscoveries(id),quizIds=countryActivityIds(id).filter(isQuiz);
 const visited=!!state.notes?.visited.some(key=>key.startsWith(id+'_'))||progress.complete||progress.index>0||(progress.fieldDiscoveries?.length??0)>0||progress.photos.length>0;
 const discoveries=clues.filter(clue=>progress.fieldDiscoveries?.includes(clue.id)).length;
 const quizzes=quizIds.filter(quiz=>progress.activities[quiz]?.status==='complete').length;
 const discoveryTotal=clues.length,quizTotal=quizIds.length,complete=progress.complete;
 const stamp:CountryStamp=complete?(discoveries>=discoveryTotal&&quizzes>=quizTotal?'master':'complete'):visited?'in_progress':'unvisited';
 return {visited,complete,discoveries,discoveryTotal,quizzes,quizTotal,photos:progress.photos.length,stamp};
}
export function worldSummary(state:TravelState){
 return countryOrder.reduce((total,id)=>{
  const country=countryProgressSummary(state,id);
  return {
   completedCountries:total.completedCountries+Number(country.complete),
   masterCountries:total.masterCountries+Number(country.stamp==='master'),
   totalDiscoveries:total.totalDiscoveries+country.discoveries,discoveryTotal:total.discoveryTotal+country.discoveryTotal,
   totalQuizzes:total.totalQuizzes+country.quizzes,quizTotal:total.quizTotal+country.quizTotal,
  };
 },{completedCountries:0,masterCountries:0,totalDiscoveries:0,discoveryTotal:0,totalQuizzes:0,quizTotal:0});
}
export const countryComparisonProfiles:Record<CountryId,{climate:MessageKey;food:MessageKey;life:MessageKey}>={
 kr:{climate:'travel.compare.kr.climate',food:'travel.compare.kr.food',life:'travel.compare.kr.life'},
 sg:{climate:'travel.compare.sg.climate',food:'travel.compare.sg.food',life:'travel.compare.sg.life'},
 eg:{climate:'travel.compare.eg.climate',food:'travel.compare.eg.food',life:'travel.compare.eg.life'},
 rw:{climate:'travel.compare.rw.climate',food:'travel.compare.rw.food',life:'travel.compare.rw.life'},
 ru:{climate:'travel.compare.ru.climate',food:'travel.compare.ru.food',life:'travel.compare.ru.life'},
};
