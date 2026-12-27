import {cultureFoods} from './culture/index.generated';
import type { CountryId } from './countries';
import type { Place } from '../life/state';
import type { MessageKey } from '../i18n';
import photoLedger from '../../data/sources/field-guide-photos.json';
export type FoodId=keyof typeof cultureFoods|'rw_potato_beans'|'rw_water'|'ru_fish_soup'|'ru_warm_water'|'bandung'|'curry'|'tea'|'bungeoppang'|'broth'|'eg_dates'|'eg_ful'|'eg_baladi'|'eg_water';
export interface FoodEntry {id:FoodId;country:CountryId;image:string;name:MessageKey;detail:MessageKey;}
const food=(id:FoodId,country:CountryId,file:string):FoodEntry=>({id,country,image:`/assets/travel/field-guide/food/${file}-v1.webp`,name:`travel.food.${id}.name`,detail:`travel.food.${id}.detail`});
/** Every offered food has a named, localized photograph-style illustration.
 * New cities register their food here instead of reusing another city's art. */
export const regionalFoods=Object.entries(cultureFoods).map(([id,country])=>food(id as FoodId,country,id));
export const foods:Record<FoodId,FoodEntry>={...Object.fromEntries(regionalFoods.map(item=>[item.id,item])) as Record<keyof typeof cultureFoods,FoodEntry>,rw_potato_beans:food('rw_potato_beans','rw','rw_potato_beans'),rw_water:food('rw_water','rw','rw_water'),ru_fish_soup:food('ru_fish_soup','ru','ru_fish_soup'),ru_warm_water:food('ru_warm_water','ru','ru_warm_water'),bandung:food('bandung','sg','bandung'),curry:food('curry','sg','curry-puff'),tea:food('tea','kr','peach-iced-tea'),bungeoppang:food('bungeoppang','kr','bungeoppang'),broth:food('broth','kr','eomuk-broth'),eg_dates:food('eg_dates','eg','egypt-dates'),eg_ful:food('eg_ful','eg','egypt-ful'),eg_baladi:food('eg_baladi','eg','egypt-baladi'),eg_water:food('eg_water','eg','egypt-water')};
export function foodForAction(country:CountryId,id:string):FoodId|undefined {
 if(country==='rw')return id.startsWith('rw_meal')?'rw_potato_beans':undefined;
 if(country==='ru')return id.startsWith('ru_drink')?'ru_warm_water':id.startsWith('ru_meal')?'ru_fish_soup':undefined;
 if(country==='eg')return id==='eg_dates'?'eg_dates':['eg_meal','eg_meal_order','eg_daily_lesson'].includes(id)?'eg_ful':id==='egyptWater'?'eg_water':undefined;
 if(country==='sg')return ['sg_drink_pick','sg_drink_table','sg_sit','sg_drink','sg_drink_down'].includes(id)?'bandung':['sg_snack_pick','sg_eat','sg_tidy'].includes(id)?'curry':undefined;
 if(id.startsWith('hotDrink'))return 'broth';
 if(id.startsWith('coffee_')||id==='order')return 'tea';
 if(id.startsWith('snack_'))return 'bungeoppang';
}
export const orderFoods=(country:CountryId,action:string):readonly FoodId[]=>country==='rw'?['rw_potato_beans','rw_water']:country==='ru'?['ru_fish_soup','ru_warm_water']:country==='eg'?['eg_ful','eg_baladi']:country==='sg'?['bandung','curry']:action==='order'?['tea']:['bungeoppang'];
const placeDefinitions=[
 ['rw-kigali-skyline','rw_kigali','rw','rwKigali'],['rw-musanze-street','rw_musanze','rw','rwMusanze'],['rw-kinigi-sabyinyo','rw_kinigi','rw','rwKinigi'],
 ['ru-tiksi-town-panorama','ru_tiksi_town','ru','ruTiksi'],['ru-tiksi-station','ru_tiksi_station','ru','ruStation'],['ru-tiksi-tundra','ru_tiksi_tundra','ru','ruTundra'],['ru-tiksi-caf','ru_tiksi_station','ru','ruCaf'],
 ['egypt-sphinx-front','eg_giza','eg','eg.sphinx'],
 ['egypt-giza-pyramids','eg_giza','eg','eg.giza'],['egypt-siwa-palms','eg_siwa','eg','eg.siwa'],['egypt-cairo-street','eg_cairo','eg','eg.cairo'],
 ['cityhall-plaza','cityhall','kr','cityhall'],['tower-day-flickr','namsan','kr','namsan'],['myeongdong-street-01','myeongdong','kr','myeongdong'],
 ['marina-merlion-axadem-waterfront','sg_marina','sg','merlion'],['kampong-glam-bussorah-axis','sg_kampong','sg','kampong'],['kampong-glam-kandahar-facade','sg_kampong','sg','shophouse'],['botanic-rainforest','sg_rainforest','sg','forest'],
 ['gangnam-station-street','gangnam','kr','gangnam'],
 ['autumn-park','namsan','kr','autumnPark'],['tower-sunset','namsan','kr','towerSunset'],
 ['marina-cbd-merlion-skyline','sg_marina','sg','marinaSkyline'],['kampong-glam-gareth-street','sg_kampong','sg','kampongStreet'],
] as const;
export const placePhotos=placeDefinitions.map(([id,place,country,key])=>{
 const photo=photoLedger.photos.find(p=>p.id===id)!;
 return {...photo,place:place as Place,country:country as CountryId,name:(key.startsWith('eg.')?`travel.eg.field.${key.slice(3)}`:`travel.field.${key}`) as MessageKey,detail:(key.startsWith('eg.')?`travel.eg.field.${key.slice(3)}.detail`:`travel.field.${key}.detail`) as MessageKey};
});
export const photoForPlace=(place:Place)=>placePhotos.find(p=>place==='eg_giza'
 ?p.id==='egypt-giza-pyramids':p.place===(place==='observatory'?'namsan':place));
export const guidePhotos:Record<string,readonly string[]>={
 eg_arrival:['egypt-giza-pyramids'],eg_pyramids:['egypt-giza-pyramids'],
 eg_siwa:['egypt-siwa-palms'],eg_spring:['egypt-siwa-palms'],eg_water:['egypt-siwa-palms'],eg_layers:['egypt-siwa-palms'],eg_cairo:['egypt-cairo-street'],
 namsan:['tower-day-flickr'],sg_shade:['marina-cbd-merlion-skyline'],sg_roots:['botanic-rainforest'],
 rw_cool:['rw-kinigi-sabyinyo'],rw_clouds:['rw-kinigi-sabyinyo'],ru_arrival:['ru-tiksi-town-panorama'],
 rw_arrival:['rw-kigali-skyline'],rw_highland:['rw-kigali-skyline'],rw_musanze:['rw-musanze-street'],rw_farming:['rw-musanze-street'],rw_landscape:['rw-kinigi-sabyinyo'],ru_winter:['ru-tiksi-town-panorama'],ru_station:['ru-tiksi-station'],ru_weather:['ru-tiksi-caf'],ru_summer:['ru-tiksi-tundra'],ru_tundra:['ru-tiksi-tundra'],
 heat:['cityhall-plaza'],summerRain:['myeongdong-street-01'],autumn:['tower-day-flickr'],autumnLeaves:['autumn-park'],cityLights:['tower-sunset'],
 sg_arrival:['marina-cbd-merlion-skyline'],sg_merlion:['marina-merlion-axadem-waterfront'],sg_kampong:['kampong-glam-bussorah-axis'],
 sg_arcade:['kampong-glam-kandahar-facade'],sg_afterRain:['kampong-glam-gareth-street'],sg_forest:['botanic-rainforest'],
};
export function guideMedia(guide:string|undefined,_place?:Place,rest?:'meal'|'water'):{food?:FoodId;photo?:typeof placePhotos[number]}|undefined {
 if(guide==='rw_meal')return {food:'rw_potato_beans'};
 if(guide==='ru_meal')return {food:rest==='water'?'ru_warm_water':'ru_fish_soup'};
 if(guide==='eg_dates')return {food:'eg_dates'};
 if(guide==='eg_meal')return {food:'eg_ful'};
 if(guide==='sg_meal')return {food:'bandung'};
 if(guide==='sg_food')return {food:'curry'};
 if(guide==='cafe'||guide==='iced')return {food:'tea'};
 if(guide==='bungeoppangShape')return {food:'bungeoppang'};
 const photo=(guidePhotos[guide??'']??[]).map(id=>placePhotos.find(p=>p.id===id)).find(Boolean);
 return photo?{photo}:undefined;
}
