import { findRoute, type NavWorld } from './navigation';
import { resolvePlayerSpawn } from './thirdPersonWorld';

/** Long perimeter circuits: keep walking through destinations instead of reversing. */
export function crowdRoutes(world: NavWorld): number[][][] {
  const circuits = [
    [[-18,30],[-18,70],[-14,78],[27,78],[30,32]],
    [[-21,32],[-21,73],[-14,82],[32,82],[34,30]],
    [[-24,30],[-24,76],[-12,85],[35,85],[37,29]],
  ];
  return circuits.map(anchors => {
    const points=anchors.map(([x,z])=>resolvePlayerSpawn(world,[x,0,z],[0,0,30]));
    const route:number[][]=[];
    for(let i=0;i<points.length;i++){
      const segment=findRoute(world,points[i],points[(i+1)%points.length]);
      // Do not silently connect across an obstacle when one leg is unavailable.
      if(segment.length<2)return [];
      route.push(...(i?segment.slice(1):segment));
    }
    return route;
  }).filter(route=>route.length>2);
}

export function routeLengths(route:number[][]):number[] {
  const lengths=[0];
  for(let i=1;i<route.length;i++)lengths.push(lengths[i-1]+Math.hypot(route[i][0]-route[i-1][0],route[i][2]-route[i-1][2]));
  return lengths;
}
/** Closed circuits wrap at the same physical point, without endpoint reversal. */
export function sampleCrowdRoute(route:number[][],lengths:number[],distance:number) {
  const total=lengths[lengths.length-1];
  const along=((distance%total)+total)%total;
  let low=1,high=lengths.length-1;
  while(low<high){const mid=(low+high)>>1;if(lengths[mid]<along)low=mid+1;else high=mid;}
  const a=route[low-1],b=route[low],t=(along-lengths[low-1])/Math.max(.00001,lengths[low]-lengths[low-1]);
  return {x:a[0]+(b[0]-a[0])*t,z:a[2]+(b[2]-a[2])*t,yaw:Math.atan2(b[0]-a[0],b[2]-a[2])};
}
export function crowdTier(distance:number,visible:boolean):'near'|'far'|'hidden' {
  if(distance>(visible?48:43))return 'hidden';
  return distance<=20?'near':'far';
}
