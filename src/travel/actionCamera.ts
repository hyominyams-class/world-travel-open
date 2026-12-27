import type {Place} from '../life/state';
import type {TravelRequest} from './sceneContract';
import {motionId} from './singapore/motion';
import {scenicActionShot} from './scenicCamera';

export interface ActionShot {id:string;position:[number,number,number];target:[number,number,number];fov:number;showActor:boolean;}
export const DUSK_END_MINUTE=1140;
export const duskActionMinute=(progress:number)=>960+180*Math.max(0,Math.min(1,progress));
/** Kept for callers of the Singapore sampler; all cities share the continuous panorama sampler. */
export function singaporeScenicShot(id:string,position:readonly number[],progress:number):ActionShot|undefined {
 const place=id==='sg_shade'?'sg_marina':['sg_canopy','sg_roots','sg_leaves'].includes(id)?'sg_rainforest':'sg_kampong';
 return scenicActionShot(place,{nonce:0,id,kind:'inspect',seconds:1},position,progress);
}
export function actionShot(place:Place,request:TravelRequest|undefined,position:readonly number[],yaw:number,seated:boolean,progress:number,bounds:{minX:number;maxX:number;minZ:number;maxZ:number}):ActionShot|undefined {
 if(!request||request.kind==='travel'||request.kind==='walk')return undefined;
 const id=motionId(request.id),p=position;
 const scenicShot=scenicActionShot(place,request,p,progress,bounds);if(scenicShot)return scenicShot;
 if(place==='observatory')return {id:'observatory-view',position:[1.35+.10*Math.max(0,Math.min(1,progress)),1.60,-10.65],target:[-650,-220,-2300],fov:.82-.025*Math.max(0,Math.min(1,progress)),showActor:false};
 if(request.travelAction==='homeRest')return {id:'bed',position:[.45,2.2,-.05],target:[2.45,.86,-1.1],fov:.85,showActor:true};
 // Keep a continuous table shot for sit -> sip -> put down -> stand.
 if(place==='sg_kampong'&&(seated||['sit','stand'].includes(request.kind)))return {id:'sg-meal',position:[-8.6,1.48,-1],target:[-8.98,1.03,1],fov:.85,showActor:true};
 if(place==='cafe'&&(seated||['coffee_table','coffee_sit','coffee_stand','coffee_collect'].includes(id)))return {id:'cafe-meal',position:[p[0]-.22,p[1]+1.65,p[2]-1.6],target:[p[0]-.12,p[1]+1.12,p[2]],fov:.82,showActor:true};
 // Stay on the customer side of shelving and the truck service window.
 if(place==='library')return {id,position:[Math.min(bounds.maxX-.3,p[0]+1.25),p[1]+1.6,Math.min(bounds.maxZ-.3,p[2]+1.7)],target:[p[0],p[1]+1.1,p[2]-.2],fov:.86,showActor:true};
 if(place==='gangnam'&&p[0]<-40)return {id:request.travelAction??id,position:[p[0]+1.1,p[1]+1.6,p[2]-1.8],target:[p[0]-.12,p[1]+1.15,p[2]],fov:.86,showActor:true};
 const front=['drink','eat'].includes(request.kind)?-1.85:-2.2,side=1.25;
 const x=p[0]+side*Math.cos(yaw)+front*Math.sin(yaw),z=p[2]-side*Math.sin(yaw)+front*Math.cos(yaw);
 return {id:request.travelAction??id,position:[Math.max(bounds.minX+.28,Math.min(bounds.maxX-.28,x)),p[1]+(seated?1.5:1.65),Math.max(bounds.minZ+.28,Math.min(bounds.maxZ-.28,z))],target:[p[0],p[1]+(seated?1.02:1.15),p[2]],fov:.86,showActor:true};
}
