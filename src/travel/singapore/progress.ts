import { activeProgress, atStep, currentPlace, currentStep, freshCountry, retainTravelPhotos, type CountryProgress, type TravelAction, type TravelState } from '../state';
import { fieldPhotoAvailable,activitiesDone, countryActivityIds, isPhotoMission, isQuiz, pendingActivity, quizDefinitions } from '../activities';
import { photoSubjects } from '../photo';
import { singaporeSteps, singaporePlaces, singaporeStepsV7 } from './story';
import { startRecovery, updateVitality } from '../comfort';
import { singaporeWeather, SQUALL_TIMING, SQUALL_VISIT_SECONDS } from './weather';

export function singaporeCanAct(s:TravelState):boolean {
 if(s.mode==='free'||pendingActivity(s))return false;
 const r=s.sg,st=currentStep(s),id=st.id;
 // Yuna explains first; the action waits until the step's conversation has been read.
 if(st.guide&&!r.guides.includes(st.guide))return false;
 if(id==='sg_squall')return r.rainSeconds>=SQUALL_TIMING.heavy;
 if(id==='sg_drink_pick')return r.coffee.paid;
 if(id==='sg_return')return activitiesDone(r.activities,'sg',r.questRevision,r.fieldObservations);
 return true;
}
export function reduceSingapore(s:TravelState,a:TravelAction):TravelState {
 const r=s.sg,patch=(next:CountryProgress):TravelState=>({...s,sg:next});
 if(a.type==='hub')return {...s,mode:'hub',hubIndex:0,hubPose:undefined};
 if(a.type==='resume')return s.mode==='hub'&&s.hubIndex===3?{...s,mode:'country'}:s;
 if(a.type==='restart')return {...s,mode:'country',sg:{...freshCountry(),questRevision:2,photos:r.photos}};
 if(a.type==='free')return r.complete&&singaporePlaces.includes(a.place as typeof singaporePlaces[number])?{...s,mode:'free',freePlace:a.place}:s;
 if(a.type==='pose'){
  if(a.place!==currentPlace(s)||a.pose.position.length!==3||a.pose.target.length!==3||![...a.pose.position,...a.pose.target].every(Number.isFinite))return s;
  return s.mode==='hub'?{...s,hubPose:a.pose}:s.mode==='free'?s:patch({...r,poses:{...r.poses,[a.place]:a.pose}});
 }
 if(a.type==='guide')return r.guides.includes(a.id)?s:patch({...r,guides:[...r.guides,a.id]});
 if(a.type==='quizAnswer'){
  if(pendingActivity(s)!==a.id||r.activities[a.id].answer||!quizDefinitions[a.id].options.some(v=>v===a.answer))return s;
  return patch({...r,activities:{...r.activities,[a.id]:{status:'pending',answer:a.answer}}});
 }
 if(a.type==='quizReview'){
  if(pendingActivity(s)!==a.id||!r.activities[a.id].answer)return s;
  return patch({...r,activities:{...r.activities,[a.id]:{...r.activities[a.id],status:'complete',outcome:r.activities[a.id].answer===quizDefinitions[a.id].correct?'correct':'explained'}}});
 }
 if(a.type==='observe')return pendingActivity(s)===a.id?patch({...r,activities:{...r.activities,[a.id]:{status:'observed'}}}):s;
 if(a.type==='photoAccepted'){
  const p=a.photo;if((pendingActivity(s)!==a.id&&!fieldPhotoAvailable(s,a.id))||a.runId!==r.runId||!p.id||p.mission!==a.id||p.place!==currentPlace(s)||p.subject!==photoSubjects[a.id].subject||!Number.isFinite(p.minute)||r.photos.some(v=>v.id===p.id))return s;
  return patch({...r,photos:retainTravelPhotos([...r.photos,{...p,countryId:'sg',runId:r.runId}],r.runId),photoCompletions:{...r.photoCompletions,[a.id]:{photoId:p.id,runId:r.runId}},activities:{...r.activities,[a.id]:{status:'complete',photoId:p.id}}});
 }
 if(a.type==='photoPersisted')return patch({...r,photos:r.photos.map(p=>p.id===a.id?{...p,storage:'saved'}:p)});
 if(a.type==='photo')return s.mode!=='hub'&&a.place===currentPlace(s)&&a.id&&Number.isFinite(a.minute)&&!r.photos.some(p=>p.id===a.id)?patch({...r,photos:retainTravelPhotos([...r.photos,{id:a.id,place:a.place,minute:a.minute,storage:a.storage,countryId:'sg',runId:r.runId,season:a.season,weather:a.weather,...(a.weatherSnapshot?{weatherSnapshot:{...a.weatherSnapshot}}:{})}],r.runId)}):s;
 // Singapore's squall is met under the five-foot way, so no umbrella is carried.
 if(a.type==='umbrellaToggle')return s;
 if(a.type==='tick'){
  if(s.mode!=='country'||!Number.isFinite(a.seconds)||a.seconds<=0)return s;
  const place=currentPlace(s);
  if(place==='sg_marina'||place==='sg_rainforest'){
   const elapsed=r.localSqualls?.[place]??0;
   if(elapsed>=SQUALL_VISIT_SECONDS)return s;
   return patch({...r,localSqualls:{...r.localSqualls,[place]:Math.min(SQUALL_VISIT_SECONDS,elapsed+Math.min(1,a.seconds))}});
  }
  // Until the player reaches the shelter the downpour holds, so the squall talk always meets heavy rain.
  const sheltered=r.index>=singaporeSteps.findIndex(st=>st.id==='sg_squall'),limit=sheltered?260:SQUALL_TIMING.storm-4;
  const dt=Math.min(a.seconds,1),rainSeconds=r.rainStarted?Math.min(Math.max(limit,r.rainSeconds),r.rainSeconds+dt):0;
  const frame=singaporeWeather({...r,rainSeconds});const wetness=frame.rainIntensity>.05?Math.min(1,r.wetness+dt*.035):r.wetness;
  return patch({...r,rainSeconds,wetness,coffee:{...r.coffee,readySeconds:r.coffee.paid?8:0}});
 }
 if(a.type==='exposure'){
  if(s.mode!=='country'||a.place!==currentPlace(s)||!Number.isFinite(a.seconds)||a.seconds<0||!a.position.every(Number.isFinite))return s;
  const underRoof=a.place==='sg_kampong'&&(a.position[0]<-5.8||a.position[0]>5.7),bench=a.place==='sg_marina'&&r.seated;
  const dry=!r.rainStarted&&singaporeWeather(r,a.place).rainIntensity===0;
  const vitals=updateVitality(r.vitals,a.seconds,{summer:dry,winter:false,indoors:underRoof,shade:a.shade||bench,fire:false,stationary:a.stationary,running:a.running,coat:false,gloves:false});const trial=r.trial&&!r.completed.includes('sg_shelter')&&!underRoof&&singaporeWeather(r).rainIntensity>.05?{...r.trial,rain:true}:r.trial;
  return patch({...r,vitals,trial});
 }
 if(a.type!=='completed'||a.runId!==r.runId||s.mode!=='country')return s;
 const st=currentStep(s);if(st.id!==a.id||st.place!==a.place||!atStep(st,a.position))return s;
 if(!singaporeCanAct(s)||r.completed.includes(a.id))return s;
 const next=structuredClone(r);next.completed.push(a.id);
 switch(a.id){
  case 'sg_order':next.coffee.ordered=true;next.snack.ordered=true;break;
  case 'sg_pay':if(!r.coffee.ordered)return s;next.coffee.paid=true;next.coffee.readySeconds=8;next.snack.paid=true;break;
  case 'sg_drink_pick':next.coffee.placement='hand';break;
  case 'sg_drink_table':case 'sg_drink_down':next.coffee.placement='table';break;
  case 'sg_shade':case 'sg_sit':next.seated=true;break;
  case 'sg_drink':next.coffee.placement='hand';next.coffee.remaining=Math.max(0,next.coffee.remaining-1);next.vitals=startRecovery(next.vitals,'snack');break;
  case 'sg_snack_pick':next.snack.placement='hand';break;
  case 'sg_eat':next.snack.bites=1;next.vitals=startRecovery(next.vitals,'snack');break;
  case 'sg_tidy':next.snack.placement='returned';next.coffee.placement='returned';break;
  case 'sg_shade_stand':next.seated=false;break;
  // Clouds gather while the player steps out from the stall into the open street.
  case 'sg_stand':next.seated=false;next.rainStarted=true;break;
  case 'sg_to_forest':next.rainSeconds=Math.max(SQUALL_TIMING.easing,next.rainSeconds);break;
  case 'sg_return':next.complete=true;break;
 }
 next.index=Math.min(singaporeSteps.length-1,r.index+1);
 return {...s,sg:next,mode:next.complete?'hub':s.mode,hubIndex:next.complete?0:s.hubIndex,hubPose:next.complete?undefined:s.hubPose,history:next.complete&&!s.history.some(h=>h.runId===r.runId)?[...s.history,{runId:r.runId,completedAt:new Date().toISOString()}]:s.history};
}

export function validSingapore(r:CountryProgress):boolean {
 if(!r||typeof r.runId!=='string'||!Number.isInteger(r.index)||r.index<0||r.index>=singaporeSteps.length||!Array.isArray(r.completed)||r.completed.some((id,i)=>singaporeSteps[i]?.id!==id))return false;
 if(r.completed.length!==r.index&&!(r.complete&&r.completed.length===singaporeSteps.length&&r.index===singaporeSteps.length-1))return false;
 if(r.localSqualls!==undefined&&(!r.localSqualls||typeof r.localSqualls!=='object'||Array.isArray(r.localSqualls)||
   !Object.entries(r.localSqualls).every(([place,t])=>(place==='sg_marina'||place==='sg_rainforest')&&typeof t==='number'&&Number.isFinite(t)&&t>=0&&t<=SQUALL_VISIT_SECONDS)))return false;
 if(!r.coffee||!r.snack||!r.umbrella||!r.vitals||!r.hotDrink||!r.poses||!r.activities||!r.photoCompletions)return false;
 if(![r.vitals.stamina,r.vitals.heatExposure,r.vitals.coldExposure].every(n=>Number.isFinite(n)&&n>=0&&n<=100)||!['sage','navy','sand'].includes(r.umbrella.color)||!Number.isFinite(r.vitals.recoveryRemaining)||r.vitals.recoveryRemaining<0)return false;
 if(![r.rainSeconds,r.wetness,r.vitals.stamina,r.coffee.remaining,r.snack.bites,r.coffee.readySeconds].every(n=>Number.isFinite(n)&&n>=0)||r.wetness>1||r.vitals.stamina>100||r.coffee.remaining>3||r.rainSeconds>260)return false;
 if(![r.complete,r.seated,r.rainStarted,r.coffee.paid,r.coffee.ordered,r.snack.paid,r.snack.ordered,r.umbrella.open,r.umbrella.paid].every(v=>typeof v==='boolean'))return false;
 if(!['shelf','hand','table','returned'].includes(r.coffee.placement)||!['shelf','hand','table','returned'].includes(r.snack.placement)||!['shelf','hand','table','stored','returned'].includes(r.umbrella.placement))return false;
 if(!Array.isArray(r.photos)||!r.photos.every(p=>typeof p.id==='string'&&Number.isFinite(p.minute)&&singaporePlaces.includes(p.place as typeof singaporePlaces[number])))return false;
 if(!Array.isArray(r.guides)||!r.guides.every(id=>typeof id==='string')||!Object.entries(r.poses).every(([place,p])=>singaporePlaces.includes(place as typeof singaporePlaces[number])&&p&&p.position.length===3&&p.target.length===3&&[...p.position,...p.target].every(Number.isFinite)))return false;
 if(!countryActivityIds('sg').every(id=>{const a=r.activities[id];if(!a||!['pending','observed','complete','legacy'].includes(a.status))return false;if(isPhotoMission(id))return a.status!=='complete'||r.photoCompletions[id]?.photoId===a.photoId&&r.photoCompletions[id]?.runId===r.runId;return a.status!=='observed'&&(!a.answer||isQuiz(id)&&quizDefinitions[id].options.some(o=>o===a.answer))&&(a.status!=='complete'||!!a.answer&&['correct','explained'].includes(a.outcome??''));}))return false;
 return !r.complete||r.completed.length===singaporeSteps.length&&activitiesDone(r.activities,'sg',r.questRevision,r.fieldObservations);
}

/** Version 7 had separate weather, umbrella and leaf stops. Each older save resumes at the matching current action. */
const resumeFromV7:Record<string,string>={sg_arrival:'sg_sun_walk',sg_weather:'sg_sun_walk',sg_umbrella:'sg_wet_walk',sg_open:'sg_wet_walk',sg_leaves:'sg_forest_photo'};
export function migrateSingaporeV7(old:any):any {
 if(!old||!Array.isArray(old.completed)||!Number.isInteger(old.index)||!old.activities)return old;
 const r=structuredClone(old),finished=!!r.complete&&r.completed.length===singaporeStepsV7.length;
 const from=singaporeStepsV7[r.index],resume=finished?singaporeSteps.length-1:singaporeSteps.findIndex(st=>st.id===(resumeFromV7[from]??from));
 if(resume<0)return old;
 const sit=singaporeSteps.findIndex(st=>st.id==='sg_sit'),stand=singaporeSteps.findIndex(st=>st.id==='sg_stand');
 r.index=resume;
 r.completed=singaporeSteps.slice(0,finished?singaporeSteps.length:resume).map(st=>st.id);
 r.seated=!finished&&resume>sit&&resume<=stand;
 // Rain now gathers as the player stands up from the stall.
 if(!finished&&resume>stand)r.rainStarted=true;
 r.umbrella={...r.umbrella,paid:false,placement:'shelf',open:false};
 const squall=r.activities.sg_squall;
 // An answer to the retired squall question stays as history; an unanswered stop asks the new one.
 if(squall?.answer&&!quizDefinitions.sg_squall.options.some(option=>option===squall.answer))r.activities.sg_squall=squall.status==='complete'?{status:'legacy'}:{status:'pending'};
 if(r.activities.sg_weather_climate?.status==='pending')r.activities.sg_weather_climate={status:'legacy'};
 // Conversations not yet passed play with their new wording.
 const passed=new Set(singaporeSteps.slice(0,resume).map(st=>st.guide));
 if(!finished)r.guides=(r.guides??[]).filter((id:string)=>passed.has(id));
 return r;
}
