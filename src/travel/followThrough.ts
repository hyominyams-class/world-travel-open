import {fieldJourney} from './activities';
import {activeProgress,currentStep,type TravelState} from './state';

/** In a field journey these steps play on once the traveller is at them, so one press carries a
 * meal or a purchase through: paying after the order, the rest of a seated meal, clearing up.
 * Choices stay with the player: Russia's soup or water and whether to drink after eating, and
 * standing from the Seoul cafe window seat, where a rain photo can still be taken. */
const followThroughSteps:ReadonlySet<string>=new Set([
 'umbrella_counter','umbrella_pay','umbrella_collect',
 'snack_pay','snack_pick','snack_clean',
 'rw_meal_sit','rw_meal_eat','rw_meal_tidy','rw_meal_stand',
 'ru_meal_sit','ru_drink_sip','ru_drink_return','ru_meal_tidy','ru_meal_stand',
]);

export function followsThrough(s:TravelState):boolean {
 const r=activeProgress(s),id=currentStep(s).id;
 if(s.mode!=='country'||!fieldJourney(r))return false;
 // Choosing water alone already decided this cup.
 if(id==='ru_drink_pick')return r.fieldRest==='water';
 return followThroughSteps.has(id);
}

/** The roadside soup in Gangnam is received, sipped and returned from one press. */
export const hotDrinkFollowsThrough=(s:TravelState)=>s.mode==='country'&&fieldJourney(activeProgress(s));
