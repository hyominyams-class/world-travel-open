import {egyptSteps,egyptPlaces} from './egypt/story';
import type { ActivityId, PhotoMissionId } from './activities';
import type { MessageKey } from '../i18n/catalog';
import { koreaSteps, visitPlaces, type TravelStep } from './story';
import { singaporeSteps, singaporePlaces } from './singapore/story';
import type { Place } from '../life/state';
import {rwandaSteps,rwandaPlaces} from './rwanda/story';
import {russiaSteps,russiaPlaces} from './russia/story';
import {rwandaActivityIds,russiaActivityIds} from './newMaps/content';
export const countryOrder=['kr','sg','eg','rw','ru'] as const;
export type CountryId=typeof countryOrder[number];
export interface CountryDefinition {id:CountryId;name:MessageKey;timezone:string;climate:string;released?:boolean;climateTheme?:'highland'|'polar';steps:readonly TravelStep[];places:readonly Place[];cover:string;firstPlace:Place;weatherProfile:'seoul-life-weather-2026-09-v1'|'singapore-authored-squall-v1'|'egypt-authored-dust-v1'|'rwanda-authored-rain-v1'|'russia-authored-drift-v1';activityIds:readonly ActivityId[];photoMissions:readonly PhotoMissionId[];assetRoot:string;modelManifest:string;}
export const countryDefinitions:Record<CountryId,CountryDefinition>={
 rw:{id:'rw',name:'travel.country.rw',timezone:'Africa/Kigali',climate:'',climateTheme:'highland',released:true,steps:rwandaSteps,places:rwandaPlaces,cover:'/assets/travel/rwanda-arrival-magi-v2-poster.jpg',firstPlace:'rw_kigali',weatherProfile:'rwanda-authored-rain-v1',activityIds:rwandaActivityIds,photoMissions:['rw_hills','rw_volcanoes'],assetRoot:'/assets/rwanda/',modelManifest:'/assets/rwanda/models/manifest.json'},
 ru:{id:'ru',name:'travel.country.ru',timezone:'Asia/Yakutsk',climate:'ET',climateTheme:'polar',released:true,steps:russiaSteps,places:russiaPlaces,cover:'/assets/travel/russia-arrival-magi-v2-poster.jpg',firstPlace:'ru_tiksi_town',weatherProfile:'russia-authored-drift-v1',activityIds:russiaActivityIds,photoMissions:['ru_winter_coast','ru_summer_tundra'],assetRoot:'/assets/russia/',modelManifest:'/assets/russia/models/manifest.json'},
 eg:{id:'eg',name:'travel.country.eg',timezone:'Africa/Cairo',climate:'BWh',steps:egyptSteps,places:egyptPlaces,cover:'/assets/travel/egypt-book.webp',firstPlace:'eg_giza',weatherProfile:'egypt-authored-dust-v1',activityIds:['eg_dry_shade','eg_pyramids','eg_dust_wind','eg_oasis_water','eg_palm_shade','eg_oasis_farm','eg_daily_food'],photoMissions:['eg_pyramids','eg_oasis_farm'],assetRoot:'/assets/egypt/',modelManifest:'/assets/egypt/models/manifest.json'},
 kr:{id:'kr',name:'travel.country.kr',timezone:'Asia/Seoul',climate:'Dwa',steps:koreaSteps,places:visitPlaces,cover:'/assets/travel/korea-book.webp',firstPlace:'cityhall',weatherProfile:'seoul-life-weather-2026-09-v1',activityIds:['humidity','rain_window','jangma','leaf_color','autumn_seoul','winter_wind','bungeoppang'],photoMissions:['rain_window','autumn_seoul'],assetRoot:'/assets/life/',modelManifest:'/assets/travel/models.json'},
 sg:{id:'sg',name:'travel.country.sg',timezone:'Asia/Singapore',climate:'Af',steps:singaporeSteps,places:singaporePlaces,cover:'/assets/travel/singapore-book.webp',firstPlace:'sg_marina',weatherProfile:'singapore-authored-squall-v1',activityIds:['sg_equator','sg_bay','sg_walkway','sg_food_cultures','sg_squall','sg_buttress','sg_forest'],photoMissions:['sg_bay','sg_forest'],assetRoot:'/assets/singapore/',modelManifest:'/assets/singapore/models/manifest.json'},
};
export const isSingaporePlace=(place:string)=>place.startsWith('sg_');
export const isEgyptPlace=(place:string)=>place.startsWith('eg_');
export const isNewMapCountry=(id:string):id is 'rw'|'ru'=>id==='rw'||id==='ru';
export const isNewMapPlace=(place:string)=>place.startsWith('rw_')||place.startsWith('ru_');
export const countryReleased=(id:CountryId)=>Object.hasOwn(countryDefinitions,id)&&countryDefinitions[id].released!==false;
export const isOutdoorPlace=(place:string)=>isNewMapPlace(place)||isSingaporePlace(place)||isEgyptPlace(place)||['cityhall','myeongdong','namsan','gangnam'].includes(place);
export function placeAssetUrl(place:Place){if(isNewMapPlace(place))return `${countryDefinitions[place.startsWith('rw_')?'rw':'ru'].assetRoot}${place.slice(3)}.json`;if(isEgyptPlace(place))return `/assets/egypt/${place.slice(3)}.json`;return isSingaporePlace(place)?`${countryDefinitions.sg.assetRoot}${place.slice(3)}.json`:`${countryDefinitions.kr.assetRoot}${place}.json`;}

/** Explicit local authoring preview; production builds cannot enable unfinished destinations. */
export const countryPlayable=(id:CountryId)=>countryReleased(id)||(import.meta.env.DEV&&isNewMapCountry(id)&&typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('newMapPreview')==='1');
