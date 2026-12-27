import photoTargets from '../travel/newMaps/photoTargets.generated.json';
import type {Place} from './state';
import type {GraphicsQuality} from './graphicsQuality';
import {findRoute,type NavWorld} from './navigation';
import {resolvePlayerSpawn} from './thirdPersonWorld';
import {egyptResidentCaps,egyptResidentModels,type EgyptResidentSpec} from '../travel/egypt/sceneryProfile';
export type CrowdWardrobe='egypt-visitor'|'seoul-rain'|'rwanda'|'russia-winter'|'russia-summer'|'egypt'|'tropical'|'seoul-summer'|'seoul-autumn'|'seoul-winter';
export type BackgroundResidentSpec=EgyptResidentSpec;
export function crowdWardrobe(place:Place,season:'summer'|'autumn'|'winter'):CrowdWardrobe{
 if(place.startsWith('rw_'))return 'rwanda';
 if(place.startsWith('ru_'))return place==='ru_tiksi_tundra'?'russia-summer':'russia-winter';
 if(place.startsWith('eg_'))return 'egypt';
 if(place.startsWith('sg_'))return 'tropical';
 return `seoul-${season}`;
}
const indoorVisitors:Partial<Record<Place,{slot:number;at:[number,number];yaw:number}>>={
 cafe:{slot:2,at:[-2.4,1.7],yaw:-1.15},
 library:{slot:4,at:[-2.1,-2.85],yaw:Math.PI},
 convenience:{slot:3,at:[2.72,-1.7],yaw:Math.PI/2},
 observatory:{slot:5,at:[-2.62,-10.21],yaw:Math.PI},
};
// Preserve the last camera slot on sightseeing routes and only load the outfits in use.
export function visitorSlots(place:Place,specs:readonly BackgroundResidentSpec[]){
 const room=indoorVisitors[place];
 if(room)return [room.slot];
 const people=specs.filter(isVisitor);
 const camera=people.some(p=>p.behavior==='photo');
 const slots=[0,1,2,3,4].slice(0,Math.min(5,people.filter(p=>p.behavior!=='photo').length));
 if(camera||place==='gangnam')slots.push(5);
 return slots;
}
// Local workers retain the regional wardrobe. Visitors share the four animated sets.
export function visitorWardrobe(place:Place,season:'summer'|'autumn'|'winter',rain:boolean){
 if(indoorVisitors[place])return 'seoul-autumn';
 const local=crowdWardrobe(place,season);
 if(local==='russia-winter')return 'seoul-winter';
 if(rain)return 'seoul-rain';
 if(local==='egypt')return 'egypt-visitor';
 if(local==='tropical')return 'seoul-summer';
 if(local==='rwanda'||local==='russia-summer')return 'seoul-autumn';
 return local;
}
export function isVisitor(spec:BackgroundResidentSpec){
 return spec.behavior==='photo'||spec.behavior==='walk'||spec.behavior==='look';
}
export function crowdModelUrl(wardrobe:CrowdWardrobe,index:number):string{
 const model=egyptResidentModels[index%egyptResidentModels.length];
 if(wardrobe==='rwanda'||wardrobe.startsWith('russia-'))return `/assets/characters/new-map-residents-v1/${wardrobe}/${model}.glb`;
 return wardrobe==='egypt'?`/assets/egypt/visitors/${model}.glb`:`/assets/characters/climate-crowd-v1/${wardrobe}/${model}.glb`;
}
export const backgroundCaps:Partial<Record<Place,{total:number}&Record<GraphicsQuality,number>>>={
 ...Object.fromEntries(Object.keys(indoorVisitors).map(id=>[id,{total:1,standard:1,high:1}])),
 ...Object.fromEntries(['rw_kigali','rw_musanze','rw_kinigi','ru_tiksi_town','ru_tiksi_station','ru_tiksi_tundra'].map(id=>[id,{total:10,standard:10,high:10}])),
 ...egyptResidentCaps,eg_giza:{total:64,standard:10,high:16},cityhall:{total:6,standard:6,high:6},myeongdong:{total:10,standard:6,high:8},namsan:{total:8,standard:5,high:6},gangnam:{total:60,standard:7,high:10},
 sg_marina:{total:12,standard:6,high:8},sg_kampong:{total:14,standard:6,high:8},sg_rainforest:{total:4,standard:3,high:4},
};
export function residentRange(quality:GraphicsQuality,visible:boolean){
 return (quality==='high'?55:42)+(visible?5:0);
}
export function selectBackgroundResidents(specs:readonly{id:string;distance:number;visible:boolean}[],place:Place,quality:GraphicsQuality):string[]{
 const cap=backgroundCaps[place]?.[quality]??0;
 return specs.filter(p=>p.distance<residentRange(quality,p.visible)).sort((a,b)=>(a.distance-(a.visible?2:0))-(b.distance-(b.visible?2:0))||a.id.localeCompare(b.id)).slice(0,cap).map(p=>p.id);
}
/** Authored background groups use the same navigation constraints as the player.
 * Their poses/wardrobes never change main character or country progress data. */
export function backgroundLayout(place:Place,world:NavWorld):BackgroundResidentSpec[]{
 const room=indoorVisitors[place];
 if(room){
  const [x,z]=room.at;
  const at=resolvePlayerSpawn(world,[x,0,z],[x,0,z]);
  return [{id:place+'-guest',model:0,behavior:room.slot===5?'photo':'look',role:'resident',at:[at[0],at[2]],yaw:room.yaw}];
 }
 const layouts:Partial<Record<Place,readonly [number,number,'walk'|'look'|'photo'|'work'][]>>={
  rw_kigali:[[-7,72,'walk'],[6,46,'look'],[-21,29,'walk'],[11,10,'photo'],[-25,-16,'walk'],[35,-26,'look']],
  rw_musanze:[[8,88,'walk'],[-6,59,'look'],[22,28,'walk'],[-22,-18,'work'],[-4,-44,'walk'],[8,-64,'look']],
  rw_kinigi:[[-7,78,'walk'],[20,44,'look'],[-22,16,'work'],[7,-24,'photo'],[-16,-52,'walk'],[10,-76,'look']],
  ru_tiksi_town:[[-7,76,'walk'],[20,46,'walk'],[-23,32,'look'],[26,10,'look'],[-20,-15,'work'],[14,-45,'walk']],
  ru_tiksi_station:[[-7,56,'walk'],[18,28,'look'],[16,-4,'look'],[-8,-36,'walk']],
  ru_tiksi_tundra:[[7,55,'walk'],[-19,16,'look'],[16,-15,'photo'],[-7,-42,'walk']],
  cityhall:[[-18,30,'walk'],[-18,70,'walk'],[27,78,'walk'],[30,32,'walk'],[-12,80,'look'],[32,80,'photo']],
  myeongdong:[[-5,29,'walk'],[5,26,'look'],[-4,19,'look'],[4,15,'walk'],[-4,5,'look'],[4,-1,'walk'],[-4,-9,'look'],[4,-15,'photo'],[-4,-24,'walk'],[4,-30,'look']],
  namsan:[[2,125,'walk'],[-2,139,'look'],[4,154,'walk'],[-4,168,'photo'],[6,186,'look'],[-4,200,'walk'],[6,222,'look'],[-6,242,'look']],
  sg_marina:[[-31,24,'walk'],[-25,26,'photo'],[-17,25,'look'],[-12,22,'walk'],[3,20,'walk'],[8,24,'look'],[17,23,'look'],[21,26,'walk'],[26,16,'photo'],[34,26,'walk'],[-3,22,'look'],[39,26,'look']],
  sg_kampong:[[-4,49,'walk'],[4,47,'look'],[-4,35,'look'],[3,29,'photo'],[-7,22,'look'],[4,20,'walk'],[-6,13,'work'],[4,12,'walk'],[5,2,'look'],[-5,-17,'walk'],[4,-22,'look'],[-5,-36,'walk'],[4,-42,'look'],[4,-52,'look']],
  sg_rainforest:[[-.85,49,'walk'],[1.1,32,'look'],[1,-19,'photo'],[-.8,-29,'walk']],
 };
 const rows=layouts[place]??[],fallback=[(world.walkBounds.minX+world.walkBounds.maxX)/2,0,world.walkBounds.maxZ-2];
 return rows.map(([x,z,requested],i)=>{
  // Keep hill and tundra walks on the mapped pedestrian corridor, away from fence lines.
  const road=(place.startsWith('rw_')||place.startsWith('ru_'))?world.preferredPaths?.[0]:undefined;
  function waypoint(height:number){
   // Offset from the timber deck centre, not the world axis beyond the railings.
   if(place==='sg_rainforest')return [1.5*Math.sin(height*.085)+x,0,height];
   if(!road?.points.length||requested!=='walk')return [x,0,height];
   const center=road.points.reduce((a,b)=>Math.abs(a[1]-height)<Math.abs(b[1]-height)?a:b);
   return [center[0]+(i%2?1:-1)*Math.min(.9,road.width*.24),0,center[1]];
  }
  const p=resolvePlayerSpawn(world,waypoint(z),fallback);let behavior=requested,route:[number,number][]|undefined;
  if(requested==='walk'){
   const lateral=place==='sg_marina';
   const sign=i%2?-1:1;
   const stride=10+(i%4)*2;
   for(const delta of [sign*stride,-sign*stride,sign*6,2,-2,1,-1]){
    const q=resolvePlayerSpawn(world,lateral?[x+delta,0,z]:waypoint(z+delta),p);
    if(Math.hypot(q[0]-p[0],q[2]-p[2])>.4&&findRoute(world,p,q).length>1){route=[[p[0],p[2]],[q[0],q[2]]];break;}
   }
   // A narrow forest boardwalk can have disconnected decorative ground beside
   // it. A visitor observes there instead of connecting a path through a tree.
   if(!route)behavior='look';
  }
  // Authored sight lines from the local landmark coordinates and map views.
  const aim=place==='rw_kigali'?photoTargets.rw_hills:
   place==='rw_kinigi'?photoTargets.rw_volcanoes:
   place==='ru_tiksi_tundra'?photoTargets.ru_summer_tundra:undefined;
  const target=place==='sg_marina'?(x<0?[0,0]:[20,-4]):
   place==='sg_kampong'?[0,-35]:
   place==='sg_rainforest'?[-4,-55]:aim&&[aim[0],aim[2]];
  const yaw=target&&behavior==='photo'?Math.atan2(target[0]-p[0],target[1]-p[2]):Math.PI;
  return{id:`${place}-${i}`,model:i%(place.startsWith('ru_')?4:6),role:behavior==='work'?'worker':'resident',at:[p[0],p[2]],yaw,behavior,...(route?{route}:{})};
 });
}
