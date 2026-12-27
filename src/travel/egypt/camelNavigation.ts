import {closestRoutePoint} from '../../life/routeProgress';
import {findRoute,type NavWorld} from '../../life/navigation';
import {validPlayerPoint} from '../../life/thirdPersonWorld';
export const CAMEL_WALK_SPEED=3.2;
/** The authored one-second walk cycle travelled 1.8 m; retain its cadence ratio. */
export const CAMEL_GAIT_SPEED=1.8;
export const CAMEL_BRISK_SPEED=CAMEL_WALK_SPEED*1.1;
export const CAMEL_ROUTE_PADDING=1.65;
/** Routing uses a conservative turning envelope; collision still uses the actual hull. */
export function camelRouteWorld(world:NavWorld):NavWorld{return {...world,colliders:[...world.colliders.map(c=>({...c,width:c.width+2*CAMEL_ROUTE_PADDING,depth:c.depth+2*CAMEL_ROUTE_PADDING})),{x:-20,z:-62,width:16+2*CAMEL_ROUTE_PADDING,depth:12+2*CAMEL_ROUTE_PADDING}]};}
/** Existing saves near a wall first guide the driver out of the wider routing margin. */
export function camelFindRoute(wide:NavWorld,from:number[],to:number[]):number[][]{
 const direct=findRoute(wide,from,to);if(direct.length)return direct;
 for(let radius=.5;radius<=4;radius+=.5)for(let i=0;i<24;i++){
  const p=[from[0]+Math.cos(i*Math.PI/12)*radius,from[1],from[2]+Math.sin(i*Math.PI/12)*radius];
  if(!validPlayerPoint(wide,p[0],p[2]))continue;const route=findRoute(wide,p,to);if(route.length>1)return [[...from],...route];
 }return [];
}
/** Follow the same route as the ribbon. A movement input always hands control back. */
export function shelterDirection(route:number[][],at:number[],manual:{x:number;z:number},target:number[]){
 if(manual.x||manual.z||route.length<2)return;
 const last=route[route.length-1];
 if(Math.hypot(last[0]-target[0],last[2]-target[2])>.05||Math.hypot(at[0]-target[0],at[2]-target[2])<=1.8)return;
 let i=closestRoutePoint(route,at);
 while(i<route.length-1&&Math.hypot(route[i][0]-at[0],route[i][2]-at[2])<1.8)i++;
 return {x:route[i][0]-at[0],z:route[i][2]-at[2]};
}
export function camelDrive(direction:{x:number;z:number},yaw:number,brisk=false,guided=false){
 const moving=Math.hypot(direction.x,direction.z)>.001,desired=moving?-Math.atan2(direction.x,-direction.z):yaw;
 const angle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
 const backwards=!guided&&moving&&Math.abs(angle(yaw,desired))>Math.PI*.68,error=angle(yaw,desired+(backwards?Math.PI:0));
 return {backwards,error,targetSpeed:guided&&Math.abs(error)>.65?0:moving?(backwards?-.8:brisk?CAMEL_BRISK_SPEED:CAMEL_WALK_SPEED)*Math.max(.18,1-Math.abs(error)/Math.PI):0};
}
