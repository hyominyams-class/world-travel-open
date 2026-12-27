import type {MessageKey} from '../i18n/catalog';
import type {CountryProgress,TravelState} from './state';
import type {TravelStep} from './story';

const waterActions={
 shelf:'pick',empty_hand:'place',tray:'fill',full_hand:'drink',drunk_hand:'return',
} as const;
export function waterTask(water:CountryProgress['water'],near:boolean){
 const action=waterActions[water];
 const objective:MessageKey=near?`travel.water.${action}`:'travel.water.dispenser';
 return {action,objective};
}

/** Observe the committed return step, not a guide dismissal, pause or restored hub. */
export function finishedTrip(previous:TravelState,next:TravelState,last:TravelStep){
 const id=previous.activeCountry;
 return previous.mode==='country'&&next.mode==='hub'&&next.activeCountry===id&&
  previous[id].runId===next[id].runId&&next[id].complete&&
  !previous[id].completed.includes(last.id)&&next[id].completed.includes(last.id);
}

export function localObjective(step:TravelStep,state:TravelState):MessageKey|undefined {
 switch(step.id){
  case 'coffee_stand':return 'travel.step.coffee_stand';
  case 'coffee_collect':return 'travel.step.coffee_collect';
  case 'eg_shelter':return step.kind==='walk'?'travel.eg.enterShelter':'travel.eg.action.dismount';
  case 'sg_shelter':return state.sg.trial?.choice==='covered'?'travel.trial.stayCovered':undefined;
  case 'rw_shelter_leave':return state.rw.rwanda?.rain.completed?'travel.rw.leaveNow':undefined;
  case 'rw_meal_table':return 'travel.step.rw_meal_table';
  case 'rw_meal_eat':return 'travel.step.rw_meal_eat';
 }
}
