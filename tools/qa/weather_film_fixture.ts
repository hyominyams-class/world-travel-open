import {countryDefinitions,type CountryId} from '../../src/travel/countries';
import {currentPlace,validTravel} from '../../src/travel/state';
import {seedMobileMap} from './mobile_map_fixture';
import {seedWeatherWalking} from './walking_weather_fixture';
import type {Place} from '../../src/life/state';

export function weatherFilmFixture(place:Place,start:number){
 const country=(place.includes('_')?place.slice(0,2):'kr') as CountryId;
 const s=place==='ru_tiksi_town'?seedWeatherWalking('tiksi-drift').state:place==='rw_kinigi'?seedWeatherWalking('kinigi-rain').state:seedMobileMap(country,place);
 const target=({myeongdong:'first_rain',eg_giza:'eg_dust_clear',sg_kampong:'sg_squall',ru_tiksi_town:'ru_shelter_view',rw_kinigi:'rw_shelter_view'} as Record<string,string>)[place];
 if(target){
   s.mode='country';s.hubIndex=3;
   const r=s[country],steps=countryDefinitions[country].steps;
   r.questRevision=2;
   r.index=steps.findIndex(st=>st.id===target);
   r.completed=steps.slice(0,r.index).map(st=>st.id);
   if(country==='kr'){
     r.rainStarted=true;r.rainSeconds=start;r.wetness=.85;r.cloudSeconds=8;
     r.coffee={...r.coffee,ordered:true,paid:true,placement:'returned',remaining:2,readySeconds:8};
   }
   if(country==='eg'){
     r.egypt!.dust={started:true,observed:true,seconds:start};
     r.egypt!.equipment={hat:false,outfit:true,sunglasses:true};
   }
   if(country==='sg'){
     r.rainStarted=true;r.rainSeconds=start;r.wetness=0;
     r.coffee={...r.coffee,ordered:true,paid:true,placement:'returned',remaining:2,readySeconds:8};
     r.snack={...r.snack,placement:'returned',bites:1};
   }
   if(country==='ru')r.russia!.drift.elapsedActiveSeconds=start;
   if(country==='rw')r.rwanda!.rain.elapsedActiveSeconds=start;
 }
 if(!validTravel(s)||currentPlace(s)!==place)throw Error('Invalid weather fixture '+place);
 return s;
}
