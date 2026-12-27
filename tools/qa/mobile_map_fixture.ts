import type {Place} from '../../src/life/state';
import {countryDefinitions,type CountryId} from '../../src/travel/countries';
import {currentPlace,newTravel,reduceTravel,validTravel} from '../../src/travel/state';
import {seedWeatherWalking} from './walking_weather_fixture';

export function seedMobileMap(country:CountryId,place:Place){
 if(place==='rw_kinigi')return seedWeatherWalking('kinigi-rain').state;
 if(place==='ru_tiksi_town')return seedWeatherWalking('tiksi-drift').state;
 let s=newTravel();
 s.activeCountry=country;s.controlsHelp='read';s.onboarding.phase='complete';
 if(place==='library')s.kr.guides.push('welcome');
 else if(place==='apartment'){
  s.mode='country';
  s=reduceTravel(s,{type:'homeVisit',pose:{position:[0,1.45,0],target:[0,1.45,1]}});
 }else{
  if(!countryDefinitions[country].places.includes(place))throw Error(`Invalid mobile fixture country: ${country}/${place}`);
  s.mode='free';s.freePlace=place;
 }
 if(place==='observatory')s.kr.viewMinute=1140;
 if(place==='sg_kampong'){s.sg.rainStarted=true;s.sg.rainSeconds=35;s.sg.wetness=1;}
 if(!validTravel(s)||currentPlace(s)!==place)throw Error(`Invalid mobile fixture: ${place}`);
 return s;
}
