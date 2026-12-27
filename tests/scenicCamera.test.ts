import {describe,it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {readFileSync} from 'node:fs';
import {scenicActionShot,scenicActionSeconds,scenicMotionProgress,sampleScenicPath,ScenicCamera} from '../src/travel/scenicCamera';
import {koreaSteps} from '../src/travel/story';
import {singaporeSteps} from '../src/travel/singapore/story';
import {egyptSteps,gizaRestSeat} from '../src/travel/egypt/story';
import {egyptStudies} from '../src/travel/egypt/observations';
import {thirdPersonWorld} from '../src/life/thirdPersonWorld';

const direction=(shot:{position:number[];target:number[]})=>Vector3.FromArray(shot.target).subtract(Vector3.FromArray(shot.position)).normalize();
describe('continuous map panoramas',()=>{
 const steps=[...koreaSteps,...singaporeSteps,...egyptSteps].filter(step=>step.id in scenicActionSeconds&&step.kind==='inspect');
 for(const step of steps)it(step.id+' gives the place time and a broad continuous view, keeping player coordinates intact',()=>{
  expect(step.seconds).toBeGreaterThanOrEqual(12);expect(step.seconds).toBeLessThanOrEqual(18);
  const file=step.place.startsWith('sg_')?'singapore/'+step.place.slice(3):step.place.startsWith('eg_')?'egypt/'+step.place.slice(3):'life/'+step.place;
  const bounds=thirdPersonWorld(step.place,JSON.parse(readFileSync('public/assets/'+file+'.json','utf8'))).walkBounds;
  for(const observation of (egyptStudies[step.id as keyof typeof egyptStudies]??[undefined]).filter(point=>point?.id!=='eg_palm_weave')){
   const at=observation?.at??step.at,player=[at[0],0,at[1]],before=[...player];
   const request={...step,nonce:1,observation:observation?.id};
   const shots=Array.from({length:241},(_,i)=>scenicActionShot(step.place,request,player,i/240,bounds)!);
   expect(shots.every(shot=>!!shot&&!shot.showActor&&[...shot.position,...shot.target,shot.fov].every(Number.isFinite))).toBe(true);
   expect(shots.every(shot=>shot.position[0]>=bounds.minX&&shot.position[0]<=bounds.maxX&&shot.position[2]>=bounds.minZ&&shot.position[2]<=bounds.maxZ)).toBe(true);
   let sweep=0;
   for(let i=1;i<shots.length;i++){
    const angle=Math.acos(Math.max(-1,Math.min(1,Vector3.Dot(direction(shots[i-1]),direction(shots[i])))));
    expect(angle).toBeLessThan(.065);sweep+=angle;
    expect(Vector3.Distance(Vector3.FromArray(shots[i-1].position),Vector3.FromArray(shots[i].position))).toBeLessThan(.02);
   }
   expect(sweep).toBeGreaterThan(.55);expect(player).toEqual(before);
   expect(scenicActionShot(step.place,request,player,.5,bounds)).toEqual(shots[120]);
   expect(scenicActionShot(step.place,request,player,NaN,bounds)).toEqual(shots[0]);
  }
 });
 it('keeps the Giza shade view at the seated head after sitting down',()=>{
  const request={id:'eg_sun_shade',nonce:1,kind:'sit' as const,seconds:12,observation:'eg_shade'};
  expect(scenicActionShot('eg_giza',request,[21,0,71],.05)).toBeUndefined();
  for(const progress of[.2,.5,.9]){const shot=scenicActionShot('eg_giza',request,[21,0,71],progress)!;expect(Math.hypot(shot.position[0]-gizaRestSeat.position[0],shot.position[2]-gizaRestSeat.position[2])).toBeLessThanOrEqual(.35);}
 });
 it('unwraps yaw across the back of the camera instead of swinging through the opposite view',()=>{
  const frame=(yaw:number)=>({position:[0,1.6,0] as [number,number,number],target:[Math.sin(yaw),1.6,Math.cos(yaw)] as [number,number,number]});
  const middle=sampleScenicPath('wrap',[frame(Math.PI-.1),frame(-Math.PI+.1)],.5);
  expect(direction(middle).z).toBeLessThan(-.99);
 });
 it('uses a steady centre view for motion reduction without changing the action duration',()=>{
  for(const p of [0,.25,.5,1]){expect(scenicMotionProgress(p,'off',false)).toBe(.5);expect(scenicMotionProgress(p,'full',true)).toBe(.5);}
  expect(scenicMotionProgress(0,'reduced',false)).toBe(.35);expect(scenicMotionProgress(1,'reduced',false)).toBeCloseTo(.65);
  expect(scenicActionShot('cafe',{id:'order',nonce:1,kind:'inspect',seconds:0},[0,0,0],.5)).toBeUndefined();
  expect(scenicActionShot('observatory',{id:'dusk',nonce:1,kind:'view',seconds:15},[0,0,-10],.5)).toBeUndefined();
 });
 it('keeps control ownership through a bounded return and freezes that return while paused',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('return',new Vector3(-52,2,-30),scene),rig=new ScenicCamera(camera);
  const follow=()=>{camera.position.set(-52,2,-30);camera.setTarget(new Vector3(-44,1,-31));};
  const shot=scenicActionShot('gangnam',{id:'gangnam_view',nonce:1,kind:'inspect',seconds:16},[-49,.14,-30],1)!;
  follow();rig.update(shot,.1,false);expect(rig.active).toBe(true);
  follow();rig.update(undefined,.1,false,'full',.82);const frozen=camera.position.asArray();
  for(let i=0;i<20;i++){follow();rig.update(undefined,.1,true,'full',.82);expect(camera.position.asArray()).toEqual(frozen);expect(rig.active).toBe(true);}
  for(let i=0;i<5;i++){follow();rig.update(undefined,.1,false,'full',.82);expect(rig.active).toBe(true);}
  follow();expect(rig.update(undefined,.1,false,'full',.82)).toBe(false);expect(rig.active).toBe(false);expect(camera.position.asArray()).toEqual([-52,2,-30]);expect(camera.fov).toBe(.82);
  scene.dispose();engine.dispose();
 });
 it('eases in, freezes through pause and returns to the exploration position, direction and lens after cancellation',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('test',new Vector3(0,2,4),scene),rig=new ScenicCamera(camera);
  const follow=()=>{camera.position.set(0,2,4);camera.setTarget(new Vector3(0,1,0));};
  const shot=scenicActionShot('eg_giza',{id:'eg_dust_clear',nonce:1,kind:'inspect',seconds:12},[-20,0,-61],.4)!;
  follow();camera.fov=.78;rig.update(shot,1/60,false,'full',.78);
  expect(Vector3.Distance(camera.position,Vector3.FromArray(shot.position))).toBeGreaterThan(1);
  for(let i=0;i<120;i++){follow();rig.update(shot,1/60,false,'full',.78);}
  const frozen={position:camera.position.asArray(),target:camera.getTarget().asArray(),fov:camera.fov};
  for(let i=0;i<30;i++){follow();rig.update(shot,1/60,true,'full',.78);}
  expect(camera.position.asArray()).toEqual(frozen.position);expect(camera.getTarget().asArray()).toEqual(frozen.target);expect(camera.fov).toBe(frozen.fov);
  follow();expect(rig.update(undefined,1/60,false,'full',.78)).toBe(true);
  expect(Vector3.Distance(camera.position,new Vector3(0,2,4))).toBeGreaterThan(1);
  for(let i=0;i<180;i++){follow();rig.update(undefined,1/60,false,'full',.78);}
  follow();expect(rig.update(undefined,1/60,false,'full',.78)).toBe(false);expect(camera.fov).toBeCloseTo(.78,2);
  scene.dispose();engine.dispose();
 });
});
