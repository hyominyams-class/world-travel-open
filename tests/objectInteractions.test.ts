import {describe,it,expect} from 'vitest';
import {missing} from './localSources';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector';
import {umbrellaMotion,umbrellaSample,applyUmbrellaPose} from '../src/life/umbrellaMotion';
import {solvePalm} from '../src/life/contactIK';
import {pickPath,placePath,contactPhase} from '../src/travel/objectMotion';
import palms from '../src/life/animations/contactRig.generated.json';
import {canToggleUmbrella,newTravel,reduceTravel,handItem} from '../src/travel/state';
import {koreaSteps} from '../src/travel/story';
const bytes=readFileSync('public/assets/characters/player-cardigan-hair-v2.glb');
const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
function rig(){const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
 const actor=new TransformNode('Player avatar',scene);actor.rotation.y=Math.PI;
 const all=gltf.nodes.map((n:any)=>{const node=new TransformNode(n.name,scene);node.position=Vector3.FromArray(n.translation??[0,0,0]);node.rotationQuaternion=Quaternion.FromArray(n.rotation??[0,0,0,1]);node.scaling=Vector3.FromArray(n.scale??[1,1,1]);return node;});
 for(let i=0;i<all.length;i++)for(const child of gltf.nodes[i].children??[])all[child].parent=all[i];
 for(const n of all)if(!n.parent)n.parent=actor;
 const nodes=new Map<string,TransformNode>(all.map((n:TransformNode)=>[n.name.replace(/^mixamorig:/,''),n]));
 const rest=new Map([...nodes].map(([n,v])=>[n,{position:v.position.clone(),rotation:v.rotationQuaternion!.clone()}]));
 return {engine,scene,actor,nodes,rest,dispose(){scene.dispose();engine.dispose();}};}
describe('authored umbrella and contacts',()=>{
 it.skipIf(missing('assets-src/runtime-originals/player-cardigan-hair-v2-original.glb'))('keeps the approved motion tied to the exact original rig without replacing its clips',()=>{
  const originalBytes=readFileSync('assets-src/runtime-originals/player-cardigan-hair-v2-original.glb');
  const originalGltf=JSON.parse(originalBytes.subarray(20,20+originalBytes.readUInt32LE(12)).toString());
  expect(createHash('sha256').update(originalBytes).digest('hex')).toBe(umbrellaMotion.sourceSha256);
  expect(gltf.animations.map((a:{name:string;channels:unknown[]})=>[a.name,a.channels.length])).toEqual(originalGltf.animations.map((a:{name:string;channels:unknown[]})=>[a.name,a.channels.length]));
  expect(gltf.skins[0].joints.map((i:number)=>gltf.nodes[i].name)).toEqual(originalGltf.skins[0].joints.map((i:number)=>originalGltf.nodes[i].name));
  expect(gltf.accessors[gltf.meshes[0].primitives[0].indices].count).toBeLessThan(originalGltf.accessors[originalGltf.meshes[0].primitives[0].indices].count);
 });
 it('keeps the approved opening duration and normalized motion samples',()=>{
  expect(koreaSteps.find(s=>s.id==='umbrella_open')?.seconds).toBe(4);
  for(const frames of Object.values(umbrellaMotion.tracks)){expect(frames.length).toBe(120);for(const q of frames)expect(Math.hypot(...q)).toBeCloseTo(1,5);}
 });
 it('holds the mechanism closed before the push and clamps replay and closing endpoints',()=>{
  expect(umbrellaSample(.6).opening).toBe(0);expect(umbrellaSample(2.2).opening).toBe(1);
  expect(umbrellaSample(-2)).toEqual(umbrellaSample(0));expect(umbrellaSample(100)).toEqual(umbrellaSample(4));
 });
 it('reconstructs the approved grip location in the original glTF hierarchy',()=>{
  const r=rig();applyUmbrellaPose(r.nodes,2.1);const h=r.nodes.get('RightHand')!;h.computeWorldMatrix(true);
  const p=Vector3.TransformCoordinates(Vector3.FromArray(umbrellaMotion.attachment.position),h.getWorldMatrix());
  expect(p.x).toBeCloseTo(.04,3);expect(p.y).toBeCloseTo(1.235,3);expect(p.z).toBeCloseTo(-.30,3);r.dispose();
 });
 it('leaves the free arm to the original walking clip while carrying an umbrella',()=>{
  const r=rig(),arm=r.nodes.get('LeftArm')!;arm.rotationQuaternion=Quaternion.FromEulerAngles(.2,.1,.3);const before=arm.rotationQuaternion.clone();
  applyUmbrellaPose(r.nodes,4,true);expect(arm.rotationQuaternion.equals(before)).toBe(true);r.dispose();
 });
 it('reaches real palm targets with a stable elbow plane at multiple actor headings',()=>{
  for(const heading of [0,.8,Math.PI]){const r=rig();r.actor.rotation.y=heading;
   for(const side of ['Right','Left'] as const){r.actor.computeWorldMatrix(true);const target=Vector3.TransformCoordinates(new Vector3(side==='Right'?-.12:.10,1.2,.27),r.actor.getWorldMatrix());
    const error=solvePalm(r.nodes,r.rest,side,target,r.actor);expect(error).toBeLessThan(.006);
    const hand=r.nodes.get(side+'Hand')!;const centre=Vector3.TransformCoordinates(Vector3.FromArray(palms[side]),hand.getWorldMatrix());expect(Vector3.Distance(centre,target)).toBeLessThan(.006);
   }r.dispose();}
 });
 it('never moves a shelf item before touch, or keeps moving a placed item while withdrawing',()=>{
  const source=new Vector3(1.77,1.04,-1.7),carry=new Vector3(1.4,1.1,-1.7);
  expect(pickPath(source,carry,.4).equals(source)).toBe(true);expect(pickPath(source,carry,1).subtract(carry).length()).toBeLessThan(1e-6);
  expect(placePath(carry,source,.9).subtract(source).length()).toBeLessThan(1e-6);expect(contactPhase(.4,.55,4)).toBe(0);
 });
 it('does not advance quests when closing/reopening and rejects unpaid or empty-handed use',()=>{
  let s=newTravel();expect(canToggleUmbrella(s)).toBe(false);expect(reduceTravel(s,{type:'umbrellaToggle',open:true})).toBe(s);
  const index=koreaSteps.findIndex(s=>s.id==='rain_lane');s={...s,mode:'country',kr:{...s.kr,index,completed:koreaSteps.slice(0,index).map(s=>s.id),umbrella:{color:'sage',paid:true,placement:'hand',open:true}}};
  expect(handItem(s)).toBe('umbrella');expect(canToggleUmbrella(s)).toBe(true);
  const closed=reduceTravel(s,{type:'umbrellaToggle',open:false});expect(closed.kr.umbrella.open).toBe(false);expect(closed.kr.index).toBe(index);expect(closed.kr.completed).toEqual(s.kr.completed);
  expect(reduceTravel(closed,{type:'umbrellaToggle',open:true}).kr.umbrella.open).toBe(true);
 });
});
