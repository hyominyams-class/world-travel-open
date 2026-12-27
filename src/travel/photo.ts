import {newMapPhotoSubjects} from './newMaps/content';
import {inObservatoryRegion} from './interactionRegion';
import type {PhotoMissionId} from './activities';
export interface PhotoRequest {mission:PhotoMissionId|null;align:number;}
export interface PhotoFrame {
 ready:boolean;reason:'ready'|'loading'|'position'|'blocked'|'turnLeft'|'turnRight'|'lookUp'|'lookDown';
 rect?:{x:number;y:number;width:number;height:number};
 direction?:{x:number;y:number};
}
export const emptyPhotoFrame:PhotoFrame={ready:false,reason:'loading'};
export const photoSubjects={
 ...newMapPhotoSubjects,
 eg_pyramids:{place:'eg_giza',at:[26,-14],radius:4,aim:[-90,66,-310],match:/^EG Pyramid Khufu/,subject:'egypt-giza-pyramids'},
 eg_oasis_farm:{place:'eg_siwa',at:[24,-45],radius:3,aim:[18,6,-74],match:/^EG Oasis Palm Photo/,subject:'egypt-siwa-farm'},
 sg_bay:{place:'sg_marina',at:[28,12],radius:2.5,aim:[20,5,-4],match:/SG Merlion/,subject:'singapore-merlion-bay'},
 sg_forest:{place:'sg_rainforest',at:[0,-13],radius:2.5,aim:[-4,6,-26],match:/^SG Forest Hero -55/,subject:'singapore-wet-rainforest'},
 rain_window:{place:'cafe',at:[-3.1,-1.7],radius:2.2,aim:[-3.29,1.10,-1.25],match:/^Travel peach iced tea$/,subject:'seoul-cafe-window-tea'},
 autumn_seoul:{place:'observatory',at:[.68,-10.4],radius:.85,aim:[-650,-220,-2300],match:/^seoul-north_/,subject:'seoul-autumn-panorama'},
} as const;
export function photoMissionInReach(mission:PhotoMissionId,position:readonly number[]):boolean {
 const def=photoSubjects[mission];
 return mission==='autumn_seoul'?inObservatoryRegion(position):position.length>=3&&position.every(Number.isFinite)&&Math.hypot(position[0]-def.at[0],position[2]-def.at[1])<=def.radius;
}
/** Generous framing, with geometric visibility supplied by the scene. */
export function photoFraming(input:{inZone:boolean;available:boolean;visible:boolean;center:{x:number;y:number};rect:{x:number;y:number;width:number;height:number};front:boolean}):PhotoFrame {
 const {inZone,available,visible,center,rect,front}=input;
 if(!available)return {ready:false,reason:'loading'};
 if(!inZone)return {ready:false,reason:'position'};
 const onScreen=front&&center.x>.08&&center.x<.92&&center.y>.12&&center.y<.68;
 if(!onScreen){const dx=(center.x-.5)*(front?1:-1),dy=(center.y-.5)*(front?1:-1);return {ready:false,reason:Math.abs(dx)>=Math.abs(dy)?dx<0?'turnLeft':'turnRight':dy<0?'lookUp':'lookDown',direction:{x:dx,y:dy}};}
 if(!visible)return {ready:false,reason:'blocked',rect};
 return {ready:true,reason:'ready',rect};
}
