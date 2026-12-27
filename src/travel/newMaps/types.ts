import type {AuthoredEvent} from './authoredEvent';
export type NewMapCountry='rw'|'ru';
export type RwandaVisit='rw_city_dry'|'rw_highland_morning'|'rw_highland_shower';
export type RussiaVisit='ru_winter_twilight'|'ru_summer_light';
export type Presentations=Record<string,'complete'|'skipped'>;
export interface RwandaProgress {
 version:1;visit:RwandaVisit;rain:AuthoredEvent;presentations:Presentations;lightJacket:boolean;
 meal:{ordered:boolean;paid:boolean;waterDrunk?:true;tray:'counter'|'hands'|'table'|'returned';bites:number;cleaned:boolean};
}
export interface RussiaProgress {
 version:1;visit:RussiaVisit;drift:AuthoredEvent;presentations:Presentations;
 meal:{ordered:boolean;served:boolean;bites:number;cleaned:boolean};
 warmCup:{placement:'table'|'hand'|'returned';sips:number};
 winterKit:{coat:boolean;gloves:boolean;storedForSummer:boolean};
}
export interface NewMapActionToken {stepId:string;nonce:number;runId:string;countryId:NewMapCountry}
