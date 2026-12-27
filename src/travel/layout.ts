import {sgFurniture} from './singapore/story';
import type {Place} from '../life/state';
import type {Rectangle} from '../world/cityhallGeometry';
/** Static service furniture belongs to both walking collision and camera occlusion. */
export function travelColliders(place:Place):Rectangle[]{switch(place){
 case 'library':return [{x:-4.15,z:-3.15,width:.65,depth:.38}];
 case 'cafe':return [{x:-2.95,z:3.2,width:.55,depth:.38},{x:2.85,z:3.15,width:.45,depth:.38}];
 case 'myeongdong':return [{x:2.6,z:-26,width:.6,depth:.38}];
 case 'namsan':return []; // Shared worldPolishLayout owns the new rest bench.
 case 'gangnam':return [{x:-48,z:-12.5,width:2.4,depth:.07},{x:-49.2,z:-13,width:.07,depth:1.1},{x:-48,z:-12.95,width:1.8,depth:.38},{x:-53,z:-20.5,width:2.35,depth:4.6},{x:-45.3,z:-16,width:.45,depth:.38}];
 default:return [];
}}

export function alignStallColliders(colliders:Rectangle[]){
   for(const collider of colliders){if(Math.abs(collider.x+8.8)<.02&&Math.abs(collider.z-1)<.02){collider.x=sgFurniture.seat[0];collider.z=sgFurniture.seat[1];}else if(Math.abs(collider.x+9.5)<.02&&Math.abs(collider.z-1)<.02&&Math.abs(collider.depth-1.15)<.02)collider.depth=.98;}
}
