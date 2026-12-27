import {activeProgress,atStep,currentPlace,currentStep,freshCountry,retainTravelPhotos,type CountryProgress,type TravelAction,type TravelState} from '../state';
import {fieldJourney,fieldPhotoAvailable,activitiesDone,countryActivityIds,isPhotoMission,isQuiz,pendingActivity,quizDefinitions} from '../activities';
import {photoSubjects} from '../photo';
import {startRecovery,updateVitality,vitalityConfig} from '../comfort';
import {egyptSteps,egyptPlaces} from './story';
import {egyptLegacyObservationIds,egyptObservationIds,egyptStudies} from './observations';
import {freshEgyptProgress,validCamelPose} from './types';

/** Every Egyptian conversation belongs to an authored step. */
const knownGuide=(id:string)=>egyptSteps.some(step=>step.guide===id);
const finitePoint=(value:unknown):value is [number,number,number]=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
const validPoint=(value:unknown):value is [number,number,number]=>finitePoint(value)&&Math.abs(value[0])<260&&Math.abs(value[1])<15&&Math.abs(value[2])<200;
const validWeatherSnapshot=(v:unknown):boolean=>{
 if(!v||typeof v!=='object')return false;
 const w=v as {dateTime?:unknown;timezone?:unknown;temperatureC?:unknown;humidityPct?:unknown;sourceKind?:unknown;sourceId?:unknown;dustIntensity?:unknown};
 return w.timezone==='Africa/Cairo'&&Number.isFinite(w.temperatureC)&&typeof w.humidityPct==='number'&&Number.isFinite(w.humidityPct)&&w.humidityPct>=0&&w.humidityPct<=100&&typeof w.sourceKind==='string'&&!!w.sourceKind&&typeof w.sourceId==='string'&&!!w.sourceId&&(w.dateTime===undefined||typeof w.dateTime==='string'&&Number.isFinite(Date.parse(w.dateTime)))&&(w.dustIntensity===undefined||typeof w.dustIntensity==='number'&&Number.isFinite(w.dustIntensity)&&w.dustIntensity>=0&&w.dustIntensity<=1);
};

export function freshEgyptCountry():CountryProgress{return {...freshCountry(),egypt:freshEgyptProgress()};}
export function egyptSheltered(position:readonly number[]):boolean{return position.length>=3&&position.every(Number.isFinite)&&position[0]>=92&&position[0]<=108&&position[2]>=100&&position[2]<=112;}
export function egyptCanAct(s:TravelState):boolean{
 const r=s.eg,e=r.egypt,st=currentStep(s);if(!e||s.mode==='free'||pendingActivity(s))return false;
 if(st.guide&&!r.guides.includes(st.guide))return false;
 if(st.id==='eg_mount')return e.equipment.outfit&&e.equipment.sunglasses&&e.mount.mode==='onFoot';
 if(['eg_ride_view_a','eg_ride_view_b','eg_dust_approach'].includes(st.id))return e.mount.mode==='riding';
 if(st.id==='eg_shelter')return e.mount.mode==='riding'||e.mount.mode==='onFoot';
 if(st.id==='eg_dust_clear')return e.dust.observed&&e.mount.mode==='onFoot';
 if(st.id==='eg_follow_water')return e.irrigation.opened&&e.irrigation.seconds>=(fieldJourney(r)?10:20);
 if(st.id==='eg_return')return activitiesDone(r.activities,'eg',r.questRevision,r.fieldObservations);
 return true;
}

// An interrupted animation cannot send its completion from a disposed scene.
export function resumeCamel(progress:CountryProgress):CountryProgress{
 const egypt=progress.egypt;
 if(!egypt)return progress;
 const {mode,pose,safeFoot}=egypt.mount;
 if(mode!=='mounting'&&mode!=='dismounting')return progress;
 const next=structuredClone(progress);
 next.egypt!.mount.mode=mode==='mounting'?'onFoot':'riding';
 if(mode==='mounting'){
  const [x,y,z]=safeFoot;
  next.poses.eg_giza={position:[x,y+1.45,z],target:[pose.position[0],y+1.45,pose.position[2]]};
 }
 return next;
}

export function reduceEgypt(s:TravelState,a:TravelAction):TravelState{
 const r=s.eg,e=r.egypt;if(!e)return s;const patch=(next:CountryProgress):TravelState=>({...s,eg:next});
 if(a.type==='hub')return {...s,eg:resumeCamel(r),mode:'hub',hubIndex:0,hubPose:undefined};
 if(a.type==='restart')return {...s,mode:'country',eg:{...freshEgyptCountry(),questRevision:2,photos:r.photos}};
 if(a.type==='resume')return s.mode==='hub'&&s.hubIndex===3?{...s,mode:'country'}:s;
 if(a.type==='free')return r.complete&&egyptPlaces.includes(a.place as typeof egyptPlaces[number])?{...s,mode:'free',freePlace:a.place}:s;
 if(a.type==='camelPose'){
  if(currentPlace(s)!=='eg_giza'||!validCamelPose(a.pose)||!['onFoot','mounting','riding','dismounting'].includes(a.mode))return s;
  if(a.safeFoot!==undefined&&!validPoint(a.safeFoot))return s;
  const safe=a.safeFoot??e.mount.safeFoot;
  // Boarding/alighting callbacks carry ground metres; normal walking poses keep the legacy eye anchor.
  if(a.mode==='onFoot'&&a.safeFoot){
   const eye:[number,number,number]=[safe[0],safe[1]+1.45,safe[2]];
   return patch({...r,poses:{...r.poses,eg_giza:{position:eye,target:[eye[0]-Math.sin(a.pose.yaw),eye[1],eye[2]-Math.cos(a.pose.yaw)]}},egypt:{...e,mount:{mode:a.mode,pose:a.pose,safeFoot:safe}}});
  }
  if(a.mode===e.mount.mode&&Math.hypot(...a.pose.position.map((v,i)=>v-e.mount.pose.position[i]))<.001&&Math.abs(a.pose.yaw-e.mount.pose.yaw)<.001&&safe.every((v,i)=>v===e.mount.safeFoot[i]))return s;
  return patch({...r,egypt:{...e,mount:{mode:a.mode,pose:a.pose,safeFoot:safe}}});
 }
 if(a.type==='egyptWater')return currentPlace(s)==='eg_giza'&&egyptSheltered(a.position)?patch({...r,vitals:{...r.vitals,stamina:Math.min(100,r.vitals.stamina+vitalityConfig.egyptWaterGain),heatExposure:Math.max(0,r.vitals.heatExposure-10)},egypt:{...e,food:{...e.food,waterSips:e.food.waterSips+1}}}):s;
 if(a.type==='pose'){
  if(a.place!==currentPlace(s)||a.pose.position.length!==3||a.pose.target.length!==3||![...a.pose.position,...a.pose.target].every(Number.isFinite))return s;
  if(a.place==='eg_giza'&&e.mount.mode!=='onFoot')return s;
  return s.mode==='hub'?{...s,hubPose:a.pose}:patch({...r,poses:{...r.poses,[a.place]:a.pose}});
 }
 if(a.type==='guide')return !(knownGuide(a.id)||s.mode==='hub'&&a.id==='welcome')||r.guides.includes(a.id)?s:patch({...r,guides:[...r.guides,a.id]});
 if(a.type==='quizAnswer'){
  if(pendingActivity(s)!==a.id||r.activities[a.id].answer||!quizDefinitions[a.id].options.some(v=>v===a.answer))return s;
  return patch({...r,activities:{...r.activities,[a.id]:{status:'pending',answer:a.answer}}});
 }
 if(a.type==='quizReview'){
  if(pendingActivity(s)!==a.id||!r.activities[a.id].answer)return s;
  return patch({...r,activities:{...r.activities,[a.id]:{...r.activities[a.id],status:'complete',outcome:r.activities[a.id].answer===quizDefinitions[a.id].correct?'correct':'explained'}}});
 }
 if(a.type==='observe')return pendingActivity(s)===a.id&&isPhotoMission(a.id)?patch({...r,activities:{...r.activities,[a.id]:{status:'observed'}}}):s;
 if(a.type==='photoAccepted'){
  const p=a.photo;if((pendingActivity(s)!==a.id&&!fieldPhotoAvailable(s,a.id))||a.runId!==r.runId||!p.id||p.mission!==a.id||p.place!==currentPlace(s)||p.subject!==photoSubjects[a.id].subject||!Number.isFinite(p.minute)||p.weatherSnapshot!==undefined&&!validWeatherSnapshot(p.weatherSnapshot)||r.photos.some(v=>v.id===p.id))return s;
  return patch({...r,photos:retainTravelPhotos([...r.photos,{...p,...(p.weatherSnapshot?{weatherSnapshot:{...p.weatherSnapshot}}:{}),countryId:'eg',runId:r.runId}],r.runId),photoCompletions:{...r.photoCompletions,[a.id]:{photoId:p.id,runId:r.runId}},activities:{...r.activities,[a.id]:{status:'complete',photoId:p.id}}});
 }
 if(a.type==='photoPersisted')return patch({...r,photos:r.photos.map(p=>p.id===a.id?{...p,storage:'saved'}:p)});
 if(a.type==='photo'){
  if(s.mode==='hub'||a.place!==currentPlace(s)||typeof a.id!=='string'||!a.id||!Number.isFinite(a.minute)||a.storage!==undefined&&!['saved','session'].includes(a.storage)||a.season!==undefined&&typeof a.season!=='string'||a.weather!==undefined&&typeof a.weather!=='string'||a.weatherSnapshot!==undefined&&!validWeatherSnapshot(a.weatherSnapshot)||r.photos.some(p=>p.id===a.id))return s;
  const photo={id:a.id,place:a.place,minute:a.minute,storage:a.storage,season:a.season,weather:a.weather,...(a.weatherSnapshot?{weatherSnapshot:{...a.weatherSnapshot}}:{}),countryId:'eg' as const,runId:r.runId};
  return patch({...r,photos:retainTravelPhotos([...r.photos,photo],r.runId)});
 }
 if(a.type==='tick'){
  if(s.mode!=='country'||!Number.isFinite(a.seconds)||a.seconds<=0)return s;
  const dt=Math.min(1,a.seconds),place=currentPlace(s);if(!egyptPlaces.includes(place as typeof egyptPlaces[number]))return s;
  const sheltered=!!a.position&&e.mount.mode==='onFoot'&&egyptSheltered(a.position);
  const dust=e.dust.started?Math.min(145,e.dust.seconds+dt*(a.stormScene&&currentStep(s).id==='eg_dust_clear'&&sheltered?8:1)):0;
  const hold=e.dust.started&&!e.dust.observed&&!sheltered?Math.min(60,dust):dust;
  return patch({...r,egypt:{...e,dust:{...e.dust,seconds:hold},irrigation:{...e.irrigation,seconds:e.irrigation.opened?Math.min(30,e.irrigation.seconds+dt):0},food:{...e.food,readySeconds:e.food.ordered?Math.min(14,e.food.readySeconds+dt):0},secondsByPlace:{...e.secondsByPlace,[place]:e.secondsByPlace[place as keyof typeof e.secondsByPlace]+dt}}});
 }
 if(a.type==='exposure'){
  if(s.mode!=='country'||a.place!==currentPlace(s)||!Number.isFinite(a.seconds)||a.seconds<0||!a.position.every(Number.isFinite))return s;
  const shelter=a.place==='eg_giza'&&e.mount.mode==='onFoot'&&egyptSheltered(a.position);
  return patch({...r,vitals:updateVitality(r.vitals,a.seconds,{summer:a.place!=='eg_cairo',winter:false,indoors:shelter,shade:a.shade||shelter,fire:false,stationary:a.stationary,running:a.running&&e.mount.mode==='onFoot',coat:false,gloves:false,shadeRecoveryProfile:'arid',sunProtection:e.equipment.outfit?vitalityConfig.sunOutfitCut:0})});
 }
 if(a.type!=='completed'||a.runId!==r.runId||s.mode!=='country')return s;
 const st=currentStep(s),finishedMount=st.id==='eg_mount'&&e.mount.mode==='riding';if(st.id!==a.id||st.place!==a.place||!atStep(st,a.position)||(!finishedMount&&!egyptCanAct(s))||r.completed.includes(a.id)||a.observation!==st.observation)return s;
 if(st.observation){
  const observations=[...(r.observations??[]),st.observation];
  const next={...r,observations,...(st.observation==='eg_shade'&&st.kind==='sit'?{seated:true}:{})};
  if(egyptStudies[st.id as keyof typeof egyptStudies]?.some(p=>!observations.includes(p.id)&&!(st.id==='eg_sun_shade'&&observations.includes('eg_sun')&&['eg_sphinx','eg_stone'].includes(p.id))))return patch(next);
  const guide=egyptSteps.find(base=>base.id===st.id)?.guide;
  if(guide&&!next.guides.includes(guide))return patch(next);
  return advance(s,next,a.id);
 }
 const next=structuredClone(r),eq=next.egypt!;
 switch(a.id){
  case 'eg_climate_lesson':next.seated=false;break;
  case 'eg_prepare':if(!e.equipment.outfit){eq.equipment={outfit:true,hat:false,sunglasses:true};return patch(next);}break;
  case 'eg_mount':if(e.mount.mode!=='riding')return s;break;
  case 'eg_ride_view_b':eq.dust.started=true;break;
  case 'eg_shelter':if(e.mount.mode!=='onFoot'||!egyptSheltered(a.position))return s;eq.dust.observed=true;break;
  case 'eg_dust_clear':eq.dust.seconds=145;break;
  case 'eg_irrigate':eq.irrigation.opened=true;break;
  case 'eg_dates':if(!e.food.datesEaten){eq.food.datesEaten=true;next.vitals=startRecovery(next.vitals,'snack');return patch(next);}break;
  case 'eg_meal_order':eq.food.ordered=true;eq.food.readySeconds=14;break;
  case 'eg_meal':eq.food.mealEaten=true;next.seated=true;next.vitals=startRecovery(next.vitals,'snack');break;
  case 'eg_daily_lesson':next.seated=false;break;
  case 'eg_return':next.complete=true;break;
 }
 return advance(s,next,a.id);
}
function advance(s:TravelState,r:CountryProgress,id:string):TravelState{
 const next={...r,completed:[...r.completed,id],index:Math.min(egyptSteps.length-1,r.index+1)};
 return {...s,eg:next,mode:next.complete?'hub':s.mode,hubIndex:next.complete?0:s.hubIndex,hubPose:next.complete?undefined:s.hubPose,history:next.complete&&!s.history.some(h=>h.runId===r.runId)?[...s.history,{runId:r.runId,completedAt:new Date().toISOString()}]:s.history};
}
export function validEgypt(r:CountryProgress):boolean{
 if(!r||typeof r!=='object')return false;
 const e=r.egypt;
 if(!e||e.version!==1||typeof r.runId!=='string'||!r.runId||typeof r.complete!=='boolean'||!Number.isInteger(r.index)||r.index<0||r.index>=egyptSteps.length||!Array.isArray(r.completed)||r.completed.some((id,i)=>egyptSteps[i]?.id!==id))return false;
 if(r.completed.length!==r.index&&!(r.complete&&r.completed.length===egyptSteps.length&&r.index===egyptSteps.length-1))return false;
 if(!e.mount||!validCamelPose(e.mount.pose)||!['onFoot','mounting','riding','dismounting'].includes(e.mount.mode)||!validPoint(e.mount.safeFoot))return false;
 if(!e.equipment||![e.equipment.outfit,e.equipment.hat,e.equipment.sunglasses].every(v=>typeof v==='boolean'))return false;
 if(!e.dust||![e.dust.started,e.dust.observed].every(v=>typeof v==='boolean')||!Number.isFinite(e.dust.seconds)||e.dust.seconds<0||e.dust.seconds>145||!e.dust.started&&e.dust.seconds!==0)return false;
 if(!e.irrigation||typeof e.irrigation.opened!=='boolean'||!Number.isFinite(e.irrigation.seconds)||e.irrigation.seconds<0||e.irrigation.seconds>30||!e.irrigation.opened&&e.irrigation.seconds!==0)return false;
 if(!e.food||![e.food.ordered,e.food.mealEaten,e.food.datesEaten].every(v=>typeof v==='boolean')||!Number.isFinite(e.food.readySeconds)||e.food.readySeconds<0||e.food.readySeconds>14||!Number.isInteger(e.food.waterSips)||e.food.waterSips<0||!e.food.ordered&&(e.food.readySeconds!==0||e.food.mealEaten))return false;
 if(!e.secondsByPlace||!egyptPlaces.every(place=>Number.isFinite(e.secondsByPlace[place])&&e.secondsByPlace[place]>=0))return false;
 if(!r.activities||!r.photoCompletions)return false;
 const v=r.vitals;
 if(!v||![v.stamina,v.heatExposure,v.coldExposure].every(n=>Number.isFinite(n)&&n>=0&&n<=100)||!Number.isFinite(v.recoveryRemaining)||v.recoveryRemaining<0||!['snack','hotDrink',null].includes(v.recoveryKind)||typeof v.low!=='boolean'||typeof v.runLocked!=='boolean')return false;
 if(!Array.isArray(r.observations)||new Set(r.observations).size!==r.observations.length||r.observations.some(id=>!egyptObservationIds.includes(id)&&!egyptLegacyObservationIds.includes(id)))return false;
 if(!Array.isArray(r.guides)||new Set(r.guides).size!==r.guides.length||r.guides.some(id=>!knownGuide(id)&&id!=='welcome'))return false;
 if(r.restVisit!==undefined||!r.poses||typeof r.poses!=='object'||!Object.entries(r.poses).every(([place,p])=>egyptPlaces.includes(place as typeof egyptPlaces[number])&&p&&validPoint(p.position)&&finitePoint(p.target)))return false;
 if(!Array.isArray(r.photos)||r.photos.some(p=>!p||typeof p.id!=='string'||!p.id||!Number.isFinite(p.minute)||!egyptPlaces.includes(p.place as typeof egyptPlaces[number])||p.countryId!==undefined&&p.countryId!=='eg'||p.storage!==undefined&&!['saved','session'].includes(p.storage)||p.season!==undefined&&typeof p.season!=='string'||p.weather!==undefined&&typeof p.weather!=='string'||p.weatherSnapshot!==undefined&&!validWeatherSnapshot(p.weatherSnapshot)))return false;
 if(!countryActivityIds('eg').every(id=>{
  const a=r.activities[id];if(!a||!['pending','complete','observed','legacy'].includes(a.status))return false;
  if(isPhotoMission(id)){const receipt=r.photoCompletions[id];return a.status!=='complete'||!!receipt&&typeof receipt.photoId==='string'&&receipt.photoId===a.photoId&&receipt.runId===r.runId;}
  return a.status!=='observed'&&(!a.answer||isQuiz(id)&&quizDefinitions[id].options.some(answer=>answer===a.answer))&&(a.status!=='complete'||!!a.answer&&['correct','explained'].includes(a.outcome??''));
 }))return false;
 return !r.complete||r.completed.length===egyptSteps.length&&activitiesDone(r.activities,'eg',r.questRevision,r.fieldObservations);
}
