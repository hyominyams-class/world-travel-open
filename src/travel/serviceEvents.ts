export type ServiceRole='barista'|'clerk'|'vendor';
export type ServiceMessage='travel.service.greet'|'travel.service.paid'|'travel.service.pickup';
export interface ServiceEvent {id:string;nonce:number;phase:'start'|'complete'|'cancel';}
const actions:Record<ServiceRole,readonly string[]>={barista:['order','coffee_pay','coffee_pick'],clerk:['umbrella_counter','umbrella_pay','umbrella_collect'],vendor:['snack_order','snack_pay','snack_pick','hotDrinkPick']};
export function serviceReaction(role:ServiceRole,event:ServiceEvent):{clip:'idle'|'greet'|'scan'|'serve';message?:ServiceMessage}|undefined{
 if(!Number.isFinite(event.nonce)||!actions[role].includes(event.id))return;
 if(event.phase==='cancel')return {clip:'idle'};
 if(event.phase==='complete')return event.id.includes('pay')?{clip:'serve',message:'travel.service.paid'}:{clip:'idle'};
 if(event.id.includes('pay'))return {clip:'scan'};
 if(role==='clerk')return {clip:event.id==='umbrella_collect'?'serve':'greet'};
 if(event.id==='snack_pick'||event.id==='coffee_pick'||event.id==='hotDrinkPick')return {clip:'serve',message:'travel.service.pickup'};
 return {clip:'greet',message:'travel.service.greet'};
}
