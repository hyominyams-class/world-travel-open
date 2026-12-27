import {describe,it,expect,afterEach} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import {WomanFatigueMotion,womanFatigueMotion as data,fatigueFrameSample} from '../src/life/fatigueMotion';
import {freshVitality,vitalityPoseStrength,vitalityRunLocked,vitalitySpeed} from '../src/travel/comfort';
const engines:NullEngine[]=[];
afterEach(()=>{for(const e of engines.splice(0))e.dispose();});
function fixture(){
 const engine=new NullEngine();engines.push(engine);const scene=new Scene(engine),nodes=new Map<string,TransformNode>();
 for(const [name,r]of Object.entries(data.rest)){const n=new TransformNode(name,scene);n.position=Vector3.FromArray(r.position);n.rotationQuaternion=Quaternion.FromArray(r.rotation);nodes.set(name,n);}
 const motion=new WomanFatigueMotion(nodes);
 const frame={dt:1/30,speed:0,running:false,strength:1,paused:false};
 const step=(extra={})=>{motion.restore();motion.apply({...frame,...extra});};
 return {nodes,motion,step};
}
describe('Blender female fatigue asset contract',()=>{
 it('matches the unchanged source skin and contains finite normalized, looping node-space tracks',()=>{
  const raw=readFileSync('public/assets/characters/player-cardigan-hair-v2.glb');expect(createHash('sha256').update(raw).digest('hex')).toBe(data.sourceSha256);
  const gltf=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString());expect(Object.keys(data.rest)).toHaveLength(gltf.skins[0].joints.length);
  for(const clip of Object.values(data.clips))for(const track of Object.values(clip.tracks)){
   expect(track.position.length).toBe(Math.round(clip.duration*30)+1);expect(track.rotation.length).toBe(track.position.length);
   for(const p of track.position)expect(p.every(Number.isFinite)).toBe(true);
   for(const q of track.rotation)expect(Math.hypot(...q)).toBeCloseTo(1,5);
   if(clip.loop){expect(Vector3.Distance(Vector3.FromArray(track.position[0]),Vector3.FromArray(track.position.at(-1)!))).toBeLessThan(.01);expect(Math.abs(Quaternion.Dot(Quaternion.FromArray(track.rotation[0]),Quaternion.FromArray(track.rotation.at(-1)!)))).toBeGreaterThan(.99999);}
  }
 });
 it('keeps visible arm swing in the tired walk',()=>{
  for(const side of ['Left','Right']){
   const frames=data.clips.walk.tracks[(side+'Arm') as keyof typeof data.clips.walk.tracks].rotation;
   const rotations=frames.map(q=>Quaternion.FromArray(q));
   const span=Math.max(...rotations.flatMap(a=>rotations.map(b=>2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(a,b)))))));
   expect(span).toBeGreaterThan(.5);
  }
 });
 it('samples loop and non-loop boundaries without reading beyond the baked frames',()=>{
  expect(fatigueFrameSample('idle',30).from).toBe(0);
  expect(fatigueFrameSample('recover',100)).toEqual({from:27,to:27,mix:0});
  expect(fatigueFrameSample('walk',NaN).from).toBe(0);
 });
});
describe('fatigue playback and priority',()=>{
 it('rejects a changed rest rig before modifying any joint',()=>{
  const {nodes}=fixture();nodes.get('Hips')!.position.y+=1;
  const bad=new WomanFatigueMotion(nodes);expect(bad.compatible).toBe(false);
 });
 it('does not accumulate rotations during ten idle loops and freezes while paused',()=>{
  const {nodes,motion,step}=fixture();for(let i=0;i<960;i++)step();
  expect(motion.debug.weight).toBeCloseTo(1,5);
  const q=nodes.get('Spine2')!.rotationQuaternion!.clone(),clock=motion.debug.breath;
  for(let i=0;i<90;i++)step({paused:true});
  expect(motion.debug.breath).toBe(clock);expect(Math.abs(Quaternion.Dot(q,nodes.get('Spine2')!.rotationQuaternion!))).toBeCloseTo(1,6);
  motion.restore();expect(nodes.get('Spine2')!.rotationQuaternion!.asArray()).toEqual(data.rest.Spine2.rotation);
 });
 it('emits contacts with the authored gait, and none while stopped or blocked',()=>{
  const {motion,step}=fixture();for(let i=0;i<60;i++)step({speed:data.walkSpeed});motion.takeFootfalls();
  const feet=[];for(let i=0;i<480;i++){step({speed:data.walkSpeed});feet.push(...motion.takeFootfalls());}
  expect(feet).toHaveLength(20);expect(feet.every((f,i)=>!i||f.foot!==feet[i-1].foot)).toBe(true);
  step({blocked:true});expect(motion.ownsFootfalls).toBe(false);expect(motion.takeFootfalls()).toEqual([]);
 });
 it('preserves occupied arms and running legs, and fully releases the layer for seating/riding',()=>{
  const {nodes,step,motion}=fixture();for(let i=0;i<90;i++)step({leftHand:true,rightHand:true,running:true,speed:3.4});
  for(const name of ['LeftArm','RightHand','Hips','LeftLeg'])expect(nodes.get(name)!.rotationQuaternion!.asArray()).toEqual(data.rest[name as keyof typeof data.rest].rotation);
  step({blocked:true});expect(motion.debug.weight).toBe(0);expect(nodes.get('Head')!.rotationQuaternion!.asArray()).toEqual(data.rest.Head.rotation);
 });
 it('keeps tired legs for a held cup but yields the gait clock to a crouching contact',()=>{
  const {motion,step,nodes}=fixture();for(let i=0;i<90;i++)step({speed:data.walkSpeed,contact:true,rightHand:true});
  expect(motion.ownsFootfalls).toBe(true);
  step({speed:data.walkSpeed,contact:true,legContact:true});expect(motion.ownsFootfalls).toBe(false);
  expect(nodes.get('LeftLeg')!.rotationQuaternion!.asArray()).toEqual(data.rest.LeftLeg.rotation);
 });
 it('continues stepping during recovery instead of sliding in the stationary recovery pose',()=>{
  const {motion,step,nodes}=fixture();for(let i=0;i<90;i++)step({speed:data.walkSpeed});
  step({speed:data.walkSpeed,strength:0});const gait=motion.debug.gait,q=nodes.get('LeftLeg')!.rotationQuaternion!.clone();
  for(let i=0;i<8;i++)step({speed:data.walkSpeed,strength:0});expect(motion.debug.gait).toBeGreaterThan(gait);
  expect(Math.abs(Quaternion.Dot(q,nodes.get('LeftLeg')!.rotationQuaternion!))).toBeLessThan(.9999);
 });
 it('recovers and restores the base pose, and synchronizes an audible gasp without changing gait',()=>{
  const {motion,step,nodes}=fixture();for(let i=0;i<90;i++)step();const gait=motion.debug.gait;
  motion.syncBreath();expect(motion.debug.breath).toBe(0);expect(motion.debug.gait).toBe(gait);
  for(let i=0;i<50;i++)step({strength:0});expect(motion.debug.weight).toBe(0);expect(nodes.get('Head')!.rotationQuaternion!.asArray()).toEqual(data.rest.Head.rotation);
 });
 it('honors stamina hysteresis and sensory settings without changing movement tuning',()=>{
  const v={...freshVitality(),stamina:32,low:true};expect(vitalityPoseStrength(v)).toBe(.12);expect(vitalityPoseStrength({...v,low:false})).toBe(0);
  expect(vitalityPoseStrength({...v,stamina:0},'reduced')).toBe(.25);expect(vitalityPoseStrength(v,'off')).toBe(0);
  expect(vitalitySpeed({...v,stamina:0})).toBe(.72);expect(vitalityRunLocked({...v,stamina:9})).toBe(true);expect(vitalityRunLocked({...v,stamina:15,runLocked:true})).toBe(false);
 });
});
