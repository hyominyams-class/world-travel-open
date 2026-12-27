import type {Place} from '../life/state';
import type {TravelRequest} from './sceneContract';
import type {ActionShot} from './actionCamera';
import type {SensoryLevel} from './comfort';
import type {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {gizaSphinxLook,gizaTouch,gizaRestSeat} from './egypt/gizaLayout';

const SEATED_EYE=1.35;
type Point=[number,number,number];
type Frame={position:Point;target:Point};
export const scenicActionSeconds:Readonly<Record<string,number>>={
 first_rain:12,view:16,gangnam_view:16,
 sg_shade:16,sg_arcade:14,sg_squall:18,sg_roots:16,
 eg_dust_clear:12,eg_water_source:14,eg_follow_water:14,eg_cairo_street:16,
};
export function canFinishView(request:Pick<TravelRequest,'id'|'kind'|'observation'>){
 return request.kind==='view'||Object.hasOwn(scenicActionSeconds,request.id)||
  (request.id==='eg_sun_shade'&&['eg_sphinx','eg_stone','eg_shade'].includes(request.observation??''))||
  (request.id==='eg_crop_layers'&&request.observation==='eg_palm_weave');
}
export const actionDuration=(id:string,seconds:number)=>scenicActionSeconds[id]??seconds;
/** A seated view sits down at the usual pace; the rest of the action is the view. */
export const sitMotionSeconds=(seconds:number)=>Math.min(seconds,2.2);
const clamp=(v:number)=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
// Accelerate/decelerate only at the ends; keep a calm, nearly constant sweep in the middle.
const panEase=(v:number):number=>{const t=clamp(v),r=.16;if(t<r){const x=t/r;return r*(x*x*x-.5*x*x*x*x)/(1-r);}if(t>1-r)return 1-panEase(1-t);return (t-r/2)/(1-r);};
export const scenicMotionProgress=(progress:number,sensory:SensoryLevel,reducedMotion:boolean)=>
 (sensory==='off'||reducedMotion)? .5:sensory==='reduced'?.35+clamp(progress)*.3:clamp(progress);

function angles(position:readonly number[],target:readonly number[]){
 const x=target[0]-position[0],y=target[1]-position[1],z=target[2]-position[2];
 return [Math.atan2(x,z),Math.atan2(y,Math.hypot(x,z))];
}
const nearestAngle=(angle:number,previous:number)=>previous+Math.atan2(Math.sin(angle-previous),Math.cos(angle-previous));
/** Shape-preserving Hermite: continuous velocity at each view, no stop at every landmark or overshoot. */
function curve(values:number[],knots:number[],u:number){
 let index=0;while(index<values.length-2&&u>knots[index+1])index++;
 const h=knots[index+1]-knots[index],t=(u-knots[index])/h;
 const slope=(i:number)=>{
  const delta=(j:number)=>(values[j+1]-values[j])/(knots[j+1]-knots[j]);
  if(i===0)return delta(0);if(i===values.length-1)return delta(i-1);
  const a=delta(i-1),b=delta(i),left=knots[i]-knots[i-1],right=knots[i+1]-knots[i],w1=2*right+left,w2=right+2*left;
  return a*b<=0?0:(w1+w2)/(w1/a+w2/b);
 };
 return (2*t*t*t-3*t*t+1)*values[index]+(t*t*t-2*t*t+t)*h*slope(index)+(-2*t*t*t+3*t*t)*values[index+1]+(t*t*t-t*t)*h*slope(index+1);
}
function lookTarget(position:Point,yaw:number,pitch:number):Point{
 const horizontal=40*Math.cos(pitch);return [position[0]+Math.sin(yaw)*horizontal,position[1]+Math.sin(pitch)*40,position[2]+Math.cos(yaw)*horizontal];
}
export function sampleScenicPath(id:string,frames:Frame[],progress:number,fov=.94):ActionShot{
 const yaw:number[]=[],pitch:number[]=[],knots=[0];
 for(const frame of frames){const [a,b]=angles(frame.position,frame.target);yaw.push(yaw.length?nearestAngle(a,yaw[yaw.length-1]):a);pitch.push(b);}
 for(let i=1;i<frames.length;i++)knots.push(knots[i-1]+Math.max(.15,Math.hypot(yaw[i]-yaw[i-1],pitch[i]-pitch[i-1])));
 const travel=panEase(progress),u=travel*knots[knots.length-1];
 const position=frames[0].position.map((v,i)=>v+(frames[frames.length-1].position[i]-v)*travel) as Point;
 return {id,position,target:lookTarget(position,curve(yaw,knots,u),curve(pitch,knots,u)),fov,showActor:false};
}

/** Camera stays in the accessible space; the view opens across the map rather than circling the actor. */
export function scenicActionShot(place:Place,request:TravelRequest|undefined,p:readonly number[],progress:number,bounds?:{minX:number;maxX:number;minZ:number;maxZ:number}):ActionShot|undefined{
 if(!request||request.observation==='eg_palm_weave'||(!['inspect','view'].includes(request.kind)&&!(request.kind==='sit'&&(request.observation==='eg_shade'||request.id==='sg_shade')))||request.travelAction||request.water)return undefined;
 const frame=(dx:number,dz:number,target:Point,height=1.65):Frame=>({position:[p[0]+dx,p[1]+height,p[2]+dz],target});
 let frames:Frame[]|undefined;
 const id=request.id;
 const newTargets:Record<string,Point[]>={
  rw_city_view:[[12,7.6,28],[14,3.1,30],[60,12,-70],[-253,26,-320]],
  rw_farm_view:[[55,1,20],[50,2,-50],[-30,8,-65],[0,65,-260]],
  rw_shelter_view:[[-12,10,-30],[-5,4,6],[12,4,-4],[0,50,-230]],
  rw_volcano_view:[[-90,75,-230],[0,100,-250],[110,65,-230],[50,12,-90]],
  ru_town_view:[[-45,10,-25],[30,12,-65],[65,4,10],[-5,2,5]],
  ru_shelter_view:[[-2,2,-8],[25,6,-15],[40,2,-30],[5,1,-13]],
  ru_station_view:[[40,18,-48],[48,3,-43.5],[145,1,-65],[-140,22,-180]],
  ru_tundra_view:[[22,.4,-25],[42,.3,-45],[150,1,-60],[-100,28,-170]],
 };
 if(newTargets[id])frames=newTargets[id].map((target,i)=>frame(-.15+i*.12,-i*.08,target));
 // Seated eye height on the waterfront bench.
 if(place==='sg_marina'&&id==='sg_shade')frames=[frame(-.25,0,[212,90,-350],1.25),frame(0,-.1,[20,5,-4],1.25),frame(.25,-.2,[-40,12,-100],1.25),frame(.5,-.3,[-80,6,0],1.25)];
 if(place==='sg_kampong'){
  if(id==='sg_arcade')frames=[frame(-.25,0,[7,2,36.4]),frame(0,-.1,[5.8,1,36]),frame(.25,-.2,[0,21,-90]),frame(.5,-.3,[12,6,24])];
  // Up at the rain clouds first, then the downpour on the street and down the road.
  if(id==='sg_squall')frames=[frame(-.2,0,[0,10,-24]),frame(0,-.1,[-5.6,2.7,-10]),frame(.2,-.2,[2,1,-30]),frame(.4,-.3,[0,5,-90])];
 }
 // Leaf canopy, then down the trunk to the buttress roots and back to the boardwalk.
 if(place==='sg_rainforest'&&id==='sg_roots')frames=[frame(-.2,0,[-10,14,-4]),frame(0,-.1,[-6,10,12]),frame(.2,-.2,[-6,1.15,12]),frame(.4,-.3,[-3,3,22])];
 if(place==='myeongdong'&&id==='first_rain')frames=[frame(-.2,0,[-10,6,-14]),frame(0,-.1,[0,3,-30]),frame(.2,-.2,[10,5,-14]),frame(.4,-.3,[12,2,4])];
 if(place==='gangnam'&&id==='gangnam_view')frames=[frame(-.2,0,[-38,8,-70]),frame(0,-.1,[-16,10,-40]),frame(.2,-.2,[-12,6,-8]),frame(.4,-.3,[-36,4,8])];
 // The dusk action keeps its single north-facing view so lighting remains the subject.
 if(place==='observatory'&&id==='view')frames=[frame(-.1,0,[-1800,-180,-2000],1.6),frame(0,0,[-650,-220,-2300],1.6),frame(.1,0,[0,-85,-210],1.6),frame(.2,0,[1200,-210,-2400],1.6)];
 if(place==='eg_giza'){
  if(request.observation==='eg_shade'){
   if(progress<.13)return undefined;
   const eye:Point=[gizaRestSeat.position[0],p[1]+SEATED_EYE,gizaRestSeat.position[2]-.12];
   return sampleScenicPath(id,[[-90,70,-308],[-150,35,-190],[-431,65,38]].map(target=>({position:eye,target:target as Point})),(progress-.13)/.87,.94);
  }
  // After the touch the view stays at the table and narrows toward the monument, like raising
  // binoculars; flying the camera across the plateau broke the first-person view.
  if(request.observation==='eg_sphinx'){
   if(progress<.3)return undefined;
   const eye:Point=[gizaTouch.sphinx.stand[0],p[1]+1.6,gizaTouch.sphinx.stand[1]];
   return sampleScenicPath(id,gizaSphinxLook.map(target=>({position:eye,target:[...target] as Point})),(progress-.3)/.7,.3);
  }
  // The north-facing door opens toward the plateau from this authored edge facility.
  if(id==='eg_dust_clear')frames=[frame(-.2,0,[100,2,124]),frame(0,0,[80,3,145]),frame(.2,0,[130,2,118]),frame(.4,0,[100,1,120])];
 }
 if(place==='eg_siwa'){
  if(id==='eg_water_source')frames=[frame(-.2,0,[-28,7,24]),frame(0,-.1,[-16,.5,47]),frame(.2,-.2,[-15,.4,37]),frame(.4,-.3,[8,7,20])];
  if(id==='eg_follow_water')frames=[frame(-.2,0,[-15,.4,20]),frame(0,-.1,[-15,.2,-24]),frame(.2,-.2,[14,.5,-30]),frame(.4,-.3,[30,6,-56])];
 }
 if(place==='eg_cairo'&&id==='eg_cairo_street')frames=[frame(-.2,0,[-12,5,p[2]-16]),frame(0,-.1,[0,3,p[2]-55]),frame(.2,-.2,[12,5,p[2]-14]),frame(.4,-.3,[10,2,p[2]+8])];
 if(!frames)return undefined;
 if(bounds&&p[0]>=bounds.minX&&p[0]<=bounds.maxX&&p[2]>=bounds.minZ&&p[2]<=bounds.maxZ){
  for(const frame of frames){frame.position[0]=Math.max(bounds.minX+.08,Math.min(bounds.maxX-.08,frame.position[0]));frame.position[2]=Math.max(bounds.minZ+.08,Math.min(bounds.maxZ-.08,frame.position[2]));}
 }
 return sampleScenicPath(id,frames,progress,place==='observatory'?.88:.94);
}

/** Entry/return share the last rendered pose. A paused frame never eases or advances. */
export class ScenicCamera {
 private rendered?:ActionShot;
 private returning?:{from:ActionShot;seconds:number};
 get active(){return !!this.rendered;}
 private reducedMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 constructor(private camera:UniversalCamera){}
 clear(){this.rendered=undefined;this.returning=undefined;}
 progress(progress:number,sensory:SensoryLevel='full'){return scenicMotionProgress(progress,sensory,this.reducedMotion);}
 update(shot:ActionShot|undefined,dt:number,paused:boolean,sensory:SensoryLevel='full',explorationFov=this.camera.fov){
  if(!shot&&!this.rendered)return false;
  const exploration:ActionShot={id:'exploration',position:this.camera.position.asArray() as Point,target:this.camera.getTarget().asArray() as Point,fov:explorationFov,showActor:true};
  if(shot)this.returning=undefined;
  if(!shot){
   this.returning??={from:this.rendered!,seconds:0};
   if(!paused)this.returning.seconds+=Math.max(0,Math.min(.15,dt));
   const progress=sensory==='off'||this.reducedMotion?1:clamp(this.returning.seconds/.65);
   const blend=progress*progress*(3-2*progress),from=this.returning.from;
   if(progress>=1){this.camera.fov=explorationFov;this.clear();return false;}
   const position=from.position.map((v,i)=>v+(exploration.position[i]-v)*blend) as Point;
   const [yaw,pitch]=angles(from.position,from.target),[nextYaw,nextPitch]=angles(exploration.position,exploration.target);
   const target=lookTarget(position,yaw+(nearestAngle(nextYaw,yaw)-yaw)*blend,pitch+(nextPitch-pitch)*blend);
   this.camera.position.copyFromFloats(...position);this.camera.setTarget(Vector3.FromArray(target));this.camera.fov=from.fov+(explorationFov-from.fov)*blend;
   return true;
  }
  const destination=shot,from=this.rendered??exploration;
  const factor=paused?0:sensory==='off'||this.reducedMotion?1:1-Math.exp(-Math.max(0,Math.min(.15,dt))*4.5);
  const position=from.position.map((v,i)=>v+(destination.position[i]-v)*factor) as Point;
  const [yaw,pitch]=angles(from.position,from.target),[nextYaw,nextPitch]=angles(destination.position,destination.target);
  const fov=from.fov+(destination.fov-from.fov)*factor;
  const target=lookTarget(position,yaw+(nearestAngle(nextYaw,yaw)-yaw)*factor,pitch+(nextPitch-pitch)*factor);
  this.rendered={...destination,position,target,fov};
  this.camera.position.copyFromFloats(...position);this.camera.setTarget(Vector3.FromArray(target));this.camera.fov=fov;
  return true;
 }
}
