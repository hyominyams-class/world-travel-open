import type {MessageKey,MessageParams} from '../i18n/catalog';
import {vitalityConfig} from './comfort';
import {climateClothing,arcticKitCut} from './newMaps/climate';
import type {TravelRequest} from './sceneContract';
import {activeProgress,type TravelState} from './state';

/** What a finished action did, for the notice shown when it ends (2026-12-09).
 * With first-person hands hidden, dressing and similar actions leave nothing on screen,
 * so the notice names the action and its effect on stamina. Figures come from the
 * same constants the stamina rules use. */
export interface ActionFeedback {icon:'wear'|'food'|'drink'|'rest';title:MessageKey;effect:MessageKey;params?:MessageParams}

const percent=(share:number)=>({percent:Math.round(share*100)});
const wear:Readonly<Record<string,Omit<ActionFeedback,'icon'>>>={
 coat:{title:'travel.done.coat',effect:'travel.done.effect.coldLess',params:percent(vitalityConfig.coatColdCut)},
 gloves:{title:'travel.done.gloves',effect:'travel.done.effect.coldLess',params:percent(vitalityConfig.glovesColdCut)},
 // Tiksi and the Rwanda highland have their own climate rules (newMaps/climate.ts).
 ru_coat:{title:'travel.done.parka',effect:'travel.done.effect.arcticLess',params:percent(climateClothing.arcticCoatCut)},
 ru_gloves:{title:'travel.done.gloves',effect:'travel.done.effect.arcticLess',params:percent(climateClothing.arcticGlovesCut)},
 rw_layer:{title:'travel.done.jacket',effect:'travel.done.effect.highlandLess',params:percent(climateClothing.highlandJacketCut)},
 eg_prepare:{title:'travel.done.sunOutfit',effect:'travel.done.effect.sunLess',params:percent(vitalityConfig.sunOutfitCut)},
};
const meals=new Set(['snack_eat','sg_eat','eg_dates','eg_meal','rw_meal_eat','ru_meal_eat']);

/** `state` is the state just before the action's result is applied. */
export function actionFeedback(done:Pick<TravelRequest,'id'|'kind'|'travelAction'>,state:TravelState):ActionFeedback|undefined {
 if(state.mode==='hub')return undefined;
 const r=activeProgress(state);
 const recover=(amount:number):Pick<ActionFeedback,'effect'|'params'>=>{const gain=Math.round(Math.min(amount,100-r.vitals.stamina));return gain>=1?{effect:'travel.done.effect.recover',params:{amount:gain}}:{effect:'travel.done.effect.full'};};
 if(done.travelAction==='hotDrinkDrink')return r.hotDrink.placement==='hand'&&r.hotDrink.sips===0?{icon:'drink',title:'travel.done.drank',...recover(vitalityConfig.hotDrinkRecovery)}:undefined;
 if(done.travelAction==='egyptWater')return {icon:'drink',title:'travel.done.drank',...recover(vitalityConfig.egyptWaterGain)};
 if(done.travelAction==='homeRest')return r.restVisit&&!r.restVisit.rested?{icon:'rest',title:'travel.done.rested',effect:'travel.done.effect.full'}:undefined;
 if(done.travelAction)return undefined;
 // Gloves over a coat: one figure for both, because the two shares do not add up (70% then 30% of the rest is 79%).
 if(done.id==='ru_gloves'&&state.ru.russia?.winterKit.coat)return {icon:'wear',title:'travel.done.gloves',effect:'travel.done.effect.arcticBoth',params:percent(arcticKitCut)};
 if(done.id==='gloves'&&state.kr.coat)return {icon:'wear',title:'travel.done.gloves',effect:'travel.done.effect.coldBoth',params:percent(1-(1-vitalityConfig.coatColdCut)*(1-vitalityConfig.glovesColdCut))};
 if(done.kind==='clothe'&&wear[done.id])return {icon:'wear',...wear[done.id]};
 if(done.id==='eg_dates'&&state.eg.egypt?.food.datesEaten)return undefined;
 if(meals.has(done.id))return {icon:'food',title:'travel.done.ate',...recover(vitalityConfig.snackRecovery)};
 if(done.id==='sg_drink')return {icon:'drink',title:'travel.done.drank',...recover(vitalityConfig.snackRecovery)};
 return undefined;
}
