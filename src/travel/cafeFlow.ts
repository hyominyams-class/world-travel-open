import type {MessageKey} from '../i18n/catalog';
import {stepKey} from './story';

export const cafeMealSteps=['coffee_table','coffee_sit','coffee_drink','coffee_down','coffee_stand','coffee_collect'] as const;
/** Keep the saved physical actions, while presenting a few complete experiences. */
export function cafeObjectiveKey(id:string,raining=false):MessageKey {
 if(['order','coffee_pay'].includes(id))return 'travel.cafe.order';
 if((cafeMealSteps as readonly string[]).includes(id))return raining?'travel.cafe.rainBreak':'travel.cafe.break';
 if(id==='coffee_return')return 'travel.cafe.return';
 if(['cafe_exit','first_rain','shop_door'].includes(id))return 'travel.cafe.shop';
 return stepKey(id);
}
export function cafeActionKey(id:string):MessageKey {
 if(['coffee_down','coffee_stand','coffee_collect'].includes(id))return 'travel.cafe.finishBreak';
 return (cafeMealSteps as readonly string[]).includes(id)?'travel.cafe.drink':cafeObjectiveKey(id);
}
