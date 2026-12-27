import {guideExpression,yunaLooks,yunaSheet} from './YunaPortrait';
import {ClinicRoom} from './ClinicRoom';
import type {HillStage} from './highlandEffort';
import {foodJourneyEnabled} from './foodJourney/availability';
import {FoodComparison,WinterTables} from './foodJourney/FoodComparison';
import {Tasting} from './foodJourney/Tasting';
import {foods} from './fieldGuide';
import {canServe,menu,nearMenu,servingFor,tableWaterAvailable,type Serving} from './foodJourney/catalog';
import type {ServingView} from './foodJourney/presentation';
import type {AnswerHandler} from './culture/Evidence';
import {explorationScene,nextFieldStop,visitOptions} from './culture/explore';
import {earnedStamp,pairComplete} from './culture/routes';
import {RouteMenu} from './culture/RouteMenu';
import {OpenAtlas} from './culture/OpenAtlas';
import {nearestStop,inReach,stops,type StopId} from './culture/stops';
import {FieldTrialPanel} from './FieldTrialPanel';
import {trials,trialKey,trialFinished,trialSummary,cityHallStop,viaCityHall} from './fieldTrials';
import {inObservatoryRegion,stepInteractionRadius} from './interactionRegion';
import {climateWind,advanceColdExposure,coldReaction} from './climateExperience';
import {kigaliBreeze} from './newMaps/kigaliBreeze';
import {countryDiscoveries,nearbyFieldDiscovery,type FieldDiscovery} from './fieldDiscoveries';
import {waterTask,localObjective,finishedTrip} from './questFlow';
import {canFinishView} from './scenicCamera';
import {retainedRoom} from '../life/roomVolumes';
import {newMapRooms} from './newMaps/rooms';
import {newMapPresentations} from './newMaps/progress';
import {isNewMapCountry,countryReleased} from './countries';
import { MobileTravelHud, useMobileHud } from './MobileTravelHud';
import { useLandscapeBlocked } from '../game/GameViewport';
import {nearbyBench} from './benchRest';
import {useSecondaryTouchActivation} from './secondaryTouch';
import {ActionNarration} from './ActionNarration';
import {actionNarration} from './actionNarrations';
import {cafeObjectiveKey,cafeActionKey,cafeMealSteps} from './cafeFlow';
import {followsThrough,hotDrinkFollowsThrough} from './followThrough';
import {TravelPurchaseDialog,purchaseForStep} from './TravelPurchaseDialog';
import {FieldGuide,GuideReference} from './FieldGuidePanel';
import {guideMedia} from './fieldGuide';
import { isSingaporeScenicStep, observationKey } from './singapore/observations';
import { prefetchPlace } from './prefetch';
import { countryDefinitions, type CountryId, isSingaporePlace,isOutdoorPlace } from './countries';
import './singapore/singapore.css';
import { activeProgress } from './state';
import { TravelWaypoint } from './TravelWaypoint';
import {GizaRadar} from './egypt/GizaRadar';
import { PlaceLoadingScreen } from './PlaceLoadingScreen';
/** 3-12 (`hudLean`): the hidden loading screen keeps its props while the HUD re-renders. */
const PlaceLoadingScreenMemo=memo(PlaceLoadingScreen);
import { loadLoadingTipIndex, nextLoadingTipIndex } from './loadingTips';
import { TravelGuideDialogue } from './TravelGuideDialogue';
import { FieldQuizDialog } from './TravelQuiz';
import { askQuiz, guideConversation, guideQuestion, guideInReach, guideMayPrecedeActivity, guideFinishLabel, gaugePages, hudHint } from './guideContent';
import {TravelCinematic} from './TravelCinematic';
import {recoverFailedTransition} from './transitionRecovery';
import {TravelDestinations} from './TravelDestinations';
import {HudTextWarm,TravelInteractionHud} from './TravelInteractionHud';
import {TravelSettings} from './TravelSettings';
import {resolveHudPresentation,resolveInteractions,hudActionLabel,type HudAction,type HudActionId} from './hudPresentation';
import {lapTarget,lapFinished,PLAZA_ARRIVAL_RADIUS} from './plazaLap';
import {loadSensory,vitalityCause,vitalityEffectStrength,vitalitySensoryPlan,vitalityRunLocked,staminaNotice,winterRest,type SensoryLevel} from './comfort';
import { UMBRELLA_OPEN_SECONDS } from '../life/umbrellaMotion';
import {SQUALL_VISIT_SECONDS} from './singapore/weather';
import { travelWeather } from './weather';
import { JOURNEY_SUMMER_CLEAR_C } from '../life/weather';
import { Dialog, CountryRecords, Credits, travelStorage } from './TravelEntry';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ArrowRight, Compass, Camera, Pause, Check, MapPin, Volume2, VolumeX, HeartPulse, Home, Ellipsis, ChevronDown, Settings2, ThermometerSun, Info, Map, Shirt, Utensils, CupSoda, BedDouble, ChevronsUp, ArrowUp } from 'lucide-react';
import LifeScene, { type LifeControls, type LifeReadout } from '../life/LifeScene';
import { perfFlag } from '../life/perfFlags';
import { numberFormat, placeDateTimeFormat } from '../i18n/formatCache';
import { whenIdle } from './idleWork';
import { markPerfCommit } from '../life/perfRecorder';
import { createWaypointFeed,libraryPageChanged,readoutChanged } from './readoutGate';
import { useLocale } from '../i18n';
import {FirstLanguageDialog} from '../i18n/FirstLanguageDialog';
import { restoreHudFocus } from './hudFocus';
import type { MessageKey } from '../i18n';
import { currentPlace, currentStep, isInHomeBed, lifeAdapter, loadTravel, reduceTravel, saveTravel, atStep, canAct, canToggleUmbrella, canVisitHome, handItem, hotDrinkPending, tutorialDone, TUTORIAL_START, TUTORIAL_WALK_TARGET, TUTORIAL_ARRIVAL_RADIUS, type TravelAction, type TravelState,type TravelWeatherSnapshot } from './state';
import { guideKey, stepKey, visitPlaces } from './story';
import type { TravelRequest } from './sceneContract';
import { loadPlayerAvatar, savePlayerAvatar, type PlayerAvatarId } from '../life/playerAvatar';
import { loadGraphicsQuality, saveGraphicsQuality, type GraphicsQuality } from '../life/graphicsQuality';
import { savePhoto, loadPhoto } from '../life/photoStore';
import { LifeSoundscape } from '../life/LifeSoundscape';
import { loadAudioMix, saveAudioMix, type AudioMix } from '../life/audioMix';
import {travelActionSound} from './audioEvents';
import {actionFeedback,type ActionFeedback} from './actionFeedback';
import {newMapClimateStatus,shouldShowClimateNotice,bearingTo} from './newMaps/climate';
import {wornItems} from './wornItems';
import {DressingPreview} from './DressingPreview';
import {wearSeconds,dressingFrame,garmentLabels,isGarment,readWardrobe,slotFor,saveOutfit,type Garment} from './wardrobe';
import {WornIcon} from './WornIcon';
import {fieldJourney,offeredFieldQuiz,fieldPhotoAvailable,pendingActivity,isPhotoMission,isQuiz,quizLessons,activityKey,experienceKey,type QuizId,type PhotoMissionId} from './activities';
import { SQUALL_TIMING } from './singapore/weather';
import { egyptSheltered } from './egypt/progress';
import {HOME_BED_APPROACH,isNearHomeBed} from './homeBed';
import {TravelPhotoHud} from './TravelActivities';
import {emptyPhotoFrame,photoSubjects,photoMissionInReach,type PhotoFrame,type PhotoRequest} from './photo';
import {persistPhoto,discardPhoto,canCapturePhoto} from './photoMemory';
import '../life/life.css';
import '../life/third-person.css';
import './travel.css';
import './activities.css';
import './game-hud.css';
import './responsive-hud.css';
import './mobile-hud.css';
import './stamina-hud.css';
import './travel-windows.css';
import './travel-type.css';

type PhotoDraft={id:string;url:string;blob:Blob;storage:'pending'|'saved'|'session';capturedAt:number;mission:PhotoMissionId|null;minute:number;season:string;weather:string;weatherSnapshot?:TravelWeatherSnapshot;place:ReturnType<typeof currentPlace>;runId:string};
const photoActionFor=(draft:PhotoDraft,storage:'saved'|'session'):TravelAction=>draft.mission?{type:'photoAccepted',id:draft.mission,runId:draft.runId,photo:{id:draft.id,place:draft.place,minute:draft.minute,mission:draft.mission,subject:photoSubjects[draft.mission].subject,storage,season:draft.season,weather:draft.weather,weatherSnapshot:draft.weatherSnapshot}}:{type:'photo',id:draft.id,place:draft.place,minute:draft.minute,storage,season:draft.season,weather:draft.weather,weatherSnapshot:draft.weatherSnapshot};

const fieldObservationObjectives: Partial<Record<PhotoMissionId,MessageKey>>={
 autumn_seoul:'travel.fieldJourney.seoulView',sg_forest:'travel.fieldJourney.forestView',eg_oasis_farm:'travel.fieldJourney.oasisView',
 rw_volcanoes:'travel.fieldJourney.volcanoView',ru_summer_tundra:'travel.fieldJourney.tundraView',
};
const fieldObservationActions: Partial<Record<PhotoMissionId,MessageKey>>={
 autumn_seoul:'travel.hud.action.seoulNight',sg_forest:'travel.hud.action.forestTrees',eg_oasis_farm:'travel.hud.action.oasisFields',
 rw_volcanoes:'travel.hud.action.volcanoRidge',ru_summer_tundra:'travel.hud.action.tundra',
};

export default function TravelPage({navigate}:{navigate(path:string):void}){
 const {t,locale,languageChosen}=useLocale();const mobileHud=useMobileHud();const [journey,setState]=useState(()=>loadTravel(travelStorage()));
 const stateRef=useRef(journey);stateRef.current=journey;
 const state=useMemo(()=>explorationScene(journey),[journey]);
 // 3-12 (`hudLean`): the HUD re-renders on every scene report while walking (about 5 a second);
 // reuse formatters and compute the authored weather once per travel state instead of per use.
 const hudLean=perfFlag('hudLean');
 const nf=(digits?:number)=>hudLean?numberFormat(locale,digits):new Intl.NumberFormat(locale,digits===undefined?undefined:{maximumFractionDigits:digits});
 const placeTime=(timeZone:string)=>hudLean?placeDateTimeFormat(locale,timeZone):new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone});
 const freeSky=state.activeCountry==='sg'&&state.mode==='free'?state.freePlace:undefined;
 const [skyClock,setSkyClock]=useState({place:freeSky,seconds:0});
 const freeSeconds=freeSky?(skyClock.place===freeSky?skyClock.seconds:0):undefined;
 const weatherMemo=useMemo(()=>travelWeather(state,freeSeconds),[state,freeSeconds]);const weatherNow=hudLean?weatherMemo:travelWeather(state,freeSeconds);
 const [sensory,setSensory]=useState<SensoryLevel>(()=>loadSensory(travelStorage()));const [target,setTarget]=useState<string|null>(null);
 const [quality,setQuality]=useState<GraphicsQuality>(()=>loadGraphicsQuality(travelStorage()));const [avatar,setAvatar]=useState<PlayerAvatarId>(()=>loadPlayerAvatar(travelStorage()));
 const [readout,setReadout]=useState<LifeReadout>({position:[0,0,0],yaw:0,distance:0,near:false,route:[],fps:0,ready:false});
 // QA recorder only: counts page commits for the plan's HUD budget (1-2).
 useEffect(()=>{if(perfFlag('recorder'))markPerfCommit();});
 const [serving,setServing]=useState<ServingView>();
 const [sample,setSample]=useState<Serving>();
 const [foodDetail,setFoodDetail]=useState<Serving['food']>();
 const [bookFood,setBookFood]=useState<Serving['food']>();
 const [selected,setSelected]=useState<Garment>('coat');
 const [equipped,setEquipped]=useState(readWardrobe);
 const hillCurtain=useRef<HTMLDivElement>(null);
 const [hillStage,setHillStage]=useState<HillStage>('rested');
 const [panel,setPanel]=useState<'clinic'|'wardrobe'|'fitting'|'foodMenu'|'routes'|'atlas'|'trial'|'pause'|'records'|'quiz'|'settings'|'credits'|'country'|'destinations'|'purchase'|'restart'|'photoObserve'|'tutorialHelp'|'fieldGuide'|'mobileMenu'|'mobileObjective'|'mobileMap'|'mobileStory'|null>(null);
 useEffect(()=>{if(panel!=='fieldGuide'){setBookFood(undefined);setFoodDetail(undefined);}},[panel]);
 const [objectiveOpen,setObjectiveOpen]=useState(false),[toolsOpen,setToolsOpen]=useState(false),[lookLocked,setLookLocked]=useState(false),[shadeRecovering,setShadeRecovering]=useState(false),[sunExposed,setSunExposed]=useState(false);
 const [followRide,setFollowRide]=useState(false);
 const stopRide=useCallback(()=>setFollowRide(false),[]);
 const [routeCountry,setRouteCountry]=useState<TravelState['activeCountry']>('kr');
 const [atlasStop,setAtlasStop]=useState<StopId>();
 const [tracking,setTracking]=useState<string>();
 const [discoveryToast,setDiscoveryToast]=useState<{clue:FieldDiscovery;country:TravelState['activeCountry'];runId:string}|null>(null);
 useEffect(()=>{if(!discoveryToast)return;const timer=setTimeout(()=>setDiscoveryToast(null),5500);return()=>clearTimeout(timer);},[discoveryToast]);
 const [pendingMobilePhoto,setPendingMobilePhoto]=useState(false);
 const [mobileMenuActions,setMobileMenuActions]=useState<HudAction[]>([]),[pendingMobileAction,setPendingMobileAction]=useState<HudActionId|null>(null);
 const toolsButton=useRef<HTMLButtonElement>(null);
 const dismissedScenic=useRef<string|null>(null);
 useEffect(()=>{const orientation=window.matchMedia('(orientation: landscape)'),compact=window.matchMedia('(max-width: 1100px), (max-height: 550px)');const reset=()=>{setObjectiveOpen(false);setToolsOpen(false);};orientation.addEventListener('change',reset);compact.addEventListener('change',reset);return()=>{orientation.removeEventListener('change',reset);compact.removeEventListener('change',reset);};},[]);
 const [photo,setPhoto]=useState<PhotoRequest>(),[photoFrame,setPhotoFrame]=useState<PhotoFrame>(emptyPhotoFrame);
 const [homeMenuAllowed,setHomeMenuAllowed]=useState(false);
 const [actionPresentation,setActionPresentation]=useState<{id:string;kind:TravelRequest['kind']}|null>(null);
 const [inputMode,setInputMode]=useState<'keyboard'|'touch'>(()=>window.matchMedia('(pointer: coarse), (max-width: 1100px), (max-height: 550px)').matches?'touch':'keyboard');
 useEffect(()=>{const key=(event:KeyboardEvent)=>{if(!['Shift','Control','Alt','Meta'].includes(event.key))setInputMode('keyboard');};const pointer=(event:PointerEvent)=>{if(event.pointerType==='touch')setInputMode('touch');else if(event.pointerType==='mouse'&&window.innerWidth>1100)setInputMode('keyboard');};window.addEventListener('keydown',key);window.addEventListener('pointerdown',pointer);return()=>{window.removeEventListener('keydown',key);window.removeEventListener('pointerdown',pointer);};},[]);
 const [photoBusy,setPhotoBusy]=useState(false),[photoError,setPhotoError]=useState(false);
 const [draft,setDraft]=useState<PhotoDraft>();const draftRef=useRef(draft);draftRef.current=draft;
 const previewClock=useRef<{id:string;remaining:number}|undefined>(undefined);
 const [recentPhoto,setRecentPhoto]=useState<{url:string;status:MessageKey}>();
 useEffect(()=>{if(!recentPhoto)return;const timer=setTimeout(()=>setRecentPhoto(undefined),3800);return()=>{clearTimeout(timer);URL.revokeObjectURL(recentPhoto.url);};},[recentPhoto]);
 const restChain=useRef(false),bookmarkAfterFold=useRef(false),photoEpoch=useRef(0),keptPhotos=useRef(new Set<string>());
 const singaporeMealChain=useRef(false),singaporeOrderChain=useRef(false),cafeOrderChain=useRef(false);
 const fieldHandlingChain=useRef<'rw_meal_order'|'ru_coat'|null>(null),hotDrinkChain=useRef(false);
 useEffect(()=>()=>{photoEpoch.current++;},[]);
 useEffect(()=>()=>{if(draft?.url){URL.revokeObjectURL(draft.url);if(!keptPhotos.current.has(draft.id))void discardPhoto(draft.id);}},[draft?.url]);
 const [cinematicExit,setCinematicExit]=useState(false),[cinematicOrigin,setCinematicOrigin]=useState<[number,number]>([.5,.55]);
 const cinematicActive=state.mode==='hub'&&state.hubIndex===2,cinematicVisible=cinematicActive||cinematicExit;
 const [guide,setGuide]=useState<string|null>(null),[guideAtQuestion,setGuideAtQuestion]=useState(false),[gaugeFocus,setGaugeFocus]=useState(false),[request,setRequest]=useState<TravelRequest>(),[progress,setProgress]=useState(0),[notice,setNotice]=useState<MessageKey>(),[saveFailed,setSaveFailed]=useState(false),[muted,setMuted]=useState(true);
 const explicitMute=useRef((()=>{try{return travelStorage()?.getItem('travel.audio.muted.v1')==='true';}catch{return false;}})());
 const [pageHidden,setPageHidden]=useState(()=>typeof document!=='undefined'&&document.hidden);
 // What the last finished action did; shown for a few seconds because dressing and eating leave nothing in view.
 // A chained pair (coat, then gloves) keeps both lines up; each leaves five seconds after it appeared.
 const [feedback,setFeedback]=useState<(ActionFeedback&{nonce:number;until:number})[]>([]);
 useEffect(()=>{if(!feedback.length)return;const timer=setTimeout(()=>setFeedback(list=>list.filter(item=>item.until>performance.now()+50)),Math.max(100,feedback[0].until-performance.now()));return()=>clearTimeout(timer);},[feedback]);
 const criticalNotice=!!notice&&['travel.approachBlocked','travel.transitionFailed','travel.photoFailed','travel.photo.capacity','travel.photo.hands','travel.photo.position'].includes(notice);
 useEffect(()=>{if(!notice||criticalNotice)return;const timer=setTimeout(()=>setNotice(undefined),6000);return()=>clearTimeout(timer);},[notice,criticalNotice]);
 useEffect(()=>{if(!toolsOpen)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setToolsOpen(false);toolsButton.current?.focus();}};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[toolsOpen]);
 useEffect(()=>{const visibility=()=>setPageHidden(document.hidden);document.addEventListener('visibilitychange',visibility);return()=>document.removeEventListener('visibilitychange',visibility);},[]);
 const controls=useRef<LifeControls|null>(null),nonce=useRef(0),requestRef=useRef<TravelRequest|undefined>(undefined);requestRef.current=request;
 const startRequest=useCallback((value:TravelRequest)=>{if(requestRef.current)return;if(value.kind!=='clothe')sound.current?.prepareAction(travelActionSound(value));requestRef.current=value;setRequest(value);setProgress(0);},[]);
 const sound=useRef<LifeSoundscape|null>(null);
 const bodyBreathSerial=useRef(0);
 useEffect(()=>{const audio=new LifeSoundscape();sound.current=audio;audio.onBodyGasp=()=>{bodyBreathSerial.current++;};if(!explicitMute.current)audio.prepare(currentPlace(stateRef.current));
  // Local QA only: read music/loading state without exposing it in production.
  const qa=import.meta.env.DEV||(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('qa'));if(qa)(window as unknown as {travelAudio?:unknown}).travelAudio={music:()=>audio.musicStats,loading:()=>audio.loadingStats,setPlace:(value:string)=>audio.setPlace(value)};
  return()=>{if(qa)delete (window as unknown as {travelAudio?:unknown}).travelAudio;audio.dispose();};},[]);
 const chooseAudio=useCallback((value:boolean)=>{
  explicitMute.current=value;
  try{travelStorage()?.setItem('travel.audio.muted.v1',String(value));}catch{/* The sound choice still works in this tab. */}
  if(value){sound.current?.disable();setMuted(true);}else void sound.current?.enable().then(()=>setMuted(false)).catch(()=>setMuted(true));
 },[]);
 // Browsers start audio only from a gesture: restore the saved "sound on" choice at the first tap or key.
 useEffect(()=>{
  const unlock=()=>{if(explicitMute.current||sound.current?.enabled)return;void sound.current?.enable().then(()=>{if(!explicitMute.current)setMuted(false);else sound.current?.disable();}).catch(()=>{});};
  window.addEventListener('pointerdown',unlock,true);window.addEventListener('keydown',unlock,true);
  return()=>{window.removeEventListener('pointerdown',unlock,true);window.removeEventListener('keydown',unlock,true);};
 },[]);
 const place=currentPlace(state),step=currentStep(state),life=useMemo(()=>lifeAdapter(state,freeSeconds),[state,freeSeconds]);
 useEffect(()=>sound.current?.setPlace(place),[place]);
 const [audioMix,setAudioMix]=useState(()=>loadAudioMix(travelStorage()));
 useEffect(()=>sound.current?.setMix(audioMix),[audioMix]);
 const chooseMix=useCallback((value:AudioMix)=>{setAudioMix(value);saveAudioMix(travelStorage(),value);},[]);
 // Arrival and observation steps have no contact sound; a soft chime confirms them.
 const lastStepCue=useRef<{country:string;run:string;index:number;kind:string}|null>(null);
 const stepIndex=activeProgress(state).index,stepRun=String(activeProgress(state).runId??'');
 useEffect(()=>{const previous=lastStepCue.current,next=state.mode==='country'?{country:state.activeCountry,run:stepRun,index:stepIndex,kind:step.kind}:null;lastStepCue.current=next;if(previous&&next&&previous.country===next.country&&previous.run===next.run&&next.index===previous.index+1&&['walk','inspect','view'].includes(previous.kind))sound.current?.action('ui_complete');},[state.mode,state.activeCountry,stepRun,stepIndex,step.kind]);
 const country=countryDefinitions[state.activeCountry];
 const ridingToShelter=state.mode==='country'&&step.id==='eg_dust_approach'&&state.eg.egypt?.mount.mode==='riding';
 useEffect(()=>{if(!ridingToShelter)stopRide();},[ridingToShelter,stopRide]);
 const nextPlace=country.steps.slice(activeProgress(state).index+1).find(next=>next.place!==place)?.place;
 useEffect(()=>{if(state.mode!=='country'||!readout.ready||!nextPlace||pageHidden)return;const abort=new AbortController();const timer=setTimeout(()=>void prefetchPlace(nextPlace,abort.signal,{lite:quality==='standard',canUseKtx2:controls.current?.canPrefetchKtx2}).catch(()=>{/* Normal destination loading supplies retry UI. */}),1500);return()=>{clearTimeout(timer);abort.abort();};},[state.mode,state.activeCountry,place,readout.ready,nextPlace,pageHidden,quality]);
 const body=activeProgress(state).vitals,bodyLocked=vitalityRunLocked(body),cause=vitalityCause(body),factor=sensory==='off'?0:sensory==='reduced'?.25:1;
 const activity=pendingActivity(state);
 const progressRecord=activeProgress(state);
 const fieldRun=fieldJourney(progressRecord);
 const [recordQuiz,setRecordQuiz]=useState<QuizId>();
 const offeredQuiz=['rw_to_musanze','rw_musanze_arrive','ru_to_summer','ru_summer_arrive','ru_wind_warning','rw_clouds','sg_clouds','eg_irrigate','eg_follow_water','eg_dust_approach','eg_shelter','sg_shelter','sg_squall','crossing','ru_shelter_enter','rw_shelter_walk'].includes(step.id)?undefined:offeredFieldQuiz(state);
 const observationObjective:MessageKey|undefined=fieldRun&&activity&&isPhotoMission(activity)?fieldObservationObjectives[activity]:undefined;
 const via=fieldRun&&step.id==='heat_walk'&&viaCityHall(progressRecord);
 const fieldObjective:MessageKey|undefined=!fieldRun?undefined:via?'travel.trial.via':
  step.id==='sg_clouds'&&progressRecord.trial?.choice==='covered'?'travel.trial.covered':step.id==='heat_walk'?'travel.fieldJourney.shade':
  state.activeCountry==='kr'&&['coffee_table','coffee_sit','coffee_drink','coffee_down'].includes(step.id)?'travel.fieldJourney.cafe':
  step.id==='sg_bay_photo'?'travel.fieldJourney.merlion':
  step.id==='eg_ride_view_b'?'travel.fieldJourney.pyramids':
  step.id==='rw_city_photo'?'travel.fieldJourney.kigaliHills':
  step.id==='ru_winter_photo'?'travel.fieldJourney.winterCoastStep':
  ['rw_meal_order','rw_meal_pay'].includes(step.id)?'travel.fieldJourney.musanzeOrder':
  ['rw_meal_pick','rw_meal_table'].includes(step.id)?'travel.fieldJourney.musanzeTray':
  ['rw_meal_sit','rw_meal_eat','rw_meal_talk'].includes(step.id)?'travel.fieldJourney.musanzeMeal':
  ['rw_meal_tidy','rw_meal_stand'].includes(step.id)?'travel.fieldJourney.musanzeTidy':
  step.id==='eg_follow_water'?'travel.fieldJourney.siwaWater':
  ['umbrella_open','rain_lane','rain_rest'].includes(step.id)&&state.kr.rainSeconds>=240?'travel.fieldJourney.wetStreet':undefined;
 const objectiveKey=localObjective(step,state)??fieldObjective??(step.observation?(state.activeCountry==='eg'?`travel.eg.observe.${step.observation}` as MessageKey:observationKey(step.observation)):cafeObjectiveKey(step.id,state.activeCountry==='kr'&&state.kr.rainStarted&&state.kr.rainSeconds<240));
 const actionKey=step.observation?(state.activeCountry==='eg'?`travel.eg.observe.${step.observation}` as MessageKey:observationKey(step.observation)):cafeActionKey(step.id);
 const humidHeat=state.activeCountry==='sg'&&state.mode==='country'&&weatherNow.phase==='after_shower'&&body.heatExposure>12;
 const activityNear=!activity||!isPhotoMission(activity)||photoMissionInReach(activity,readout.position);
 const nearbyPhoto=fieldRun?country.photoMissions.find(id=>fieldPhotoAvailable(state,id)&&photoSubjects[id].place===place&&photoMissionInReach(id,readout.position)):undefined;
 // A skipped question waits on the HUD; before Yuna asks it, the conversation opens on its own.
 const quizAsked=!!activity&&isQuiz(activity)&&activeProgress(state).guides.includes(quizLessons[activity]);
 const readoutRef=useRef(readout);readoutRef.current=readout;
 const [scenePlace,setScenePlace]=useState(place),[covered,setCovered]=useState(true);
 const [loadingTipIndex,setLoadingTipIndex]=useState(loadLoadingTipIndex);
 useEffect(()=>{if(panel||guide||photo||request||cinematicVisible||covered){setToolsOpen(false);setObjectiveOpen(false);}},[panel,guide,photo,request,cinematicVisible,covered]);
 const transitionOrigin=useRef<TravelState|undefined>(undefined),arrivalCue=useRef<string|undefined>(undefined);
 const dispatch=useCallback((action:TravelAction)=>setState(previous=>{const next=reduceTravel(previous,action);if(currentPlace(previous)!==currentPlace(next))transitionOrigin.current=previous;return next;}),[]);
 // 1-2 (`hudBatch`): vitals change every 0.25s; apply two exposure ticks per commit, in order,
 // and commit scene reports only when the HUD or a quest check would see a change.
 const hudBatch=perfFlag('hudBatch'),exposureQueue=useRef<TravelAction[]>([]),exposureTimer=useRef<ReturnType<typeof setTimeout>>(undefined);
 const flushExposure=useCallback(()=>{clearTimeout(exposureTimer.current);exposureTimer.current=undefined;const queued=exposureQueue.current;if(!queued.length)return;exposureQueue.current=[];
  setState(previous=>queued.reduce((state,action)=>reduceTravel(state,action),previous));},[]);
 const queueExposure=useCallback((action:TravelAction)=>{if(!hudBatch){dispatch(action);return;}
  // The 0.25s clock tick rides in the same queue, so a half second of ticks and exposure is one commit.
  exposureQueue.current.push(action);if(exposureQueue.current.filter(queued=>queued.type===action.type).length>=2)flushExposure();else exposureTimer.current??=setTimeout(flushExposure,600);},[hudBatch,dispatch,flushExposure]);
 useEffect(()=>flushExposure,[flushExposure]);
 const libraryPin=useMemo(createWaypointFeed,[]);
 const commitReadout=useCallback((next:LifeReadout)=>{
  const current=stateRef.current;
  if(hudBatch&&scenePlace==='library'&&current.mode==='hub'){
   libraryPin.update(next);
   const goal=currentStep(current);
   setReadout(previous=>libraryPageChanged(previous,next)||
    atStep(goal,previous.position)!==atStep(goal,next.position)||
    guideInReach(goal,previous.position,current)!==guideInReach(goal,next.position,current)?next:previous);
  }else{
   libraryPin.update(undefined);
   setReadout(previous=>!hudBatch||readoutChanged(previous,next)?next:previous);
  }
 },[hudBatch,scenePlace,libraryPin]);
 const checkpoint=useCallback(()=>{if(transitionOrigin.current){setSaveFailed(!saveTravel(transitionOrigin.current,travelStorage()));return transitionOrigin.current;}let s=stateRef.current;const mounted=controls.current?.getMountedState?.();if(s.activeCountry==='eg'&&mounted)s=reduceTravel(s,{type:'camelPose',...mounted});const p=controls.current?.getPose();const next=p?reduceTravel(s,{type:'pose',place:currentPlace(s),pose:p}):s;setSaveFailed(!saveTravel(next,travelStorage()));return next;},[]);
 const lastSaved=useRef(0),saveTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),saveBoundary=useRef('');
 // 3-13 (`saveLean`): progress steps save at once; routine changes (stamina, exposure, pose) every 3 s in idle time.
 const saveLean=perfFlag('saveLean'),saveIdle=useRef<(()=>void)|undefined>(undefined);
 useEffect(()=>{const boundary=[state.mode,state.hubIndex,state.exploration?.target,JSON.stringify(state.notes),JSON.stringify(state.foodJournal),state.rw.rwanda?.meal.waterDrunk,activeProgress(state).index,state.onboarding.phase,activeProgress(state).lap.segment,activeProgress(state).snack.bites,activeProgress(state).hotDrink.placement,activeProgress(state).coffee.remaining,activeProgress(state).restVisit?.rested,activeProgress(state).restVisit?.inBed,saveLean?'':Math.round(activeProgress(state).vitals.stamina),JSON.stringify(activeProgress(state).activities),JSON.stringify(activeProgress(state).observations)].join(':');const immediate=boundary!==saveBoundary.current;saveBoundary.current=boundary;
  clearTimeout(saveTimer.current);const write=()=>{saveIdle.current=undefined;setSaveFailed(!saveTravel(transitionOrigin.current??stateRef.current,travelStorage()));lastSaved.current=Date.now();};
  const every=saveLean?3000:1000,later=saveLean?()=>{saveIdle.current=whenIdle(write);}:write;
  if(immediate)write();else if(Date.now()-lastSaved.current>=every)later();else saveTimer.current=setTimeout(later,every-(Date.now()-lastSaved.current));
  return()=>{clearTimeout(saveTimer.current);saveIdle.current?.();saveIdle.current=undefined;};
 },[state,saveLean]);
 useEffect(()=>{if(place===scenePlace)return;const indoors=['apartment','library','cafe','convenience','observatory'];arrivalCue.current=place==='cafe'?'cafe_entry':indoors.includes(place)?'door_open':indoors.includes(scenePlace)?'door_close':undefined;setLoadingTipIndex(nextLoadingTipIndex());setCovered(true);setTarget(null);const timer=setTimeout(()=>setScenePlace(place),180);return()=>clearTimeout(timer);},[place,scenePlace]);
 useEffect(()=>{if(scenePlace===place&&readout.ready){const timer=setTimeout(()=>{setCovered(false);transitionOrigin.current=undefined;setSaveFailed(!saveTravel(stateRef.current,travelStorage()));lastSaved.current=Date.now();},40);return()=>clearTimeout(timer);}},[readout.ready,scenePlace,place]);
 useEffect(()=>{const save=()=>{
  // The short preview may still be on screen when the tab closes. Preserve an
  // already stored photo and its mission receipt while leaving Retake reversible.
  const candidate=draftRef.current;
  if(candidate?.storage==='saved'&&!keptPhotos.current.has(candidate.id)){
   const next=reduceTravel(stateRef.current,photoActionFor(candidate,'saved'));
   if(next!==stateRef.current){stateRef.current=next;keptPhotos.current.add(candidate.id);setState(next);}
  }
  checkpoint();
 };window.addEventListener('pagehide',save);return()=>{save();window.removeEventListener('pagehide',save);};},[checkpoint]);
 // 3-13 (`saveLean`): routine saves are 3 s apart, so a tab sent to the background also saves now.
 useEffect(()=>{if(!saveLean)return;const hidden=()=>{if(document.visibilityState==='hidden')checkpoint();};document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden);},[saveLean,checkpoint]);
 // Leave unfinished dialogue unread. On resuming, the current step can offer it again.
 useEffect(()=>{
  setGuide(null);setGuideAtQuestion(false);setGaugeFocus(false);
  requestRef.current=undefined;setRequest(undefined);setActionPresentation(null);setProgress(0);
  restChain.current=false;singaporeMealChain.current=false;singaporeOrderChain.current=false;
  cafeOrderChain.current=false;fieldHandlingChain.current=null;hotDrinkChain.current=false;bookmarkAfterFold.current=false;
  controls.current=null;setReadout(r=>({...r,ready:false}));
  setShadeRecovering(false);setSunExposed(false);setDiscoveryToast(null);
 },[place]);
 const guideNear=guideInReach(step,readout.position,state);
 // A return must have committed its final step before the passport is shown.
 useEffect(()=>{dismissedScenic.current=null;},[stepRun,step.id]);
 const previousJourney=useRef(state);
 const showPassport=useRef(false);
 useEffect(()=>{
  const before=previousJourney.current;
  previousJourney.current=state;
  if(before.mode==='country'&&state.mode==='hub'){
   const steps=countryDefinitions[before.activeCountry].steps;
   showPassport.current=finishedTrip(before,state,steps[steps.length-1]);
  }else if(state.mode!=='hub')showPassport.current=false;
 },[state]);
 const needsControlsHelp=!state.history.length&&!tutorialDone(state)&&isNewMapCountry(state.activeCountry)&&state.mode==='country'&&(!state.controlsHelp||state.controlsHelp==='unseen');
 useEffect(()=>{if(needsControlsHelp&&languageChosen&&!cinematicVisible&&!covered&&readout.ready&&!panel&&!request&&!photo)setPanel('tutorialHelp');},[needsControlsHelp,languageChosen,cinematicVisible,covered,readout.ready,panel,request,photo]);
 useEffect(()=>{
  if(needsControlsHelp||!languageChosen||cinematicVisible||scenePlace!==place||covered||!readout.ready||activeProgress(state).restVisit||guide||panel||request||photo)return;
  if(state.mode==='country'&&step.id==='heat_walk'&&!tutorialDone(state))return;
  if(showPassport.current&&state.mode==='hub'&&scenePlace===place){
   showPassport.current=false;
   setPanel('records');
   return;
  }
  const id=step.guide;
  if(!id||state.mode==='free'||!guideNear||activity&&!guideMayPrecedeActivity(id)||id==='complete'&&hotDrinkPending(state))return;
  if(!activeProgress(state).guides.includes(id))setGuide(id);
 },[needsControlsHelp,scenePlace,place,step.id,state.mode,activity,guideNear,covered,readout.ready,activeProgress(state).restVisit,guide,panel,request,photo,activeProgress(state).guides,state.onboarding.phase,activeProgress(state).hotDrink.placement,cinematicVisible,languageChosen]);
 useEffect(()=>{if(!languageChosen||cinematicVisible||state.mode!=='country'||activeProgress(state).restVisit||panel||step.id!=='heat_walk'||covered||!readout.ready||guide)return;const id=state.onboarding.phase==='unseen'?'tutorialWelcome':state.onboarding.phase==='run_intro'?'tutorialRun':state.onboarding.phase==='look_intro'?'tutorialLook':state.onboarding.phase==='weather_intro'?'tutorialWeather':state.onboarding.phase==='weather_done'?'tutorialRelation':null;if(id)setGuide(id);},[state.mode,state.onboarding.phase,activeProgress(state).restVisit,panel,step.id,covered,readout.ready,guide,cinematicVisible,languageChosen]);
 useEffect(()=>{if(!cinematicVisible&&state.mode==='hub'&&state.hubIndex===3&&!guide)setPanel('destinations');},[state.mode,state.hubIndex,guide,cinematicVisible]);
 // The shared loading screen owns the wait after the arrival film finishes.
 useEffect(()=>{if(cinematicExit&&!cinematicActive&&scenePlace===place&&readout.ready&&!covered)setCinematicExit(false);},[cinematicExit,cinematicActive,scenePlace,place,readout.ready,covered]);
 const finishCinematic=useCallback((countryId:TravelState['activeCountry'],runId:string)=>{const s=stateRef.current;if(s.mode!=='hub'||s.hubIndex!==2||countryId!==s.activeCountry||runId!==activeProgress(s).runId)return;setCinematicExit(true);dispatch({type:'cinematicFinished',countryId,runId});},[dispatch]);
 const landscapeBlocked=useLandscapeBlocked();
 const paused=landscapeBlocked||!languageChosen||cinematicVisible||!!panel||!!guide||covered||scenePlace!==place;
 if(request?.kind==='view')life.minute=960+180*progress;
 useEffect(()=>{setSkyClock(prev=>prev.place===freeSky?prev:{place:freeSky,seconds:0});},[freeSky]);
 useEffect(()=>{
  if(!freeSky||paused||photo||!readout.ready||pageHidden)return;
  const timer=setInterval(()=>{if(!document.hidden)setSkyClock(prev=>prev.seconds>=SQUALL_VISIT_SECONDS?prev:{place:freeSky,seconds:prev.seconds+.25});},250);
  return ()=>clearInterval(timer);
 },[freeSky,paused,photo,readout.ready,pageHidden]);
 useEffect(()=>{setHillStage('rested');},[scenePlace]);
 const altitudeEffort=place==='rw_kinigi'&&!paused&&!photo&&!request?(hillStage==='slow'?1:hillStage==='breathing'?.5:0):0;
 const climateCold=useRef(0),coldExposure=useRef({place:"",seconds:0}),coldTick=useRef(0);
 const audioRoom=useRef<string|undefined>(undefined);
 const audioWeather=weatherNow;
 const {rainIntensity:audioRain,gustStrength:audioGust,phase:audioWeatherPhase}=audioWeather;
 useEffect(()=>{
  const updateAudio=()=>{
  const room=retainedRoom(newMapRooms[place]??[],readout.position,audioRoom.current);
  const indoors=!isOutdoorPlace(place)||room?.kind==='interior';
  const now=performance.now()/1000,dt=coldTick.current?now-coldTick.current:0;coldTick.current=now;
  coldExposure.current=advanceColdExposure(coldExposure.current,place,dt,audioWeather.temperatureC,indoors,paused||!!photo||pageHidden||!readout.ready);
  climateCold.current=coldReaction(coldExposure.current,audioWeather.temperatureC,indoors,activeProgress(state).coat,!!activeProgress(state).gloves);
  const wind=climateWind(place,audioWeather);
  const cold=climateCold.current>0;
  audioRoom.current=room?.id;
  sound.current?.update({
  altitudeEffort,outdoors:!indoors,windCharacter:wind.character,windStrength:wind.strength,windExposure:room?1-room.windAttenuation:1,
  openLandscape:isNewMapCountry(state.activeCountry),
  raining:audioRain>0, rainIntensity:audioRain,
  sheltered:!!room||place==='eg_giza'&&egyptSheltered(readout.position)||place==='sg_kampong'&&(readout.position[0]<-5.8||readout.position[0]>5.7),
  forest:place==='sg_rainforest'||place==='eg_siwa',desert:place==='eg_giza',oasis:place==='eg_siwa',gustStrength:place==='rw_kigali'?kigaliBreeze(readout.position[0],readout.position[2])*(sensory==='off'?0:sensory==='reduced'?.4:1):audioGust,thunder:state.activeCountry==='sg'&&audioWeatherPhase==='squall',
  umbrella:activeProgress(state).umbrella.open,
  cityVariant:['myeongdong','gangnam'].includes(place)?2:1,
  bodyCause:state.mode==='country'&&body.low?(indoors&&cause==='cold'?null:vitalitySensoryPlan(body,sensory).cause):cold?'cold':null,
  bodyAmbient:!(state.mode==='country'&&body.low)&&cold,
  bodyVoice:avatar,
  bodyIntensity:state.mode==='country'&&body.low?vitalitySensoryPlan(body,sensory).intensity:climateCold.current,
  bodyExhausted:state.mode==='country'&&bodyLocked,
  sensory,
  muted:muted||(paused&&panel!=='wardrobe'&&panel!=='fitting')||!!photo||pageHidden,
  musicSuppressed:cinematicVisible,
 });};updateAudio();const timer=setInterval(updateAudio,250);return()=>clearInterval(timer);},[altitudeEffort,place,readout.ready,audioWeather.temperatureC,audioWeather.windSpeedMps,activeProgress(state).coat,activeProgress(state).gloves,readout.position[0],readout.position[1],readout.position[2],state.activeCountry,state.mode,audioRain,audioGust,audioWeatherPhase,activeProgress(state).umbrella.open,body.low,body.stamina,cause,sensory,avatar,muted,paused,panel,photo,pageHidden,cinematicVisible]);
 useEffect(()=>{if(covered||scenePlace!==place||!readout.ready||!arrivalCue.current)return;const cue=arrivalCue.current;arrivalCue.current=undefined;sound.current?.action(cue);},[covered,scenePlace,place,readout.ready]);
 useEffect(()=>{if(state.mode!=='country'||paused||photo||!readout.ready)return;const timer=setInterval(()=>{if(!document.hidden)queueExposure({type:'tick',seconds:.25,position:readoutRef.current.position,stormScene:sensory!=='off'&&['eg_dust_clear','rw_shelter_view','ru_shelter_view'].includes(requestRef.current?.id??''),crossingClear:readoutRef.current.crossingClear});},250);return()=>clearInterval(timer);},[state.mode,paused,photo,readout.ready,queueExposure,sensory]);
 const begin=useCallback((confirmed=false,wear=false)=>{const s=stateRef.current,st=currentStep(s),position=(s.mode==='hub'?libraryPin.snapshot():undefined)?.position??readout.position;if(st.id==='crossing_wait'||photo||(paused&&!wear)||requestRef.current||!readout.ready||!atStep(st,position)||(!confirmed&&target!==st.id)||!canAct(s))return;
  if(s.mode==='hub'&&st.id==='book'){
   sound.current?.action('book_pickup');
   dispatch({type:'completed',id:st.id,place:st.place,position,runId:activeProgress(s).runId});
   return;
  }
  if(st.kind==='clothe'&&isGarment(st.id)&&!wear){setSelected(st.id);setPanel('fitting');return;}
  if(st.id==='depart'){setPanel('country');return;}
  if(!confirmed&&purchaseForStep(st.id)){setPanel('purchase');return;}
  if(st.id==='autumn_depart'&&activeProgress(s).umbrella.open){bookmarkAfterFold.current=true;startRequest({nonce:++nonce.current,id:'bookmark_fold',kind:'open',seconds:UMBRELLA_OPEN_SECONDS,umbrellaToggle:'close'});setProgress(0);return;}
  if((cafeMealSteps as readonly string[]).includes(st.id)||st.id==='coat')restChain.current=true;
  if(st.id==='sg_drink_table')singaporeMealChain.current=true;
  if(fieldJourney(activeProgress(s))&&st.id==='ru_coat'){dismissedScenic.current=null;fieldHandlingChain.current='ru_coat';}
  const actionNonce=++nonce.current;
  if(isNewMapCountry(s.activeCountry))dispatch({type:'newMapActionStarted',countryId:s.activeCountry,runId:activeProgress(s).runId,id:st.id,place:st.place,position,nonce:actionNonce});
  startRequest({countryId:s.activeCountry,runId:activeProgress(s).runId,nonce:actionNonce,id:st.id,observation:st.observation,kind:st.kind,seconds:st.kind==='clothe'?wearSeconds:st.seconds});setProgress(0);
 },[photo,paused,readout,target,libraryPin]);
 useEffect(()=>{if(state.activeCountry==='eg'&&state.mode==='country'&&step.kind==='inspect'&&(step.seconds===0||step.id==='eg_dust_clear'&&dismissedScenic.current!==step.id)&&!paused&&!guide&&!request&&readout.ready&&atStep(step,readout.position)&&!pendingActivity(state)&&(!step.guide||state.eg.guides.includes(step.guide)))begin(true);},[state,step,paused,guide,request,readout,begin]);
 useEffect(()=>{if(languageChosen&&state.activeCountry==='sg'&&state.mode==='country'&&step.kind==='inspect'&&isSingaporeScenicStep(step.id)&&dismissedScenic.current!==step.id&&!paused&&!guide&&!request&&readout.ready&&atStep(step,readout.position)&&canAct(state)&&(!step.guide||state.sg.guides.includes(step.guide)))begin(true);},[languageChosen,state,step,paused,guide,request,readout,begin]);
 // Walking objectives observe actual scene positions; menus never advance them.
 useEffect(()=>{if(isNewMapCountry(state.activeCountry)&&state.mode==='country'&&step.kind==='walk'&&!paused&&readout.ready&&atStep(step,readout.position)&&!request&&canAct(state)){const actionNonce=++nonce.current;dispatch({type:'newMapActionStarted',countryId:state.activeCountry,runId:activeProgress(state).runId,id:step.id,place,position:readout.position,nonce:actionNonce});dispatch({type:'completed',id:step.id,place,position:readout.position,runId:activeProgress(state).runId,nonce:actionNonce});return;}if(step.id==='heat_walk'&&(fieldJourney(activeProgress(state))?atStep(step,readout.position)&&canAct(state):lapFinished(activeProgress(state).lap))&&state.mode==='country'&&!paused&&readout.ready){dispatch({type:'completed',id:step.id,place,position:readout.position,runId:activeProgress(state).runId});return;}if(step.id!=='heat_walk'&&step.kind==='walk'&&state.mode==='country'&&!paused&&readout.ready&&atStep(step,readout.position)&&!request)begin(true);},[step,paused,readout,request,state.mode,activeProgress(state).lap,begin,dispatch,place,activeProgress(state).runId]);
 const openPause=useCallback(()=>{checkpoint();setHomeMenuAllowed(!requestRef.current&&canVisitHome(stateRef.current));setToolsOpen(false);setPanel('pause');},[checkpoint]);
 const pauseTouch=useSecondaryTouchActivation(openPause);
 const openMobileMenu=()=>{checkpoint();setMobileMenuActions(interaction.secondary);setPanel('mobileMenu');};
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&languageChosen&&!cinematicVisible&&!panel&&!covered){e.preventDefault();if(photo){if(!photoBusy&&draft?.storage!=='pending'){if(draft)finishPhoto();else{photoEpoch.current++;setPhoto(undefined);setDraft(undefined);restChain.current=false;singaporeMealChain.current=false;}}return;}openPause();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[panel,covered,openPause,photo,photoBusy,draft,cinematicVisible,languageChosen]);
 const finish=useCallback((done:TravelRequest,position:number[])=>{if(requestRef.current?.nonce!==done.nonce||done.countryId&&done.countryId!==stateRef.current.activeCountry||done.runId&&done.runId!==activeProgress(stateRef.current).runId)return;requestRef.current=undefined;setRequest(undefined);setProgress(0);const result=actionFeedback(done,stateRef.current);if(result)setFeedback(list=>[...list.filter(item=>item.nonce!==done.nonce).slice(-1),{...result,nonce:done.nonce,until:performance.now()+5000}]);if(done.travelAction?.startsWith('hotDrink'))dispatch({type:'hotDrink',action:done.travelAction==='hotDrinkPick'?'pick':done.travelAction==='hotDrinkDrink'?'drink':'return',position});else if(done.travelAction==='benchRest')return;else if(done.travelAction==='homeRest')dispatch({type:'homeRest'});else if(done.travelAction==='egyptWater')dispatch({type:'egyptWater',position});else if(done.umbrellaToggle)dispatch({type:'umbrellaToggle',open:done.umbrellaToggle==='open'});else if(done.returnUmbrella)dispatch({type:'returnUmbrella',position});else if(done.extraSip)dispatch({type:'extraSip',position});else if(done.water)dispatch({type:'water',action:done.water,position});else if(isNewMapCountry(stateRef.current.activeCountry)&&currentStep(stateRef.current).presentationPolicy==='actionThenGuide')dispatch({type:'scenePresented',countryId:stateRef.current.activeCountry,runId:activeProgress(stateRef.current).runId,id:done.id,place:currentPlace(stateRef.current),position,nonce:done.nonce,result:done.finishView?'skipped':'complete'});else dispatch({type:'completed',nonce:done.nonce,id:done.id,place:currentPlace(stateRef.current),position,runId:activeProgress(stateRef.current).runId,viewMinute:done.viewMinute,observation:done.observation});},[dispatch]);
 const waterBusy=place==='cafe'&&activeProgress(state).water!=='shelf',tutorialActive=state.mode==='country'&&step.id==='heat_walk'&&!tutorialDone(state);
 const hotPending=hotDrinkPending(state),hotNear=place==='gangnam'&&Math.hypot(readout.position[0]+51.7,readout.position[2]+20)<=.95;
 const tutorialPoint=!tutorialActive?null:['unseen','walk'].includes(state.onboarding.phase)?TUTORIAL_WALK_TARGET:state.onboarding.phase==='run'||state.onboarding.phase==='return'?TUTORIAL_START:null;
 const clue=state.mode==='free'?countryDiscoveries(state.activeCountry).find(c=>c.place===place&&!progressRecord.fieldDiscoveries?.includes(c.id)):undefined;
 const tableWater=foodJourneyEnabled&&tableWaterAvailable(state,place)&&canServe('rw_dish',place,readout.position);
 const stall=foodJourneyEnabled&&state.mode==='free'?nearMenu(place,readout.position):undefined;
 const openMenu=(item:Serving)=>{
  checkpoint();
  dispatch({type:'findMenu',food:item.food,runId:progressRecord.runId,position:readout.position});
  setSample(item);setPanel('foodMenu');
 };
 const planned=state.mode==='free'&&state.exploration?.target?stops[state.exploration.target]:undefined;
 const foodTarget=foodJourneyEnabled?state.exploration?.food:undefined;
 const atPlanned=planned&&(foodTarget?stall===planned.id:inReach(planned,place,readout.position));
 const tracked=!planned&&clue&&tracking===clue.id?clue:undefined;
 const goExplore=(id:StopId)=>{
  setTracking(undefined);dispatch({type:'explore',id});setPanel(null);
 };
 const guideToFood=(item:Serving)=>{
  setTracking(undefined);
  dispatch({type:'explore',id:item.stop,food:item.food});
  setPanel(null);
 };
 const answerEvidence:AnswerHandler=(country,answer)=>dispatch({type:'evidence',country,answer});
 const atlasProps={
  notes:state.notes,answer:answerEvidence,
  visited:state.notes?.visited,near:(id:StopId)=>state.mode!=='hub'&&inReach(stops[id],place,readout.position),
  record:(id:StopId)=>dispatch({type:'fieldNote',id,position:readout.position,runId:progressRecord.runId}),
  go:state.mode==='free'?goExplore:undefined,
 };
 useEffect(()=>setTracking(undefined),[place,state.mode]);
 // Reaching the chosen site is the visit: record it on arrival, no extra button. A site
 // chosen again after its record simply ends the directions. Food trips end at the table.
 const arrivedSite=planned&&!foodTarget&&atPlanned&&languageChosen&&readout.ready&&!covered?planned.id:undefined;
 useEffect(()=>{
  if(!arrivedSite)return;
  if(state.notes?.visited.includes(arrivedSite))dispatch({type:'endRoute'});
  else dispatch({type:'fieldNote',id:arrivedSite,position:readout.position,runId:progressRecord.runId});
  setNotice('travel.culture.recordedHere');
 },[arrivedSite]);
 const waterNear=place==='cafe'&&Math.hypot(readout.position[0]+2.05,readout.position[2]-3.2)<.95;
 const {action:waterAction,objective:waterObjective}=waterTask(progressRecord.water,waterNear);
 const nextPoint=activeProgress(state).restVisit?[HOME_BED_APPROACH.x,HOME_BED_APPROACH.z]:hotPending?[-51.7,-20]:tutorialPoint??(via?cityHallStop:waterBusy?[-2.05,3.2]:step.id==='heat_walk'&&!fieldRun?lapTarget(activeProgress(state).lap):activity&&isPhotoMission(activity)?photoSubjects[activity].at:step.at);
 const tutorialKey:MessageKey=state.onboarding.phase==='return'?'travel.tutorial.return':['run','run_intro'].includes(state.onboarding.phase)?'travel.tutorial.run':['look','look_intro'].includes(state.onboarding.phase)?'travel.tutorial.look':['weather','weather_intro','weather_done'].includes(state.onboarding.phase)?'travel.tutorial.weather':'travel.tutorial.walk';
 const tutorialHint:MessageKey|undefined=state.onboarding.phase==='walk'?'travel.tutorial.walkHint':state.onboarding.phase==='run'?'travel.tutorial.runHint':state.onboarding.phase==='look'?'travel.tutorial.lookHint':undefined;
 const destination=planned&&languageChosen&&!photo&&!request?{id:planned.id,position:[planned.at[0],0,planned.at[1]],radius:foodTarget?1.75:planned.radius,
  contains:foodTarget?(p:readonly number[])=>canServe(planned.id,place,p):undefined,key:foodTarget?foods[foodTarget].name:planned.title}:
 tracked&&languageChosen&&!photo&&!request?{id:tracked.id,position:[tracked.at[0],0,tracked.at[1]],radius:tracked.radius,key:tracked.title}:
 !languageChosen||state.mode==='free'||photo||!!request||activeProgress(state).seated||state.activeCountry==='kr'&&['look','look_intro','weather','weather_intro','weather_done'].includes(state.onboarding.phase)||activeProgress(state).restVisit?.rested?null:{id:activeProgress(state).restVisit?'home':hotPending?'hotDrink':tutorialActive?'tutorial':via?'cityHallVia':waterBusy?'water_'+activeProgress(state).water:activity&&isPhotoMission(activity)?activity:step.id,position:[nextPoint[0],0,nextPoint[1]],radius:tutorialActive?TUTORIAL_ARRIVAL_RADIUS:step.id==='heat_walk'&&!fieldRun?PLAZA_ARRIVAL_RADIUS:activeProgress(state).restVisit?HOME_BED_APPROACH.radius:via?2:(hotPending||waterBusy) ? .95 :activity&&isPhotoMission(activity)?photoSubjects[activity].radius:stepInteractionRadius(step),
 contains:activeProgress(state).restVisit?isNearHomeBed:step.place==='observatory'?inObservatoryRegion:undefined,key:activeProgress(state).restVisit?'travel.home.objective':hotPending?'travel.hotDrink.objective':tutorialActive?tutorialKey:waterBusy?waterObjective:activity&&isPhotoMission(activity)?observationObjective??activityKey(activity):objectiveKey};
 // Follow through on nearby handling steps using their regular animations. A cancelled
 // action stays available for manual retry instead of restarting on every frame.
 useEffect(()=>{
  if(!languageChosen||paused||photo||request||guide||panel||!readout.ready||
     dismissedScenic.current===step.id||!atStep(step,readout.position)||!canAct(state))return;
  if(followsThrough(state))begin(true);
 },[state,languageChosen,paused,photo,request,guide,panel,readout,step.id,begin]);
 const startConfirmed=()=>{setPanel(null);const s=stateRef.current,st=currentStep(s),actionNonce=++nonce.current;if(st.id==='sg_order')singaporeOrderChain.current=true;if(st.id==='order')cafeOrderChain.current=true;if(fieldJourney(activeProgress(s))&&st.id==='rw_meal_order'){dismissedScenic.current=null;fieldHandlingChain.current='rw_meal_order';}if(isNewMapCountry(s.activeCountry))dispatch({type:'newMapActionStarted',countryId:s.activeCountry,runId:activeProgress(s).runId,id:st.id,place:st.place,position:readoutRef.current.position,nonce:actionNonce});startRequest({countryId:s.activeCountry,runId:activeProgress(s).runId,nonce:actionNonce,id:st.id,observation:st.observation,kind:st.kind,seconds:st.kind==='clothe'?wearSeconds:st.seconds});};
 const doWater=()=>{if(!waterNear||paused||request||!['none','water'].includes(handItem(state)))return;startRequest({nonce:++nonce.current,id:'water_'+waterAction,water:waterAction,kind:waterAction==='drink'?'drink':waterAction==='pick'?'pick':waterAction==='fill'?'inspect':'place',seconds:waterAction==='fill'?2.5:waterAction==='drink'?2.4:1.3});};
 const hotAction=activeProgress(state).hotDrink.placement==='truck'?'pick':activeProgress(state).hotDrink.sips===0?'drink':'return';
 const doHotDrink=()=>{if(!hotNear||paused||request)return;if(hotAction==='pick'&&hotDrinkFollowsThrough(state))hotDrinkChain.current=true;startRequest({nonce:++nonce.current,id:'hotDrink',travelAction:hotAction==='pick'?'hotDrinkPick':hotAction==='drink'?'hotDrinkDrink':'hotDrinkReturn',kind:hotAction==='pick'?'pick':hotAction==='drink'?'drink':'place',seconds:hotAction==='drink'?3:1.4});};
 // Sip and return the soup after receiving it; walking away from the truck pauses this until the traveller is back.
 useEffect(()=>{
  if(!hotDrinkChain.current)return;
  if(!hotPending){hotDrinkChain.current=false;return;}
  if(hotAction!=='pick'&&hotNear&&languageChosen&&!paused&&!photo&&!request&&!guide&&!panel&&readout.ready)doHotDrink();
 },[hotPending,hotAction,hotNear,languageChosen,paused,photo,request,guide,panel,readout.ready]);
 const beginHomeRest=()=>{if(paused||request||!activeProgress(state).restVisit||isInHomeBed(state)||!isNearHomeBed(readout.position))return;startRequest({nonce:++nonce.current,id:'homeRest',travelAction:'homeRest',kind:'lie',seconds:5});};
 const standFromBed=()=>{if(paused||!activeProgress(state).restVisit)return;requestRef.current=undefined;setRequest(undefined);setProgress(0);dispatch({type:'homeStand'});};
 const beginHomeReturn=()=>{if(paused||request||!activeProgress(state).restVisit?.rested||isInHomeBed(state))return;dispatch({type:'homeReturn'});};
 const beginPhoto=(mission:PhotoMissionId|null)=>{
  if(paused||request||!readout.ready)return;
  if(!canCapturePhoto()){setNotice('travel.photo.capacity');return;}
  if(mission&&!photoMissionInReach(mission,readout.position)){setNotice('travel.photo.position');return;}
  if(handItem(state)!=='none'){setNotice('travel.photo.hands');return;}
  photoEpoch.current++;setPhotoError(false);setDraft(undefined);setPhotoFrame(emptyPhotoFrame);setPhoto({mission,align:1});
 };
 const closePhoto=(cancel=true)=>{if(photoBusy||draft?.storage==='pending')return;photoEpoch.current++;draftRef.current=undefined;setPhoto(undefined);setDraft(undefined);setPhotoError(false);if(cancel)restChain.current=false;};
 const capturePhoto=async()=>{
  if(!photo||photoBusy||draft||!photoFrame.ready||!controls.current?.capturePhoto)return;
  if(!canCapturePhoto()){setNotice('travel.photo.capacity');return;}
  const epoch=photoEpoch.current,mission=photo.mission,captured=explorationScene(stateRef.current),frame=travelWeather(captured,freeSeconds);
  setPhotoBusy(true);setPhotoError(false);
  try{
   if(!explicitMute.current){if(sound.current?.enabled)sound.current.action('camera_shutter',true);else void sound.current?.enable().then(()=>{setMuted(false);sound.current?.action('camera_shutter',true);}).catch(()=>{});}
   const blob=await controls.current.capturePhoto(),id='travel-'+crypto.randomUUID();
   if(epoch!==photoEpoch.current)return;
   const pendingDraft:PhotoDraft={id,blob,url:URL.createObjectURL(blob),storage:'pending',capturedAt:Date.now(),mission,minute:frame.minute,season:captured.activeCountry==='sg'?'tropical':frame.season,weather:frame.phase,weatherSnapshot:captured.mode!=='hub'?{countryId:captured.activeCountry,runId:activeProgress(captured).runId,place:currentPlace(captured),visitId:frame.visitId,windSpeedMps:frame.windSpeedMps,dateTime:frame.dateTime,timezone:frame.timezone??countryDefinitions[captured.activeCountry].timezone,temperatureC:frame.temperatureC,humidityPct:frame.humidityPct,sourceKind:frame.sourceKind,sourceId:frame.sourceId,dustIntensity:frame.dustIntensity}:undefined,place:currentPlace(captured),runId:activeProgress(captured).runId};
   draftRef.current=pendingDraft;setDraft(pendingDraft);
   setPhotoBusy(false);
   // Let React paint the captured image before the IndexedDB write; timers still
   // settle if the tab becomes hidden immediately after the shutter.
   await new Promise<void>(resolve=>setTimeout(resolve,0));
   const storage=await persistPhoto(id,blob);
   if(epoch===photoEpoch.current){draftRef.current={...pendingDraft,storage};setDraft(current=>current?.id===id?{...current,storage}:current);}else void discardPhoto(id);
  }catch{if(epoch===photoEpoch.current){setPhotoError(true);setDraft(current=>current?.storage==='pending'?{...current,storage:'session'}:current);}}finally{if(epoch===photoEpoch.current)setPhotoBusy(false);}
 };
 const finishPhoto=()=>{
  if(!draft||photoBusy||draft.storage==='pending')return;
  if(keptPhotos.current.has(draft.id))return;
  const next=reduceTravel(stateRef.current,photoActionFor(draft,draft.storage));
  if(next===stateRef.current){setPhotoError(true);return;}
  keptPhotos.current.add(draft.id);stateRef.current=next;setState(next);
  const saved=saveTravel(next,travelStorage());setSaveFailed(!saved);
  const status:MessageKey=!saved?'travel.photo.progressOnly':draft.storage==='session'?'travel.photo.memoryOnly':'travel.photo.savedToRecords';
  setRecentPhoto({url:URL.createObjectURL(draft.blob),status});
  closePhoto(false);
 };
 useEffect(()=>{
  if(!draft||draft.storage!=='saved'){previewClock.current=undefined;return;}
  const clock=previewClock.current?.id===draft.id?previewClock.current:{id:draft.id,remaining:Math.max(250,1900-(Date.now()-draft.capturedAt))};previewClock.current=clock;
  if(panel||pageHidden||landscapeBlocked)return;
  const started=Date.now(),timer=setTimeout(finishPhoto,clock.remaining);
  return()=>{clearTimeout(timer);clock.remaining=Math.max(0,clock.remaining-(Date.now()-started));};
 },[draft?.id,draft?.storage,!!panel,pageHidden,landscapeBlocked]);
 const retryDraft=async()=>{if(!draft||photoBusy||draft.storage==='pending')return;setPhotoBusy(true);const storage=await persistPhoto(draft.id,draft.blob);draftRef.current={...draft,storage};setDraft({...draft,storage});setPhotoBusy(false);};
 useEffect(()=>{
  if(!restChain.current||paused||photo||request||!readout.ready)return;
  if(fieldRun&&step.id==='coffee_stand'){restChain.current=false;return;}
  if(!fieldRun&&step.id==='coffee_stand'&&activity==='rain_window'){beginPhoto('rain_window');return;}
  if(step.guide&&!activeProgress(state).guides.includes(step.guide))return;
  if(!activity&&['coffee_sit','coffee_drink','coffee_down','coffee_stand','coffee_collect','gloves'].includes(step.id))begin(true);
  else if(!(cafeMealSteps as readonly string[]).includes(step.id)&&!['coat','gloves'].includes(step.id))restChain.current=false;
 },[step.id,activity,paused,photo,request,readout.ready,begin,activeProgress(state).guides]);
 useEffect(()=>{
  const chain=fieldHandlingChain.current;
  if(!chain)return;
  const next=chain==='rw_meal_order'?'rw_meal_pay':'ru_gloves';
  if(!fieldRun||state.mode!=='country'||![chain,next].includes(step.id)){fieldHandlingChain.current=null;return;}
  if(step.id===next&&languageChosen&&!paused&&!photo&&!request&&readout.ready&&
     dismissedScenic.current!==step.id&&atStep(step,readout.position)&&canAct(state))begin(true);
 },[fieldRun,state,step,languageChosen,paused,photo,request,readout,begin]);
 useEffect(()=>{
  if(!cafeOrderChain.current||paused||request||!readout.ready)return;
  if(step.id==='coffee_pay')begin(true);
  else if(step.id!=='order')cafeOrderChain.current=false;
 },[step.id,paused,request,readout.ready,begin]);
 useEffect(()=>{
  if(state.mode!=='country'||state.activeCountry!=='kr'||paused||photo||request||!readout.ready)return;
  // The first rain and the dusk view play on their own unless the player stepped out of them.
  if(dismissedScenic.current!==step.id&&['coffee_return','cafe_exit','shop_door','first_rain','dusk'].includes(step.id)&&atStep(step,readout.position))begin(true);
 },[state.mode,state.activeCountry,step,paused,photo,request,readout,begin]);
 useEffect(()=>{
  if(!singaporeOrderChain.current||paused||request||!readout.ready)return;
  if(step.id==='sg_pay')begin(true);
  else if(step.id!=='sg_order')singaporeOrderChain.current=false;
 },[step.id,paused,request,readout.ready,begin]);
 useEffect(()=>{
  if(!singaporeMealChain.current||paused||photo||request||!readout.ready)return;
  if(['sg_sit','sg_drink','sg_drink_down','sg_snack_pick','sg_eat','sg_tidy','sg_stand'].includes(step.id))begin(true);
  else if(step.id!=='sg_drink_table')singaporeMealChain.current=false;
 },[step.id,paused,photo,request,readout.ready,begin]);
 useEffect(()=>{if(bookmarkAfterFold.current&&!request&&!paused&&!activeProgress(state).umbrella.open&&step.id==='autumn_depart'){bookmarkAfterFold.current=false;begin(true);}},[request,paused,activeProgress(state).umbrella.open,step.id,begin]);
 const guideDisplay=guide==='umbrella'&&activeProgress(state).rainSeconds>=240?'afterRain':guide;
 const portraitSheet=yunaSheet(yunaLooks[place]);
 useEffect(()=>{const image=new Image();image.src=portraitSheet;},[portraitSheet]);
 const guidePose=guideExpression(guideDisplay??'');
 const guideMessage:MessageKey=guideDisplay==='welcome'&&activeProgress(state).complete?'travel.guide.libraryReturn':guideDisplay==='tutorialWelcome'?'travel.tutorial.welcome':guideDisplay==='tutorialRun'?'travel.tutorial.runGuide':guideDisplay==='tutorialLook'?'travel.tutorial.lookGuide':guideDisplay==='tutorialWeather'?'travel.tutorial.weatherGuide':guideDisplay==='tutorialRelation'?(fieldRun?'travel.fieldJourney.tutorialRelation':'travel.tutorial.relationGuide'):guideKey(guideDisplay??'');
 const linkedQuiz=guideDisplay?guideQuestion(guideDisplay)?.activity:undefined,linkedAnswer=linkedQuiz?activeProgress(state).activities[linkedQuiz].answer:undefined;
 const closeGuide=(skip=false)=>{if(!guide)return;setGuideAtQuestion(false);const linked=guideQuestion(guide)?.activity;if(linked&&activeProgress(state).activities[linked].answer)dispatch({type:'quizReview',id:linked});if(guide.startsWith('tutorial'))dispatch(skip?{type:'tutorialSkip',position:readout.position}:{type:'tutorialContinue'});else{dispatch({type:'guide',id:guide});}setGuide(null);setGaugeFocus(false);};
 const effectsSeen=useRef(new Set<string>());
 const onEffect=useCallback((nonce:number,event:string,origin?:[number,number])=>{if(event.startsWith('foot:')){sound.current?.action(event);return;}const key=nonce+':'+event;if(effectsSeen.current.has(key))return;effectsSeen.current.add(key);if(effectsSeen.current.size>128)effectsSeen.current.delete(effectsSeen.current.values().next().value!);if(event==='book-arrival'){setCinematicOrigin(origin??[.5,.55]);setGuide(null);setPanel(null);}else if(requestRef.current?.kind!=='clothe')sound.current?.action(event);},[]);
 const previousVital=useRef({low:body.low,empty:bodyLocked,recovery:body.recoveryKind});
 useEffect(()=>{const previous=previousVital.current;if(!previous.recovery&&body.recoveryKind){if(!feedback.length)setNotice('travel.stamina.recoveryNotice');}else if(!previous.low&&body.low)setNotice(bodyLocked?'travel.stamina.emptyNotice':'travel.stamina.lowNotice');else if(!previous.empty&&bodyLocked)setNotice('travel.stamina.emptyNotice');else if(previous.empty&&!bodyLocked||previous.low&&!body.low)setNotice('travel.stamina.recoveredNotice');previousVital.current={low:body.low,empty:bodyLocked,recovery:body.recoveryKind};},[body.low,body.stamina,bodyLocked,body.recoveryKind]);
 const staminaRising=!!body.recoveryKind&&body.stamina<100;
 // Rwanda and Russia: how the clothes worn suit the weather here, said once when it turns against the traveller.
 const climate=state.mode==='country'&&readout.ready&&scenePlace===place?newMapClimateStatus(state,readout.position):undefined;
 const climateNotice=climate?.notice,lastClimateNotice=useRef<MessageKey|undefined>(undefined);
 const climateNoticeVisible=!paused&&!needsControlsHelp&&!tutorialActive&&!photo&&!request&&!actionPresentation&&!pageHidden;
 useEffect(()=>{
  if(!climateNotice){lastClimateNotice.current=undefined;return;}
  if(shouldShowClimateNotice(climateNotice,lastClimateNotice.current,climateNoticeVisible,!!notice||feedback.length>0||body.low||!!body.recoveryKind)){
   lastClimateNotice.current=climateNotice;setNotice(current=>current??climateNotice);
  }
 },[climateNotice,climateNoticeVisible,notice,feedback.length,body.low,body.recoveryKind]);
 const staminaReason=state.mode==='country'&&!tutorialActive?staminaNotice(body,sunExposed&&place==='cityhall'&&state.activeCountry==='kr'):null;
 const shelter=staminaReason==='locked'?climate?.shelter:undefined,shelterWay=shelter?bearingTo(readout.position,readout.yaw,shelter):undefined;
 const worn=useMemo(()=>{
  const items=wornItems(state);
  if(equipped.layer&&!items.some(item=>item.id!=='gloves'))items.push({id:'jacket',label:garmentLabels[equipped.layer]});
  if(equipped.gloves&&!items.some(item=>item.id==='gloves'))items.push({id:'gloves',label:garmentLabels[equipped.gloves]});
  return items;
 },[state,equipped]);
 const staminaNoticeKey:MessageKey|undefined=staminaReason==='locked'?shelter?'travel.climate.shelterNotice':sunExposed&&place==='cityhall'&&state.activeCountry==='kr'?'travel.stamina.runUnavailableHeat':'travel.stamina.runUnavailable':staminaReason==='heat'?'travel.stamina.sunHeatNotice':undefined;
 const statusKey:MessageKey=(state.activeCountry==='kr'&&shadeRecovering||request?.travelAction==='benchRest')&&body.stamina<100?'travel.stamina.recovering':bodyLocked?'travel.stamina.runUnavailableShort':humidHeat&&!shadeRecovering?'travel.sg.humidHeat':state.activeCountry==='eg'&&shadeRecovering&&body.stamina<100&&!body.recoveryKind?'travel.eg.stamina.shadeRecovering':body.recoveryKind&&body.stamina<100||shadeRecovering&&body.stamina<100||place==='gangnam'&&winterRest(readout.position)||place==='cafe'?'travel.stamina.recovering':body.low?cause==='heat'?'travel.stamina.heat':cause==='cold'?'travel.stamina.cold':'travel.stamina.tired':climate?.status??'travel.stamina.ready';
 const chainActive=fieldRun&&state.mode==='country'&&(fieldHandlingChain.current==='rw_meal_order'&&['rw_meal_order','rw_meal_pay'].includes(step.id)||fieldHandlingChain.current==='ru_coat'&&['ru_coat','ru_gloves'].includes(step.id))||restChain.current&&(cafeMealSteps as readonly string[]).includes(step.id)||restChain.current&&step.id==='gloves'||singaporeMealChain.current&&['sg_drink_table','sg_sit','sg_drink','sg_drink_down','sg_snack_pick','sg_eat','sg_tidy','sg_stand'].includes(step.id)||cafeOrderChain.current&&['order','coffee_pay'].includes(step.id)||singaporeOrderChain.current&&['sg_order','sg_pay'].includes(step.id)||bookmarkAfterFold.current||
  hotDrinkChain.current&&hotPending&&hotNear||followsThrough(state)&&dismissedScenic.current!==step.id&&atStep(step,readout.position)&&canAct(state);
 const hud=resolveHudPresentation({ready:readout.ready,covered:covered||scenePlace!==place,cinematic:cinematicVisible,panel:!!panel,photo:!!photo,dialogue:!!guideDisplay,acting:!!request||!!actionPresentation||chainActive});
 const showLanguage=!languageChosen&&hud.mode==='explore';
 const available=readout.ready&&!paused&&!photo&&!requestRef.current&&!actionPresentation&&!chainActive;
 const item=handItem(state),home=activeProgress(state).restVisit;
 const waterOption:HudAction|undefined=!tutorialActive&&!home&&!hotPending&&state.mode==='country'&&(waterNear||waterBusy)&&['none','water'].includes(item)?{id:'water',label:hudActionLabel('water_'+waterAction,`travel.water.${waterAction}`),enabled:available&&waterNear}:undefined;
 const umbrellaOption:HudAction|undefined=!tutorialActive&&!home&&!hotPending&&canToggleUmbrella(state)?{id:'umbrella',label:activeProgress(state).umbrella.open?'travel.hud.action.closeUmbrella':'travel.hud.action.openUmbrella',enabled:available}:undefined;
 const egWaterNear=state.mode==='country'&&place==='eg_giza'&&state.eg.egypt?.mount.mode==='onFoot'&&egyptSheltered(readout.position)&&Math.hypot(readout.position[0]-97,readout.position[2]-106)<2.4;
 const bench=!tutorialActive&&state.mode==='country'&&item==='none'?nearbyBench(place,readout.position):undefined;
 const benchOption:HudAction|undefined=bench?{id:'benchRest',label:'travel.bench.rest',enabled:available}:undefined;
 const nearbyDiscovery=state.mode!=='hub'&&!tutorialActive&&!home?nearbyFieldDiscovery(state.activeCountry,place,readout.position,progressRecord.fieldDiscoveries):undefined;
 // Field sites belong to free exploration. The guided trip keeps one quest action, and a
 // recorded site stays readable in the field guide without asking again on the street.
 const site=atPlanned?planned:state.mode==='free'?nearestStop(place,readout.position,state.notes?.visited):undefined;
 const quickChoices:HudAction[]=egWaterNear?[{id:'egyptWater',label:'travel.eg.action.drinkWater',enabled:available}]:[];
 const trial=trials[state.activeCountry],resultReady=trialFinished(state.activeCountry,progressRecord);
 const trialArrival=country.steps.find(st=>st.id===trial.end)?.place;
 const recentlyFinished=resultReady&&trialArrival===place&&progressRecord.completed.slice(-3).includes(trial.end);
 const [seenResult,setSeenResult]=useState<string>();
 const resultId=state.activeCountry+':'+stepRun;
 const resultVisible=recentlyFinished&&seenResult!==resultId&&hud.world&&!photo&&!home&&state.mode==='country'&&
  !(step.guide&&guideNear&&!progressRecord.guides.includes(step.guide))&&!discoveryToast&&!feedback.length;
 useEffect(()=>{
  if(panel==='trial'&&resultReady){setSeenResult(resultId);return;}
  if(!resultVisible)return;
  const timer=setTimeout(()=>setSeenResult(resultId),4500);
  return ()=>clearTimeout(timer);
 },[resultId,resultVisible,panel,resultReady]);
 if(fieldRun&&state.mode==='country'&&!tutorialActive&&!home&&(step.id===trial.start||recentlyFinished))
  quickChoices.push({id:'trial',label:resultReady?'travel.trial.result':!progressRecord.trial?trialKey(state.activeCountry):['kr','sg'].includes(state.activeCountry)?'travel.trial.changePath':'travel.trial.changeGuess',enabled:available});
 if(ridingToShelter&&!atStep(step,readout.position))
  quickChoices.push({id:'rideGuide',label:followRide?'travel.trial.stopRide':'travel.trial.ride',enabled:available&&readout.route.length>1});
 if(tableWater)quickChoices.push({id:'foodMenu',label:'travel.water.drink',enabled:available});
 if(stall)quickChoices.push({id:'foodMenu',label:'food.menu',enabled:available});
 if(state.mode==='free')quickChoices.push({id:'routeMenu',label:'travel.culture.route',enabled:available});
 if(planned&&(!atPlanned||foodTarget))quickChoices.push({id:'endRoute',label:state.exploration?.resume?'food.resume':'travel.culture.cancel',enabled:available});
 else if(!planned&&state.exploration?.resume)quickChoices.push({id:'endRoute',label:'food.resume',enabled:available});
 if(!planned&&clue&&!nearbyDiscovery)quickChoices.push({id:'clueRoute',label:tracked?'travel.trial.stop':'travel.trial.track',enabled:available});
 if(nearbyDiscovery)quickChoices.push({id:'discover',label:nearbyDiscovery.title,enabled:available});
 const secondary:HudAction[]=[...(waterOption?[waterOption]:[]),...(umbrellaOption?[umbrellaOption]:[])];
 if(state.mode==='country'&&isNewMapCountry(state.activeCountry)&&step.presentationPolicy==='actionThenGuide'&&atStep(step,readout.position)&&canAct(state))secondary.push({id:'skipScenic',label:'travel.hud.skipObservation',enabled:available});
 if(state.mode==='country'&&!tutorialActive&&!home&&!hotPending){
  if(step.id==='coffee_down'&&activeProgress(state).coffee.remaining>0)secondary.push({id:'extraSip',label:'travel.moreCoffee',enabled:available});
  if(step.id==='umbrella_counter')secondary.push({id:'umbrellaReturn',label:'travel.returnUmbrella',enabled:available&&Math.hypot(readout.position[0]+1.95,readout.position[2]-2.72)<.95});
  if(waterNear&&waterBusy&&waterAction!=='return')secondary.push({id:'waterReturn',label:'travel.water.return',enabled:available});
 }
 const afterRain=state.mode==='country'&&fieldRun&&step.id==='umbrella_open'&&state.kr.rainSeconds>=240;
 if(fieldRun&&state.mode==='country'&&state.activeCountry==='ru'&&progressRecord.seated&&!progressRecord.fieldRest&&['ru_meal_eat','ru_drink_pick'].includes(step.id))
  quickChoices.push({id:'fieldContinue',label:step.id==='ru_meal_eat'?'travel.fieldJourney.waterOnly':'travel.fieldJourney.mealDone',enabled:available&&atStep(step,readout.position)});
 if(fieldRun&&state.mode==='country'&&step.id==='eg_dates'&&!state.eg.egypt?.food.datesEaten)quickChoices.push({id:'fieldContinue',label:'travel.fieldJourney.continueCairo',enabled:available&&item==='none'});
 if(site&&!atPlanned&&quickChoices.length<3&&!hotPending&&!waterBusy&&!ridingToShelter)quickChoices.push({id:'atlas',label:'travel.culture.near',enabled:available});
 const interaction=resolveInteractions({rest:benchOption,
  home:home?{id:isInHomeBed(state)?'homeStand':home.rested?'homeReturn':'homeRest',label:isInHomeBed(state)?'travel.hud.action.stand':home.rested?'travel.home.return':'travel.hud.action.rest',enabled:available&&(isInHomeBed(state)||!!home.rested||isNearHomeBed(readout.position))}:undefined,
  held:hotPending?{id:'hotDrink',label:hudActionLabel('hotDrink'+(hotAction==='pick'?'Pick':hotAction==='drink'?'Drink':'Return'),`travel.hotDrink.${hotAction}`),enabled:available&&hotNear}:waterBusy?waterOption:undefined,
  activity:!tutorialActive&&!home&&!hotPending&&activity&&(isPhotoMission(activity)||quizAsked)?{id:'activity',label:isPhotoMission(activity)?fieldRun?fieldObservationActions[activity]??'travel.fieldJourney.observe':'travel.photo.shutter':'travel.quiz.open',enabled:available&&activityNear&&(fieldRun||!isPhotoMission(activity)||item==='none'&&canCapturePhoto())}:undefined,
  quest:atPlanned&&foodTarget?{id:'foodMenu',label:'food.menu',enabled:available}:atPlanned?{id:'atlas',label:'travel.culture.near',enabled:available}:afterRain?{id:'fieldContinue',label:'travel.continue',enabled:available&&atStep(step,readout.position)}:!tutorialActive&&!home&&!hotPending&&!activity&&!waterBusy&&state.mode!=='free'&&step.id!=='crossing_wait'&&step.kind!=='walk'?{id:'quest',label:hudActionLabel(step.id,actionKey),enabled:available&&atStep(step,readout.position)&&target===step.id&&canAct(state)&&(step.id!=='crossing_wait'||!!readout.crossingClear)}:undefined,
  water:waterOption,umbrella:umbrellaOption,quickChoices,secondary,
 });
 const runInteraction=(id:HudActionId)=>{
  const candidate=interaction.primary?.id===id?interaction.primary:[...interaction.quickChoices,...interaction.secondary].find(action=>action.id===id);
  if(!candidate?.enabled||!available)return;
  switch(id){case 'foodMenu':{const entry=tableWater?servingFor('rw_water'):foodTarget&&servingFor(foodTarget)?.stop===stall?servingFor(foodTarget):menu.find(m=>m.stop===stall);if(entry)openMenu(entry);break;}case 'routeMenu':setRouteCountry(state.activeCountry);setPanel('routes');break;case 'endRoute':if(state.exploration?.resume)goExplore(state.exploration.resume);else dispatch({type:'endRoute'});break;case 'atlas':if(site){setAtlasStop(site.id);setPanel('atlas');}break;case 'rideGuide':setFollowRide(v=>!v);break;case 'clueRoute':setTracking(tracked?undefined:clue?.id);break;case 'trial':setPanel('trial');break;case 'discover':if(nearbyDiscovery){dispatch({type:'discover',id:nearbyDiscovery.id,position:readout.position});setDiscoveryToast({clue:nearbyDiscovery,country:state.activeCountry,runId:progressRecord.runId});}break;case 'fieldContinue':dispatch({type:'fieldContinue',runId:progressRecord.runId,stepId:step.id,position:readout.position});break;case 'skipScenic':if(isNewMapCountry(state.activeCountry)){const actionNonce=++nonce.current;dispatch({type:'newMapActionStarted',countryId:state.activeCountry,runId:activeProgress(state).runId,id:step.id,place:step.place,position:readout.position,nonce:actionNonce});dispatch({type:'scenePresented',countryId:state.activeCountry,runId:activeProgress(state).runId,id:step.id,place:step.place,position:readout.position,nonce:actionNonce,result:'skipped'});}break;case 'benchRest':if(bench)startRequest({nonce:++nonce.current,id:'benchRest',benchId:bench.id,travelAction:'benchRest',kind:'sit',seconds:14});break;case 'egyptWater':startRequest({nonce:++nonce.current,id:'egyptWater',travelAction:'egyptWater',kind:'drink',seconds:4});break;case 'homeRest':beginHomeRest();break;case 'homeStand':standFromBed();break;case 'homeReturn':beginHomeReturn();break;case 'hotDrink':doHotDrink();break;case 'water':doWater();break;case 'activity':if(activity&&isPhotoMission(activity)){
   if(fieldRun){dispatch({type:'observe',id:activity,position:readout.position});setNotice('travel.fieldJourney.recorded');}
   else beginPhoto(activity);
  }else if(activity&&isQuiz(activity)){setGuideAtQuestion(quizAsked);setGuide(quizLessons[activity]);}break;case 'quest':begin();break;
   case 'umbrella':startRequest({nonce:++nonce.current,id:'umbrella_toggle',umbrellaToggle:activeProgress(state).umbrella.open?'close':'open',kind:'open',seconds:UMBRELLA_OPEN_SECONDS});break;
   case 'extraSip':startRequest({nonce:++nonce.current,id:'coffee_extra_sip',kind:'drink',seconds:3,extraSip:true});break;
   case 'umbrellaReturn':startRequest({nonce:++nonce.current,id:'umbrella_return',kind:'place',seconds:1.4,returnUmbrella:true});break;
   case 'waterReturn':startRequest({nonce:++nonce.current,id:'water_return',water:'return',kind:'place',seconds:1.3});break;
  }
 };
 const openWardrobe=()=>{
  setToolsOpen(false);
  setSelected(equipped.layer??equipped.gloves??(state.mode==='hub'?'coat':state.activeCountry==='ru'?'ru_coat':state.activeCountry==='rw'?'rw_layer':state.activeCountry==='kr'?'coat':'eg_prepare'));
  setPanel('wardrobe');
 };
 const shortcutState={openWardrobe,world:hud.world,paused,cinematicVisible,photo,covered,available,interaction,offeredQuiz,runInteraction};
 const latestShortcuts=useRef(shortcutState);latestShortcuts.current=shortcutState;
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   const {world,paused,cinematicVisible,photo,covered,available,interaction,offeredQuiz,runInteraction}=latestShortcuts.current;
   if(!world||paused||cinematicVisible||photo||covered||!available)return;
   if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
   if(e.target instanceof HTMLElement&&(e.target.isContentEditable||e.target.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog')))return;
   const shortcut=({KeyF:'f',KeyG:'g',KeyH:'h',KeyQ:'q'} as Record<string,string>)[e.code]??e.key.toLowerCase();
   if(e.code==='KeyB'||shortcut==='b'){e.preventDefault();latestShortcuts.current.openWardrobe();return;}
   const index=['f','g','h'].indexOf(shortcut);
   if(index!==-1){
    const visibleChoices=interaction.quickChoices.filter((item,index,choices)=>item.enabled&&item.id!==interaction.primary?.id&&choices.findIndex(other=>other.id===item.id)===index);
    const choice=visibleChoices[index];
    if(choice){e.preventDefault();runInteraction(choice.id);}
   }else if(shortcut==='q'&&offeredQuiz){e.preventDefault();setRecordQuiz(offeredQuiz);setPanel('quiz');}
  };
  window.addEventListener('keydown',key);
  return()=>window.removeEventListener('keydown',key);
 },[]);
 useEffect(()=>{if(pendingMobileAction&&!panel&&available){setPendingMobileAction(null);runInteraction(pendingMobileAction);}},[pendingMobileAction,panel,available]);
 useEffect(()=>{if(pendingMobilePhoto&&!panel&&available){setPendingMobilePhoto(false);beginPhoto(nearbyPhoto??(activity&&isPhotoMission(activity)?activity:null));}},[pendingMobilePhoto,panel,available]);
 const cancelAction=()=>{if(request)dismissedScenic.current=request.id;if(request&&isNewMapCountry(state.activeCountry))dispatch({type:'newMapActionCancelled',nonce:request.nonce});if(request?.travelAction==='homeRest'){standFromBed();return;}restChain.current=false;singaporeMealChain.current=false;singaporeOrderChain.current=false;cafeOrderChain.current=false;fieldHandlingChain.current=null;hotDrinkChain.current=false;bookmarkAfterFold.current=false;requestRef.current=undefined;setRequest(undefined);setProgress(0);};
 const closeWardrobe=()=>{
  if(panel==='fitting'){restChain.current=false;fieldHandlingChain.current=null;dismissedScenic.current=step.id;}
  setPanel(null);
 };
 const acting=request??actionPresentation??(chainActive?{id:step.id,kind:step.kind}:null);
 const dressing=hud.action&&request?.kind==='clothe'?dressingFrame(request.id,progress):undefined;
 const actingLabel=acting?hudActionLabel(request?.travelAction??acting.id,acting.id===step.id?actionKey:'travel.acting'):undefined;
 const interactionHint:MessageKey|undefined=state.mode!=='country'||tutorialActive?undefined:step.id==='crossing_wait'?'travel.signalWait':step.id==='crossing'?'travel.signalGo':!waterBusy&&step.id==='coffee_pick'&&activeProgress(state).coffee.readySeconds<8?'travel.preparing':activity&&activityNear&&isPhotoMission(activity)&&item!=='none'&&!fieldRun?'travel.photo.hands':state.activeCountry==='sg'&&step.id==='sg_squall'&&state.sg.rainSeconds<SQUALL_TIMING.heavy?'travel.sg.squall.wait':step.id==='eg_dust_clear'&&!state.eg.egypt?.dust.observed?'travel.eg.wait.dust':step.id==='eg_follow_water'&&(state.eg.egypt?.irrigation.seconds??0)<(fieldRun?10:20)?'travel.eg.wait.water':step.id==='rw_shelter_view'&&!newMapPresentations(state)[step.id]&&!canAct(state)?'travel.rw.rain.wait':step.id==='ru_shelter_view'&&!newMapPresentations(state)[step.id]&&!canAct(state)?'travel.ru.wind.shelter':undefined;
 const dialogueMedia=guideMedia(guideDisplay??undefined,place,progressRecord.fieldRest);
 const actionStory=state.mode==='country'?actionNarration(state.activeCountry,request??(hotPending?{id:'hotDrinkPick'}:activeProgress(state).restVisit?{id:'homeRest'}:{id:step.id,observation:step.observation}),progressRecord.fieldRest):undefined;
 // Once a visit is recorded the goal moves on: the next site, then linking the two findings.
 const fieldNext=planned||tracked?undefined:nextFieldStop(state);
 const fieldLink=state.mode==='free'&&!planned&&!tracked&&!fieldNext&&pairComplete(state.activeCountry,state.notes?.visited??[])&&!earnedStamp(state.activeCountry,state.notes?.answers);
 const freeObjective=foodTarget?t(atPlanned?'food.menu':foods[foodTarget].name):atPlanned?t('travel.culture.arrive'):planned?t(planned.title):tracked?t(tracked.title):
  fieldNext?t('travel.culture.nextSite',{site:t(stops[fieldNext].title),place:t(`life.place.${stops[fieldNext].place}`)}):t(fieldLink?'travel.culture.linkNext':'travel.free');
 const objectiveText=!languageChosen?t('travel.hud.chooseLanguage'):state.mode==='free'?freeObjective:home?t(!home.rested?'travel.home.objective':isInHomeBed(state)?'travel.home.stand':'travel.home.return'):hotPending?t(hotAction==='pick'?'travel.hotDrink.objective':hotAction==='drink'?'travel.hotDrink.drink':'travel.hotDrink.return'):tutorialActive?t(tutorialKey,{seconds:Math.min(2,Math.floor(state.onboarding.weatherSeconds))}):waterBusy?t(waterObjective):activity&&isPhotoMission(activity)?t(observationObjective??activityKey(activity)):t(objectiveKey);
 const weatherText=t('travel.outsideWeather',{temperature:nf(1).format(weatherNow.temperatureC),humidity:nf(0).format(weatherNow.humidityPct)});
 const windText=t('travel.weather.wind',{wind:nf(1).format(weatherNow.windSpeedMps)});
 const purchase=panel==='purchase'?purchaseForStep(step.id):undefined;
 const mobilePanelTitle:MessageKey|undefined=panel==='mobileMenu'?'travel.mobile.menu':panel==='mobileObjective'?'travel.mobile.goal':panel==='mobileMap'?'travel.radar.title':panel==='mobileStory'?'travel.story.show':undefined;
 const mobileContext=<div className="mobile-hud-context"><strong><MapPin size={16}/>{t(state.mode==='hub'?'travel.library':`life.place.${place}`)}</strong>{state.mode!=='hub'&&<span>{weatherText} · {windText}</span>}</div>;
 const mobileDetails=<div className="mobile-hud-details">
  {state.mode==='country'&&<div className={'travel-stamina'+(body.low?' is-low':'')}><div className="travel-stamina-head"><span><HeartPulse size={15}/>{t('travel.stamina.label')}</span><strong>{nf(0).format(Math.floor(body.stamina))}%</strong></div><div className="travel-stamina-track" role="progressbar" aria-label={t('travel.stamina.label')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(body.stamina)}><i style={{width:body.stamina+'%'}}/></div><small>{t(staminaNoticeKey??statusKey)}</small>{worn.length>0&&<ul className="travel-worn" aria-label={t('travel.worn.title')}>{worn.map(item=><li key={item.id}><WornIcon id={item.id} size={15}/>{t(item.label)}</li>)}</ul>}</div>}
  {tutorialActive&&tutorialHint&&<p>{t(tutorialHint)}</p>}
  {state.mode==='country'&&step.id==='heat_walk'&&!fieldRun&&!tutorialActive&&<small>{t('travel.lap',{count:nf().format(Math.min(6,activeProgress(state).lap.segment+1))})}</small>}
  {destination&&<button onClick={()=>{setPanel(null);requestAnimationFrame(()=>controls.current?.focusDestination());}}><Compass size={18}/>{t('travel.mobile.direction',{distance:nf(0).format(readout.distance)})}</button>}
  {(state.activeCountry==='eg'||isNewMapCountry(state.activeCountry))&&state.mode!=='hub'&&<time>{placeTime(country.timezone).format(new Date(weatherNow.dateTime!))} · {country.timezone}</time>}
 </div>;
 const discoveryVisible=hud.world&&discoveryToast?.clue.place===place&&discoveryToast?.country===state.activeCountry&&discoveryToast?.runId===progressRecord.runId;
 const leaveDisabled=photoBusy||draft?.storage==='pending';
 const modalNotice=state.saveRecovery||!countryReleased(state.activeCountry)||saveFailed||criticalNotice||photoError?<div className="travel-modal-notice" role="alert">{state.saveRecovery&&<p>{t('travel.save.recovery')}</p>}{!countryReleased(state.activeCountry)&&<p>{t('travel.destination.unreleased')}</p>}{saveFailed&&<p>{t('travel.saveFailed')}</p>}{photoError&&<p>{t('travel.photoFailed')}</p>}{criticalNotice&&notice&&<p>{t(notice)}<button onClick={()=>setNotice(undefined)} aria-label={t('travel.hud.dismiss')}>×</button></p>}</div>:undefined;
 const loadingVisible=covered||scenePlace!==place||!readout.ready||cinematicExit;
 const LoadingScreen=hudLean?PlaceLoadingScreenMemo:PlaceLoadingScreen;
 return <main data-hud-mode={hud.mode} data-quality={quality} data-hud-flat={perfFlag('hudFlat')||undefined} data-input={inputMode} className={"travel-game"+(mobileHud?" is-mobile-hud":"")+(cinematicVisible?" is-cinematic":"")+(guideDisplay?" is-dialogue":"")+(guideDisplay&&gaugeFocus?" is-gauge-focus":"")+(photo?" is-photo":"")+(toolsOpen?" is-tools-open":"")+(objectiveOpen?" is-objective-open":"")+(!showLanguage?" is-language-hidden":"")+(body.low?" is-stamina-low is-"+cause:"")}>
  <LifeScene quality={quality} avatar={avatar} place={scenePlace} state={life} preview={false} paused={paused} renderCovered={readout.ready&&(panel==='clinic'||panel==='destinations'||cinematicActive)}
   travel={{state,outfit:equipped,serving:panel==='foodMenu'?serving:undefined,sensory,quality,mobileHud,followRide:ridingToShelter&&followRide,stopRide,coldReaction:()=>climateCold.current,bodyBreathSerial:()=>bodyBreathSerial.current,onActionPresentationChange:setActionPresentation,onLookLockChange:setLookLocked,onSettingsRequest:openPause,onService:setNotice,photo,onPhotoFrame:setPhotoFrame,onTarget:setTarget,onFailure:()=>{if(requestRef.current)dismissedScenic.current=requestRef.current.id;if(requestRef.current&&isNewMapCountry(stateRef.current.activeCountry))dispatch({type:'newMapActionCancelled',nonce:requestRef.current.nonce});restChain.current=false;singaporeMealChain.current=false;singaporeOrderChain.current=false;cafeOrderChain.current=false;fieldHandlingChain.current=null;hotDrinkChain.current=false;bookmarkAfterFold.current=false;requestRef.current=undefined;setRequest(undefined);setProgress(0);setNotice('travel.approachBlocked');},onEffect,
    onHillFade:amount=>{
      const curtain=hillCurtain.current;
      if(curtain){
        const value=amount.toFixed(3);
        if(curtain.style.opacity!==value)curtain.style.opacity=value;
      }
    },
    onHillStage:stage=>{
      setHillStage(stage);
      if(stage==='faint'){
        checkpoint();setPanel('clinic');
      }
    },
    onLookSample:(yaw,pitch)=>{if(stateRef.current.onboarding.phase==='look')dispatch({type:'tutorialLook',yaw,pitch});},
    onWalkSample:(place,from,to,seconds,running)=>dispatch({type:'walkSample',place,from,to,seconds,running}),
    onExposure:(place,position,seconds,shade,stationary,running,moving)=>{const current=stateRef.current;setSunExposed(place==='cityhall'&&current.activeCountry==='kr'&&currentStep(current).chapter==='summer'&&!current.kr.rainStarted&&!shade);setShadeRecovering(shade&&!running&&currentStep(stateRef.current).chapter!=='winter');queueExposure({type:'exposure',place,position,seconds,shade,stationary,running,moving,resting:requestRef.current?.travelAction==='benchRest'});},dialogue:!!guide||panel==='photoObserve',crossingClear:readout.crossingClear??false,weather:weatherNow,destination,request,onCamelPose:(pose,mode,safeFoot)=>dispatch({type:'camelPose',pose,mode,safeFoot}),onComplete:finish,onProgress:setProgress}}
   onLoadError={()=>{const previous=transitionOrigin.current;if(previous){transitionOrigin.current=undefined;setState(recoverFailedTransition(previous));setCinematicExit(false);setNotice('travel.transitionFailed');}}} onReady={value=>{controls.current=value;}} onReadout={commitReadout} onPose={pose=>dispatch({type:'pose',place:scenePlace,pose})} onEnter={()=>{}} onMeter={()=>{}} onWorldAction={()=>{}} onInteract={()=>{if(interaction.primary)runInteraction(interaction.primary.id);}}/>
  {cinematicVisible&&<TravelCinematic countryId={state.activeCountry} runId={activeProgress(state).runId} phase={cinematicActive?'playing':'idle'} origin={cinematicOrigin} sensory={sensory} muted={muted} onMutedChange={chooseAudio} onFinish={finishCinematic}/>}
  {hud.world&&!mobileHud&&!tutorialActive&&inputMode==='keyboard'&&<aside className="travel-look-hint">{ridingToShelter&&followRide?<span>{t('travel.eg.steer')}</span>:<><span><kbd>WASD</kbd>{t(state.activeCountry==='eg'&&state.eg.egypt?.mount.mode==='riding'?'travel.eg.controls.riding':'travel.hud.walk')}</span><span><kbd>Shift</kbd>{t(state.activeCountry==='eg'&&state.eg.egypt?.mount.mode==='riding'?'travel.eg.controls.brisk':'travel.hud.run')}</span></>}<span><kbd>B</kbd>{t('dress.menu')}</span><span><kbd>Esc</kbd>{t('travel.settings')}</span>{!lookLocked&&<small>{t('travel.cursor.enter')}</small>}</aside>}
  {loadingVisible&&perfFlag('hudWarm')&&<HudTextWarm/>}
  <LoadingScreen visible={loadingVisible} destinationKey={state.mode==='hub'?'travel.library':`life.place.${place}` as MessageKey} place={state.mode==='hub'?undefined:place} tipIndex={loadingTipIndex}/>
  {!photo&&state.mode==='country'&&factor>0&&(body.low||humidHeat)&&cause==='heat'&&<div className="travel-thermal" aria-hidden="true" style={{opacity:Math.max(humidHeat?.22:.3,vitalityEffectStrength(body))*factor}}><i/><i/><i/><i/><i/><i/><i/></div>}

  {mobileHud&&(hud.world||hud.mode==='panel')&&<MobileTravelHud bearing={state.mode==='free'&&readout.destinationAnchor?.id===destination?.id?readout.destinationAnchor?.bearing:undefined} onFocus={()=>controls.current?.focusDestination()} stamina={state.mode==='country'?{value:body.stamina,low:body.low,empty:bodyLocked,rising:staminaRising,status:climate?t(statusKey):undefined,worn:worn.map(item=>({id:item.id,label:t(item.label)}))}:undefined} objective={objectiveText} distance={destination&&!readout.near?readout.distance:undefined} onObjective={()=>setPanel('mobileObjective')} onMenu={openMobileMenu} inert={!hud.world}/>}
  {mobileHud&&(hud.world&&state.onboarding.phase==='weather'||guideDisplay&&gaugeFocus)&&<span className="travel-weather is-tutorial mobile-hud-weather-focus">{weatherText}</span>}
  {hud.world&&!mobileHud&&!toolsOpen&&!objectiveOpen&&destination&&!readout.near&&<TravelWaypoint feed={state.mode==='hub'&&hudBatch?libraryPin:undefined} id={destination.id} label={destination.key} readout={readout} onFocus={()=>controls.current?.focusDestination()}/>}
  {!mobileHud&&(hud.world||hud.mode==='panel'||guideDisplay&&gaugeFocus)&&<header className="travel-hud" inert={!hud.world}><div className="travel-location"><MapPin size={16}/>{state.mode==='hub'?t('travel.library'):t(`life.place.${place}`)}</div>{(state.activeCountry==='eg'||isNewMapCountry(state.activeCountry))&&state.mode!=='hub'&&<small className="travel-eg-date" title={t(isNewMapCountry(state.activeCountry)?'travel.weather.authored':'travel.eg.source.reanalysis')}>{placeTime(country.timezone).format(new Date(weatherNow.dateTime!))} · {country.timezone}</small>}<div className="travel-top-actions">{state.mode!=='hub'&&<span className={'travel-weather'+(state.onboarding.phase==='weather'||guideDisplay&&gaugeFocus?' is-tutorial':'')}>{weatherText}<span className="travel-wind-reading"> · {windText}</span></span>}<button className="travel-icon travel-records-top" disabled={!!guide} title={t('dress.menu')} aria-label={t('dress.menu')} onClick={openWardrobe}><Shirt size={20}/></button><button className="travel-icon travel-records-top" disabled={!!guide} onClick={()=>{checkpoint();setPanel('records');}} aria-label={t('travel.records')}><BookOpen size={20}/></button><button ref={toolsButton} className="travel-icon travel-more" aria-label={t('travel.hud.more')} aria-expanded={toolsOpen} aria-controls={toolsOpen?'travel-hud-tools':undefined} onClick={()=>setToolsOpen(value=>!value)}><Ellipsis size={21}/></button></div></header>}
  {hud.settings&&(!mobileHud||!hud.world)&&<button className="travel-icon travel-settings travel-floating-settings" {...pauseTouch} aria-label={t('travel.settings')} title={t('travel.cursor.settings')}><Settings2 size={20}/></button>}
  {!mobileHud&&toolsOpen&&hud.world&&<div id="travel-hud-tools" className="travel-hud-tools"><div>{state.mode!=='hub'&&<>{weatherText} · {windText}</>}</div><button onClick={openWardrobe}><Shirt size={20}/>{t('dress.menu')}</button><button onClick={()=>{setToolsOpen(false);checkpoint();setPanel('records');}}><BookOpen size={18}/>{t('travel.records')}</button>{state.mode!=='hub'&&!tutorialActive&&!activeProgress(state).restVisit&&<button onClick={()=>{setToolsOpen(false);beginPhoto(null);}} disabled={!!request}><Camera size={18}/>{t('travel.photo')}</button>}<button disabled={!!request} onClick={()=>{setToolsOpen(false);setPanel('fieldGuide');}}><MapPin size={18}/>{t('travel.field.title')}</button><button onClick={()=>{setToolsOpen(false);openPause();}}><Pause size={18}/>{t('travel.settings')}</button></div>}
  {!mobileHud&&(hud.world||hud.mode==='panel')&&<section className={'travel-objective'+(objectiveOpen?' is-expanded':'')} inert={!hud.world} onClick={event=>{if(window.matchMedia('(max-width: 1100px), (max-height: 550px)').matches&&!(event.target as Element).closest('button'))setObjectiveOpen(value=>!value);}}><div className="travel-objective-heading"><div><span>{state.mode==='hub'?t('travel.tagline'):home?t('travel.home.visit'):state.mode==='country'&&!tutorialActive?t(experienceKey(step.id)):t(country.name)}</span><h1>{objectiveText}</h1></div><button className="travel-objective-toggle" aria-label={t(objectiveOpen?'travel.hud.collapse':'travel.hud.expand')} aria-expanded={objectiveOpen} aria-controls="travel-objective-detail" onClick={()=>setObjectiveOpen(value=>!value)}><ChevronDown size={18}/></button></div>{tutorialActive&&tutorialHint&&<p className="travel-tutorial-hint">{t(tutorialHint)}</p>}<div id="travel-objective-detail" className="travel-objective-detail">{state.mode==='country'&&step.id==='heat_walk'&&!fieldRun&&!tutorialActive&&<small className="travel-lap">{t('travel.lap',{count:nf().format(Math.min(6,activeProgress(state).lap.segment+1))})}</small>}{readout.ready&&destination&&<button onClick={()=>controls.current?.focusDestination()}><Compass size={15}/>{nf(0).format(readout.distance)} m</button>}{state.mode==='country'&&<div className={'travel-stamina'+(body.low?' is-low':'')+(bodyLocked?' is-empty':'')+(staminaRising?' is-rising':'')}><div className="travel-stamina-head"><span><HeartPulse size={18}/>{t('travel.stamina.label')}</span><strong>{staminaRising&&<ChevronsUp size={16} aria-hidden="true"/>}{nf(0).format(Math.floor(body.stamina))}%</strong></div><div className="travel-stamina-track" role="progressbar" aria-label={t('travel.stamina.label')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(body.stamina)}><i style={{width:body.stamina+'%'}}/></div><small>{t(statusKey)}</small>{worn.length>0&&<ul className="travel-worn" aria-label={t('travel.worn.title')}>{worn.map(item=><li key={item.id}><WornIcon id={item.id} size={15}/>{t(item.label)}</li>)}</ul>}</div>}</div></section>}
  {(panel==='wardrobe'||panel==='fitting'||dressing)&&<DressingPreview
   id={dressing?.id??selected} progress={dressing?.t}
   equipped={panel==='wardrobe'?equipped[slotFor(selected)]:undefined}
   outfit={equipped}
   change={panel==='wardrobe'?setSelected:undefined}
   confirm={panel==='fitting'?()=>{setPanel(null);if(step.id===selected)begin(true,true);}:undefined}
   sound={cue=>{if(!muted&&!pageHidden)sound.current?.action(cue);}}
   cancel={dressing?cancelAction:closeWardrobe}
   finish={item=>{const next={...equipped,[slotFor(selected)]:item};setEquipped(next);saveOutfit(next);setPanel(null);}}
  />}
  {!dressing&&(hud.world||hud.action)&&<TravelInteractionHud primary={interaction.primary} quickChoices={interaction.quickChoices} secondary={mobileHud?[]:interaction.secondary} keyboard={!mobileHud&&inputMode==='keyboard'} onAction={runInteraction} action={hud.action?actingLabel:undefined} progress={progress} onCancel={cancelAction} onSkip={request&&(canFinishView(request)||step.presentationPolicy==='actionThenGuide')?()=>setRequest({...request,finishView:true}):undefined} cancelLabel={request?.travelAction==='homeRest'?'travel.home.stand':'travel.cancel'} hint={interactionHint}>
   {hud.world&&!mobileHud&&tutorialActive&&<button onClick={()=>dispatch({type:'tutorialSkip',position:readout.position})}>{t('travel.tutorial.skip')}</button>}
   {hud.world&&!mobileHud&&state.mode==='free'&&<select aria-label={t('travel.revisit')} value={place} onChange={event=>dispatch({type:'free',place:event.target.value as typeof place})}>{visitOptions(state.activeCountry).map(value=><option key={value} value={value}>{t(`life.place.${value}`)}</option>)}</select>}
  </TravelInteractionHud>}
  {!mobileHud&&hud.world&&readout.ready&&languageChosen&&scenePlace===place&&place==='eg_giza'&&<GizaRadar readout={readout} target={destination?.position}/>}

  {!mobileHud&&hud.world&&state.mode!=='hub'&&!tutorialActive&&!activeProgress(state).restVisit&&<button className="travel-photo travel-icon" onClick={()=>beginPhoto(nearbyPhoto??(activity&&isPhotoMission(activity)?activity:null))} disabled={!!request} aria-label={t('travel.photo')}><Camera size={22}/></button>}
  {photo&&<TravelPhotoHud mission={photo.mission} frame={photoFrame} draft={draft} saving={photoBusy||draft?.storage==='pending'} error={photoError} onCapture={capturePhoto} onAlign={()=>setPhoto({...photo,align:photo.align+1})} onClose={()=>draft?finishPhoto():closePhoto()} onContinue={finishPhoto} onRetake={()=>{draftRef.current=undefined;setDraft(undefined);setPhotoError(false);}} onObserve={fieldRun?undefined:()=>setPanel('photoObserve')} onRetry={retryDraft}/>}
  {showLanguage&&<FirstLanguageDialog onSelect={()=>requestAnimationFrame(()=>restoreHudFocus(null))}/>}
  {hud.world&&offeredQuiz&&<button className="travel-field-question" data-shortcut="q" onClick={()=>{setRecordQuiz(offeredQuiz);setPanel('quiz');}}>{!mobileHud&&inputMode==='keyboard'&&<kbd aria-hidden="true">Q</kbd>}{t('travel.quiz.open')}</button>}

  {hud.mode!=='panel'&&(resultVisible||feedback.length>0&&!photo||discoveryVisible||notice||recentPhoto&&!photo||saveFailed||hud.world&&!photo&&staminaNoticeKey)&&<div className="travel-feedback" role="status" aria-live="polite">{resultVisible&&progressRecord.trial&&<div className="travel-notice travel-trial-recap">{t(trialSummary(state.activeCountry,progressRecord.trial),{shade:nf(1).format(progressRecord.trial.shade)})}</div>}{!photo&&feedback.map((done,index)=><div className="travel-notice travel-action-done" key={done.nonce}>{done.icon==='wear'?<Shirt size={22} aria-hidden="true"/>:done.icon==='food'?<Utensils size={22} aria-hidden="true"/>:done.icon==='drink'?<CupSoda size={22} aria-hidden="true"/>:<BedDouble size={22} aria-hidden="true"/>}<span><strong>{t(done.title)}</strong><small>{t(done.effect,done.params)}</small></span>{state.mode==='country'&&index===feedback.length-1&&<em className={body.low?'is-low':undefined} aria-label={t('travel.stamina.now',{percent:nf(0).format(Math.floor(body.stamina))})}><HeartPulse size={15} aria-hidden="true"/>{nf(0).format(Math.floor(body.stamina))}%</em>}</div>)}{discoveryVisible&&discoveryToast&&<div className="travel-notice travel-discovery-toast"><strong>{t(discoveryToast.clue.title)}</strong><p>{t(discoveryToast.clue.note)}</p></div>}{saveFailed&&<p className="travel-save-warning">{t('travel.saveFailed')}</p>}{hud.world&&!photo&&staminaNoticeKey&&<div className={'travel-notice '+(shelterWay?'travel-shelter-notice':'travel-heat-notice')}>{cause==='heat'?<ThermometerSun size={20} aria-hidden="true"/>:<HeartPulse size={20} aria-hidden="true"/>}<span>{t(staminaNoticeKey)}</span>{shelterWay&&<em className="travel-shelter-pointer"><ArrowUp size={18} aria-hidden="true" style={{transform:`rotate(${Math.round(shelterWay.angle*180/Math.PI)}deg)`}}/>{t('travel.climate.shelterPointer',{distance:nf(0).format(shelterWay.distance)})}</em>}</div>}{notice&&(!notice.startsWith('travel.climate.')||notice===climateNotice)&&!(staminaNoticeKey&&notice.startsWith('travel.stamina.'))&&!(feedback.length&&notice==='travel.stamina.recoveryNotice')&&<div className="travel-notice">{t(notice)}{criticalNotice&&<button aria-label={t('travel.hud.dismiss')} onClick={()=>setNotice(undefined)}>×</button>}</div>}{recentPhoto&&!photo&&<div className="travel-photo-recent"><img src={recentPhoto.url} alt=""/><span>{t(recentPhoto.status)}</span></div>}</div>}

  {guideDisplay&&readout.ready&&<TravelGuideDialogue look={yunaLooks[place]} key={guideDisplay+(guideAtQuestion?':question':'')} conversation={guideConversation(guideDisplay,guideMessage,state)} combinePages gaugePages={gaugePages}
   title={fieldRun&&guideDisplay==='eg_climate'?'travel.guide.desertShade':undefined}
   tip={fieldRun&&guideDisplay==='eg_climate'?'travel.guide.desertShadeTip':undefined}
   finishLabel={guideFinishLabel(guideDisplay,objectiveKey,fieldRun)} answer={linkedAnswer} startAtQuestion={guideAtQuestion} media={dialogueMedia&&<GuideReference media={dialogueMedia}/>} pose={guidePose} tutorial={!!guide?.startsWith('tutorial')} temperature={weatherNow.temperatureC} humidity={weatherNow.humidityPct} summerTemperature={JOURNEY_SUMMER_CLEAR_C} onClose={closeGuide} onAnswer={(question,choice)=>dispatch({type:'quizAnswer',id:question.activity,answer:choice})} onQuestionContinue={question=>dispatch({type:'quizReview',id:question.activity})} onPage={key=>setGaugeFocus(!!key&&gaugePages.has(key))}/> }
  {!mobileHud&&hud.world&&actionStory&&!tutorialActive&&!photo&&<ActionNarration entry={actionStory}/>}
  {panel==='destinations'&&<TravelDestinations state={state} onExplore={id=>{setRouteCountry(id);setPanel('routes');}} notice={modalNotice} onSelect={(countryId,newJourney)=>{setNotice(value=>value==='travel.transitionFailed'?undefined:value);dispatch({type:'selectDestination',countryId,newJourney});setPanel(null);}} onBack={()=>{dispatch({type:'hub'});setPanel(null);}}/>}
  {panel==='quiz'&&recordQuiz&&<FieldQuizDialog look={yunaLooks[place]} key={recordQuiz} question={askQuiz(recordQuiz)} countryLabel={country.name}
   answer={progressRecord.activities[recordQuiz].answer} onAnswer={answer=>dispatch({type:'fieldQuiz',countryId:state.activeCountry,id:recordQuiz,answer})}
   onClose={()=>{setRecordQuiz(undefined);setPanel(null);}}/>}
  {purchase&&<TravelPurchaseDialog purchase={purchase} country={state.activeCountry} stepId={step.id}
   color={activeProgress(state).umbrella.color} onColor={color=>dispatch({type:'color',color})}
   onClose={()=>setPanel(null)} onConfirm={startConfirmed} notice={modalNotice}/>}
  {panel==='trial'&&<Dialog kind="trial" layout="game" title={t(resultReady?'travel.trial.record':trialKey(state.activeCountry))} onClose={()=>setPanel(null)}
   footer={resultReady?<button className="travel-primary" onClick={()=>setPanel(null)}>{t('travel.continue')}</button>:undefined}>
   <FieldTrialPanel country={state.activeCountry} progress={progressRecord} choose={choice=>{dispatch({type:'trial',runId:progressRecord.runId,choice});setPanel(null);}}/>
  </Dialog>}
  {panel==='routes'&&<Dialog kind="routes" layout="game" className="travel-field-dialog" title={t(countryDefinitions[routeCountry].name)+' · '+t('travel.culture.route')} onClose={()=>setPanel(state.mode==='hub'?'destinations':null)}>
   <RouteMenu country={routeCountry} notes={state.notes} answer={answerEvidence} onGo={goExplore} onFood={foodJourneyEnabled?food=>{const item=servingFor(food);if(item)guideToFood(item);}:undefined}
    onLibrary={state.mode==='free'?()=>{dispatch({type:'hub'});setPanel(null);}:undefined}/>
  </Dialog>}
  {panel==='atlas'&&<Dialog kind="atlas" layout="game" className="travel-field-dialog" title={t('travel.culture.tab')} onClose={()=>setPanel(null)}>
   <OpenAtlas country={state.activeCountry} place={place} initial={atlasStop} {...atlasProps}/>
  </Dialog>}
  {foodJourneyEnabled&&panel==='foodMenu'&&sample&&<Tasting initial={sample} retrySave={saveFailed?checkpoint:undefined} single={state.mode==='country'} view={serving} journal={journey.foodJournal} onView={setServing}
   onTaste={food=>{
    const style=servingFor(food)?.style;
    if(!explicitMute.current)sound.current?.action(style==='sip'?'drink':style==='spoon'||style==='share'?'spoon_scoop':food==='curry'?'curry_puff_bite':'bungeoppang_bite');
    dispatch({type:'taste',food,runId:progressRecord.runId,position:readout.position});
   }}
   nextToken={()=>++nonce.current} reduced={sensory!=='full'} onClose={()=>setPanel(null)}
   onBook={food=>{setBookFood(food);setPanel('fieldGuide');}}/>}
  {scenePlace==='rw_kinigi'&&<div className="highland-fade" ref={hillCurtain} aria-hidden="true" hidden={!hud.world}/>}
  {panel==='clinic'&&<ClinicRoom createScene={controls.current?.createClinicScene} reduced={sensory!=='full'} onReturn={()=>{if(hillCurtain.current)hillCurtain.current.style.opacity='0';setHillStage('rested');setPanel(null);}}/>}
  {panel&&panel!=='clinic'&&panel!=='wardrobe'&&panel!=='fitting'&&panel!=='foodMenu'&&panel!=='routes'&&panel!=='atlas'&&panel!=='trial'&&panel!=='destinations'&&panel!=='quiz'&&panel!=='purchase'&&<Dialog key={panel} kind={panel}
   onEscape={panel==='fieldGuide'&&foodDetail?()=>setFoodDetail(undefined):undefined}
   title={mobilePanelTitle?t(mobilePanelTitle):t(panel==='fieldGuide'?'travel.field.title':panel==='tutorialHelp'?'travel.tutorial.replay':panel==='photoObserve'?'travel.photo.observeInstead':panel==='country'?country.name:panel==='restart'?'travel.restart':panel==='pause'?'travel.settings':`travel.${panel}` as MessageKey)} onClose={()=>{if(panel==='tutorialHelp'&&needsControlsHelp)dispatch({type:'controlsHelp',result:'skipped'});setPanel(null);}} layout={panel==='pause'||panel==='settings'?'settings':'game'} notice={modalNotice} footer={panel==='pause'||panel==='settings'?dismiss=><><button disabled={leaveDisabled} onClick={()=>{checkpoint();dispatch({type:'hub'});setPanel(null);}}>{t('travel.return')}</button><button className="travel-primary" onClick={dismiss}>{t('travel.continue')}</button></>:undefined} className={mobilePanelTitle?'mobile-hud-dialog'+(panel==='mobileMap'?' mobile-hud-map':panel==='mobileStory'?' mobile-hud-story':''):panel==='country'?'travel-country-dialog':panel==='fieldGuide'?'travel-field-dialog':panel==='photoObserve'||panel==='tutorialHelp'?'travel-reading-dialog':undefined}>
   {panel==='mobileMenu'&&<>{mobileContext}<nav className="mobile-hud-grid" aria-label={t('travel.mobile.menu')}>
    <button onClick={openWardrobe}><Shirt size={20}/>{t('dress.menu')}</button>
    <button onClick={()=>setPanel('mobileObjective')}><Compass size={21}/>{t('travel.mobile.goal')}</button>
    {state.mode!=='hub'&&!tutorialActive&&!activeProgress(state).restVisit&&<button onClick={()=>{setPendingMobilePhoto(true);setPanel(null);}}><Camera size={21}/>{t('travel.photo')}</button>}
    <button onClick={()=>{checkpoint();setPanel('records');}}><BookOpen size={21}/>{t('travel.records')}</button>
    <button onClick={()=>setPanel('fieldGuide')}><MapPin size={21}/>{t('travel.field.title')}</button>
    {place==='eg_giza'&&<button onClick={()=>setPanel('mobileMap')}><Map size={21}/>{t('travel.mobile.map')}</button>}
    {actionStory&&!tutorialActive&&<button onClick={()=>setPanel('mobileStory')}><Info size={21}/>{t('travel.story.show')}</button>}
    <button onClick={openPause}><Settings2 size={21}/>{t('travel.settings')}</button>
   </nav><div className="mobile-hud-extras">
    {mobileMenuActions.map(item=><button key={item.id} disabled={!item.enabled} onClick={()=>{setPendingMobileAction(item.id);setPanel(null);}}>{t(item.label)}</button>)}
    {tutorialActive&&<button onClick={()=>{setPanel(null);dispatch({type:'tutorialSkip',position:readout.position});}}>{t('travel.tutorial.skip')}</button>}
    {state.mode==='free'&&<label>{t('travel.revisit')}<select value={place} onChange={event=>{dispatch({type:'free',place:event.target.value as typeof place});setPanel(null);}}>{visitOptions(state.activeCountry).map(value=><option key={value} value={value}>{t(`life.place.${value}`)}</option>)}</select></label>}
   </div></>}
   {panel==='mobileObjective'&&<>{mobileContext}<p className="mobile-hud-objective-copy">{objectiveText}</p>{mobileDetails}</>}
   {panel==='mobileMap'&&<GizaRadar readout={readout} target={destination?.position}/>}
   {panel==='mobileStory'&&actionStory&&<ActionNarration entry={actionStory} inline/>}
   {panel==='fieldGuide'&&<FieldGuide selected={foodDetail} setSelected={setFoodDetail} journal={journey.foodJournal} initialFood={bookFood} stall={stall} onOrder={openMenu} onRoute={guideToFood} country={state.activeCountry} place={place} {...atlasProps}/>}
   {panel==='photoObserve'&&photo?.mission&&<><p>{t(activityKey(photo.mission,'guide'))}</p><button className="travel-primary" onClick={()=>{dispatch({type:'observe',id:photo.mission!,position:readout.position});setPanel(null);closePhoto(false);}}>{t('travel.photo.observeInstead')}</button></>}
   {panel==='country'&&<div className="travel-country">
    <div className="travel-country-content"><div className="travel-country-hero"><img src={state.activeCountry!=='kr'?country.cover:'/assets/travel/seoul-panel-v1.jpg'} alt={t(state.activeCountry==='sg'?'travel.sg.coverAlt':'travel.countryImageAlt')}/></div>{state.activeCountry==='kr'&&<div className="travel-season-strip">{(['summer','autumn','winter'] as const).map(season=><img key={season} src={'/assets/travel/season-'+season+'.webp'} alt={t(`season.${season}`)}/>)}</div>}<p>{t(state.activeCountry==='eg'?'travel.eg.intro':state.activeCountry==='sg'?'travel.sg.intro':'travel.guide.country')}</p><small>{t(state.activeCountry==='eg'?'travel.eg.duration':state.activeCountry==='sg'?'travel.sg.duration':'travel.duration')}</small>{activeProgress(state).complete&&<><p><Check size={18}/>{t('travel.libraryUnlocked')}</p></>}</div>
    <div className="travel-country-actions">{activeProgress(state).complete?<><button className="travel-primary" onClick={()=>{dispatch({type:'free',place:country.firstPlace});setPanel(null);}}>{t('travel.revisit')}</button><button onClick={()=>setPanel('restart')}>{t('travel.restart')}</button></>:<><button className="travel-primary" onClick={()=>{dispatch({type:'resume'});setPanel(null);}}>{t(activeProgress(state).index>0?'travel.resume':'travel.begin')}<ArrowRight size={18}/></button>{activeProgress(state).index>0&&<button onClick={()=>setPanel('restart')}>{t('travel.restart')}</button>}</>}</div>
   </div>}
   {panel==='restart'&&<><p>{t('travel.restartConfirm')}</p><button className="travel-primary" onClick={()=>{dispatch({type:'restart'});setPanel(null);}}>{t('travel.restart')}</button><button onClick={()=>setPanel('country')}>{t('travel.cancel')}</button></>}
   {panel==='tutorialHelp'&&<div className="travel-menu"><p>{t(isNewMapCountry(state.activeCountry)?'travel.newMaps.controls':'travel.tutorial.replayCopy')}</p><button className="travel-primary" onClick={()=>{dispatch({type:'controlsHelp',result:'read'});setPanel(null);}}>{t('travel.continue')}</button>{needsControlsHelp&&<button onClick={()=>{dispatch({type:'controlsHelp',result:'skipped'});setPanel(null);}}>{t('travel.tutorial.skip')}</button>}</div>}
   {panel==='records'&&<><CountryRecords state={state} foodRecord={!foodJourneyEnabled?undefined:country=>country==='compare'
    ?<WinterTables journal={journey.foodJournal}/>
    :<FoodComparison key={country} country={country} journal={journey.foodJournal} complete={menu.every(m=>foods[m.food].country!==country||journey.foodJournal?.tasted.includes(m.food))}/>}
    onAction={action=>{dispatch(action);if(action.type==='fieldRevisit'||action.type==='explore')setPanel(null);}}/></>}{panel==='credits'&&<Credits/>}
   {panel==='pause'&&!request&&<button onClick={openWardrobe}><Shirt size={18}/>{t('dress.menu')}</button>}
   {(panel==='pause'||panel==='settings')&&<TravelSettings quality={quality} onQuality={value=>{setQuality(value);saveGraphicsQuality(travelStorage(),value);}} sensory={sensory} onSensory={value=>{setSensory(value);try{travelStorage()?.setItem('travel.sensory.v1',value);}catch{/* Preference remains active in this scene. */}}} avatar={avatar} onAvatar={value=>{setAvatar(value);savePlayerAvatar(travelStorage(),value);}} muted={muted} onMute={chooseAudio} mix={audioMix} onMix={chooseMix} onPanel={setPanel} showHome={state.activeCountry==='kr'&&state.mode==='country'&&!activeProgress(state).restVisit} homeAllowed={homeMenuAllowed} onHome={()=>{const pose=controls.current?.getPose();if(!pose)return;dispatch({type:'homeVisit',pose});setPanel(null);}} onTitle={()=>{checkpoint();navigate('/');}} leavingDisabled={leaveDisabled}/>}
  </Dialog>}
 </main>;
}

undefined
