import type {MessageKey} from '../i18n/catalog';
import type {TravelState} from './state';

export interface WornItem {id:'coat'|'gloves'|'jacket'|'sunOutfit';label:MessageKey}
/** What the traveller is wearing against the weather right now; shown beside the stamina meter
 * so the clothes stay known after the "put on" notice has gone. */
export function wornItems(state:TravelState):WornItem[] {
 if(state.mode==='hub')return [];
 const coat:WornItem={id:'coat',label:'travel.worn.coat'},gloves:WornItem={id:'gloves',label:'travel.worn.gloves'};
 if(state.activeCountry==='kr')return [...(state.kr.coat?[coat]:[]),...(state.kr.gloves?[gloves]:[])];
 if(state.activeCountry==='eg')return state.eg.egypt?.equipment.outfit?[{id:'sunOutfit',label:'travel.worn.sunOutfit'}]:[];
 if(state.activeCountry==='ru'){const kit=state.ru.russia?.winterKit;return kit&&!kit.storedForSummer?[...(kit.coat?[coat]:[]),...(kit.gloves?[gloves]:[])]:[];}
 if(state.activeCountry==='rw')return state.rw.rwanda?.lightJacket?[{id:'jacket',label:'travel.worn.jacket'}]:[];
 return [];
}
