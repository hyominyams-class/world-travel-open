import type {TravelStep} from '../story';
import {actionDuration} from '../scenicCamera';
export {gizaTouch,gizaSphinxLook,gizaRestSeat} from './gizaLayout';

const s=(id:string,place:TravelStep['place'],at:[number,number],kind:TravelStep['kind'],seconds=0,guide?:string):TravelStep=>({id:'eg_'+id,place,at,kind,seconds:actionDuration('eg_'+id,seconds),chapter:'summer',guide:guide?'eg_'+guide:undefined});
/** Authored walking/riding corridors. Geography references are recorded separately. */
export const egyptSteps:TravelStep[]=[
 // A real walk along the visitor track to the viewpoint beside the touch tables.
 s('giza_arrive','eg_giza',[-18,91],'walk',0,'arrival'),
 s('sun_shade','eg_giza',[-20,88],'walk'),
 s('climate_lesson','eg_giza',[22,71],'inspect',0,'climate'),
 s('prepare','eg_giza',[30,60],'clothe',7,'ready'),
 s('mount','eg_giza',[38,44],'mount',5.2),
 // The ride heads north toward Khufu and turns back to the east shelter in one short loop.
 s('ride_view_a','eg_giza',[12,14],'walk',0,'pyramids'),
 s('ride_view_b','eg_giza',[26,-14],'walk'),
 s('dust_approach','eg_giza',[112,118],'walk',0,'dust_warn'),
 s('shelter','eg_giza',[112,118],'dismount',6),
 s('dust_clear','eg_giza',[100,107],'inspect',5,'dust'),
 // Spawn moved 32 m closer to the farm; the arrival talk waits partway along the path.
 s('siwa_arrive','eg_siwa',[-5,82],'walk',0,'siwa'),
 s('water_source','eg_siwa',[-12,46],'inspect',8,'spring'),
 s('irrigate','eg_siwa',[-15,23],'irrigate',5),
 s('follow_water','eg_siwa',[-13,-8],'inspect',12),
 s('oasis_lesson','eg_siwa',[-13,-8],'inspect',0,'water'),
 s('crop_layers','eg_siwa',[24,-36],'walk',0,'layers'),
 s('oasis_photo','eg_siwa',[24,-45],'walk'),
 s('dates','eg_siwa',[29.3,-45.3],'eat',12,'dates'),
 s('cairo_arrive','eg_cairo',[0,52],'walk',0,'cairo'),
 s('cairo_street','eg_cairo',[-5,33],'inspect',5),
 s('meal_order','eg_cairo',[-9,12],'inspect',14),
 s('meal','eg_cairo',[-7,-6],'eat',20),
 s('daily_lesson','eg_cairo',[-7,-6],'inspect',0,'meal'),
 // Leave from the street just past the restaurant rather than its far end.
 s('return','eg_cairo',[0,-30],'travel',0,'complete'),
];
export const egyptPlaces=['eg_giza','eg_siwa','eg_cairo'] as const;
export const egyptPoses={
 eg_giza:{position:[0,1.45,115],target:[-85,50,-220]},
 eg_siwa:{position:[0,1.45,108],target:[-4,2,60]},
 eg_cairo:{position:[0,1.45,72],target:[0,2,10]},
};
export const egyptFurniture={camel:[38,0,44],shelterDoor:[100,114],shelter:[100,107],dismount:[105,115],prepare:[31,.9,60],source:[-12,.8,46],irrigate:[-15,.9,23],dates:[29.3,.85,-46.22],mealCounter:[-10,1.0,12],mealTable:[-8,.79,-6],mealSeat:[-7,-6]} as const;
