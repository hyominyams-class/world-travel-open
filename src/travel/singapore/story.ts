import type { TravelStep } from '../story';
import { actionDuration } from '../scenicCamera';
const s=(id:string,place:TravelStep['place'],x:number,z:number,kind:TravelStep['kind'],seconds=0,guide?:string):TravelStep=>({id:'sg_'+id,place,at:[x,z],kind,seconds:actionDuration('sg_'+id,seconds),chapter:'summer',guide:guide?'sg_'+guide:undefined});
/** Authored actions in compressed game spaces, not navigation instructions.
 * Heat is felt walking in the sun and eased on a shaded bench; the squall is escaped under the five-foot way.
 * Four camera views: the bay from the bench, Kampong Glam, the squall and the buttress roots. */
export const singaporeSteps:TravelStep[]=[
 s('sun_walk','sg_marina',2,14,'walk'),
 s('shade','sg_marina',18,24.3,'sit',2.2,'arrival'),
 s('shade_stand','sg_marina',18,24.3,'stand',1.8,'shade'),
 s('bay_photo','sg_marina',28,12,'walk',0,'merlion'),
 s('to_kampong','sg_marina',42,22,'travel'),
 s('arcade','sg_kampong',-8,40,'inspect',14,'kampong'),
 s('stall','sg_kampong',-8,20,'walk',0,'arcade'),
 s('order','sg_kampong',-9.9,12,'inspect',2,'food'),
 s('pay','sg_kampong',-9.9,12,'card',2.4),
 s('drink_pick','sg_kampong',-9.9,8,'pick',1.6),
 s('drink_table','sg_kampong',-8.78,1.88,'place',1.4),
 s('sit','sg_kampong',-9.50,1.88,'sit',2.2),
 s('drink','sg_kampong',-9.50,1.88,'drink',3.2),
 s('drink_down','sg_kampong',-9.50,1.88,'place',1.4),
 s('snack_pick','sg_kampong',-9.50,1.88,'pick',1.5),
 s('eat','sg_kampong',-9.50,1.88,'eat',3),
 s('tidy','sg_kampong',-9.50,1.88,'place',2.6),
 s('stand','sg_kampong',-9.50,1.88,'stand',2),
 s('clouds','sg_kampong',-1,-4,'walk',0,'meal'),
 s('shelter','sg_kampong',-8,-4,'walk',0,'clouds'),
 s('squall','sg_kampong',-8,-4,'inspect',5,'squall'),
 s('wet_walk','sg_kampong',-8,-26,'walk',0,'afterRain'),
 s('to_forest','sg_kampong',0,-36,'travel'),
 s('canopy','sg_rainforest',0,24,'walk',0,'forest'),
 s('roots','sg_rainforest',1,12,'inspect',3,'roots'),
 s('forest_photo','sg_rainforest',0,-13,'walk',0),
 s('return','sg_rainforest',0,-34,'travel',0,'complete'),
];
/** Version 7 step order, kept only to move older saves onto the current order. */
export const singaporeStepsV7=['sg_arrival','sg_sun_walk','sg_weather','sg_shade','sg_bay_photo','sg_to_kampong','sg_arcade','sg_stall','sg_order','sg_pay','sg_drink_pick','sg_drink_table','sg_sit','sg_drink','sg_drink_down','sg_snack_pick','sg_eat','sg_tidy','sg_stand','sg_clouds','sg_squall','sg_umbrella','sg_open','sg_wet_walk','sg_to_forest','sg_canopy','sg_roots','sg_leaves','sg_forest_photo','sg_return'] as const;
export const singaporePlaces=['sg_marina','sg_kampong','sg_rainforest'] as const;
export const singaporePoses={
 sg_marina:{position:[-20,1.53,20],target:[2,2,14]},
 sg_kampong:{position:[0,1.53,58],target:[0,2,15]},
 sg_rainforest:{position:[0,1.55,36],target:[0,2,12]},
};
export const sgFurniture={counter:[-10.65,1.02,12],terminal:[-10.65,1.112,12],serviceStandingX:-10.05,pickup:[-10.65,1.084,8],table:[-9.17,.879,1.33],snack:[-9.80,.896,1.30],seat:[-9.50,1.88],standing:[-8.78,1.88]} as const;
/** The waterfront bench under the tree at x=18 faces the bay; feet stay outside its collider. */
export const sgBench={seat:[18,24.95],standing:[18,24.3]} as const;
