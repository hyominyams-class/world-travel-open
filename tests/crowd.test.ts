import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { crowdRoutes,routeLengths,sampleCrowdRoute,crowdTier } from '../src/life/crowdRoutes';
import { thirdPersonWorld,validPlayerPoint } from '../src/life/thirdPersonWorld';

describe('pedestrian route and distance policy',()=>{
  it('keeps all sampled plaza paths outside collision geometry',()=>{
    const meta=JSON.parse(readFileSync(new URL('../public/assets/life/cityhall.json',import.meta.url),'utf8'));
    const world=thirdPersonWorld('cityhall',meta),routes=crowdRoutes(world);
    expect(routes).toHaveLength(3);
    for(const route of routes){const lengths=routeLengths(route);expect(lengths.at(-1)).toBeGreaterThan(160);
      for(let d=0;d<lengths.at(-1)!*2;d+=.2){const p=sampleCrowdRoute(route,lengths,d);expect(validPlayerPoint(world,p.x,p.z)).toBe(true);}
    }
  });
  it('closes every circuit without a teleport or a reversal at its seam',()=>{
    const meta=JSON.parse(readFileSync(new URL('../public/assets/life/cityhall.json',import.meta.url),'utf8'));
    for(const route of crowdRoutes(thirdPersonWorld('cityhall',meta))){
      expect(route[0]).toEqual(route.at(-1));
      for(let i=1;i<route.length-1;i++){
        const a=route[i-1],b=route[i],c=route[i+1];
        const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-b[0],ez=c[2]-b[2];
        const scale=Math.hypot(dx,dz)*Math.hypot(ex,ez);
        if(scale>1e-8)expect((dx*ex+dz*ez)/scale).toBeGreaterThan(-.5);
      }
      const lengths=routeLengths(route),total=lengths.at(-1)!;
      const before=sampleCrowdRoute(route,lengths,total-.1),after=sampleCrowdRoute(route,lengths,total+.1);
      expect(Math.hypot(after.x-before.x,after.z-before.z)).toBeLessThanOrEqual(.201);
      expect(Math.cos(after.yaw-before.yaw)).toBeGreaterThan(-.5);
    }
  });
  it('uses hysteresis so walkers do not flash on and off at the cutoff',()=>{
    expect(crowdTier(46,true)).toBe('far');expect(crowdTier(46,false)).toBe('hidden');
    expect(crowdTier(49,true)).toBe('hidden');expect(crowdTier(42,false)).toBe('far');expect(crowdTier(10,true)).toBe('near');
  });
});
