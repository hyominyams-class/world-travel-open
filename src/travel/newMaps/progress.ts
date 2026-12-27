import {freshCountry,currentPlace,currentStep,atStep,retainTravelPhotos,type CountryProgress,type TravelState,type TravelAction} from '../state';
import {countryDefinitions} from '../countries';
import {hubSteps} from '../story';
import {fieldJourney,fieldPhotoAvailable,activitiesDone,pendingActivity,isPhotoMission,quizDefinitions} from '../activities';
import {photoSubjects} from '../photo';
import {updateVitality,startRecovery} from '../comfort';
import {protectionAt} from '../../life/roomVolumes';
import {newMapRooms} from './rooms';
import {advanceEvent,freshEvent,startEvent,skipEvent,presentationReady,validEvent,rainTiming,driftTiming} from './authoredEvent';
import {rwandaWeather,russiaWeather} from './weather';
import {newMapClimateAt,climateClothing} from './climate';
import type {NewMapCountry,RwandaProgress,RussiaProgress} from './types';

export const freshRwanda=():RwandaProgress=>({version:1,visit:'rw_city_dry',rain:freshEvent(),presentations:{},lightJacket:false,meal:{ordered:false,paid:false,tray:'counter',bites:0,cleaned:false}});
export const freshRussia=():RussiaProgress=>({version:1,visit:'ru_winter_twilight',drift:freshEvent(),presentations:{},meal:{ordered:false,served:false,bites:0,cleaned:false},warmCup:{placement:'table',sips:0},winterKit:{coat:false,gloves:false,storedForSummer:false}});
export function freshNewMapCountry(country:NewMapCountry):CountryProgress {return {...freshCountry(),...(country==='rw'?{rwanda:freshRwanda()}:{russia:freshRussia()})};}
export function newMapPresentations(s:TravelState){return s.activeCountry==='rw'?s.rw.rwanda!.presentations:s.ru.russia!.presentations;}
export function newMapCanAct(s:TravelState):boolean {
 if(s.mode!=='country')return false;
 const r=s[s.activeCountry],step=currentStep(s),rw=r.rwanda,ru=r.russia;
 if(step.presentationPolicy==='actionThenGuide'){
  if(newMapPresentations(s)[step.id])return false;
  if(step.id==='rw_shelter_view')return presentationReady(rw!.rain,rainTiming);
  if(step.id==='ru_shelter_view')return presentationReady(ru!.drift,driftTiming);
  return true;
 }
 if(pendingActivity(s)||step.guide&&!r.guides.includes(step.guide))return false;
 if(step.id==='rw_meal_pay')return !!rw?.meal.ordered;
 if(step.id==='rw_meal_pick')return !!rw?.meal.paid&&rw.meal.tray==='counter';
 if(step.id==='rw_meal_table')return rw?.meal.tray==='hands';
 if(step.id==='rw_meal_eat')return r.seated&&rw?.meal.tray==='table'&&rw.meal.bites===0;
 if(step.id==='ru_meal_eat')return r.seated&&!!ru?.meal.served&&ru.meal.bites===0;
 if(step.id==='ru_drink_pick')return r.seated&&(ru?.meal.bites===1||r.fieldRest==='water')&&ru?.warmCup.placement==='table';
 if(step.id==='ru_drink_sip')return r.seated&&ru?.warmCup.placement==='hand'&&ru.warmCup.sips===0;
 if(step.id==='ru_drink_return')return ru?.warmCup.placement==='hand'&&ru.warmCup.sips===1;
 if(step.id==='rw_shelter_leave')return !!rw?.rain.completed;
 if(step.id==='ru_to_station')return !!ru?.drift.completed&&!r.seated&&!!ru.meal.cleaned&&(r.fieldRest==='meal'||ru.warmCup.placement==='returned');
 if(step.id==='rw_return'||step.id==='ru_return')return activitiesDone(r.activities,s.activeCountry,r.questRevision,r.fieldObservations)&&!r.seated&&(rw?rw.meal.cleaned&&rw.meal.tray==='returned':!!ru?.meal.cleaned&&(r.fieldRest==='meal'||ru.warmCup.placement==='returned'));
 return true;
}
function advance(s:TravelState):TravelState {
 const id=s.activeCountry as NewMapCountry,r=s[id],step=currentStep(s),steps=countryDefinitions[id].steps;
 if(r.completed.includes(step.id))return s;
 const complete=r.index===steps.length-1;
 const next={...r,index:Math.min(steps.length-1,r.index+1),completed:[...r.completed,step.id],complete,pendingMapAction:undefined};
 return {...s,[id]:next,mode:complete?'hub':s.mode,hubIndex:complete?0:s.hubIndex,hubPose:complete?undefined:s.hubPose,history:complete&&!s.history.some(h=>h.runId===r.runId)?[...s.history,{runId:r.runId,completedAt:new Date().toISOString()}]:s.history};
}
/** Complete a presentation/talk only after its recorded question and final guide page. */
function settleConversation(s:TravelState):TravelState {
 const step=currentStep(s),r=s[s.activeCountry];
 const presented=step.presentationPolicy==='actionThenGuide'&&!!newMapPresentations(s)[step.id];
 const talk=step.id==='rw_meal_talk'||step.id==='ru_summary';
 return (presented||talk)&&(!step.guide||r.guides.includes(step.guide))&&!pendingActivity(s)?advance(s):s;
}
export function reduceNewMap(s:TravelState,a:TravelAction):TravelState {
 const id=s.activeCountry as NewMapCountry,r=s[id],step=currentStep(s),patch=(next:CountryProgress):TravelState=>({...s,[id]:next});
 if(a.type==='hub')return {...s,mode:'hub',hubIndex:0,hubPose:undefined,[id]:{...r,pendingMapAction:undefined}};
 if(a.type==='resume')return s.mode==='hub'&&s.hubIndex===3?{...s,mode:'country'}:s;
 if(a.type==='restart')return {...s,mode:'country',[id]:{...freshNewMapCountry(id),questRevision:2,photos:r.photos}};
 if(a.type==='free')return r.complete&&countryDefinitions[id].places.includes(a.place)?{...s,mode:'free',freePlace:a.place}:s;
 if(a.type==='pose'){
  if(a.place!==currentPlace(s)||a.pose.position.length!==3||a.pose.target.length!==3||![...a.pose.position,...a.pose.target].every(Number.isFinite))return s;
  return s.mode==='hub'?{...s,hubPose:a.pose}:patch({...r,poses:{...r.poses,[a.place]:a.pose}});
 }
 if(a.type==='photoPersisted')return patch({...r,photos:r.photos.map(p=>p.id===a.id?{...p,storage:'saved'}:p)});
 if(s.mode==='hub'){
  if(a.type==='guide'&&a.id===step.guide&&!r.guides.includes(a.id))return patch({...r,guides:[...r.guides,a.id]});
  return s;
 }
 if(a.type==='photo')return a.place===currentPlace(s)&&a.id&&Number.isFinite(a.minute)&&!r.photos.some(p=>p.id===a.id)?patch({...r,photos:retainTravelPhotos([...r.photos,{...a,countryId:id,runId:r.runId}],r.runId)}):s;
 if(s.mode!=='country'&&!(a.type==='photoAccepted'&&fieldPhotoAvailable(s,a.id)))return s;
 if(a.type==='newMapActionStarted'){
  if(a.countryId!==id||a.runId!==r.runId||a.id!==step.id||a.place!==step.place||!Number.isSafeInteger(a.nonce)||a.nonce<=0||!atStep(step,a.position)||!newMapCanAct(s)||r.pendingMapAction)return s;
  return patch({...r,pendingMapAction:{stepId:a.id,nonce:a.nonce,runId:a.runId,countryId:id}});
 }
 if(a.type==='newMapActionCancelled')return r.pendingMapAction?.nonce===a.nonce?patch({...r,pendingMapAction:undefined}):s;
 if(a.type==='scenePresented'){
  const token=r.pendingMapAction;
  if(!['complete','skipped'].includes(a.result)||a.countryId!==id||a.runId!==r.runId||a.id!==step.id||a.place!==step.place||!atStep(step,a.position)||step.presentationPolicy!=='actionThenGuide'||!token||a.nonce!==token.nonce||newMapPresentations(s)[step.id])return s;
  const next=structuredClone(r);next.pendingMapAction=undefined;
  const ext=id==='rw'?next.rwanda!:next.russia!;ext.presentations[step.id]=a.result;
  const observation=step.id==='rw_volcano_view'?'rw_volcanoes':step.id==='ru_tundra_view'?'ru_summer_tundra':undefined;
  if(fieldJourney(next)&&observation&&!next.fieldObservations?.includes(observation))next.fieldObservations=[...(next.fieldObservations??[]),observation];
  if(step.id==='rw_shelter_view')next.rwanda!.rain=skipEvent(next.rwanda!.rain,rainTiming);
  if(step.id==='ru_shelter_view')next.russia!.drift=skipEvent(next.russia!.drift,driftTiming);
  return settleConversation(patch(next));
 }
 if(a.type==='guide'){
  if(step.guide!==a.id||r.guides.includes(a.id)||step.presentationPolicy==='actionThenGuide'&&!newMapPresentations(s)[step.id])return s;
  return settleConversation(patch({...r,guides:[...r.guides,a.id]}));
 }
 if(a.type==='quizAnswer'){
  if(step.presentationPolicy==='actionThenGuide'&&!newMapPresentations(s)[step.id]||pendingActivity(s)!==a.id||r.activities[a.id].answer||!quizDefinitions[a.id].options.some(v=>v===a.answer))return s;
  return patch({...r,activities:{...r.activities,[a.id]:{status:'pending',answer:a.answer}}});
 }
 if(a.type==='quizReview'){
  if(pendingActivity(s)!==a.id||!r.activities[a.id].answer)return s;
  return settleConversation(patch({...r,activities:{...r.activities,[a.id]:{...r.activities[a.id],status:'complete',outcome:r.activities[a.id].answer===quizDefinitions[a.id].correct?'correct':'explained'}}}));
 }
 if(a.type==='observe')return pendingActivity(s)===a.id&&isPhotoMission(a.id)?patch({...r,activities:{...r.activities,[a.id]:{status:'observed'}}}):s;
 if(a.type==='photoAccepted'){
  const p=a.photo;if((pendingActivity(s)!==a.id&&!fieldPhotoAvailable(s,a.id))||a.runId!==r.runId||p.countryId!==undefined&&p.countryId!==id||p.runId!==undefined&&p.runId!==r.runId||!p.id||p.mission!==a.id||p.place!==currentPlace(s)||p.subject!==photoSubjects[a.id].subject||!Number.isFinite(p.minute)||r.photos.some(v=>v.id===p.id))return s;
  return patch({...r,photos:retainTravelPhotos([...r.photos,{...p,countryId:id,runId:r.runId}],r.runId),photoCompletions:{...r.photoCompletions,[a.id]:{photoId:p.id,runId:r.runId}},activities:{...r.activities,[a.id]:{status:'complete',photoId:p.id}}});
 }
 if(a.type==='tick'){
  if(!a.position||a.position.length!==3||!a.position.every(Number.isFinite))return s;
  const protection=protectionAt(newMapRooms[currentPlace(s)]??[],a.position),presenting=!!r.pendingMapAction&&step.presentationPolicy==='actionThenGuide';
  const args={seconds:a.seconds,paused:false,sheltered:id==='rw'?protection.blocksRain:protection.indoors,presenting,peakVisible:presenting&&!!a.stormScene};
  const event=id==='rw'?r.rwanda!.rain:r.russia!.drift,timing=id==='rw'?rainTiming:driftTiming;
  let next=advanceEvent(event,timing,args);
  // Two bounded samples compress only the sheltered wait before the camera begins.
  if(fieldJourney(r)&&args.sheltered&&['rw_shelter_view','ru_shelter_view'].includes(step.id)&&!presentationReady(event,timing))next=advanceEvent(next,timing,args);
  return id==='rw'?patch({...r,rwanda:{...r.rwanda!,rain:next}}):patch({...r,russia:{...r.russia!,drift:next}});
 }
 if(a.type==='exposure'){
  if(a.place!==currentPlace(s)||a.position.length!==3||!a.position.every(Number.isFinite)||!Number.isFinite(a.seconds)||a.seconds<=0)return s;
  const protection=protectionAt(newMapRooms[a.place]??[],a.position),drain=newMapClimateAt(id,r,a.place,a.position).drain;
  const vitals=updateVitality(r.vitals,Math.min(.25,a.seconds),{summer:false,winter:false,indoors:protection.indoors,shade:a.shade,fire:false,stationary:a.stationary,running:a.running,coat:r.coat,gloves:r.gloves,climateDrainPerSecond:drain,climateCause:'cold'});
  // Tiksi before the coat is on: the cold stops at a floor (see climateClothing.arcticCoatFloor).
  const floor=id==='ru'&&drain>0&&!r.russia!.winterKit.coat?Math.min(r.vitals.stamina,climateClothing.arcticCoatFloor):0;
  return patch({...r,vitals:vitals.stamina<floor?{...vitals,stamina:floor}:vitals});
 }
 if(a.type!=='completed'||a.runId!==r.runId||a.id!==step.id||a.place!==step.place||!atStep(step,a.position)||!newMapCanAct(s)||!r.pendingMapAction||a.nonce!==r.pendingMapAction.nonce||step.presentationPolicy==='actionThenGuide')return s;
 const next=structuredClone(r),rw=next.rwanda,ru=next.russia;
 switch(a.id){
  case 'rw_to_musanze':rw!.visit='rw_highland_morning';break;
  case 'rw_to_kinigi':rw!.visit='rw_highland_shower';break;
  case 'rw_meal_order':rw!.meal.ordered=true;break;
  case 'rw_meal_pay':rw!.meal.paid=true;break;
  case 'rw_meal_pick':rw!.meal.tray='hands';break;
  case 'rw_meal_table':rw!.meal.tray='table';break;
  case 'rw_meal_sit':case 'ru_meal_sit':next.seated=true;if(ru)ru.meal.served=true;break;
  case 'rw_meal_eat':rw!.meal.bites=1;next.vitals=startRecovery(next.vitals,'snack');break;
  case 'rw_meal_tidy':rw!.meal.cleaned=true;rw!.meal.tray='returned';break;
  case 'rw_meal_stand':case 'ru_meal_stand':next.seated=false;break;
  case 'rw_layer':rw!.lightJacket=true;break;
  case 'rw_clouds':rw!.rain=startEvent(rw!.rain);break;
  case 'ru_coat':ru!.winterKit.coat=true;next.coat=true;break;
  case 'ru_gloves':ru!.winterKit.gloves=true;next.gloves=true;break;
  case 'ru_wind_warning':ru!.drift=startEvent(ru!.drift);break;
  case 'ru_meal_order':ru!.meal.ordered=true;break;
  case 'ru_meal_eat':ru!.meal.bites=1;next.vitals=startRecovery(next.vitals,'snack');break;
  case 'ru_drink_pick':ru!.warmCup.placement='hand';break;
  case 'ru_drink_sip':ru!.warmCup.sips=1;break;
  case 'ru_drink_return':ru!.warmCup.placement='returned';break;
  case 'ru_meal_tidy':ru!.meal.cleaned=true;break;
  case 'ru_winter_photo':
   if(fieldJourney(next)&&!next.fieldObservations?.includes('ru_winter_coast'))next.fieldObservations=[...(next.fieldObservations??[]),'ru_winter_coast'];
   break;
  case 'ru_to_summer':ru!.visit='ru_summer_light';ru!.winterKit={coat:false,gloves:false,storedForSummer:true};next.coat=false;next.gloves=false;next.seated=false;break;
 }
 return advance(patch(next));
}

export function validNewMapCountry(value:unknown,id:NewMapCountry):value is CountryProgress {
 if(!value||typeof value!=='object')return false;
 const r=value as CountryProgress,steps=countryDefinitions[id].steps,ext=id==='rw'?r.rwanda:r.russia;
 if(!ext||ext.version!==1||typeof r.runId!=='string'||!r.runId||!Number.isInteger(r.index)||r.index<0||r.index>=steps.length||!Array.isArray(r.completed)||typeof r.complete!=='boolean')return false;
 if(r.completed.length!==(r.complete?steps.length:r.index)||r.complete&&r.index!==steps.length-1||r.completed.some((v,i)=>steps[i]?.id!==v))return false;
 if(!r.vitals||![r.vitals.stamina,r.vitals.heatExposure,r.vitals.coldExposure].every(n=>Number.isFinite(n)&&n>=0&&n<=100)||!Number.isFinite(r.vitals.recoveryRemaining)||r.vitals.recoveryRemaining<0||!['snack','hotDrink',null].includes(r.vitals.recoveryKind)||typeof r.vitals.low!=='boolean'||typeof r.vitals.runLocked!=='boolean')return false;
 if(!r.poses||typeof r.poses!=='object'||!Object.entries(r.poses).every(([p,v])=>countryDefinitions[id].places.includes(p as typeof steps[number]['place'])&&v&&v.position.length===3&&v.target.length===3&&[...v.position,...v.target].every(Number.isFinite)))return false;
 if(!r.activities||!r.photoCompletions||!Array.isArray(r.photos)||!r.photos.every(p=>p&&typeof p.id==='string'&&countryDefinitions[id].places.includes(p.place)&&Number.isFinite(p.minute)&&(!p.countryId||p.countryId===id)))return false;
 if(!Array.isArray(r.guides)||!r.guides.every(g=>steps.some(st=>st.guide===g)||hubSteps.some(st=>st.guide===g)))return false;
 if(!ext.presentations||typeof ext.presentations!=='object'||Array.isArray(ext.presentations)||!Object.entries(ext.presentations).every(([key,result])=>steps.some((st,i)=>st.id===key&&st.presentationPolicy==='actionThenGuide'&&i<=r.index)&&(result==='complete'||result==='skipped')))return false;
 for(const activity of countryDefinitions[id].activityIds){
  const record=r.activities[activity];if(!record||!['pending','observed','complete'].includes(record.status))return false;
  if(isPhotoMission(activity)){if(record.status==='complete'&&(r.photoCompletions[activity]?.photoId!==record.photoId||r.photoCompletions[activity]?.runId!==r.runId))return false;}
  else{const quiz=quizDefinitions[activity as keyof typeof quizDefinitions];if(record.status==='observed'||record.answer!==undefined&&!quiz.options.some(o=>o===record.answer)||record.status==='complete'&&(!record.answer||record.outcome!==(record.answer===quiz.correct?'correct':'explained')))return false;}
 }
 const has=(step:string)=>r.completed.includes(step);
 if(r.seated!==(has(id+'_meal_sit')&&!has(id+'_meal_stand')))return false;
 if(r.pendingMapAction&&(r.pendingMapAction.countryId!==id||r.pendingMapAction.runId!==r.runId||r.pendingMapAction.stepId!==steps[r.index].id||!Number.isSafeInteger(r.pendingMapAction.nonce)||r.pendingMapAction.nonce<=0))return false;
 if(id==='rw'){
  const e=r.rwanda!;
  if(r.russia||!validEvent(e.rain,rainTiming)||e.rain.started!==has('rw_clouds')||e.lightJacket!==has('rw_layer')||e.visit!==(has('rw_to_kinigi')?'rw_highland_shower':has('rw_to_musanze')?'rw_highland_morning':'rw_city_dry'))return false;
  if(e.meal?.waterDrunk!==undefined&&(e.meal.waterDrunk!==true||!has('rw_meal_sit')))return false;
  if(!e.meal||e.meal.ordered!==has('rw_meal_order')||e.meal.paid!==has('rw_meal_pay')||e.meal.bites!==(has('rw_meal_eat')?1:0)||e.meal.cleaned!==has('rw_meal_tidy')||e.meal.tray!==(has('rw_meal_tidy')?'returned':has('rw_meal_table')?'table':has('rw_meal_pick')?'hands':'counter'))return false;
 }else{
  const e=r.russia!,summer=has('ru_to_summer');
  if(r.rwanda||!validEvent(e.drift,driftTiming)||e.drift.started!==has('ru_wind_warning')||e.visit!==(summer?'ru_summer_light':'ru_winter_twilight'))return false;
  if(!e.winterKit||e.winterKit.storedForSummer!==summer||e.winterKit.coat!==(!summer&&has('ru_coat'))||e.winterKit.gloves!==(!summer&&has('ru_gloves'))||r.coat!==e.winterKit.coat||r.gloves!==e.winterKit.gloves)return false;
  if(r.fieldRest==='water'&&!has('ru_meal_eat')||r.fieldRest==='meal'&&!has('ru_drink_return'))return false;
  if(!e.meal||e.meal.ordered!==has('ru_meal_order')||e.meal.served!==has('ru_meal_sit')||e.meal.bites!==(has('ru_meal_eat')&&r.fieldRest!=='water'?1:0)||e.meal.cleaned!==has('ru_meal_tidy'))return false;
  if(!e.warmCup||e.warmCup.sips!==(has('ru_drink_sip')&&r.fieldRest!=='meal'?1:0)||e.warmCup.placement!==(r.fieldRest==='meal'?'table':has('ru_drink_return')?'returned':has('ru_drink_pick')?'hand':'table'))return false;
 }
 return !r.complete||activitiesDone(r.activities,id,r.questRevision,r.fieldObservations);
}
