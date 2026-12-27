import { motionId } from './singapore/motion';
import type { TravelRequest } from './sceneContract';

/** Maps authored action IDs to their material-specific sound at the actual contact frame. */
export function travelActionSound(request: TravelRequest): string {
 if(request.id==='sg_eat')return 'curry_puff_bite';
 if(request.id==='sg_tidy')return 'sg_tidy';
 if(request.id==='rw_meal_pick')return 'tray_pick';
 if(request.id==='rw_meal_table'||request.id==='rw_meal_tidy')return 'tray_place';
 if(request.id==='ru_drink_pick')return 'warm_cup_pick';
 request={...request,id:motionId(request.id)};
  if (request.umbrellaToggle) return request.umbrellaToggle === 'open' ? 'umbrella_open' : 'umbrella_close';
  if (request.id === 'bookmark_fold') return 'umbrella_close';
  if (request.id === 'book') return 'book_pickup';
  if (request.id === 'book_table') return 'book_place';
  if (request.id === 'book_open') return 'book_open';
  if (request.id === 'coffee_pay') return 'card_payment';
  if (['coffee_pick','coffee_collect'].includes(request.id)) return 'cup_pickup';
  if (['coffee_table','coffee_down','coffee_return'].includes(request.id)) return 'cup_place';
  if (['coffee_drink','coffee_extra_sip'].includes(request.id)) return 'straw_sip';
  if (request.id === 'water_fill') return 'water_fill';
  if (request.id === 'water_pick') return 'cup_pickup';
  if (['water_place','water_return'].includes(request.id)) return 'cup_place';
  if (request.id === 'umbrella_pick' || request.id === 'umbrella_collect') return 'product_pickup';
  if (request.id === 'umbrella_pay' || request.id === 'snack_pay') return 'retail_payment';
  if (request.id === 'snack_pick') return 'paper_bag';
  if (request.id === 'snack_eat') return 'bungeoppang_bite';
  if (request.id === 'snack_clean') return 'paper_bag';
  if (request.kind === 'clothe') return 'fabric_swipe';
  if (request.id === 'hotDrink') return request.kind === 'pick' ? 'cup_pickup' : request.kind === 'place' ? 'cup_place' : 'drink';
  if (request.kind === 'card') return 'card_payment';
  if (request.kind === 'place') return 'cup_place';
  if (request.kind === 'pick') return 'product_pickup';
  return request.kind;
}

/** Match the contact frames used by objectMotion and the approved 4s umbrella clip. */
export function travelSoundPhase(request:TravelRequest):number {
 // sg_tidy sets the wrapper down at 36%; the cup cue follows inside the plan.
 if(request.id==='sg_tidy')return .36;
 if(request.kind==='clothe')return 0;
 if(request.kind==='open')return request.umbrellaToggle==='close'||request.id==='bookmark_fold'?.475:.267;
 if(request.kind==='pick')return .42;
 if(request.kind==='place')return .72;
 if(request.kind==='eat')return .4;
 // First person: the card reaches the reader at 50% and rests there until 65%; third person peaks at 50% too.
 if(request.kind==='card')return .5;
 if(request.water==='fill')return .02;
 return .5;
}

/** Rwanda/Russia sounds: spoons, trays and warm cups instead of the Seoul cafe props. */
export function newMapActionSound(request:TravelRequest):string {
 if(request.id==='ru_drink_sip')return 'drink';
 if(request.kind==='eat')return 'spoon_scoop';
 return travelActionSound(request);
}

/** Contact frames of NewMapWorld.animate(): the reach target is on the object at 24% and the lift waits for the palm, trays/cups land at 85%,
 * the spoon meets the bowl at 32% (38% in first person), the cup reaches the lips at 62% in first person. */
export function newMapSoundPhase(request:TravelRequest,firstPerson:boolean):number {
 if(request.kind==='card')return .24;
 if(request.kind==='pick')return .24; // with the touch gate: the grab frame, when the object starts to lift
 if(request.kind==='place')return request.id==='rw_meal_table'||request.id==='ru_drink_return'?.85:.72;
 if(request.kind==='eat')return firstPerson?.38:.32;
 if(request.kind==='drink')return firstPerson?.62:.5;
 return travelSoundPhase(request);
}
