import type { MessageKey } from '../i18n/catalog';
import { isSingaporeScenicStep } from './singapore/observations';

export type HudMode = 'loading' | 'cinematic' | 'panel' | 'photo' | 'dialogue' | 'action' | 'explore';
export type HudActionId = 'foodMenu' | 'routeMenu' | 'endRoute' | 'atlas' | 'rideGuide' | 'clueRoute' | 'trial' | 'discover' | 'fieldContinue' | 'skipScenic' | 'homeRest' | 'homeStand' | 'homeReturn' | 'hotDrink' | 'water' | 'activity' | 'quest' | 'umbrella' | 'extraSip' | 'umbrellaReturn' | 'waterReturn'|'egyptWater'|'benchRest';
export interface HudAction { id: HudActionId; label: MessageKey; enabled: boolean }
export interface InteractionOptions {
 rest?: HudAction; home?: HudAction; held?: HudAction; activity?: HudAction; quest?: HudAction; water?: HudAction; umbrella?: HudAction;
 quickChoices?: HudAction[]; secondary?: HudAction[];
}

/** A held item or a home visit owns the interaction, even before its target is in reach. */
export function resolveInteractions(options: InteractionOptions) {
 const owner = options.home ?? options.held;
 const primary = owner ? (owner.enabled ? owner : undefined)
  : [options.activity, options.quest, options.rest, options.water, options.umbrella].find(action => action?.enabled);
 const used=new Set<HudActionId>(primary?[primary.id]:[]);
 const unique=(actions:HudAction[])=>actions.filter(action=>{if(used.has(action.id))return false;used.add(action.id);return true;});
 const quickChoices=unique((options.quickChoices??[]).filter(action=>action.enabled));
 const secondary=unique(options.secondary??[]);
 return { primary, quickChoices, secondary };
}

export function resolveHudPresentation(input: {
 ready: boolean; covered: boolean; cinematic: boolean; panel: boolean; photo: boolean; dialogue: boolean; acting: boolean;
}) {
 const mode: HudMode = !input.ready || input.covered ? 'loading' : input.cinematic ? 'cinematic' : input.panel ? 'panel'
  : input.photo ? 'photo' : input.dialogue ? 'dialogue' : input.acting ? 'action' : 'explore';
 return { mode, world: mode === 'explore', action: mode === 'action', settings: ['explore','action','dialogue','photo'].includes(mode) };
}

const aliases: Record<string,string> = {
 rw_meal_order:'order',rw_meal_pay:'pay',rw_meal_pick:'collectTray',rw_meal_table:'placeTray',rw_meal_sit:'sit',rw_meal_eat:'eat',rw_meal_tidy:'tidy',rw_meal_stand:'stand',rw_layer:'jacket',rw_return:'library',
 ru_meal_order:'order',ru_meal_sit:'sit',ru_meal_eat:'eat',ru_drink_pick:'collectCup',ru_drink_sip:'drink',ru_drink_return:'putDown',ru_meal_tidy:'tidy',ru_meal_stand:'stand',ru_coat:'coat',ru_gloves:'gloves',ru_return:'library',
 rw_city_view:'kigaliHills',rw_farm_view:'musanzeCrops',rw_shelter_view:'shelterRain',rw_volcano_view:'volcanoRidge',
 ru_town_view:'tiksiTown',ru_shelter_view:'blowingSnow',ru_station_view:'winterCoast',ru_tundra_view:'tundra',
  book: 'book', book_table: 'placeBook', depart: 'depart', street: 'street', cafe_door: 'enter',
  order: 'order', coffee_pay: 'pay', coffee_pick: 'collectDrink', coffee_table: 'placeCup', coffee_sit: 'sit',
  coffee_drink: 'drink', coffee_down: 'putDown', coffee_stand: 'stand', coffee_collect: 'collectCup', coffee_return: 'returnCup',
  cafe_exit: 'leave', first_rain: 'observe', shop_door: 'enter', umbrella_pick: 'chooseUmbrella', umbrella_counter: 'placeUmbrella',
  umbrella_pay: 'pay', umbrella_collect: 'collectUmbrella', shop_exit: 'leave', umbrella_open: 'openUmbrella',
  autumn_depart: 'nextSeason', autumn_sit: 'sit', autumn_stand: 'stand', tower_door: 'enter', view: 'observe', dusk: 'view',
  winter_depart: 'nextSeason', coat: 'coat', gloves: 'gloves', crossing_wait: 'signal', crossing: 'cross', gangnam_view: 'observe',
  snack_order: 'order', snack_pay: 'pay', snack_pick: 'collectSnack', snack_eat: 'eat', snack_clean: 'tidy', return_library: 'library',
  sg_order: 'order', sg_pay: 'pay', sg_drink_pick: 'collectDrink', sg_drink_table: 'placeCup', sg_sit: 'sit', sg_drink: 'drink',
  sg_drink_down: 'putDown', sg_snack_pick: 'collectSnack', sg_eat: 'eat', sg_tidy: 'tidy', sg_stand: 'stand',
  sg_clouds: 'observe', sg_roots: 'observe', sg_leaves: 'observe', sg_to_kampong: 'enter', sg_to_forest: 'enter', sg_return: 'library', sg_open: 'openUmbrella', sg_squall: 'observe', sg_umbrella: 'openUmbrella', sg_umbrella_open: 'openUmbrella', sg_umbrella_close: 'closeUmbrella',
  umbrella_toggle: 'umbrella', bookmark_fold: 'closeUmbrella', coffee_extra_sip: 'drink', umbrella_return: 'returnUmbrella',
  hotDrink: 'drink', hotDrinkDrink: 'drink', hotDrinkReturn: 'returnCup', homeRest: 'rest',
  water_pick: 'takeWater', water_fill: 'fillWater', water_drink: 'drink', water_place: 'putDown', water_return: 'returnWater',
 };
/** A short action label is presentation only; the original action ID still drives progress. */
export function hudActionLabel(id: string, fallback: MessageKey): MessageKey {
 if(id==='hotDrinkPick')return 'travel.hotDrink.pick';
 if(id==='benchRest')return 'travel.bench.rest';
 if(['view','gangnam_view','first_rain'].includes(id))return `travel.step.${id}` as MessageKey;
 if(isSingaporeScenicStep(id))return `travel.step.${id}` as MessageKey;
 const egypt:Record<string,MessageKey>={eg_prepare:'travel.eg.action.prepare',eg_mount:'travel.eg.action.mount',eg_shelter:'travel.eg.action.dismount',eg_irrigate:'travel.eg.action.irrigate',eg_dates:'travel.eg.action.eatDates',eg_meal_order:'travel.eg.menu.order',eg_meal:'travel.eg.action.meal',egyptWater:'travel.eg.action.drinkWater'};
 if(egypt[id])return egypt[id];
 return aliases[id] ? `travel.hud.action.${aliases[id]}` as MessageKey : fallback;
}
