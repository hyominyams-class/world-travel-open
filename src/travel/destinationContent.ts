import {countryOrder} from './countries';
const definitions=[
 {id:'kr',image:'/assets/travel/seoul-destination-v1.jpg',name:'travel.country.kr',summary:'travel.destination.kr.summary'},
 {id:'sg',image:'/assets/travel/loading-cities-v2/singapore-rain.jpg',name:'travel.country.sg',summary:'travel.destination.sg.summary'},
 {id:'rw',image:'/assets/travel/rwanda-arrival-magi-v2-poster.jpg',name:'travel.country.rw',summary:'travel.destination.rw.summary'},
 {id:'ru',image:'/assets/travel/russia-arrival-magi-v2-poster.jpg',name:'travel.country.ru',summary:'travel.destination.ru.summary'},
 {id:'eg',image:'/assets/travel/egypt-book.webp',name:'travel.destination.eg.name',summary:'travel.destination.eg.summary'},
] as const;
export const destinationCards=countryOrder.map(id=>definitions.find(card=>card.id===id)!);
