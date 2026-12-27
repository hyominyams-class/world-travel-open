export type MountMode='onFoot'|'mounting'|'riding'|'dismounting';
export interface CamelPose{position:[number,number,number];yaw:number;}
export interface EgyptProgress{
 /** hat is a legacy save field; the removed sun hat is neither rendered nor required. */
 version:1;equipment:{outfit:boolean;hat:boolean;sunglasses:boolean};
 mount:{mode:MountMode;pose:CamelPose;safeFoot:[number,number,number]};
 dust:{started:boolean;seconds:number;observed:boolean;};
 irrigation:{opened:boolean;seconds:number;};
 food:{ordered:boolean;readySeconds:number;mealEaten:boolean;datesEaten:boolean;waterSips:number;};
 secondsByPlace:{eg_giza:number;eg_siwa:number;eg_cairo:number};
}
export function freshEgyptProgress():EgyptProgress{return {version:1,equipment:{outfit:false,hat:false,sunglasses:false},mount:{mode:'onFoot',pose:{position:[38,0,44],yaw:0},safeFoot:[35,0,46]},dust:{started:false,seconds:0,observed:false},irrigation:{opened:false,seconds:0},food:{ordered:false,readySeconds:0,mealEaten:false,datesEaten:false,waterSips:0},secondsByPlace:{eg_giza:0,eg_siwa:0,eg_cairo:0}};}
export function validCamelPose(v:unknown):v is CamelPose{if(!v||typeof v!=='object')return false;const p=v as CamelPose;return Array.isArray(p.position)&&p.position.length===3&&p.position.every(Number.isFinite)&&Math.abs(p.position[0])<260&&Math.abs(p.position[1])<15&&Math.abs(p.position[2])<200&&Number.isFinite(p.yaw);}
