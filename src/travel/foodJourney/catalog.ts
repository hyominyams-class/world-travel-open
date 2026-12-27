import type {Place} from '../../life/state';
import type {FoodId} from '../fieldGuide';
import {stops, inReach, distanceTo, type StopId} from '../culture/stops';
import type {TravelState} from '../state';

export type ServingStyle='bag'|'piece'|'spoon'|'sip'|'share';
export interface Serving {food:FoodId; stop:StopId; style:ServingStyle}
export const menu: Serving[]=[
 {food:'kr_hotteok',stop:'kr_truck',style:'bag'},
 {food:'sg_laksa',stop:'sg_taste',style:'spoon'},
 {food:'rw_water',stop:'rw_dish',style:'sip'},
 {food:'bungeoppang',stop:'kr_truck',style:'bag'},
 {food:'broth',stop:'kr_truck',style:'sip'},
 {food:'kr_gimbap',stop:'kr_shop',style:'piece'},
 {food:'kr_omija',stop:'kr_tea',style:'sip'},
 {food:'tea',stop:'kr_tea',style:'sip'},
 {food:'bandung',stop:'sg_market',style:'sip'},
 {food:'curry',stop:'sg_market',style:'bag'},
 {food:'sg_kaya',stop:'sg_taste',style:'piece'},
 {food:'sg_chicken',stop:'sg_taste',style:'spoon'},
 {food:'eg_water',stop:'eg_desert',style:'sip'},
 {food:'eg_dates',stop:'eg_palms',style:'piece'},
 {food:'eg_ful',stop:'eg_breakfast',style:'share'},
 {food:'eg_baladi',stop:'eg_breakfast',style:'piece'},
 {food:'eg_taameya',stop:'eg_breakfast',style:'piece'},
 {food:'eg_koshary',stop:'eg_lunch',style:'spoon'},
 {food:'rw_isombe',stop:'rw_dish',style:'spoon'},
 {food:'rw_ugali',stop:'rw_dish',style:'spoon'},
 {food:'rw_potato_beans',stop:'rw_dish',style:'spoon'},
 {food:'rw_tea',stop:'rw_harvest',style:'sip'},
 {food:'rw_coffee',stop:'rw_harvest',style:'sip'},
 {food:'ru_fish_soup',stop:'ru_kitchen',style:'spoon'},
 {food:'ru_warm_water',stop:'ru_kitchen',style:'sip'},
 {food:'ru_cream',stop:'ru_sweets',style:'spoon'},
 {food:'ru_oladi',stop:'ru_sweets',style:'piece'},
 {food:'ru_salamaat',stop:'ru_sweets',style:'spoon'},
 {food:'ru_berries',stop:'ru_sweets',style:'piece'},
];
export const servingFor=(id:FoodId)=>menu.find(item=>item.food===id);
// Inward-facing counter planes. The seated dining areas can be approached from either side.
const counterFront:Partial<Record<StopId,(x:number,z:number)=>boolean>>={
 kr_truck:x=>x>=-51.4,
 kr_shop:x=>x<=1.94,
 kr_tea:x=>x>=-3.19,
 sg_market:x=>x>=-10.48,
 eg_breakfast:x=>x>=-9.84,
 rw_harvest:(_,z)=>z>=-16.5,
 ru_kitchen:(_,z)=>z>=-10.5,
};
export function canServe(stop:StopId,place:Place,position:readonly number[]){
 return inReach(stops[stop],place,position)&&distanceTo(stops[stop],position)<=2.2
  &&counterFront[stop]?.(position[0],position[2])!==false;
}
const venues=[...new Set(menu.map(m=>m.stop))];
export function nearMenu(place:Place,position:readonly number[]){
 let best:StopId|undefined;
 for(const stop of venues){
  if(stops[stop].place!==place||!canServe(stop,place,position))continue;
  if(!best||distanceTo(stops[stop],position)<distanceTo(stops[best],position))best=stop;
 }
 return best;
}

export type FoodJournal={found:FoodId[];tasted:FoodId[]};
export type FoodAction={type:'findMenu'|'taste';food:FoodId;runId:string;position:number[]};
export function validFoodJournal(journal:FoodJournal|undefined){
 if(journal===undefined)return true;
 const valid=(ids:FoodId[])=>Array.isArray(ids)&&ids.length<=menu.length&&new Set(ids).size===ids.length&&ids.every(id=>servingFor(id));
 return !!journal&&valid(journal.found)&&valid(journal.tasted)&&journal.tasted.every(id=>journal.found.includes(id));
}
export function tableWaterAvailable(s:TravelState,place:Place){
 const meal=s.rw.rwanda?.meal;
 return s.mode==='country'&&s.activeCountry==='rw'&&place==='rw_musanze'&&s.rw.seated&&
  !!meal?.paid&&meal.tray==='table'&&!meal.cleaned&&!meal.waterDrunk;
}
export function recordServing(s:TravelState,a:FoodAction,place:Place):TravelState{
 const item=servingFor(a.food);
 const guided=a.food==='rw_water'&&tableWaterAvailable(s,place);
 if(!item||(!guided&&s.mode!=='free')||s.activeCountry!==stops[item.stop].country||s[s.activeCountry].runId!==a.runId||
    !canServe(item.stop,place,a.position))return s;
 const prior=s.foodJournal??{found:[],tasted:[]};
 if(a.type==='findMenu'){
  const added=menu.filter(m=>(!guided||m.food===a.food)&&m.stop===item.stop&&!prior.found.includes(m.food)).map(m=>m.food);
  return added.length?{...s,foodJournal:{...prior,found:[...prior.found,...added]}}:s;
 }
 // Only the combination actually scooped with bread grants both records.
 const consumed:FoodId[]=a.food==='eg_ful'?['eg_ful','eg_baladi']:[a.food];
 if(!consumed.every(food=>prior.found.includes(food)))return s;
 const added=consumed.filter(food=>!prior.tasted.includes(food));
 const next=added.length?{...s,foodJournal:{...prior,tasted:[...prior.tasted,...added]}}:s;
 if(!guided){
  // Tasting the dish the visitor came for ends that trip. An unrecorded site the
  // meal interrupted stays offered as the next place to go.
  const trip=next.exploration;
  if(!trip?.food||!consumed.includes(trip.food))return next;
  const resume=trip.resume&&!next.notes?.visited.includes(trip.resume)?trip.resume:undefined;
  return {...next,exploration:{pose:trip.pose,...(resume?{resume}:{})}};
 }
 const rw=s.rw.rwanda!;
 return {...next,rw:{...s.rw,rwanda:{...rw,meal:{...rw.meal,waterDrunk:true}}}};
}

/** Only real changes in a guided meal count. Several routes mark skipped steps completed. */
export function recordGuidedMeal(before:TravelState,after:TravelState):TravelState{
 if(before===after||before.mode!=='country')return after;
 const country=before.activeCountry,a=before[country],b=after[country];
 if(a===b||a.runId!==b.runId)return after;
 const eaten:FoodId[]=[];
 if(country==='kr'||country==='sg'){
  if(b.coffee.remaining<a.coffee.remaining)eaten.push(country==='kr'?'tea':'bandung');
  if(b.snack.bites>a.snack.bites)eaten.push(country==='kr'?'bungeoppang':'curry');
  if(country==='kr'&&b.hotDrink.sips>a.hotDrink.sips)eaten.push('broth');
 }
 if(country==='eg'&&a.egypt&&b.egypt){
  const x=a.egypt.food,y=b.egypt.food;
  if(y.datesEaten&&!x.datesEaten)eaten.push('eg_dates');
  if(y.mealEaten&&!x.mealEaten)eaten.push('eg_ful','eg_baladi');
  if(y.waterSips>x.waterSips)eaten.push('eg_water');
 }
 if(country==='rw'&&a.rwanda&&b.rwanda&&b.rwanda.meal.bites>a.rwanda.meal.bites)eaten.push('rw_potato_beans');
 if(country==='ru'&&a.russia&&b.russia){
  if(b.russia.meal.bites>a.russia.meal.bites)eaten.push('ru_fish_soup');
  if(b.russia.warmCup.sips>a.russia.warmCup.sips)eaten.push('ru_warm_water');
 }
 if(!eaten.length||eaten.every(id=>after.foodJournal?.tasted.includes(id)))return after;
 const add=(ids:FoodId[]=[])=>[...new Set([...ids,...eaten])];
 return {...after,foodJournal:{found:add(after.foodJournal?.found),tasted:add(after.foodJournal?.tasted)}};
}
