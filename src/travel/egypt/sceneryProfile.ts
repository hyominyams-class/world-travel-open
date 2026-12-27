import type {GraphicsQuality} from '../../life/graphicsQuality';
import type {Place} from '../../life/state';
export type EgyptBackgroundBehavior='walk'|'look'|'photo'|'sit'|'work'|'serve';
export interface EgyptResidentSpec {
 id:string;model:number;role:'tourist'|'resident'|'worker';at:[number,number];yaw:number;
 behavior:EgyptBackgroundBehavior;route?:[number,number][];seatHeight?:number;
}
export interface EgyptSceneryProfile {
 horizon:string;zenith:string;ground:string;sun:string;exposure:number;fogDensity:number;
 environment:string;sunDirection:readonly[number,number,number];
}
export const egyptSceneryProfiles:Partial<Record<Place,EgyptSceneryProfile>>={
 eg_giza:{horizon:'#b6cddd',zenith:'#72a6ce',ground:'#c5ad87',sun:'#fff6e2',exposure:1.04,fogDensity:.00042,environment:'/assets/egypt/environment/giza.env',sunDirection:[.48,-.87,-.12]},
 eg_siwa:{horizon:'#c5d2d5',zenith:'#7dacce',ground:'#aa986d',sun:'#fff0d2',exposure:1.03,fogDensity:.00068,environment:'/assets/egypt/environment/siwa.env',sunDirection:[.72,-.66,-.22]},
 eg_cairo:{horizon:'#ccd5d7',zenith:'#89b8d0',ground:'#b1a791',sun:'#fff2d7',exposure:1.06,fogDensity:.00062,environment:'/assets/egypt/environment/cairo.env',sunDirection:[-.58,-.55,-.60]},
};
export const egyptResidentCaps:Partial<Record<Place,{total:number}&Record<GraphicsQuality,number>>>={
 eg_giza:{total:64,standard:24,high:36},eg_siwa:{total:10,standard:6,high:8},eg_cairo:{total:24,standard:10,high:16},
};
export const egyptResidentModels=['visitor-man-blue','visitor-woman-sage','visitor-woman-scarf','resident-man-linen','resident-woman-indigo','resident-man-olive'] as const;
/** Stable sorting prevents flicker when equally distant members share a group. */
export function selectEgyptResidents(specs:readonly {id:string;distance:number;visible:boolean}[],place:Place,quality:GraphicsQuality):string[]{
 const cap=egyptResidentCaps[place]?.[quality]??0;
 return [...specs].filter(p=>p.distance<(p.visible?82:75)).sort((a,b)=>(a.distance-(a.visible?2:0))-(b.distance-(b.visible?2:0))||a.id.localeCompare(b.id)).slice(0,cap).map(p=>p.id);
}
