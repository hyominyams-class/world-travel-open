import type {CountryId} from './countries';
import type {CountryProgress} from './state';
import type {MessageKey} from '../i18n/catalog';

export const trials={
 kr:{start:'heat_walk',end:'heat_walk',choices:['direct','cityHall']},
 sg:{start:'sg_clouds',end:'sg_shelter',choices:['street','covered']},
 eg:{start:'eg_irrigate',end:'eg_follow_water',choices:['all','channel']},
 rw:{start:'rw_to_musanze',end:'rw_musanze_arrive',choices:['cooler','warmer']},
 ru:{start:'ru_to_summer',end:'ru_summer_arrive',choices:['darker','lighter']},
} as const;
export type TrialChoice=typeof trials[CountryId]['choices'][number];
export type FieldTrial={choice:TrialChoice;seconds:number;shade:number;via?:boolean;rain?:boolean};
export const trialKey=(key:string)=>('travel.trial.'+key) as MessageKey;
export function validTrial(country:CountryId,trial:FieldTrial){
 return !!trial&&trials[country].choices.some(c=>c===trial.choice)&&Number.isFinite(trial.seconds)&&trial.seconds>=0&&
  Number.isFinite(trial.shade)&&trial.shade>=0&&trial.shade<=trial.seconds&&
  (trial.via===undefined||typeof trial.via==='boolean')&&(trial.rain===undefined||typeof trial.rain==='boolean');
}
export const trialFinished=(country:CountryId,p:CountryProgress)=>!!p.trial&&p.completed.includes(trials[country].end);
export const cityHallStop=[-18,52] as const;
export const viaCityHall=(p:CountryProgress)=>p.trial?.choice==='cityHall'&&!p.trial.via&&!p.completed.includes('heat_walk');
export function sampleWalk(trial:FieldTrial,position:number[],seconds:number,shade:boolean){
 if(!Number.isFinite(seconds)||seconds<=0||!position.every(Number.isFinite))return trial;
 const dt=Math.min(1,seconds);
 return {...trial,seconds:trial.seconds+dt,shade:trial.shade+(shade?dt:0),
  via:!!trial.via||Math.hypot(position[0]-cityHallStop[0],position[2]-cityHallStop[1])<=2};
}

export function trialSummary(country:CountryId,trial:FieldTrial):MessageKey{
 if(country==='sg')return trial.rain?'travel.trial.sg.wetShort':trial.choice==='covered'?'travel.trial.sg.coveredShort':'travel.trial.sg.streetShort';
 return `travel.trial.${country}.short`;
}
export function trialResult(country:CountryId,trial:FieldTrial):MessageKey{
 if(country==='sg')return trial.rain?'travel.trial.wet':trial.choice==='covered'?'travel.trial.coveredDry':'travel.trial.streetDry';
 return `travel.trial.${country}.result`;
}
