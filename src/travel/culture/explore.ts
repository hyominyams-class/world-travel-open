import type {FoodId} from '../fieldGuide';
import {servingFor} from '../foodJourney/catalog';
import {earnedStamp,evidence,fieldPairs,knownAnswer,pairComplete,type EvidenceAnswer,type EvidenceLog} from './routes';
import {freshVitality} from '../comfort';
import {countryDefinitions,countryPlayable,type CountryId} from '../countries';
import type {Pose,Place} from '../../life/state';
import type {TravelState,CountryProgress} from '../state';
import {freshEgyptProgress} from '../egypt/types';
import {freshRussia,freshRwanda} from '../newMaps/progress';
import {inReach,isStop,stops,type StopId} from './stops';

export interface Exploration{target?:StopId;pose?:Pose;food?:FoodId;resume?:StopId}
export interface FieldNotes{visited:StopId[];answers?:EvidenceLog}
export type FieldAction=
 |{type:'explore';id:StopId;food?:FoodId}
 |{type:'fieldNote';id:StopId;position:number[];runId:string}
 |{type:'evidence';country:CountryId;answer:EvidenceAnswer}
 |{type:'endRoute'};
export const visitOptions=(country:CountryId):readonly Place[]=>country==='kr'?[...countryDefinitions.kr.places,'apartment']:countryDefinitions[country].places;
const poseOK=(v:Pose)=>[v.position,v.target].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite));
export function validExploration(s:TravelState){
 const trip=s.exploration;
 if(trip!==undefined){
  if(!trip||typeof trip!=='object'||Array.isArray(trip)||s.mode!=='free'||(trip.pose!==undefined&&!poseOK(trip.pose)))return false;
  if(trip.food!==undefined&&(!trip.target||servingFor(trip.food)?.stop!==trip.target))return false;
  // A resume point rides along with a food trip, or stays alone after the meal ends.
  if(trip.resume!==undefined&&(!trip.food&&trip.target!==undefined||!isStop(trip.resume)||stops[trip.resume].country!==s.activeCountry))return false;
  if(trip.target!==undefined&&(!isStop(trip.target)||stops[trip.target].country!==s.activeCountry||stops[trip.target].place!==s.freePlace))return false;
 }
 const notes=s.notes;
 if(notes===undefined)return true;
 if(!notes||!Array.isArray(notes.visited)||new Set(notes.visited).size!==notes.visited.length||!notes.visited.every(isStop))return false;
 const log=notes.answers;
 return log===undefined||!!log&&typeof log==='object'&&!Array.isArray(log)&&Object.entries(log).every(([key,entry])=>{
  const country=key as CountryId;
  return entry&&knownAnswer(country,entry.first)&&knownAnswer(country,entry.last)&&pairComplete(country,notes.visited)&&
   (entry.first!==evidence[country].correct||entry.last===entry.first);
 });
}
export function planFieldVisit(s:TravelState,id:StopId,food?:FoodId):TravelState{
 if(food!==undefined&&servingFor(food)?.stop!==id)return s;
 if(!isStop(id))return s;
 const stop=stops[id];
 if(!countryPlayable(stop.country)||!(s.mode==='hub'&&s.hubIndex===3||s.mode==='free'&&s.activeCountry===stop.country))return s;
 const pose=s.mode==='free'&&s.freePlace===stop.place?s.exploration?.pose:undefined;
 return {...s,saveRecovery:s.mode==='hub'?undefined:s.saveRecovery,mode:'free',activeCountry:stop.country,freePlace:stop.place,exploration:{target:id,pose,...(food?{food,resume:s.exploration?.resume??s.exploration?.target}:{})}};
}
export function recordFieldNote(s:TravelState,id:StopId,position:number[],runId:string,place:Place):TravelState{
 if(s.mode==='hub'||!isStop(id)||s[s.activeCountry].runId!==runId||stops[id].country!==s.activeCountry||
  !inReach(stops[id],place,position)||s.notes?.visited.includes(id))return s;
 const next={...s,notes:{...s.notes,visited:[...(s.notes?.visited??[]),id]}};
 // Recording the planned site finishes that visit, so directions stop pointing back to it.
 // A food trip ends at the table instead (see `recordServing`).
 const trip=s.exploration;
 return trip?.target===id&&!trip.food?{...next,exploration:{pose:trip.pose}}:next;
}
/** The site the visitor should head to next once no destination is set: an interrupted
 * visit after a meal, then the unrecorded half of the country's question pair. */
export function nextFieldStop(s:TravelState):StopId|undefined{
 if(s.mode!=='free'||s.exploration?.target)return undefined;
 const visited=s.notes?.visited??[],resume=s.exploration?.resume;
 if(resume&&!visited.includes(resume))return resume;
 const pair:readonly StopId[]=fieldPairs[s.activeCountry];
 return pair.some(id=>visited.includes(id))?pair.find(id=>!visited.includes(id)):undefined;
}
/** Older saves kept a destination after its record; drop it so the visit can end. */
export function settleExploration(s:TravelState):TravelState{
 const trip=s.exploration;
 if(!trip?.target||trip.food||!s.notes?.visited.includes(trip.target))return s;
 return {...s,exploration:{pose:trip.pose}};
}
export function linkEvidence(s:TravelState,country:CountryId,answer:EvidenceAnswer):TravelState{
 const notes=s.notes;
 if(!notes||!knownAnswer(country,answer)||!pairComplete(country,notes.visited)||earnedStamp(country,notes.answers))return s;
 const first=notes.answers?.[country]?.first??answer;
 return {...s,notes:{...notes,answers:{...notes.answers,[country]:{first,last:answer}}}};
}
export function explorePose(s:TravelState,place:Place,pose:Pose):TravelState{
 if(!s.exploration||place!==s.freePlace||!poseOK(pose))return s;
 return {...s,exploration:{...s.exploration,pose}};
}

/** Isolate the visitor's hands, seat, weather, and camera from an unfinished story.
 * This projection is never serialized. Artwork and story rewards still use their original run. */
export function explorationScene(s:TravelState):TravelState{
 if(s.mode!=='free'||!s.exploration)return s;
 const id=s.activeCountry,p=s[id],place=s.freePlace;
 const winter=place==='ru_tiksi_town'||place==='ru_tiksi_station'||place==='gangnam';
 // Both Gangnam exhibits are beyond the guided crossing. Independent visitors
 // arrive on that sidewalk without advancing the suspended traffic signal.
 const pose=s.exploration.pose??(place==='gangnam'?{position:[-44,1.59,-41],target:[-49,1.6,-30]}:undefined);
 const local:CountryProgress={...p,vitals:freshVitality(),poses:pose?{[place]:pose}:{},
  seated:false,restVisit:undefined,coat:winter,gloves:winter,water:'shelf',
  rainStarted:false,rainSeconds:0,wetness:0,cloudSeconds:0,
  coffee:{...p.coffee,placement:'shelf',paid:false},umbrella:{...p.umbrella,open:false,placement:'shelf',paid:false},
  snack:{...p.snack,placement:'shelf',paid:false},hotDrink:{...p.hotDrink,placement:'returned'},
  ...(id==='eg'?{egypt:freshEgyptProgress()}:id==='rw'?{rwanda:freshRwanda()}:id==='ru'?{russia:{...freshRussia(),winterKit:{coat:winter,gloves:winter,storedForSummer:!winter}}}:{})};
 return {...s,[id]:local};
}
