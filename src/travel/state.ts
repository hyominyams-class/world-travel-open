import {egyptVisitClock} from './egypt/visitClock';
import {singaporeWeather} from './singapore/weather';
import {validOutdoorSample} from '../life/playerSpeed';
import {foodJourneyEnabled} from './foodJourney/availability';
import {recordGuidedMeal,recordServing,validFoodJournal,type FoodAction,type FoodJournal} from './foodJourney/catalog';
import {linkEvidence,explorePose,planFieldVisit,recordFieldNote,settleExploration,validExploration,visitOptions,type Exploration,type FieldAction,type FieldNotes} from './culture/explore';
import {trials,validTrial,sampleWalk,type FieldTrial,type TrialChoice} from './fieldTrials';
import {nearbyFieldDiscovery,validFieldDiscoveryId} from './fieldDiscoveries';
import {rwandaWeather,russiaWeather} from './newMaps/weather';
import {freshNewMapCountry,newMapCanAct,reduceNewMap,validNewMapCountry} from './newMaps/progress';
import type {RwandaProgress,RussiaProgress,NewMapActionToken,NewMapCountry} from './newMaps/types';
import {rwandaActivityIds,russiaActivityIds} from './newMaps/content';
import {crossingStart,CROSSING_WAIT_SECONDS} from './crossing';
import {seoulRainSeconds,seoulRainLimit} from './seoulRain';
import {WORLD_LAYOUT_VERSION,namsanRest} from './worldPolishLayout';
import {freshEgyptCountry,resumeCamel,reduceEgypt,validEgypt,egyptCanAct} from './egypt/progress';
import {egyptObservationStep,egyptStudies} from './egypt/observations';
import type {EgyptProgress,CamelPose,MountMode} from './egypt/types';
import {inStepInteractionRegion,stepInteractionRadius} from './interactionRegion';
import { countryDefinitions, countryOrder, countryReleased, countryPlayable, isNewMapCountry, type CountryId } from './countries';

import { reduceSingapore, validSingapore, singaporeCanAct, migrateSingaporeV7 } from './singapore/progress';
import { completeHomeRest, freshVitality, startRecovery, updateVitality, vitalityRunLocked, winterRest, type Vitality } from './comfort';
import {HOME_BED_APPROACH} from './homeBed';
import { freshLap, advanceLap, lapFinished, type PlazaLap } from './plazaLap';
import { newTrip, type LifeState, type Place, type Pose, type UmbrellaColor } from '../life/state';
import { perfFlag } from '../life/perfFlags';
import { entryPoses, hubSteps, koreaSteps, type TravelStep } from './story';
import {photoSubjects,photoMissionInReach} from './photo';
import {fieldJourney,fieldQuizAvailable,fieldPhotoAvailable,freshActivities,pendingActivity,activityIds,activityGates,activitiesDone,isPhotoMission,quizDefinitions,retiredActivityIds,type ActivityRecords,type ActivityId,type QuizId,type PhotoMissionId} from './activities';
import {mirrorTravelSave,TRAVEL_SAVE_STORAGE_KEY} from './saveMirror';

export const TRAVEL_SAVE_KEY=TRAVEL_SAVE_STORAGE_KEY;
export type Placement='shelf'|'hand'|'table'|'returned';
export type TutorialPhase='unseen'|'walk'|'run_intro'|'run'|'look_intro'|'look'|'weather_intro'|'weather'|'weather_done'|'return'|'complete'|'skipped';
export interface Onboarding {version:1;phase:TutorialPhase;walkMeters:number;runMeters:number;lookRadians?:number;weatherSeconds:number;wasSkipped:boolean;}
export interface RestVisit {returnPlace:Place;returnPose:Pose;stepId:string;rested:boolean;inBed?:boolean;}
export const TUTORIAL_START=[-2.02,23] as const;
export const TUTORIAL_WALK_TARGET=[-9.35,26.21] as const;
export const TUTORIAL_ARRIVAL_RADIUS=1.5;
export interface CountryProgress {
 questRevision?:2;
 fieldObservations?:PhotoMissionId[];
 trial?:FieldTrial;
 fieldRest?:'water'|'meal';
 fieldDiscoveries?:string[];
 rwanda?:RwandaProgress; russia?:RussiaProgress; pendingMapAction?:NewMapActionToken;
 singaporeQuestVersion?:2;
 layoutVersion?:number;
 egypt?:EgyptProgress;
 activities:ActivityRecords; cloudSeconds:number; wetness:number; viewMinute:number; observations?:string[];
 vitals:Vitality; lap:PlazaLap; runId:string; index:number; completed:string[]; complete:boolean; poses:Partial<Record<Place,Pose>>;
 coffee:{ordered:boolean;paid:boolean;readySeconds:number;placement:Placement;remaining:number};
 umbrella:{color:UmbrellaColor;paid:boolean;placement:Placement|'stored';open:boolean};
 snack:{ordered:boolean;paid:boolean;placement:Placement;bites:number};
 hotDrink:{placement:'truck'|'hand'|'returned';sips:number;legacy:boolean};
 water:'shelf'|'empty_hand'|'tray'|'full_hand'|'drunk_hand';
 localSqualls?:Partial<Record<'sg_marina'|'sg_rainforest',number>>;
 seated:boolean; coat:boolean; gloves:boolean; rainSeconds:number; rainStarted:boolean;
 signalSeconds:number; crossingStarted:boolean; guides:string[];
 photos:TravelPhoto[];photoCompletions:Partial<Record<PhotoMissionId,{photoId:string;runId:string}>>;restVisit?:RestVisit;
}
export interface TravelWeatherSnapshot {countryId?:CountryId;runId?:string;place?:Place;visitId?:string;windSpeedMps?:number;dateTime?:string;timezone:string;temperatureC:number;humidityPct:number;sourceKind:string;sourceId:string;dustIntensity?:number;}
export interface TravelPhoto {id:string;countryId?:CountryId;runId?:string;place:Place;minute:number;mission?:PhotoMissionId;subject?:string;season?:string;weather?:string;weatherSnapshot?:TravelWeatherSnapshot;storage?:'saved'|'session';}
export interface TravelState {foodJournal?:FoodJournal;exploration?:Exploration;notes?:FieldNotes;controlsHelp?:'unseen'|'read'|'skipped';saveRecovery?:'invalid';version:10;rw:CountryProgress;ru:CountryProgress;eg:CountryProgress;activeCountry:CountryId;sg:CountryProgress;mode:'hub'|'country'|'free';hubIndex:number;hubPose?:Pose;onboarding:Onboarding;kr:CountryProgress;freePlace:Place;history:{runId:string;completedAt:string}[];}
export const freshOnboarding=():Onboarding=>({version:1,phase:'unseen',walkMeters:0,runMeters:0,lookRadians:0,weatherSeconds:0,wasSkipped:false});
export function freshCountry():CountryProgress {return {singaporeQuestVersion:2,layoutVersion:WORLD_LAYOUT_VERSION,observations:[],activities:freshActivities(),cloudSeconds:0,wetness:0,viewMinute:960,vitals:freshVitality(),lap:freshLap(),runId:crypto.randomUUID(),index:0,completed:[],complete:false,poses:{},coffee:{ordered:false,paid:false,readySeconds:0,placement:'shelf',remaining:3},umbrella:{color:'sage',paid:false,placement:'shelf',open:false},snack:{ordered:false,paid:false,placement:'shelf',bites:0},hotDrink:{placement:'truck',sips:0,legacy:false},water:'shelf',seated:false,coat:false,gloves:false,rainSeconds:0,rainStarted:false,signalSeconds:0,crossingStarted:false,guides:[],photos:[],photoCompletions:{}};}
export function newTravel():TravelState {return {version:10,controlsHelp:'unseen',rw:freshNewMapCountry('rw'),ru:freshNewMapCountry('ru'),eg:freshEgyptCountry(),activeCountry:'kr',sg:freshCountry(),mode:'hub',hubIndex:0,onboarding:freshOnboarding(),kr:freshCountry(),freePlace:'cityhall',history:[]};}
export function hasResumableTravel(state:TravelState):boolean {
 return !!state.notes?.visited.length||state.mode!=='hub'||state.hubIndex>0||state.history.length>0||state.onboarding.phase!=='unseen'||countryOrder.some(id=>{
  const progress=state[id];
  return progress.index>0||progress.photos.length>0||!!progress.fieldDiscoveries?.length||Object.keys(progress.poses).length>0;
 });
}
export const activeProgress=(s:TravelState):CountryProgress=>s[s.activeCountry];
const fieldActionSeconds:Readonly<Record<string,number>>={
 first_rain:6,view:7,dusk:8,gangnam_view:7,
 sg_shade:7,sg_arcade:7,sg_squall:8,sg_roots:7,
 eg_dust_clear:6,eg_water_source:4,eg_follow_water:5,eg_cairo_street:7,eg_meal_order:5,eg_meal:8,
 rw_city_view:7,rw_farm_view:7,rw_shelter_view:8,rw_volcano_view:7,
 ru_town_view:7,ru_shelter_view:8,ru_station_view:7,ru_tundra_view:7,
};
export function currentStep(s:TravelState):TravelStep {
 if(s.mode==='hub')return hubSteps[s.hubIndex];
 const progress=activeProgress(s);
 const base=countryDefinitions[s.activeCountry].steps[progress.index];
 const step=s.activeCountry==='eg'&&s.mode==='country'?egyptObservationStep(base,s.eg):base;
 if(fieldJourney(progress)){
  if(step.id==='sg_clouds'&&progress.trial?.choice==='covered')return {...step,at:[-8,-.8]};
  if(step.id==='sg_shade')return {...step,guide:undefined,seconds:fieldActionSeconds.sg_shade};
  if(step.id==='sg_shade_stand')return {...step,guide:'sg_shade'};
  const shortened=fieldActionSeconds[step.id];
  if(shortened!==undefined)return {...step,seconds:shortened};
 }
 return step;
}
export function currentPlace(s:TravelState):Place {return s.mode==='free'?s.freePlace:s.mode==='country'&&activeProgress(s).restVisit?'apartment':currentStep(s).place;}
export function isTravelSeated(s:TravelState):boolean{return s.mode!=='hub'&&activeProgress(s).seated;}
/** Older completed-rest saves resume in bed; standing is now stored separately. */
export function isInHomeBed(s:TravelState):boolean{return s.activeCountry==='kr'&&s.mode==='country'&&!!s.kr.restVisit?.rested&&s.kr.restVisit.inBed!==false;}
export function handItem(s:TravelState):'none'|'book'|'coffee'|'water'|'umbrella'|'snack'|'hotDrink'|'tray'|'warmCup' {if(s.mode==='hub')return s.hubIndex===1?'book':'none';const r=activeProgress(s);if(r.rwanda?.meal.tray==='hands')return 'tray';if(r.russia?.warmCup.placement==='hand')return 'warmCup';if(r.water!=='shelf'&&r.water!=='tray')return 'water';return r.coffee.placement==='hand'?'coffee':r.umbrella.placement==='hand'?'umbrella':r.snack.placement==='hand'?'snack':r.hotDrink.placement==='hand'?'hotDrink':'none';}
export function canToggleUmbrella(s:TravelState):boolean {if(s.activeCountry==='sg')return false;return s.mode!=='hub'&&['cityhall','myeongdong','namsan','gangnam'].includes(currentPlace(s))&&s.kr.umbrella.paid&&handItem(s)==='umbrella'&&s.kr.completed.includes('umbrella_open');}
export const radiusFor=stepInteractionRadius;
export function atStep(step:TravelStep,position:number[]):boolean {return inStepInteractionRegion(step,position);}
export const tutorialDone=(s:TravelState)=>s.onboarding.phase==='complete'||s.onboarding.phase==='skipped';
export const atTutorialStart=(position:readonly number[])=>position.length>=3&&position.every(Number.isFinite)&&Math.hypot(position[0]-TUTORIAL_START[0],position[2]-TUTORIAL_START[1])<=TUTORIAL_ARRIVAL_RADIUS;
export function canVisitHome(s:TravelState):boolean {return s.activeCountry==='kr'&&s.mode==='country'&&!s.kr.restVisit&&!s.kr.seated&&s.kr.water==='shelf'&&!['coffee','water','hotDrink'].includes(handItem(s));}
export function hotDrinkPending(s:TravelState):boolean {return s.mode==='country'&&currentStep(s).id==='return_library'&&!s.kr.hotDrink.legacy&&s.kr.hotDrink.placement!=='returned';}
export function canAct(s:TravelState):boolean {if(isNewMapCountry(s.activeCountry)&&s.mode!=='hub')return newMapCanAct(s);if(s.activeCountry==='eg'&&s.mode!=='hub')return egyptCanAct(s);if(s.activeCountry==='sg'&&s.mode!=='hub')return singaporeCanAct(s);const id=currentStep(s).id;if(s.mode==='free')return false;if(s.mode==='hub')return s.hubIndex<2;const r=s.kr;
 if(r.restVisit)return false;
 if(pendingActivity(s))return false;
 // Yuna explains first; the action waits until the step's conversation has been read.
 const guide=currentStep(s).guide;if(guide&&!r.guides.includes(guide))return false;
 if(id==='heat_walk')return tutorialDone(s)&&(fieldJourney(r)||lapFinished(r.lap));
 if(id==='return_library'&&hotDrinkPending(s))return false;
 if(id==='first_rain')return r.rainStarted;
 if(id==='coffee_pick')return r.coffee.paid&&r.coffee.readySeconds>=8&&r.water==='shelf';
 if(id==='crossing_wait')return r.signalSeconds>=CROSSING_WAIT_SECONDS;
 return r.water==='shelf';
}
export type TravelAction=FieldAction|FoodAction
 |{type:'trial';runId:string;choice:TrialChoice}
 |{type:'discover';id:string;position:number[]}
 |{type:'controlsHelp';result:'read'|'skipped'}
 |{type:'newMapActionStarted';countryId:NewMapCountry;runId:string;id:string;place:Place;position:number[];nonce:number}
 |{type:'newMapActionCancelled';nonce:number}
 |{type:'scenePresented';countryId:NewMapCountry;runId:string;id:string;place:Place;position:number[];nonce:number;result:'complete'|'skipped'}
 |{type:'camelPose';pose:CamelPose;mode:MountMode;safeFoot?:number[]}
 |{type:'egyptWater';position:number[]}
 |{type:'country';countryId:CountryId}
 |{type:'selectDestination';countryId:CountryId;newJourney?:boolean}
 |{type:'quizAnswer';id:QuizId;answer:string}|{type:'quizReview';id:QuizId}
 |{type:'observe';id:PhotoMissionId;position?:number[]}|{type:'fieldQuiz';countryId:CountryId;id:QuizId;answer:string}
 |{type:'fieldRevisit';countryId:CountryId;mission:PhotoMissionId}
 |{type:'fieldContinue';runId:string;stepId:string;position:number[]}
 |{type:'photoAccepted';id:PhotoMissionId;photo:TravelPhoto;runId:string}
 |{type:'photoPersisted';id:string;countryId?:CountryId}
 |{type:'walkSample';place:Place;from:number[];to:number[];seconds:number;running:boolean}
 |{type:'exposure';place:Place;seconds:number;position:number[];resting?:boolean;shade:boolean;stationary:boolean;running:boolean;moving:boolean}
 |{type:'completed';nonce?:number;id:string;place:Place;position:number[];runId:string;viewMinute?:number;observation?:string}
 |{type:'pose';place:Place;pose:Pose}|{type:'tick';seconds:number;position?:number[];stormScene?:boolean;crossingClear?:boolean}|{type:'guide';id:string}
 |{type:'cinematicFinished';countryId:CountryId;runId:string}
 |{type:'resume'}|{type:'hub'}|{type:'restart'}|{type:'free';place:Place}
 |{type:'tutorialContinue'}|{type:'tutorialSkip';position:number[]}|{type:'tutorialLook';yaw:number;pitch:number}
 |{type:'homeVisit';pose:Pose}|{type:'homeRest'}|{type:'homeStand'}|{type:'homeReturn'}
 |{type:'hotDrink';action:'pick'|'drink'|'return';position:number[]}
 |{type:'umbrellaToggle';open:boolean}
 |{type:'color';color:UmbrellaColor}|{type:'returnUmbrella';position:number[]}|{type:'extraSip';position:number[]}
 |{type:'water';action:'pick'|'place'|'fill'|'drink'|'return';position:number[]}
 |{type:'photo';id:string;place:Place;minute:number;storage?:'saved'|'session';season?:string;weather?:string;weatherSnapshot?:TravelWeatherSnapshot};
/** Album eviction must never delete this run's evidence or unsaved photo metadata. */
export function retainTravelPhotos(photos:TravelPhoto[],runId:string):TravelPhoto[]{
 const protectedPhoto=(p:TravelPhoto)=>p.storage==='session'||p.runId===runId&&!!p.mission;
 const removable=photos.filter(p=>!protectedPhoto(p));
 const remove=new Set(removable.slice(0,Math.max(0,photos.length-40)).map(p=>p.id));
 return photos.filter(p=>!remove.has(p.id));
}
function tutorialSample(onboarding:Onboarding,a:Extract<TravelAction,{type:'walkSample'}>):Onboarding{
 const moved=Math.hypot(a.to[0]-a.from[0],a.to[2]-a.from[2]);if(!validOutdoorSample(moved,a.seconds))return onboarding;
 const target=onboarding.phase==='walk'?TUTORIAL_WALK_TARGET:TUTORIAL_START;if(!['walk','run','return'].includes(onboarding.phase))return onboarding;
 const after=Math.hypot(a.to[0]-target[0],a.to[2]-target[1]);
 // The last walk sample may arrive after the player releases the key at the
 // marker. Credit a completed practice distance while standing on its target.
 if(onboarding.phase==='walk'&&onboarding.walkMeters>=4&&after<=TUTORIAL_ARRIVAL_RADIUS)return {...onboarding,phase:'run_intro'};
 if(onboarding.phase==='run'&&onboarding.runMeters>=4&&after<=TUTORIAL_ARRIVAL_RADIUS)return {...onboarding,phase:'look_intro'};
 if(onboarding.phase==='return'&&after<=TUTORIAL_ARRIVAL_RADIUS)return {...onboarding,phase:onboarding.wasSkipped?'skipped':'complete'};
 if(moved<.001)return onboarding;
 const required=onboarding.phase==='walk'?!a.running:onboarding.phase==='run'?a.running:true;if(!required)return onboarding;
 const before=Math.hypot(a.from[0]-target[0],a.from[2]-target[1]);if(after>=before)return onboarding;
 if(onboarding.phase==='walk'){const walkMeters=Math.min(8,onboarding.walkMeters+moved);return {...onboarding,walkMeters,phase:after<=TUTORIAL_ARRIVAL_RADIUS&&walkMeters>=4?'run_intro':'walk'};}
 if(onboarding.phase==='run'){const runMeters=Math.min(8,onboarding.runMeters+moved);return {...onboarding,runMeters,phase:after<=TUTORIAL_ARRIVAL_RADIUS&&runMeters>=4?'look_intro':'run'};}
 return after<=TUTORIAL_ARRIVAL_RADIUS?{...onboarding,phase:onboarding.wasSkipped?'skipped':'complete'}:onboarding;
}
export function reduceTravel(s:TravelState,a:TravelAction):TravelState {
 if(!foodJourneyEnabled){
  if(a.type==='taste'||a.type==='findMenu'||(a.type==='explore'&&a.food))return s;
  return applyTravel(s,a);
 }
 const result=applyTravel(s,a);
 return a.type==='completed'||a.type==='hotDrink'||a.type==='egyptWater'||a.type==='extraSip'||a.type==='scenePresented'
  ?recordGuidedMeal(s,result):result;
}
function applyTravel(s:TravelState,a:TravelAction):TravelState {
 if(a.type==='findMenu'||a.type==='taste')return recordServing(s,a,currentPlace(s));
 if(a.type==='evidence')return linkEvidence(s,a.country,a.answer);
 if(a.type==='explore')return planFieldVisit(s,a.id,a.food);
 if(a.type==='fieldNote')return recordFieldNote(s,a.id,a.position,a.runId,currentPlace(s));
 if(a.type==='endRoute')return s.exploration?.target?{...s,exploration:{pose:s.exploration.pose}}:s;
 if(s.exploration){
  if(a.type==='hub')return {...s,exploration:undefined,mode:'hub',hubIndex:3,hubPose:undefined};
  if(a.type==='free')return visitOptions(s.activeCountry).includes(a.place)?{...s,freePlace:a.place,exploration:{}}:s;
  if(a.type==='pose')return explorePose(s,a.place,a.pose);
  // Only durable field discoveries, quiz results and photos may cross into the paused story.
  if(!['discover','photo','photoPersisted','photoAccepted','fieldQuiz','fieldRevisit','controlsHelp'].includes(a.type))return s;
 }

 if(a.type==='trial'){
  const country=s.activeCountry,p=activeProgress(s);
  if(s.mode!=='country'||!fieldJourney(p)||p.runId!==a.runId||p.restVisit||currentStep(s).id!==trials[country].start||
    !trials[country].choices.some(c=>c===a.choice)||country==='kr'&&!tutorialDone(s))return s;
  return {...s,[country]:{...p,trial:{seconds:0,shade:0,...p.trial,choice:a.choice}}};
 }
 if(a.type==='discover'){
  if(s.mode!=='country'&&s.mode!=='free'||!validFieldDiscoveryId(s.activeCountry,a.id))return s;
  const progress=activeProgress(s);
  if(progress.fieldDiscoveries?.includes(a.id))return s;
  const discovery=nearbyFieldDiscovery(s.activeCountry,currentPlace(s),a.position,[]);
  return discovery?.id===a.id?{...s,[s.activeCountry]:{...progress,fieldDiscoveries:[...(progress.fieldDiscoveries??[]),a.id]}}:s;
 }
 if(a.type==='controlsHelp')return {...s,controlsHelp:a.result};
 if(['resume','restart','free'].includes(a.type)&&!countryPlayable(s.activeCountry))return s;
 if(a.type==='country')return s.mode==='hub'&&Object.hasOwn(countryDefinitions,a.countryId)&&countryPlayable(a.countryId)?{...s,activeCountry:a.countryId,hubIndex:0,hubPose:undefined}:s;
 if(a.type==='selectDestination'){
  if(s.mode!=='hub'||s.hubIndex!==3||(!Object.hasOwn(countryDefinitions,a.countryId)||!countryPlayable(a.countryId)))return s;
  const progress=s[a.countryId];
  const isFresh=!progress.complete&&progress.index===0&&!progress.completed.length&&!Object.keys(progress.poses).length;
  const chosen=a.newJourney?{...(isNewMapCountry(a.countryId)?freshNewMapCountry(a.countryId):a.countryId==='eg'?freshEgyptCountry():freshCountry()),questRevision:2 as const,photos:progress.photos}:isFresh?{...progress,questRevision:2 as const}:progress;
  return {...s,saveRecovery:undefined,activeCountry:a.countryId,hubIndex:2,mode:'hub',hubPose:undefined,[a.countryId]:chosen};
 }
 if(a.type==='cinematicFinished'){
  if(!countryPlayable(a.countryId))return s;
  if(a.countryId!==s.activeCountry||s.mode!=='hub'||s.hubIndex!==2||a.runId!==activeProgress(s).runId)return s;
  const completed=activeProgress(s).complete;
  return {...s,hubIndex:3,mode:completed?'free':'country',freePlace:completed?countryDefinitions[s.activeCountry].firstPlace:s.freePlace};
 }
 if(a.type==='completed'&&s.mode==='hub'){
  const step=currentStep(s);
  if((step.id!=='book'&&step.id!=='book_table')||a.id!==step.id||a.place!==step.place||a.runId!==activeProgress(s).runId||!atStep(step,a.position))return s;
  return {...s,hubIndex:3};
 }
 if(a.type==='photoPersisted'&&a.countryId&&a.countryId!==s.activeCountry){
  const restored=reduceTravel({...s,activeCountry:a.countryId},{type:'photoPersisted',id:a.id});
  return restored[a.countryId]===s[a.countryId]?s:{...s,[a.countryId]:restored[a.countryId]};
 }
 if(a.type==='fieldRevisit'){
  const progress=s[a.countryId];
  if(s.mode==='country'||!progress?.complete||!fieldJourney(progress)||!countryPlayable(a.countryId)||
     !countryDefinitions[a.countryId].photoMissions.includes(a.mission))return s;
  return {...s,exploration:undefined,activeCountry:a.countryId,freePlace:photoSubjects[a.mission].place,mode:'free'};
 }
 if(a.type==='fieldQuiz'){
  const progress=s[a.countryId];
  if(!progress||!fieldQuizAvailable(a.countryId,progress,a.id)||progress.activities[a.id].status==='complete')return s;
  const quiz=quizDefinitions[a.id];
  if(!quiz.options.some(option=>option===a.answer))return s;
  return {...s,[a.countryId]:{...progress,activities:{...progress.activities,[a.id]:{status:'complete',answer:a.answer,outcome:a.answer===quiz.correct?'correct':'explained'}}}};
 }
 if(a.type==='fieldContinue'){
  const r=activeProgress(s),step=currentStep(s);
  if(s.mode!=='country'||!fieldJourney(r)||a.runId!==r.runId||step.id!==a.stepId||
     a.position.length!==3||!a.position.every(Number.isFinite)||r.pendingMapAction||r.completed.includes(step.id))return s;
  if(s.activeCountry==='ru'&&r.seated&&!r.fieldRest&&atStep(step,a.position)){
   if(step.id==='ru_meal_eat'&&r.russia?.meal.served&&!r.russia.meal.bites)
    return {...s,ru:{...r,index:r.index+1,completed:[...r.completed,step.id],fieldRest:'water'}};
   if(step.id==='ru_drink_pick'&&r.russia?.meal.bites===1&&r.russia.warmCup.placement==='table')
    return {...s,ru:{...r,index:r.index+3,completed:[...r.completed,'ru_drink_pick','ru_drink_sip','ru_drink_return'],fieldRest:'meal'}};
  }
  if(r.seated)return s;
  const afterRain=step.id==='umbrella_open'&&s.activeCountry==='kr'&&r.umbrella.paid&&seoulRainSeconds(r)>=240&&atStep(step,a.position);
  const skipDates=step.id==='eg_dates'&&s.activeCountry==='eg'&&!r.egypt?.food.datesEaten&&handItem(s)==='none';
  if(!afterRain&&!skipDates)return s;
  // This index marks the branch as resolved, without changing the umbrella or food state.
  return {...s,[s.activeCountry]:{...r,index:r.index+1,completed:[...r.completed,step.id]}};
 }
 if(a.type==='observe'&&fieldJourney(activeProgress(s))){
  const subject=photoSubjects[a.id];
  if(pendingActivity(s)!==a.id||!a.position?.every(Number.isFinite)||a.position.length!==3||subject.place!==currentPlace(s)||
    !photoMissionInReach(a.id,a.position))return s;
  const progress=activeProgress(s);
  return {...s,[s.activeCountry]:{...progress,fieldObservations:[...(progress.fieldObservations??[]),a.id]}};
 }
 if(isNewMapCountry(s.activeCountry))return reduceNewMap(s,a);
 if(s.activeCountry==='eg')return reduceEgypt(s,a);
 if(s.activeCountry==='sg')return reduceSingapore(s,a);

 if(a.type==='tutorialContinue'){
  if(s.mode!=='country'||currentStep(s).id!=='heat_walk'||s.kr.restVisit)return s;
  const next:TutorialPhase=s.onboarding.phase==='unseen'?'walk':s.onboarding.phase==='run_intro'?'run':s.onboarding.phase==='look_intro'?'look':s.onboarding.phase==='weather_intro'?'weather':s.onboarding.phase==='weather_done'?'complete':s.onboarding.phase;
  return next===s.onboarding.phase?s:{...s,onboarding:{...s.onboarding,phase:next}};
 }
 if(a.type==='tutorialLook'){
  if(s.mode!=='country'||currentStep(s).id!=='heat_walk'||s.kr.restVisit||s.onboarding.phase!=='look'||![a.yaw,a.pitch].every(Number.isFinite))return s;
  const delta=Math.min(.25,Math.abs(a.yaw)+Math.abs(a.pitch));if(delta<=0)return s;
  const lookRadians=Math.min(.75,(s.onboarding.lookRadians??0)+delta);
  return {...s,onboarding:{...s.onboarding,lookRadians,phase:lookRadians>=.75?'weather_intro':'look'}};
 }
 if(a.type==='tutorialSkip'){
  if(s.mode!=='country'||currentStep(s).id!=='heat_walk'||tutorialDone(s)||!a.position.every(Number.isFinite))return s;
  return {...s,onboarding:{...s.onboarding,phase:atTutorialStart(a.position)?'skipped':'return',wasSkipped:true}};
 }
 if(a.type==='homeVisit'){
  if(!canVisitHome(s)||a.pose.position.length!==3||a.pose.target.length!==3||![...a.pose.position,...a.pose.target].every(Number.isFinite))return s;
  return {...s,kr:{...s.kr,restVisit:{returnPlace:currentPlace(s),returnPose:a.pose,stepId:currentStep(s).id,rested:false}}};
 }
 if(a.type==='homeRest')return s.mode==='country'&&s.kr.restVisit&&!isInHomeBed(s)?{...s,kr:{...s.kr,vitals:s.kr.restVisit.rested?s.kr.vitals:completeHomeRest(s.kr.vitals),restVisit:{...s.kr.restVisit,rested:true,inBed:true}}}:s;
 if(a.type==='homeStand'){
  if(s.mode!=='country'||!s.kr.restVisit)return s;
  const {x,z}=HOME_BED_APPROACH;
  return {...s,kr:{...s.kr,restVisit:{...s.kr.restVisit,inBed:false},poses:{...s.kr.poses,apartment:{position:[x,1.475,z],target:[x-1,1.475,z+1]}}}};
 }
 if(a.type==='homeReturn'){
  const visit=s.kr.restVisit;if(s.mode!=='country'||!visit?.rested||isInHomeBed(s))return s;
  return {...s,kr:{...s.kr,poses:{...s.kr.poses,[visit.returnPlace]:visit.returnPose},restVisit:undefined}};
 }
 if(a.type==='hotDrink'){
  if(s.mode!=='country'||currentStep(s).id!=='return_library'||currentPlace(s)!=='gangnam'||!a.position.every(Number.isFinite)||Math.hypot(a.position[0]+51.7,a.position[2]+20)>.95)return s;
  const h=s.kr.hotDrink;if(a.action==='pick'&&h.placement==='truck'&&handItem(s)==='none')return {...s,kr:{...s.kr,hotDrink:{...h,placement:'hand'}}};
  if(a.action==='drink'&&h.placement==='hand'&&h.sips===0)return {...s,kr:{...s.kr,vitals:startRecovery(s.kr.vitals,'hotDrink'),hotDrink:{...h,sips:1}}};
  if(a.action==='return'&&h.placement==='hand'&&h.sips===1){
   // The field journey awards its stamp only on actual library entry.
   if(fieldJourney(s.kr))return {...s,kr:{...s.kr,hotDrink:{...h,placement:'returned'}}};
   const kr={...s.kr,hotDrink:{...h,placement:'returned' as const},complete:koreaSteps.slice(0,-1).every(st=>s.kr.completed.includes(st.id))&&activitiesDone(s.kr.activities,'kr',s.kr.questRevision,s.kr.fieldObservations)};const history=kr.complete&&!s.history.some(v=>v.runId===kr.runId)?[...s.history,{runId:kr.runId,completedAt:new Date().toISOString()}]:s.history;return {...s,kr,history};}
  return s;
 }
 if(a.type==='quizAnswer'){
  if(pendingActivity(s)!==a.id||s.kr.activities[a.id].answer||!quizDefinitions[a.id].options.some(option=>option===a.answer))return s;
  return {...s,kr:{...s.kr,activities:{...s.kr.activities,[a.id]:{status:'pending',answer:a.answer}}}};
 }
 if(a.type==='quizReview'){
  const record=s.kr.activities[a.id];if(pendingActivity(s)!==a.id||!record.answer)return s;
  return {...s,kr:{...s.kr,activities:{...s.kr.activities,[a.id]:{...record,status:'complete',outcome:record.answer===quizDefinitions[a.id].correct?'correct':'explained'}}}};
 }
 if(a.type==='observe'){
  if(pendingActivity(s)!==a.id)return s;
  return {...s,kr:{...s.kr,activities:{...s.kr.activities,[a.id]:{status:'observed'}}}};
 }
 if(a.type==='photoAccepted'){
  const p=a.photo;if((pendingActivity(s)!==a.id&&!fieldPhotoAvailable(s,a.id))||a.runId!==s.kr.runId||!p.id||p.mission!==a.id||p.place!==currentPlace(s)||p.subject!==photoSubjects[a.id].subject||!Number.isFinite(p.minute)||s.kr.photos.some(v=>v.id===p.id))return s;
  return {...s,kr:{...s.kr,photos:retainTravelPhotos([...s.kr.photos,{...p,runId:a.runId}],a.runId),photoCompletions:{...s.kr.photoCompletions,[a.id]:{photoId:p.id,runId:a.runId}},activities:{...s.kr.activities,[a.id]:{status:'complete',photoId:p.id}}}};
 }
 if(a.type==='photoPersisted')return {...s,kr:{...s.kr,photos:s.kr.photos.map(p=>p.id===a.id?{...p,storage:'saved'}:p)}};
 if(a.type==='walkSample'){
  if(s.mode!=='country'||currentStep(s).id!=='heat_walk'||a.place!=='cityhall')return s;
  if(!tutorialDone(s)){const onboarding=tutorialSample(s.onboarding,a);return onboarding===s.onboarding?s:{...s,onboarding};}
  const lap=advanceLap(s.kr.lap,a.from,a.to,a.seconds);return lap===s.kr.lap?s:{...s,kr:{...s.kr,lap}};
 }
 if(a.type==='exposure'){
  if(s.mode!=='country'||s.kr.restVisit||!tutorialDone(s)||a.place!==currentPlace(s)||!a.position.every(Number.isFinite))return s;
  const chapter=currentStep(s).chapter,indoors=!['cityhall','myeongdong','namsan','gangnam'].includes(a.place);
  const vitals=updateVitality(s.kr.vitals,a.seconds,{summer:chapter==='summer'&&!s.kr.rainStarted,winter:chapter==='winter',indoors,resting:a.resting,shade:a.shade,fire:a.place==='gangnam'&&winterRest(a.position),stationary:a.stationary,running:a.running,coat:s.kr.coat,gloves:s.kr.gloves});
  const trial=s.kr.trial&&currentStep(s).id==='heat_walk'?sampleWalk(s.kr.trial,a.position,a.seconds,a.shade):s.kr.trial;
  return {...s,kr:{...s.kr,vitals,trial}};
 }
 if(a.type==='hub')return {...s,mode:'hub',hubIndex:0,hubPose:undefined};
 if(a.type==='resume')return s.mode==='hub'&&s.hubIndex===3?{...s,mode:'country'}:s;
 if(a.type==='restart')return {...s,mode:'country',kr:{...freshCountry(),questRevision:2,photos:s.kr.photos}};
 if(a.type==='free')return s.kr.complete&&visitOptions('kr').includes(a.place)?{...s,mode:'free',freePlace:a.place}:s;
 if(a.type==='pose'){if(a.place!==currentPlace(s)||a.pose.position.length!==3||a.pose.target.length!==3||![...a.pose.position,...a.pose.target].every(Number.isFinite))return s;
  return s.mode==='hub'?{...s,hubPose:a.pose}:s.mode==='free'?s:{...s,kr:{...s.kr,poses:{...s.kr.poses,[a.place]:a.pose}}};}
 if(a.type==='guide')return s.kr.guides.includes(a.id)?s:{...s,kr:{...s.kr,guides:[...s.kr.guides,a.id]}};
 if(a.type==='umbrellaToggle')return canToggleUmbrella(s)?{...s,kr:{...s.kr,umbrella:{...s.kr.umbrella,open:a.open}}}:s;
 if(a.type==='color')return s.mode==='country'&&currentStep(s).id==='umbrella_pick'&&['sage','navy','sand'].includes(a.color)?{...s,kr:{...s.kr,umbrella:{...s.kr.umbrella,color:a.color}}}:s;
 if(a.type==='extraSip')return s.mode==='country'&&currentStep(s).id==='coffee_down'&&s.kr.seated&&s.kr.coffee.remaining>0&&atStep(currentStep(s),a.position)?{...s,kr:{...s.kr,coffee:{...s.kr.coffee,remaining:s.kr.coffee.remaining-1}}}:s;
 if(a.type==='returnUmbrella')return s.mode==='country'&&currentStep(s).id==='umbrella_counter'&&a.position.every(Number.isFinite)&&Math.hypot(a.position[0]+1.95,a.position[2]-2.72)<.95?{...s,kr:{...s.kr,index:s.kr.index-1,completed:s.kr.completed.filter(id=>id!=='umbrella_pick'),umbrella:{...s.kr.umbrella,placement:'shelf'}}}:s;
 if(a.type==='photo')return s.mode!=='hub'&&a.place===currentPlace(s)&&a.id&&Number.isFinite(a.minute)&&!s.kr.photos.some(p=>p.id===a.id)?{...s,kr:{...s.kr,photos:retainTravelPhotos([...s.kr.photos,{id:a.id,place:a.place,minute:a.minute,runId:s.kr.runId,countryId:'kr',storage:a.storage,season:a.season,weather:a.weather,...(a.weatherSnapshot?{weatherSnapshot:{...a.weatherSnapshot}}:{})}],s.kr.runId)}}:s;
 if(a.type==='tick'){
  if(s.mode!=='country'||!Number.isFinite(a.seconds)||a.seconds<=0)return s;
  const dt=Math.min(1,a.seconds),r=s.kr,id=currentStep(s).id;
  if(s.onboarding.phase==='weather'){
   const weatherSeconds=Math.min(2,s.onboarding.weatherSeconds+dt),phase=weatherSeconds>=2?'weather_done' as const:'weather' as const;
   const onboarding={...s.onboarding,weatherSeconds,phase};if(r.restVisit)return {...s,onboarding};
   s={...s,onboarding};
  }
  if(r.restVisit)return s;
  const nearSignal=!!a.position&&a.position.every(Number.isFinite)&&Math.hypot(a.position[0]-crossingStart.x,a.position[2]-crossingStart.z)<=1.5;
  const ready=r.coffee.paid?Math.min(8,r.coffee.readySeconds+dt):0,rain=r.rainStarted?Math.min(seoulRainLimit(r),seoulRainSeconds(r)+dt):0,signal=id==='crossing_wait'?(nearSignal?Math.min(CROSSING_WAIT_SECONDS,r.signalSeconds+dt):0):r.signalSeconds;
  const cloud=r.cloudSeconds>0||currentPlace(s)==='cafe'&&r.seated?Math.min(8,r.cloudSeconds+dt):0;
  const wetness=r.rainStarted?Math.min(1,Math.max(.12,r.wetness)+(rain<240?dt*.055:0)):r.wetness;
  if(s.mode==='country'&&id==='crossing_wait'&&nearSignal&&signal>=CROSSING_WAIT_SECONDS&&a.crossingClear&&canAct({...s,kr:{...r,signalSeconds:signal}}))return {...s,kr:{...r,signalSeconds:signal,crossingStarted:true,completed:[...r.completed,'crossing_wait'],index:r.index+1}};
  if(ready===r.coffee.readySeconds&&rain===r.rainSeconds&&signal===r.signalSeconds&&cloud===r.cloudSeconds&&wetness===r.wetness)return s;
  return {...s,kr:{...r,coffee:{...r.coffee,readySeconds:ready},rainSeconds:rain,signalSeconds:signal,cloudSeconds:cloud,wetness}};
 }
 if(a.type==='water'){
  if(s.mode!=='country'||currentPlace(s)!=='cafe'||Math.hypot(a.position[0]+2.05,a.position[2]-3.2)>.95||!a.position.every(Number.isFinite))return s;
  const r=s.kr,w=r.water;
  if(handItem(s)!=='none'&&handItem(s)!=='water')return s;
  const next=a.action==='pick'&&w==='shelf'?'empty_hand':a.action==='place'&&w==='empty_hand'?'tray':a.action==='fill'&&w==='tray'?'full_hand':a.action==='drink'&&w==='full_hand'?'drunk_hand':a.action==='return'&&(w==='drunk_hand'||w==='full_hand'||w==='empty_hand'||w==='tray')?'shelf':null;
  return next?{...s,kr:{...r,water:next}}:s;
 }
 if(a.type!=='completed'||s.mode!=='country'||a.runId!==s.kr.runId)return s;
 const st=currentStep(s);if(st.id!==a.id||st.place!==a.place||!(st.id==='heat_walk'&&!fieldJourney(s.kr)?lapFinished(s.kr.lap):atStep(st,a.position))||!canAct(s))return s;
 const r:CountryProgress=structuredClone(s.kr);if(r.completed.includes(a.id))return s;
 r.completed.push(a.id);
 switch(a.id){
  case 'order':r.coffee.ordered=true;break;
  case 'coffee_pay':if(!r.coffee.ordered)return s;r.coffee.paid=true;break;
  case 'coffee_pick':case 'coffee_collect':r.coffee.placement='hand';break;
  case 'coffee_table':case 'coffee_down':r.coffee.placement='table';break;
  case 'coffee_sit':case 'autumn_sit':r.seated=true;break;
  case 'coffee_drink':if(!r.seated)return s;r.coffee.placement='hand';r.coffee.remaining=Math.max(0,r.coffee.remaining-1);r.rainStarted=true;r.wetness=Math.max(.12,r.wetness);break;
  case 'coffee_stand':case 'autumn_stand':r.seated=false;break;
  case 'coffee_return':r.coffee.placement='returned';break;
  case 'cafe_exit':r.rainStarted=true;r.rainSeconds=Math.max(8,r.rainSeconds);r.poses.myeongdong={position:[2.7,1.465,12],target:[2.7,1.465,-6.3]};break;
  case 'umbrella_pick':case 'umbrella_collect':r.umbrella.placement='hand';break;
  case 'umbrella_counter':r.umbrella.placement='table';break;
  case 'umbrella_pay':if(r.umbrella.placement!=='table')return s;r.umbrella.paid=true;break;
  case 'shop_exit':r.poses.myeongdong={position:[2.7,1.465,-7],target:[0,1.465,-17]};break;
  case 'umbrella_open':if(!r.umbrella.paid)return s;r.umbrella.open=true;break;
  case 'winter_depart':break;
  case 'autumn_depart':r.umbrella.open=false;r.umbrella.placement='stored';break;
  case 'dusk':if(fieldJourney(r)&&!r.fieldObservations?.includes('autumn_seoul'))r.fieldObservations=[...(r.fieldObservations??[]),'autumn_seoul'];r.viewMinute=Number.isFinite(a.viewMinute)?Math.max(960,Math.min(1140,a.viewMinute!)):1140;break;
  case 'coat':r.coat=true;break;case 'gloves':r.gloves=true;break;
  case 'crossing_wait':r.crossingStarted=true;break;
  case 'crossing':if(!r.crossingStarted)return s;r.crossingStarted=false;break;
  case 'snack_order':r.snack.ordered=true;break;
  case 'snack_pay':if(!r.snack.ordered)return s;r.snack.paid=true;break;
  case 'snack_pick':if(!r.snack.paid)return s;r.snack.placement='hand';break;
  case 'snack_eat':if(r.snack.placement!=='hand')return s;r.snack.bites++;r.vitals=startRecovery(r.vitals,'snack');break;
  case 'snack_clean':r.snack.placement='returned';break;
  case 'return_library':{
   if(fieldJourney(r)){
    if(!activitiesDone(r.activities,'kr',r.questRevision,r.fieldObservations)||r.hotDrink.placement!=='returned')return s;
    r.complete=true;
   }
   if(!r.complete)return s;
   const history=s.history.some(h=>h.runId===r.runId)?s.history:[...s.history,{runId:r.runId,completedAt:new Date().toISOString()}];
   return {...s,kr:r,history,mode:'hub',hubIndex:0,hubPose:undefined};
  }
 }
 r.index=Math.min(koreaSteps.length-1,r.index+1);
 const history=r.complete&&!s.history.some(h=>h.runId===r.runId)?[...s.history,{runId:r.runId,completedAt:new Date().toISOString()}]:s.history;
 return {...s,kr:r,history};
}
function validKorea(v:unknown,version=10):v is TravelState {
 if(!v||typeof v!=='object')return false;
 const s=v as TravelState,r=s.kr;
 if(s.version!==version||!['hub','country','free'].includes(s.mode)||!Number.isInteger(s.hubIndex)||s.hubIndex<0||s.hubIndex>3||!r||typeof r.runId!=='string')return false;
 if(!s.onboarding||s.onboarding.version!==1||!['unseen','walk','run_intro','run','look_intro','look','weather_intro','weather','weather_done','return','complete','skipped'].includes(s.onboarding.phase)||![s.onboarding.walkMeters,s.onboarding.runMeters,s.onboarding.weatherSeconds].every(Number.isFinite)||s.onboarding.lookRadians!==undefined&&(!Number.isFinite(s.onboarding.lookRadians)||s.onboarding.lookRadians<0||s.onboarding.lookRadians>.75)||typeof s.onboarding.wasSkipped!=='boolean')return false;
 const vtl=r.vitals;if(!vtl||![vtl.stamina,vtl.heatExposure,vtl.coldExposure].every(n=>Number.isFinite(n)&&n>=0&&n<=100)||!Number.isFinite(vtl.recoveryRemaining)||vtl.recoveryRemaining<0||!['snack','hotDrink',null].includes(vtl.recoveryKind)||typeof vtl.runLocked!=='boolean'||typeof vtl.low!=='boolean')return false;
 if(!r.lap||!Number.isInteger(r.lap.segment)||r.lap.segment<0||r.lap.segment>6||!Number.isFinite(r.lap.progress)||r.lap.progress<0||r.lap.progress>60)return false;
 if(!Number.isInteger(r.index)||r.index<0||r.index>=koreaSteps.length||!Array.isArray(r.completed)||r.completed.some((id,i)=>id!==koreaSteps[i]?.id)||!(r.completed.length===r.index||r.index===koreaSteps.length-1&&r.completed.length===koreaSteps.length))return false;
 if(!r.coffee||!r.umbrella||!r.snack||!r.hotDrink||!r.poses)return false;
 if(![r.complete,r.seated,r.coat,r.gloves,r.rainStarted,r.crossingStarted,r.coffee.ordered,r.coffee.paid,r.umbrella.paid,r.umbrella.open,r.snack.ordered,r.snack.paid].every(v=>typeof v==='boolean'))return false;
 if(!['shelf','empty_hand','tray','full_hand','drunk_hand'].includes(r.water)||![r.coffee,r.snack].every(i=>['shelf','hand','table','returned'].includes(i.placement))||!['shelf','hand','table','returned','stored'].includes(r.umbrella.placement)||!['sage','navy','sand'].includes(r.umbrella.color))return false;
 if(!['truck','hand','returned'].includes(r.hotDrink.placement)||!Number.isInteger(r.hotDrink.sips)||r.hotDrink.sips<0||r.hotDrink.sips>1||typeof r.hotDrink.legacy!=='boolean')return false;
 if(![r.rainSeconds,r.signalSeconds,r.coffee.readySeconds,r.coffee.remaining,r.snack.bites].every(n=>Number.isFinite(n)&&n>=0)||r.coffee.remaining>3)return false;
 if(!Number.isFinite(r.cloudSeconds)||r.cloudSeconds<0||r.cloudSeconds>8||!Number.isFinite(r.wetness)||r.wetness<0||r.wetness>1||!Number.isFinite(r.viewMinute)||r.viewMinute<960||r.viewMinute>1140)return false;
 if(!Array.isArray(r.guides)||!r.guides.every(id=>typeof id==='string')||!Array.isArray(r.photos)||!r.photos.every(p=>p&&typeof p.id==='string'&&Object.hasOwn(entryPoses,p.place)&&Number.isFinite(p.minute)))return false;
 if(!r.activities||!activityIds.every(id=>{
  const a=r.activities[id];if(!a||!['pending','complete','observed','legacy'].includes(a.status))return false;
  if(isPhotoMission(id)){const receipt=r.photoCompletions?.[id];return a.status!=='complete'||!!receipt&&typeof receipt.photoId==='string'&&receipt.photoId===a.photoId&&receipt.runId===r.runId;}
  return a.status!=='observed'&&(!a.answer||quizDefinitions[id].options.some(option=>option===a.answer))&&(a.status!=='complete'||!!a.answer&&['correct','explained'].includes(a.outcome??''));
 }))return false;
 if(!Array.isArray(s.history)||!s.history.every(h=>h&&typeof h.runId==='string'&&typeof h.completedAt==='string'))return false;
 if(r.restVisit?.inBed!==undefined&&typeof r.restVisit.inBed!=='boolean')return false;
 if(r.restVisit&&(!Object.hasOwn(entryPoses,r.restVisit.returnPlace)||typeof r.restVisit.stepId!=='string'||typeof r.restVisit.rested!=='boolean'||r.restVisit.returnPose.position.length!==3||r.restVisit.returnPose.target.length!==3||![...r.restVisit.returnPose.position,...r.restVisit.returnPose.target].every(Number.isFinite)))return false;
 return !r.complete||koreaSteps.slice(0,-1).every(st=>r.completed.includes(st.id))&&activitiesDone(r.activities,'kr',r.questRevision,r.fieldObservations)&&(r.hotDrink.legacy||r.hotDrink.placement==='returned');
}
function validTravelUnchecked(v:unknown):v is TravelState {
 if(!v||typeof v!=='object')return false;const s=v as TravelState;
 for(const id of Object.keys(countryDefinitions) as CountryId[]){
  const r=s[id];
  if(!r||r.questRevision!==undefined&&r.questRevision!==2)return false;
  if(r.trial!==undefined&&(!fieldJourney(r)||!validTrial(id,r.trial)))return false;
  if(r.fieldDiscoveries!==undefined&&(!Array.isArray(r.fieldDiscoveries)||new Set(r.fieldDiscoveries).size!==r.fieldDiscoveries.length||r.fieldDiscoveries.some(discovery=>!validFieldDiscoveryId(id,discovery))))return false;
  if(r.fieldRest!==undefined&&(id!=='ru'||r.questRevision!==2||!['water','meal'].includes(r.fieldRest)))return false;
  if(r.fieldObservations!==undefined&&(r.questRevision!==2||!Array.isArray(r.fieldObservations)||
     new Set(r.fieldObservations).size!==r.fieldObservations.length||
     r.fieldObservations.some(mission=>!countryDefinitions[id].photoMissions.includes(mission))))return false;
 }
 return Object.hasOwn(countryDefinitions,s.activeCountry)&&validFoodJournal(s.foodJournal)&&validExploration(s)&&validKorea(s)&&validSingapore(s.sg)&&validEgypt(s.eg)&&validNewMapCountry(s.rw,'rw')&&validNewMapCountry(s.ru,'ru')&&Object.hasOwn(entryPoses,s.freePlace)&&(s.mode!=='free'||visitOptions(s.activeCountry).includes(s.freePlace));
}
export function validTravel(v:unknown):v is TravelState {try{return validTravelUnchecked(v);}catch{return false;}}
function validLegacyV9(v:unknown):boolean {
 if(!v||typeof v!=='object')return false;const s=v as TravelState;
 return ['kr','sg','eg'].includes(s.activeCountry)&&validKorea(s,9)&&validSingapore(s.sg)&&validEgypt(s.eg)&&Object.hasOwn(entryPoses,s.freePlace)&&(s.mode!=='free'||countryDefinitions[s.activeCountry].places.includes(s.freePlace));
}
/** v9: every question Yuna asks is a recorded quiz. New quizzes join unfinished journeys, retired ones stay as history. */
function migrateGuideQuizzes(copy:any){
 for(const country of ['kr','sg','eg'] as const){
  const r=copy[country],steps=countryDefinitions[country].steps;
  if(!r||!Number.isInteger(r.index)||!Array.isArray(r.completed)||!Array.isArray(r.guides)||!r.activities||typeof r.activities!=='object')continue;
  // Look-arounds merged into one view per place: a trip that already saw the remaining view moves on.
  const st=steps[r.index],points:readonly {id:string}[]|undefined=country==='eg'&&!r.complete&&st&&!st.guide?egyptStudies[st.id as keyof typeof egyptStudies]:undefined;
  if(points&&Array.isArray(r.observations)&&r.completed.length===r.index&&points.every(p=>r.observations.includes(p.id))){r.completed.push(st.id);r.index++;}
  // A quiz behind the player can no longer be asked; one at or ahead of the player waits for its conversation.
  for(const [gate,id] of Object.entries(activityGates)){
   const at=steps.findIndex(v=>v.id===gate),record=r.activities[id];
   if(at>=0&&(!record||record.status==='pending'))r.activities[id]={...record,status:r.complete||r.index>at?'legacy':'pending'};
  }
  for(const [id,record] of Object.entries(freshActivities()))r.activities[id]??=record;
  for(const id of retiredActivityIds)if(r.activities[id]?.status!=='complete')r.activities[id]={...r.activities[id],status:'legacy'};
  // Conversations were rewritten around their questions, so the ones still ahead play again.
  if(!r.complete){const before=new Set(steps.slice(0,r.index).map(v=>v.guide)),ahead=new Set(steps.slice(r.index).map(v=>v.guide));r.guides=r.guides.filter((id:string)=>before.has(id)||!ahead.has(id));}
 }
 if(copy.eg?.egypt)delete copy.eg.egypt.conversations;
 copy.version=9;
}
function migrateTravelUnchecked(value:unknown):TravelState|undefined {
 if(!value||typeof value!=='object')return;
 const copy=structuredClone(value) as any,version=(value as {version?:number}).version;
 if(version!==10){
 if((version===1||version===2)&&copy.kr){
  if(version===1){copy.kr.comfort={heat:0,cold:0,foodRecovery:0};copy.kr.lap=copy.kr.completed?.includes('heat_walk')?{segment:6,progress:0}:freshLap();}
  copy.version=3;copy.kr.activities=freshActivities();
  for(const [gate,id] of Object.entries(activityGates))if(koreaSteps.some(st=>st.id===gate)&&(copy.kr.complete||copy.kr.index>koreaSteps.findIndex(st=>st.id===gate)))copy.kr.activities[id]={status:'legacy'};
  copy.kr.rainStarted=copy.kr.rainStarted||copy.kr.completed?.includes('coffee_drink');
  copy.kr.cloudSeconds=copy.kr.completed?.includes('coffee_sit')?8:0;
  copy.kr.wetness=copy.kr.rainStarted?.6:0;
  copy.kr.viewMinute=copy.kr.completed?.includes('dusk')?1140:960;
  if(copy.kr.umbrella?.paid&&copy.kr.completed?.includes('autumn_depart'))copy.kr.umbrella.placement='stored';
 }
 if((version===3||copy.version===3)&&copy.kr){
  const old=copy.kr.comfort??{heat:0,cold:0,foodRecovery:0},burden=Math.max(old.heat??0,old.cold??0);
  copy.version=4;copy.onboarding={...freshOnboarding(),phase:copy.kr.index>0||copy.kr.completed?.includes('heat_walk')?'complete':'unseen'};
  copy.kr.vitals={...freshVitality(),stamina:Math.max(0,100-burden),heatExposure:Math.max(0,Math.min(100,old.heat??0)),coldExposure:Math.max(0,Math.min(100,old.cold??0)),recoveryKind:(old.foodRecovery??0)>0?'snack':null,recoveryRemaining:Math.max(0,Math.min(25,old.foodRecovery??0)),low:100-burden<=30,runLocked:100-burden<=0};
  delete copy.kr.comfort;copy.kr.hotDrink={placement:copy.kr.complete?'returned':'truck',sips:copy.kr.complete?1:0,legacy:!!copy.kr.complete};copy.kr.restVisit=undefined;
 }
 if(copy.version===4&&copy.kr){
  copy.version=5;copy.kr.photoCompletions={};
  for(const id of ['rain_window','autumn_seoul'] as const){
   const record=copy.kr.activities?.[id];
   // A completed v4 activity is the receipt. Missing album/blob is not lost learning.
   if(record?.status==='complete'&&typeof record.photoId==='string')copy.kr.photoCompletions[id]={photoId:record.photoId,runId:copy.kr.runId};
  }
 }
 if(copy.version===5&&copy.kr){copy.version=6;copy.activeCountry='kr';copy.sg=freshCountry();}
 if(copy.version===6&&copy.sg?.activities){
  const old=copy.sg.activities.sg_humidity;
  const passedWeather=copy.sg.completed?.includes('sg_weather')||old?.status==='complete'||old?.status==='legacy';
  // Retain the old answer as history; a completed stop never becomes a new gate.
  copy.sg.activities.sg_weather_climate??={status:passedWeather?'legacy':'pending'};
  copy.kr.activities.sg_weather_climate??={status:'pending'};
  copy.version=7;
 }
 // Historical branches both used version 8; distinguish the local 30-step journey with a quest marker.
 if(copy.sg&&(copy.version===7||copy.version===8&&copy.eg&&copy.sg.singaporeQuestVersion!==2))copy.sg=migrateSingaporeV7(copy.sg);
 if(copy.sg){copy.sg.singaporeQuestVersion=2;copy.sg.observations??=[];}
 if(copy.version===7)copy.version=8;
 if(copy.version===8&&!copy.eg)copy.eg=freshEgyptCountry();
 if(copy.version===8)migrateGuideQuizzes(copy);
 // Preserve the v1–v9 normalization contract before adding any v10 fields.
 if(!validLegacyV9(copy))return;
 for(const id of ['kr','sg','eg'] as const)for(const activity of [...rwandaActivityIds,...russiaActivityIds])copy[id].activities[activity]??={status:'pending'};
 copy.controlsHelp='unseen';copy.rw=freshNewMapCountry('rw');copy.ru=freshNewMapCountry('ru');copy.version=10;
 }
 if(!validTravel(copy))return;
 delete copy.rw.pendingMapAction;delete copy.ru.pendingMapAction;
 // Apply the current running threshold to older saves without losing progress.
 for(const id of ['kr','sg','eg'] as const)copy[id].vitals.runLocked=vitalityRunLocked(copy[id].vitals);
 copy.eg=resumeCamel(copy.eg);
 // Reconnect an old visitor-shelter pose at the moved facility without changing progress.
 const oldShelter=copy.eg.poses.eg_giza;
 if(oldShelter&&copy.eg.egypt?.mount.mode==='onFoot'&&copy.eg.completed.includes('eg_shelter')&&oldShelter.position[0]>=-28&&oldShelter.position[0]<=-12&&oldShelter.position[2]>=-68&&oldShelter.position[2]<=-56){for(const point of [oldShelter.position,oldShelter.target]){point[0]+=120;point[2]+=168;}}
 // Reconnect only the obsolete quest poses; an in-progress plaza walk keeps its position.
 const krStep=koreaSteps[copy.kr.index]?.id;
 // Earlier field saves awarded the stamp on cup return. Keep earned stamps
 // on archived trips, but let a player still at the truck finish the last step.
 if(fieldJourney(copy.kr)&&copy.kr.complete&&krStep==='return_library'&&!copy.kr.completed.includes(krStep)){
  if(copy.activeCountry==='kr'&&copy.mode==='country'){
   copy.kr.complete=false;
   copy.history=copy.history.filter(item=>item.runId!==copy.kr.runId);
  }else copy.kr.completed.push(krStep);
 }
 const plazaPose=copy.kr.poses.cityhall;
 if(krStep==='street'&&plazaPose&&Math.hypot(plazaPose.position[0]+25,plazaPose.position[2]-68)<3){
  const dx=30-plazaPose.position[0],dz=72-plazaPose.position[2];
  for(const point of [plazaPose.position,plazaPose.target]){point[0]+=dx;point[2]+=dz;}
 }
 const winterPose=copy.kr.poses.gangnam;
 if((krStep==='coat'||krStep==='gloves')&&winterPose&&Math.hypot(winterPose.position[0]+16.585,winterPose.position[2]+96.581)<3){
  const dx=-7.93-winterPose.position[0],dz=-77.11-winterPose.position[2];
  for(const point of [winterPose.position,winterPose.target]){point[0]+=dx;point[2]+=dz;}
 }
 if((copy.kr.layoutVersion??0)<WORLD_LAYOUT_VERSION){
  const r=copy.kr,pose=r.poses.namsan;
  if(r.seated&&koreaSteps[r.index]?.place==='namsan'&&pose){
   const dx=namsanRest.seat[0]-pose.position[0],dz=namsanRest.seat[1]-pose.position[2];
   pose.position=[namsanRest.seat[0],pose.position[1],namsanRest.seat[1]];pose.target=[pose.target[0]+dx,pose.target[1],pose.target[2]+dz];
  }
  r.layoutVersion=WORLD_LAYOUT_VERSION;
 }
 const settled=settleExploration(copy);
 return validTravel(settled)?settled:undefined;
}
export function migrateTravel(value:unknown):TravelState|undefined {try{return migrateTravelUnchecked(value);}catch{return undefined;}}
/** The tab's own copy of the last save; with `saveLean` the JSON text that was written. */
const memorySaves=new WeakMap<object,TravelState|string>();
const protectedRawSaves=new WeakMap<object,string>();
let blockedMemory:TravelState|undefined;
function hubResume(saved:TravelState):TravelState {
 const s=structuredClone(saved);
 // Tokens belong to the discarded scene. In-memory resumes bypass migration.
 delete s.rw.pendingMapAction;
 delete s.ru.pendingMapAction;
 s.eg=resumeCamel(s.eg);
 if(!countryPlayable(s.activeCountry))return {...s,mode:'hub',hubIndex:3,hubPose:undefined};
 if(s.mode!=='hub')return s;
 return {...s,hubIndex:s.hubIndex===1||s.hubIndex===3?3:0,hubPose:undefined};
}
export function loadTravel(storage:Pick<Storage,'getItem'>|null):TravelState {
 const memory=storage?memorySaves.get(storage):blockedMemory;if(memory)return hubResume(typeof memory==='string'?JSON.parse(memory) as TravelState:memory);
 try{const raw=storage?.getItem(TRAVEL_SAVE_KEY);if(raw){if(storage)protectedRawSaves.set(storage,raw);const s=migrateTravel(JSON.parse(raw));if(s){if(storage)protectedRawSaves.delete(storage);return hubResume(s);}if(storage)protectedRawSaves.set(storage,raw);return {...newTravel(),saveRecovery:'invalid'};}}catch{/* A denied store still supports this tab's in-memory journey. */}
 return {...newTravel(),...(storage&&protectedRawSaves.has(storage)?{saveRecovery:'invalid' as const}:{})};
}
export function saveTravel(s:TravelState,storage:Pick<Storage,'setItem'>|null):boolean {
 // 3-13 (`saveLean`): serialize once and keep that text as the tab's copy.
 if(storage&&perfFlag('saveLean')){
  let json:string;try{json=JSON.stringify(s);}catch{memorySaves.set(storage,structuredClone(s));return false;}
  memorySaves.set(storage,json);
  if(s.saveRecovery==='invalid')return false;
  let saved=false;try{const original=protectedRawSaves.get(storage);if(original){storage.setItem(TRAVEL_SAVE_KEY+'.recovery.'+Date.now(),original);protectedRawSaves.delete(storage);}storage.setItem(TRAVEL_SAVE_KEY,json);saved=true;}catch{/* The IndexedDB copy below still keeps the journey. */}
  mirrorTravelSave(TRAVEL_SAVE_KEY,json,storage,saved);return saved;
 }
 if(storage)memorySaves.set(storage,structuredClone(s));else blockedMemory=structuredClone(s);
 if(!storage||s.saveRecovery==='invalid')return false;
 let json:string;try{json=JSON.stringify(s);}catch{return false;}
 let saved=false;try{const original=protectedRawSaves.get(storage);if(original){storage.setItem(TRAVEL_SAVE_KEY+'.recovery.'+Date.now(),original);protectedRawSaves.delete(storage);}storage.setItem(TRAVEL_SAVE_KEY,json);saved=true;}catch{/* The IndexedDB copy below still keeps the journey. */}
 mirrorTravelSave(TRAVEL_SAVE_KEY,json,storage,saved);return saved;
}
export function lifeAdapter(s:TravelState,freeVisitSeconds?:number):LifeState {
 const p=currentPlace(s),st=s.mode==='free'?countryDefinitions[s.activeCountry].steps.find(v=>v.place===p)??koreaSteps[0]:currentStep(s),r=activeProgress(s),b=newTrip('korea_journey');
 const stages:Record<Place,LifeState['stage']>={rw_kigali:'summer_walk',rw_musanze:'myeongdong_walk',rw_kinigi:'namsan_walk',ru_tiksi_town:'winter_walk',ru_tiksi_station:'winter_walk',ru_tiksi_tundra:'namsan_walk',eg_giza:'summer_walk',eg_siwa:'namsan_walk',eg_cairo:'myeongdong_walk',sg_marina:'summer_walk',sg_kampong:'myeongdong_walk',sg_rainforest:'namsan_walk',library:'library_select',cityhall:'summer_walk',myeongdong:'myeongdong_walk',cafe:'cafe_entry',convenience:'shop_purchase',namsan:'namsan_walk',observatory:'observatory',gangnam:'winter_walk',apartment:'home_forecast'};
 b.stage=stages[p];b.journey={chapter:st.chapter==='hub'?'summer':st.chapter,complete:false,nightReady:st.id==='winter_depart'};
 if(s.activeCountry==='eg'&&s.mode!=='hub')b.minute=egyptVisitClock(p,r.egypt!.secondsByPlace).minute;
 else if(s.activeCountry==='sg'&&s.mode!=='hub')b.minute=singaporeWeather(s.sg,p,s.mode==='free'?freeVisitSeconds:undefined).minute;
 else b.minute=p==='gangnam'?1440:p==='observatory'?r.viewMinute:st.chapter==='autumn'?960:780;
 b.poses=p==='library'?{library:s.hubPose??entryPoses.library}:Object.fromEntries(Object.entries(entryPoses).map(([place,pose])=>[place,r.poses[place as Place]??pose]));
 if(s.mode==='free'&&p==='observatory'&&!r.poses.observatory)delete b.poses.observatory;
 // Fresh new-map entries use the authored asset view; saved player poses remain authoritative.
 if(s.mode!=='hub'&&isNewMapCountry(s.activeCountry)&&!r.poses[p])delete b.poses[p];
 if(s.mode!=='hub'&&isNewMapCountry(s.activeCountry))b.minute=(s.activeCountry==='rw'?rwandaWeather(s.mode==='free'?{...r.rwanda!,visit:p==='rw_kigali'?'rw_city_dry':p==='rw_musanze'?'rw_highland_morning':'rw_highland_shower'}:r.rwanda!):russiaWeather(s.mode==='free'?{...r.russia!,visit:p==='ru_tiksi_tundra'?'ru_summer_light':'ru_winter_twilight'}:r.russia!)).minute;
 const rainClock=s.activeCountry==='kr'?seoulRainSeconds(r):r.rainSeconds;
 b.weather={contentVersion:1,profileId:'korea_journey',phase:st.chapter==='winter'?'cold':st.chapter==='autumn'?'cool':r.rainStarted?'shower':'heat',started:s.mode!=='hub'&&r.rainStarted&&rainClock<240,elapsedSeconds:rainClock};
 b.clothing={raincoat:false,hood:false,coat:r.coat,gloves:r.gloves};b.umbrellaOpen=r.umbrella.open;b.umbrellaColor=r.umbrella.color;return b;
}
