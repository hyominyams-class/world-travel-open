import {polishColliders} from '../travel/worldPolishLayout';
import { groundHeight, type NavWorld } from './navigation';
import { validWalkPoint } from '../world/cityhallGeometry';
import { indoorColliders, sceneryColliders, sceneryLayout, plantedBedCenters, plantedBedRadius } from './sceneryLayout';
import type { Place,Pose } from './state';
import { libraryStairSurfaces } from './terrainSurfaces';

export function thirdPersonWorld(place: Place,meta:Partial<NavWorld>&{bounds?:number[]}):NavWorld {
  const outdoor=place.startsWith('eg_')||['cityhall','myeongdong','namsan','gangnam'].includes(place);
  const b=meta.bounds??[-4,4,-4,4];
  const world:NavWorld={
    natureTrees:meta.natureTrees,routeLift:meta.routeLift,preferredPaths:meta.preferredPaths,
    floorY:place==='cityhall'?.14:meta.floorY??(place==='apartment'?.025:place==='observatory'?0:.015),
    walkBounds:meta.walkBounds??{minX:b[0],maxX:b[1],minZ:outdoor?-b[3]:b[2],maxZ:outdoor?-b[2]:b[3]},
    colliders:[...(meta.colliders??[]),...(meta.colliders?.length?[]:indoorColliders[place]??[])],
    collisionPolygons:meta.collisionPolygons??[],navObstacles:meta.navObstacles,terrain:meta.terrain,heightField:meta.heightField,
    surfaceLevels:place==='cityhall'?libraryStairSurfaces:meta.surfaceLevels,
  };
  const replacements=[[-26.2,22.4],[46.34,24.32],[-29.32,73.76],[40.88,73.76]];
  if(place==='cityhall')world.colliders=world.colliders.filter(r=>!replacements.some(([x,z])=>Math.abs(r.x-x)<.02&&Math.abs(r.z-z)<.02));
  world.colliders.push(...sceneryColliders(sceneryLayout(place)));
  if(place==='cityhall')world.navObstacles=[...(world.navObstacles??[]),...plantedBedCenters.map(([x,z])=>({ring:Array.from({length:24},(_,i)=>[x+.6+Math.cos(i*Math.PI/12)*plantedBedRadius,z+Math.sin(i*Math.PI/12)*plantedBedRadius])}))];
  if(place==='namsan')world.colliders.push({x:6.5,z:134,width:.55,depth:.55},{x:23.8,z:154,width:.6,depth:.6},{x:7.1,z:131.5,width:.85,depth:.75},{x:19.8,z:140,width:.9,depth:.8});
  world.colliders.push(...polishColliders(place));
  return world;
}
export function validPlayerPoint(world:NavWorld,x:number,z:number):boolean {
  const rects=[...world.colliders,...(world.navObstacles??[]).filter(v=>'width'in v)];
  const rings=[...world.collisionPolygons.map(v=>v.ring),...(world.navObstacles??[]).flatMap(v=>'ring'in v?[v.ring]:[])];
  return validWalkPoint({x,z},world.walkBounds,rects,rings);
}
/** Legacy camera anchors become grounded player spawns. Invalid saves do not strand the player in furniture. */
export function resolvePlayerSpawn(world:NavWorld,requested:number[],fallback:number[]):number[] {
  for(const point of [requested,fallback]) {
    const x=Math.max(world.walkBounds.minX+.39,Math.min(world.walkBounds.maxX-.39,point[0]));
    const z=Math.max(world.walkBounds.minZ+.39,Math.min(world.walkBounds.maxZ-.39,point[2]));
    if(validPlayerPoint(world,x,z))return [x,groundHeight(world,z,x),z];
    for(let r=.2;r<=5;r+=.2)for(let n=0;n<24;n++) {
      const xx=x+Math.cos(n*Math.PI/12)*r,zz=z+Math.sin(n*Math.PI/12)*r;
      if(validPlayerPoint(world,xx,zz))return [xx,groundHeight(world,zz,xx),zz];
    }
  }
  throw new Error('No traversable player spawn');
}
/** Rehome old positions while retaining their relative look direction. */
export function resolveSavedPlayerPose(world:NavWorld,saved:Pose|undefined,fallback:Pose):Pose {
 const requested=saved??fallback,position=resolvePlayerSpawn(world,requested.position,fallback.position);
 const delta=[position[0]-requested.position[0],position[1]+1.45-requested.position[1],position[2]-requested.position[2]];
 return {position,target:saved?saved.target.map((v,i)=>v+delta[i]):[...fallback.target]};
}
