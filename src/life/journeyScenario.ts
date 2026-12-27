import { recordExplanation } from './weather';
import type { LifeState, LifeAction } from './state';
import type { MessageKey } from '../i18n';

export const cinematicIds = ['rain_arrival','rain_overlook','autumn_arrival','autumn_overlook','autumn_dusk'] as const;
export type CinematicId = typeof cinematicIds[number];
export interface JourneyProgress { chapter:'summer'|'rain'|'autumn'|'winter'; complete:boolean; nightReady?:boolean; }
export const journeyStages = ['library_lobby','library_select','library_checkout','library_exit_rain','summer_walk','return_point','myeongdong_walk','cafe_entry','cafe_window','cafe_return','namsan_walk','observatory','winter_walk'] as const;

/** Only authored chapter transitions change the season. Ordinary doors preserve weather. */
export function journeyTransition(state:LifeState, action:LifeAction):LifeState|null {
  if(state.scenario!=='korea_journey')return null;
  const move=(stage:LifeState['stage'],extra:Partial<LifeState>={}):LifeState=>({...state,stage,...extra});
  if(action.type==='enter'&&state.stage==='return_point')return state.weather.phase==='monsoon'?move('myeongdong_walk'):state;
  if(action.type==='enter'&&state.stage==='myeongdong_walk'&&state.weather.phase!=='monsoon')return state;
  if(action.type==='leave') {
    if(state.stage==='observatory')return move('namsan_walk');
    if(state.stage==='namsan_walk')return state;
    if(state.stage.startsWith('cafe'))return state;
  }
  if(action.type!=='next')return null;
  switch(state.stage){
    case 'library_exit_rain':return move(state.weather.started?'return_point':'summer_walk',{heldItem:'none',poses:{...state.poses,cityhall:{position:[-2.02,1.67,23],target:[20,1.67,50]}}});
    case 'summer_walk':return move('return_point',{weather:{...state.weather,started:true,phase:'clouding',elapsedSeconds:0}});
    case 'cafe_entry':return move('cafe_window');
    case 'cafe_window':return move('cafe_return',{cinematic:'rain_overlook'});
    case 'cafe_return':return move('namsan_walk',{journey:{chapter:'autumn',complete:false},cinematic:'autumn_arrival',minute:16*60,weather:{contentVersion:1,profileId:'korea_journey',phase:'cool',elapsedSeconds:0,started:false}});
    case 'observatory':return state.journey?.nightReady?move('winter_walk',{minute:1440,journey:{chapter:'winter',complete:false},weather:{contentVersion:1,profileId:'korea_journey',phase:'cold',started:false,elapsedSeconds:0}}):move('observatory',{cinematic:'autumn_dusk',minute:960});
    case 'winter_walk':return state.journey?.complete?state:recordExplanation(move('winter_walk',{journey:{chapter:'winter',complete:true}}),'arrival');
    default:return null;
  }
}
export function journeyObjective(state:LifeState):MessageKey|null {
  if(state.scenario!=='korea_journey')return null;
  if(state.journey?.complete)return 'journey.kr.complete';
  const keys:Partial<Record<LifeState['stage'],MessageKey>>={library_lobby:'journey.kr.library',library_exit_rain:'journey.kr.summerExit',summer_walk:'journey.kr.summerWalk',return_point:state.weather.phase==='clouding'?'journey.kr.outdoorClouds':'journey.kr.street',myeongdong_walk:'journey.kr.cafe',cafe_entry:'journey.kr.window',cafe_window:'journey.kr.observeRain',cafe_return:'journey.kr.autumn',namsan_walk:'journey.kr.trail',observatory:state.journey?.nightReady?'journey.kr.winterNext':'journey.kr.view',winter_walk:'journey.kr.winterWalk'};
  return keys[state.stage]??null;
}
