import type {MessageKey} from '../i18n/catalog';
import type {CountryId} from './countries';

export interface ArrivalMedia {
 hd:string;mobile:string;poster:string;durationSeconds:number;title:MessageKey;
}
export const arrivalMedia:Record<CountryId,ArrivalMedia>={
 rw:{hd:'/assets/travel/rwanda-arrival-magi-v2-720.mp4',mobile:'/assets/travel/rwanda-arrival-magi-v2-540.mp4',poster:'/assets/travel/rwanda-arrival-magi-v2-poster.jpg',durationSeconds:15,title:'travel.country.rw'},
 ru:{hd:'/assets/travel/russia-arrival-magi-v2-720.mp4',mobile:'/assets/travel/russia-arrival-magi-v2-540.mp4',poster:'/assets/travel/russia-arrival-magi-v2-poster.jpg',durationSeconds:15,title:'travel.country.ru'},
 eg:{hd:'/assets/travel/egypt-arrival-720.mp4',mobile:'/assets/travel/egypt-arrival-540.mp4',poster:'/assets/travel/egypt-arrival-poster.jpg',durationSeconds:15,title:'travel.cinematic.eg.title'},
 kr:{hd:'/assets/travel/korea-arrival-720.mp4',mobile:'/assets/travel/korea-arrival-540.mp4',poster:'/assets/travel/korea-arrival-poster.jpg',durationSeconds:15,title:'travel.cinematic.title'},
 sg:{hd:'/assets/travel/singapore-arrival-720.mp4',mobile:'/assets/travel/singapore-arrival-540.mp4',poster:'/assets/travel/singapore-arrival-poster.jpg',durationSeconds:15,title:'travel.cinematic.sg.title'},
};
