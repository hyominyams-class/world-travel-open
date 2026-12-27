import type {CountryId} from '../countries';
import type {StopId} from './stops';
export const fieldPairs={
 kr:['kr_fort','kr_south'],
 sg:['sg_roof','sg_water'],
 eg:['eg_spring','eg_city'],
 rw:['rw_fields','rw_wild'],
 ru:['ru_shelter','ru_earth'],
} as const satisfies Record<CountryId,readonly [StopId,StopId]>;
export function pairComplete(country:CountryId,visited:readonly StopId[]){
 return fieldPairs[country].every(id=>visited.includes(id));
}

export const evidence={
 kr:{choices:['barrier','ridge','port'],correct:'ridge'},
 sg:{choices:['shelter','forest','air'],correct:'shelter'},
 eg:{choices:['river','rain','aquifer'],correct:'aquifer'},
 rw:{choices:['city','land','snow'],correct:'land'},
 ru:{choices:['gap','heat','ice'],correct:'gap'},
} as const;
export type EvidenceAnswer=typeof evidence[CountryId]['choices'][number];
export type EvidenceLog=Partial<Record<CountryId,{first:EvidenceAnswer;last:EvidenceAnswer}>>;
export function knownAnswer(country:CountryId,answer:unknown):answer is EvidenceAnswer{
 return Object.hasOwn(evidence,country)&&evidence[country].choices.some(key=>key===answer);
}
export function earnedStamp(country:CountryId,log?:EvidenceLog){
 return log?.[country]?.last===evidence[country].correct;
}
