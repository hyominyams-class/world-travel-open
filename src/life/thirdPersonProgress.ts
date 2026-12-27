import { journeyObjective } from './journeyScenario';
import { reduceTrip, tripObjective, type LifeState } from './state';
import type { MessageKey } from '../i18n';

/** Equipment demonstrations are deferred; no invisible umbrella/garment action is credited. */
export function nextThirdPerson(state:LifeState):LifeState {
  if(state.scenario==='korea_journey')return reduceTrip(state,{type:'next'});
  if(state.stage==='library_exit_rain') {
    if(state.scenario==='summer_shower'&&(!state.weather.started||state.weather.phase==='clouding'))return state;
    return {...state,stage:'return_point',heldItem:'none',umbrellaOpen:false};
  }
  if(state.stage==='shop_purchase'||state.stage==='shop_exit')return {...state,stage:'return_point',heldItem:'none',umbrellaOpen:false};
  return reduceTrip(state,{type:'next'});
}
export function thirdPersonObjective(state:LifeState):MessageKey {
  const journey=journeyObjective(state);if(journey)return journey;
  if(state.stage==='home_pack')return 'third.goal.depart';
  if(state.stage==='shop_approach')return 'third.goal.shop';
  if(state.stage==='shop_purchase')return 'third.goal.browse';
  if(state.stage==='library_exit_rain')return state.scenario==='summer_shower'&&(!state.weather.started||state.weather.phase==='clouding')?'life.goal.watchClouds':'third.goal.return';
  if(state.stage==='shop_exit'||state.stage==='return_point')return 'third.goal.return';
  return tripObjective(state);
}
