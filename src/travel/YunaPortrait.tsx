import {useEffect,useState} from 'react';
import type {Place} from '../life/state';
import type {QuizId} from './activities';
import type {FoodId} from './fieldGuide';

// Layout is shared by all outfits. A location selects the outfit, never the UI language.
export const yunaLooks={
 library:'original',apartment:'original',cityhall:'original',myeongdong:'original',
 cafe:'original',convenience:'original',namsan:'original',observatory:'original',gangnam:'kr-winter',
 sg_marina:'sg-rain',sg_kampong:'sg-rain',sg_rainforest:'sg-rain',
 eg_giza:'eg-sun',eg_siwa:'eg-sun',eg_cairo:'eg-sun',
 rw_kigali:'rw-hills',rw_musanze:'rw-hills',rw_kinigi:'rw-hills',
 ru_tiksi_town:'ru-winter',ru_tiksi_station:'ru-winter',ru_tiksi_tundra:'ru-summer',
} as const satisfies Record<Place,string>;
export type YunaLook=typeof yunaLooks[Place];
export const yunaSheet=(look:YunaLook)=>look==='original'?'/assets/travel/guide-expression-sheet.webp':`/assets/travel/yuna/${look}.webp`;

// Journal questions can be opened in another country or in the library.
export function quizLook(id:QuizId):YunaLook{
 if(id==='winter_wind'||id==='bungeoppang')return 'kr-winter';
 if(id.startsWith('ru_'))return id==='ru_tundra_summer'?'ru-summer':'ru-winter';
 if(id.startsWith('rw_'))return 'rw-hills';
 if(id.startsWith('sg_'))return 'sg-rain';
 if(id.startsWith('eg_'))return 'eg-sun';
 return 'original';
}

// Frames in reading order.
export const yuna={warm:0,explain:1,surprised:2,cheer:3} as const;
export function guideExpression(id:string){
 if(id==='complete'||id.endsWith('_complete')||['iced','snack','bungeoppangShape','tutorialRelation','sg_meal','sg_afterRain','eg_dates','rw_meal','ru_meal'].includes(id))return yuna.cheer;
 if(['rain','summerRain','sg_clouds','sg_squall','eg_dust_warn','rw_clouds','ru_wind'].includes(id))return yuna.surprised;
 if(id.endsWith('_arrival')||['welcome','tutorialWelcome','cafe','autumn','cityLights','sg_forest','sg_shade','eg_climate','eg_dust','eg_siwa','eg_cairo','rw_cool','rw_rain','rw_musanze','ru_shelter','ru_summer'].includes(id))return yuna.warm;
 return yuna.explain;
}

const foodExpressions={
 kr_hotteok:0,kr_gimbap:1,kr_omija:2,tea:0,bungeoppang:3,broth:0,
 sg_kaya:0,sg_chicken:1,sg_laksa:2,bandung:3,curry:1,
 eg_dates:3,eg_ful:1,eg_baladi:1,eg_water:0,eg_taameya:3,eg_koshary:2,
 rw_potato_beans:3,rw_water:0,rw_tea:0,rw_coffee:1,rw_isombe:2,rw_ugali:1,
 ru_fish_soup:0,ru_warm_water:0,ru_cream:3,ru_oladi:3,ru_salamaat:1,ru_berries:2,
} as const satisfies Record<FoodId,typeof yuna[keyof typeof yuna]>;
export const foodExpression=(food:FoodId)=>foodExpressions[food];

export function YunaPortrait({pose,look='original'}:{pose:number;look?:YunaLook}){
 const [failed,setFailed]=useState<YunaLook>();
 const sheet=yunaSheet(look);
 useEffect(()=>{
  if(look==='original')return;
  const image=new Image();
  image.onerror=()=>setFailed(look);
  image.src=sheet;
  return ()=>{image.onerror=null;};
 },[look,sheet]);
 const active=look===failed?'original':look;
 return <div key={pose} className={'travel-guide-portrait pose-'+pose} data-yuna={active}
   style={{backgroundImage:`url("${yunaSheet(active)}")`}} aria-hidden="true"/>;
}
