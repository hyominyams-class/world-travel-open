import {namsanRest} from './worldPolishLayout';
import {egyptPoses} from './egypt/story';
import { singaporePoses } from './singapore/story';
import {bookStanding} from './bookPlacement';
import {cafeStanding} from './cafeContact';
import { UMBRELLA_OPEN_SECONDS } from '../life/umbrellaMotion';
import type { Place } from '../life/state';
import type { MessageKey } from '../i18n/catalog';
import {actionDuration} from './scenicCamera';

export type ActionKind = 'walk'|'inspect'|'pick'|'place'|'card'|'sit'|'lie'|'stand'|'drink'|'open'|'clothe'|'eat'|'travel'|'view'|'mount'|'dismount'|'irrigate';
export interface TravelStep { id:string; place:Place; at:[number,number]; kind:ActionKind; seconds:number; chapter:'hub'|'summer'|'autumn'|'winter'; guide?:string; observation?:string; presentationPolicy?:'actionThenGuide'; }
const step=(id:string,place:Place,x:number,z:number,kind:ActionKind,seconds:number,chapter:TravelStep['chapter'],guide?:string):TravelStep=>({id,place,at:[x,z],kind,seconds:actionDuration(id,seconds),chapter,guide});
export const hubSteps:TravelStep[]=[
 step('book','library',0,-2.8,'pick',1.4,'hub','welcome'),
 step('book_table','library',bookStanding[0],bookStanding[1],'place',1.3,'hub'),
 step('cinematic','library',bookStanding[0],bookStanding[1],'view',15,'hub'),
 step('depart','library',bookStanding[0],bookStanding[1],'travel',0,'hub'),
];
export const koreaSteps:TravelStep[]=[
 step('heat_walk','cityhall',30,72,'walk',0,'summer'),
 step('street','cityhall',36.2,82.4,'travel',0,'summer','heat'),
 step('cafe_door','myeongdong',2.7,12,'travel',0,'summer'),
 step('order','cafe',1.05,2.0,'inspect',0,'summer','cafe'),
 step('coffee_pay','cafe',1.05,2.0,'card',2.4,'summer'),
 step('coffee_pick','cafe',1.05,-1.7,'pick',1.6,'summer'),
 step('coffee_table','cafe',cafeStanding[0],cafeStanding[1],'place',1.4,'summer'),
 step('coffee_sit','cafe',-2.4,-1.7,'sit',2,'summer'),
 step('coffee_drink','cafe',-2.4,-1.7,'drink',3.2,'summer'),
 step('coffee_down','cafe',-2.4,-1.7,'place',1.2,'summer','iced'),
 step('coffee_stand','cafe',-2.4,-1.7,'stand',1.8,'summer'),
 step('coffee_collect','cafe',cafeStanding[0],cafeStanding[1],'pick',1.4,'summer'),
 step('coffee_return','cafe',2.05,3.15,'place',1.4,'summer'),
 step('cafe_exit','cafe',0,4.1,'travel',0,'summer'),
 step('first_rain','myeongdong',2.7,12,'inspect',2,'summer'),
 step('shop_door','myeongdong',2.7,-6.3,'travel',0,'summer'),
 step('umbrella_pick','convenience',-1.95,2.72,'pick',1.5,'summer','convenience'),
 step('umbrella_counter','convenience',1.48,3.18,'place',1.3,'summer'),
 step('umbrella_pay','convenience',1.48,3.18,'card',2.4,'summer'),
 step('umbrella_collect','convenience',1.48,3.18,'pick',1.4,'summer'),
 step('shop_exit','convenience',0,4.1,'travel',0,'summer'),
 step('umbrella_open','myeongdong',2.7,-7,'open',UMBRELLA_OPEN_SECONDS,'summer','summerRain'),
 step('rain_lane','myeongdong',0,-17,'walk',0,'summer'),
 step('rain_rest','myeongdong',1.8,-26,'walk',0,'summer'),
 step('autumn_depart','myeongdong',1.8,-26,'travel',0,'summer'),
 step('autumn_walk','namsan',16,140,'walk',0,'autumn','autumn'),
 step('autumn_sit','namsan',namsanRest.standing[0],namsanRest.standing[1],'sit',2,'autumn'),
 step('autumn_stand','namsan',namsanRest.standing[0],namsanRest.standing[1],'stand',1.8,'autumn','autumnLeaves'),
 step('tower_door','namsan',0,210,'travel',0,'autumn'),
 step('view','observatory',.68,-10.6,'inspect',2,'autumn','namsan'),
 step('dusk','observatory',.68,-9.6,'view',15,'autumn'),
 step('winter_depart','observatory',.68,-9.6,'travel',0,'autumn','cityLights'),
 step('coat','gangnam',-7.93,-77.11,'clothe',2.4,'winter','winter'),
 step('gloves','gangnam',-7.93,-77.11,'clothe',1.6,'winter','winterClothes'),
 step('crossing_wait','gangnam',1,-57,'inspect',1,'winter'),
 step('crossing','gangnam',-44,-41,'walk',0,'winter'),
 step('gangnam_view','gangnam',-49,-30,'inspect',2,'winter'),
 step('snack_order','gangnam',-51,-20,'inspect',0,'winter'),
 step('snack_pay','gangnam',-51,-20,'card',2.4,'winter'),
 step('snack_pick','gangnam',-51,-20,'pick',1.5,'winter'),
 step('snack_eat','gangnam',-48,-16,'eat',3,'winter'),
 // The filling question comes after the first bite.
 step('snack_clean','gangnam',-46,-16,'place',1.4,'winter','bungeoppangShape'),
 step('return_library','gangnam',-51,-20,'travel',0,'winter','complete'),
];
export const countries={kr:{id:'kr',name:'travel.country.kr' as MessageKey,steps:koreaSteps,cover:'/assets/travel/korea-book.webp'}} as const;
export const stepKey=(id:string)=>`travel.step.${id}` as MessageKey;
export const guideKey=(id:string)=>`travel.guide.${id}` as MessageKey;
export const visitPlaces:Place[]=['cityhall','myeongdong','cafe','convenience','namsan','observatory','gangnam'];
export const entryPoses:Partial<Record<Place,{position:number[];target:number[]}>>={
 rw_kigali:{position:[0,1.45,80],target:[0,2,50]},
 rw_musanze:{position:[0,1.45,104],target:[0,2,75]},
 rw_kinigi:{position:[0,1.45,98],target:[0,3,65]},
 ru_tiksi_town:{position:[0,1.45,88],target:[0,2,55]},
 ru_tiksi_station:{position:[0,1.45,72],target:[0,2,40]},
 ru_tiksi_tundra:{position:[0,1.45,72],target:[0,2,40]},
 ...singaporePoses,
 ...egyptPoses,
 apartment:{position:[.1,1.475,.9],target:[2.2,1,-1.3]},
 library:{position:[-.7,1.465,2.4],target:[0,1,-3.9]},
 cityhall:{position:[-2.02,1.67,23],target:[30,1,72]},
 myeongdong:{position:[0,1.465,38],target:[2.7,1.4,12]},
 cafe:{position:[0,1.455,4.1],target:[2,1.1,1.35]},
 convenience:{position:[0,1.462,4.1],target:[-2.7,1.1,2.72]},
 namsan:{position:[16,39.43,118],target:[16,41,140]},
 observatory:{position:[-.6,1.45,-8.7],target:[.68,1,-12]},
 gangnam:{position:[-7.93,1.59,-77.11],target:[1,1.5,-57]},
};
