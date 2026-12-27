import type {Place} from '../../life/state';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import {groundHeight,type NavWorld} from '../../life/navigation';
import {validPlayerPoint} from '../../life/thirdPersonWorld';
import {rwandaSteps} from '../rwanda/story';
import {russiaSteps} from '../russia/story';
import {newMapRooms} from './rooms';
import layouts from './spatialLayout.json';
export type PlantKind='grass'|'shrub'|'potato'|'bean'|'moss'|'rock'|'snow'|'tree';
export interface Planting {id:string;kind:PlantKind;x:number;y:number;z:number;scale:number;yaw:number;essential:boolean;}
export const plantingBudget={standard:{density:.85,distance:100,detail:35},high:{density:1,distance:145,detail:55}} satisfies Record<GraphicsQuality,{density:number;distance:number;detail:number}>;
export function segmentDistance(x:number,z:number,a:readonly number[],b:readonly number[]){const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);}
export function sampleRoad(points:number[][]):number[][] {
 const result:number[][]=[];
 for(let i=0;i<points.length-1;i++){const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)],n=Math.max(2,Math.floor(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/1.2));for(let j=0;j<n;j++){const t=j/n;result.push([0,1].map(k=>.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t)));}}
 return [...result,points[points.length-1]];
}
export function plantingCorridors(place:Place,_world:NavWorld):number[][][]{const layout=layouts[place as keyof typeof layouts];return layout?layout.roads.flatMap(r=>{const p=sampleRoad(r.points);return p.slice(1).map((b,i)=>[p[i],b]);}):[];}
/** Habitat/parcel planting, shared with the authored road model rather than uniform scattering. */
export function newMapPlanting(place:Place,world:NavWorld):Planting[]{
 const layout=layouts[place as keyof typeof layouts];if(!layout)return [];
 const rw=place.startsWith('rw_'),winter=!rw&&place!=='ru_tiksi_tundra';
 let seed=Array.from(place).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,721);const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const roads=layout.roads.map(r=>({...r,width:r.width+2*(r.sidewalkWidth+.18*(r.sidewalkWidth>0?1:0)),points:sampleRoad(r.points)}));
 const steps=[...rwandaSteps,...russiaSteps].filter(s=>s.place===place),result:Planting[]=[];
 const buckets=new Map<string,{a:number[];b:number[];half:number}[]>();
 for(const r of roads)for(let i=1;i<r.points.length;i++){
  const a=r.points[i-1],b=r.points[i],half=r.width/2,margin=half+24;
  for(let z=Math.floor((Math.min(a[1],b[1])-margin)/12);z<=Math.floor((Math.max(a[1],b[1])+margin)/12);z++)for(let x=Math.floor((Math.min(a[0],b[0])-margin)/12);x<=Math.floor((Math.max(a[0],b[0])+margin)/12);x++){const key=`${x},${z}`,rows=buckets.get(key)??[];rows.push({a,b,half});buckets.set(key,rows);}
 }
 const distance=(x:number,z:number)=>{let nearest=Infinity;for(const r of buckets.get(`${Math.floor(x/12)},${Math.floor(z/12)}`)??[])nearest=Math.min(nearest,segmentDistance(x,z,r.a,r.b)-r.half);return nearest;};
 const clear=(x:number,z:number,margin=.7)=>{
  if(!validPlayerPoint(world,x,z)||distance(x,z)<margin)return false;
  if(layout.wetPatches.some(([cx,cz,rx,rz])=>((x-cx)/rx)**2+((z-cz)/rz)**2<.64))return false;
  if(layout.clearings.some(([cx,cz,w,d])=>Math.abs(x-cx)<w/2+margin&&Math.abs(z-cz)<d/2+margin))return false;
  if(world.colliders.some(r=>Math.abs(x-r.x)<r.width/2+margin&&Math.abs(z-r.z)<r.depth/2+margin))return false;
  if((newMapRooms[place]??[]).some(r=>{const xs=r.polygon.map(p=>p[0]),zs=r.polygon.map(p=>p[1]);return x>Math.min(...xs)-margin&&x<Math.max(...xs)+margin&&z>Math.min(...zs)-margin&&z<Math.max(...zs)+margin;}))return false;
  return !steps.some(s=>Math.hypot(x-s.at[0],z-s.at[1])<3.2);
 };
 const add=(kind:PlantKind,x:number,z:number,scale:number,essential=false)=>result.push({id:`${place}-${kind}-${result.length}`,kind,x,y:groundHeight(world,z,x),z,scale,yaw:rand()*Math.PI*2,essential});
 for(const [x,z,size] of world.natureTrees??layout.trees)if(world.natureTrees||clear(x,z,1))add('tree',x,z,size,true);
 // A connected low canopy survives quality reduction; separate herbs fill its gaps.
 for(let z=-106;z<108;z+=1.35)for(let x=-105;x<106;x+=1.35){
  const xx=x+(rand()-.5)*1.1,zz=z+(rand()-.5)*1.1;if(!clear(xx,zz))continue;
  const roadDistance=distance(xx,zz),patch=Math.sin(xx*.11)+Math.cos(zz*.13)+Math.sin((xx+zz)*.055);
  const bed=layout.beds.some(([cx,cz,w,d])=>Math.abs(xx-cx)<w/2&&Math.abs(zz-cz)<d/2);
  if(winter){if(rand()<.04&&roadDistance<22){const kind=rand()<.6?'snow':'rock',scale=.6+rand();if(kind!=='snow'||roadDistance>2.5)add(kind,xx,zz,scale);}continue;}
  const field=layout.fields.find(([cx,cz,w,d])=>Math.abs(xx-cx)<w/2-1&&Math.abs(zz-cz)<d/2-1);
  if(field){if(Math.abs((xx-field[0])%1.35)<1.05)add(field[0]<0?'bean':'potato',xx,zz,.7+rand()*.3,roadDistance<12);continue;}
  if(rw){
   if(!bed&&roadDistance>22&&patch<.8)continue;
   if(!bed&&rand()>(roadDistance<8?.9:patch>.4?.8:.25))continue;
   add(bed&&rand()<.45?'shrub':'grass',xx,zz,bed?.8+rand()*.7:.7+rand()*.55,roadDistance<7&&rand()<.35);
  }else{
   if(patch<-.8&&rand()<.93)continue;
   const kind:PlantKind=patch>1.2?'moss':rand()<.08?'rock':rand()<.16?'shrub':'grass';
   add(kind,xx,zz,(kind==='shrub'?.55:1)*(.9+rand()*.5),roadDistance<8&&rand()<.3);
  }
 }
 return result;
}
