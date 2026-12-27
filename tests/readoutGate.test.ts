import {expect,it} from 'vitest';
import {readoutChanged,READOUT_STEPS,createWaypointFeed,libraryPageChanged} from '../src/travel/readoutGate';
import type {LifeReadout} from '../src/life/LifeScene';

const base=():LifeReadout=>({position:[1,0,2],yaw:.4,distance:12,near:false,route:[[0,0],[1,1]],fps:30,ready:true,settled:true,stage:'commute',crossingClear:true,
 meterAnchor:[100,200,.5],destinationAnchor:{id:'cafe',x:.5,y:.4,front:true}});

it('skips reports that change nothing the HUD or quest checks read',()=>{
 const a=base();
 expect(readoutChanged(a,{...a,fps:24})).toBe(false);
 expect(readoutChanged(a,{...a,position:[1.01,0,2]})).toBe(false);
 expect(readoutChanged(a,{...a,yaw:.4+READOUT_STEPS.yawRad/2})).toBe(false);
 expect(readoutChanged(a,{...a,destinationAnchor:{id:'cafe',x:.501,y:.4,front:true}})).toBe(false);
 expect(readoutChanged({...a,route:[]},{...a,route:[]})).toBe(false);
});

it('commits every discrete change and any move past a display step',()=>{
 const a=base();
 for(const next of [{ready:false},{near:true},{settled:false},{stage:'arrival'},{crossingClear:false},{route:[[0,0]]},{distance:11.9},{position:[1.03,0,2]},
  {yaw:.4+READOUT_STEPS.yawRad*1.5},{meterAnchor:[102,200,.5]},{meterAnchor:undefined},{destinationAnchor:undefined},
  {destinationAnchor:{id:'shop',x:.5,y:.4,front:true}},{destinationAnchor:{id:'cafe',x:.5,y:.4,front:false}},{destinationAnchor:{id:'cafe',x:.51,y:.4,front:true}}] as Partial<LifeReadout>[])
  expect(readoutChanged(a,{...a,...next})).toBe(true);
 expect(readoutChanged({...a,yaw:Math.PI-.001},{...a,yaw:-Math.PI+.001})).toBe(false);
 expect(readoutChanged(a,{...a,position:[NaN,0,2]})).toBe(true);
});

it('keeps library marker motion live without committing the full page for every step',()=>{
 const pin=createWaypointFeed(),a=base();
 let notifications=0;
 const stop=pin.subscribe(()=>notifications++);
 pin.update(a);
 const walking={...a,position:[1.15,0,2],distance:11.85,destinationAnchor:{id:'cafe',x:.42,y:.5,front:true}};
 pin.update(walking);
 expect(pin.snapshot()).toBe(walking);
 expect(libraryPageChanged(a,walking)).toBe(false);
 pin.update({...walking,fps:28});
 expect(notifications).toBe(2);
 for(const change of [{distance:11.49},{near:true},{ready:false},{settled:false},{destinationAnchor:undefined}]){
  expect(libraryPageChanged(walking,{...walking,...change})).toBe(true);
 }
 stop();
 pin.update(undefined);
 expect(pin.snapshot()).toBeUndefined();
 expect(notifications).toBe(2);
});
