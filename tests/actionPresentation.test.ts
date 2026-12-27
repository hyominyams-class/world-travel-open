import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {ThirdPersonPlayer} from '../src/life/ThirdPersonPlayer';
import {actionShot,duskActionMinute,DUSK_END_MINUTE} from '../src/travel/actionCamera';
import {inObservatoryRegion,observatoryInteractionRegion} from '../src/travel/interactionRegion';
import {photoMissionInReach} from '../src/travel/photo';
import {atStep} from '../src/travel/state';
import {koreaSteps} from '../src/travel/story';
const bounds={minX:-4,maxX:4,minZ:-5,maxZ:5};
describe('authored action presentation',()=>{
 it('ships two shared tree prototypes and their LODs within the earlier tree byte budget',()=>{
  const meta=JSON.parse(readFileSync('public/assets/life/namsan.json','utf8'));
  const paths=[...Object.values(meta.sceneryAssets),...Object.values(meta.sceneryLods)] as string[];
  expect(Object.keys(meta.sceneryAssets)).toHaveLength(2);expect(Object.keys(meta.sceneryLods)).toHaveLength(2);
  const bytes=paths.reduce((sum,uri)=>sum+readFileSync('public'+uri).length,0);
  const earlier=['fan-leaf-tree','multi-stem-tree'].reduce((sum,id)=>sum+readFileSync('public/assets/scenery-kit-v1/'+id+'.glb').length,0);
  expect(bytes).toBeLessThan(earlier);
 });
 it('keeps the dusk subject stable and finishes at night over fifteen seconds',()=>{
  const step=koreaSteps.find(s=>s.id==='dusk')!;expect(step.seconds).toBe(15);
  const start=actionShot('observatory',{...step,nonce:1},[0,0,-9],0,false,0,bounds)!;
  const end=actionShot('observatory',{...step,nonce:1},[2,0,-9],2,false,1,bounds)!;
  expect(start.showActor).toBe(false);expect(end.target).toEqual(start.target);
  expect(Vector3.Distance(Vector3.FromArray(start.position),Vector3.FromArray(end.position))).toBeLessThan(.2);
  expect(duskActionMinute(1)).toBe(DUSK_END_MINUTE);expect(duskActionMinute(-1)).toBe(960);
 });
 it('keeps connected cafe movements in one shot and lets exploration own walking',()=>{
  const shots=['coffee_sit','coffee_drink','coffee_down','coffee_stand'].map(id=>actionShot('cafe',{...koreaSteps.find(s=>s.id===id)!,nonce:1},[-2.4,0,-1.7],1,true,.5,bounds)!);
  expect(new Set(shots.map(s=>s.id)).size).toBe(1);expect(shots.every(s=>s.showActor)).toBe(true);
  expect(actionShot('namsan',{nonce:1,id:'autumn_walk',kind:'walk',seconds:0},[16,38,118],0,false,0,bounds)).toBeUndefined();
 });
 it('moves every Singapore scenery shot through the view and hides the actor without moving the player',()=>{
  for(const [id,place,position] of [
   ['sg_shade','sg_marina',[18,0,26.8]],['sg_arcade','sg_kampong',[0,0,44]],
   ['sg_squall','sg_kampong',[-8,0,-4]],['sg_roots','sg_rainforest',[1,0,12]],
  ] as const){
   const request={nonce:1,id,kind:'inspect' as const,seconds:8},original=[...position];
   const shots=[0,.25,.5,.75,1].map(progress=>actionShot(place,request,position,0,false,progress,bounds)!);
   expect(shots.every(shot=>!shot.showActor&&[...shot.position,...shot.target,shot.fov].every(Number.isFinite)),id).toBe(true);
   expect(new Set(shots.map(shot=>JSON.stringify(shot.target))).size,id).toBe(5);
   expect(Vector3.Distance(Vector3.FromArray(shots[0].position),Vector3.FromArray(shots[4].position)),id).toBeGreaterThan(.3);
   expect(position).toEqual(original);
   expect(actionShot(place,request,position,0,false,.5,bounds)).toEqual(shots[2]);
  }
 });
 it('uses the whole compact room for actions and photography, with finite bounded positions',()=>{
  const meta=JSON.parse(readFileSync('public/assets/life/observatory.json','utf8'));expect(observatoryInteractionRegion).toEqual(meta.walkBounds);
  for(const p of [[-3.5,0,-8.4],[3.5,0,-10.9],[.68,0,-10.4]]){
   for(const step of koreaSteps.filter(s=>s.place==='observatory'))expect(atStep(step,p)).toBe(true);
   expect(photoMissionInReach('autumn_seoul',p)).toBe(true);
  }
  for(const p of [[4,0,-9],[0,0,-12],[NaN,0,-9],[0,Infinity,-9]])expect(inObservatoryRegion(p)).toBe(false);
 });
 it('turns player shadows off in standard/low quality and hides them in first person',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('camera',Vector3.Zero(),scene),casters=new Set();
  const shadows={addShadowCaster:(m:unknown)=>casters.add(m),removeShadowCaster:(m:unknown)=>casters.delete(m)} as unknown as ShadowGenerator;
  const player=new ThirdPersonPlayer(scene,camera,'cityhall',shadows);
  player.setGraphicsQuality('standard',shadows);expect(casters.size).toBe(0);player.updateCamera(1,new Set(),()=>0);
  expect(scene.meshes.filter(m=>m.name==='Player foot contact').every(m=>m.visibility===0)).toBe(true);
  player.setGraphicsQuality('high',shadows);expect(casters.size).toBe(player.meshes.length);
  player.setGraphicsQuality('standard',shadows);player.updateCamera(1,new Set(),()=>0);expect(casters.size).toBe(0);
  expect(scene.meshes.filter(m=>m.name==='Player foot contact').every(m=>m.visibility===0)).toBe(true);
  player.setGraphicsQuality('high',shadows);expect(casters.size).toBe(player.meshes.length);
  player.setActorPresentation(false);expect(casters.size).toBe(0);player.restoreCameraOcclusion();expect(player.meshes.every(m=>!m.isVisible)).toBe(true);
  player.dispose();const observer=new ThirdPersonPlayer(scene,camera,'observatory',shadows);observer.setGraphicsQuality('high',shadows);observer.updateCamera(1,new Set(),()=>0);
  expect(observer.meshes.every(m=>!m.isVisible)).toBe(true);expect(camera.position.y-observer.position.y).toBeCloseTo(1.6);expect(casters.size).toBe(0);
  observer.dispose();scene.dispose();engine.dispose();
 });
});
