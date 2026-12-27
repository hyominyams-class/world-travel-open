import {describe,expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';
import {SpotLight} from '@babylonjs/core/Lights/spotLight';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {Light} from '@babylonjs/core/Lights/light';
import {enableUniformNameCache,uniformName} from '../src/life/uniformNames';

type Call=[string,string,...unknown[]];
/** An effect stand-in that records every setter call with copies of its arguments. */
function recorder(calls:Call[]){
 const copy=(value:unknown)=>value instanceof Color3?['c3',value.r,value.g,value.b]:value instanceof Color4?['c4',value.r,value.g,value.b,value.a]:value;
 return new Proxy({},{get:(_target,key)=>(name:string,...args:unknown[])=>{calls.push([String(key),name,...args.map(copy)]);}});
}
const setters=['_updateFloatForEffect','_updateFloat2ForEffect','_updateFloat3ForEffect','_updateFloat4ForEffect','_updateColor3ForEffect','_updateColor4ForEffect','_updateDirectColor4ForEffect'] as const;
type Proto=Record<string,(...args:unknown[])=>unknown>;
const proto=UniformBuffer.prototype as unknown as Proto;
const before={setters:Object.fromEntries(setters.map(key=>[key,proto[key]])) as Record<string,(...args:unknown[])=>unknown>,
 spot:SpotLight.prototype.transferToEffect,hemi:HemisphericLight.prototype.transferToEffect};
enableUniformNameCache();

function scene(){
 const engine=new NullEngine();engine.disableUniformBuffers=true;
 return new Scene(engine);
}
/** Run `transfer` with the light's buffer writing to a recording effect. */
function transfer(light:Light,run:(effect:never)=>void):Call[]{
 const calls:Call[]=[];
 const buffer=(light as unknown as {_uniformBuffer:UniformBuffer})._uniformBuffer;
 (buffer as unknown as {_currentEffect:unknown})._currentEffect=recorder(calls);
 run(recorder([]) as never);
 return calls;
}

describe('uniform name cache',()=>{
 it('joins each name and slot once and returns the same string',()=>{
  const a=uniformName('vLightData','3'),b=uniformName('vLightData','3');
  expect(a).toBe('vLightData3');expect(Object.is(a,b)).toBe(true);
  expect(uniformName('vLightData','')).toBe('vLightData');
  expect(uniformName('vLightFalloff','12')).toBe('vLightFalloff12');
  expect(uniformName('shadowsInfo',0 as unknown as string)).toBe('shadowsInfo0');
 });

 it('sends the same values through every replaced setter',()=>{
  const args:Record<(typeof setters)[number],unknown[]>={
   _updateFloatForEffect:['vA',.5],_updateFloat2ForEffect:['vB',1,2],_updateFloat3ForEffect:['vC',1,2,3],_updateFloat4ForEffect:['vD',1,2,3,4],
   _updateColor3ForEffect:['vE',new Color3(.1,.2,.3)],_updateColor4ForEffect:['vF',new Color3(.4,.5,.6),.7],_updateDirectColor4ForEffect:['vG',new Color4(.1,.2,.3,.4)]};
  for(const key of setters)for(const suffix of [undefined,'','0','7','11']){
   const original:Call[]=[],cached:Call[]=[];
   const list=suffix===undefined?args[key]:[...args[key],suffix];
   before.setters[key].apply({_currentEffect:recorder(original)},list);
   proto[key].apply({_currentEffect:recorder(cached)},list);
   expect(cached,`${key} ${suffix}`).toEqual(original);
  }
 });

 it('spot lights send the same data with and without a parent',()=>{
  const s=scene();
  const spot=new SpotLight('spot',new Vector3(1,4,-2),new Vector3(.3,-2,.5),Math.PI/3,2,s);spot.range=9;
  for(const parented of [false,true]){
   if(parented){const parent=new TransformNode('parent',s);parent.position.set(3,1,2);parent.rotation.y=.7;parent.computeWorldMatrix(true);spot.parent=parent;}
   const original=transfer(spot,effect=>before.spot.call(spot,effect,'2'));
   const cached=transfer(spot,effect=>spot.transferToEffect(effect,'2'));
   expect(cached.length).toBe(3);expect(cached).toEqual(original);
  }
  const zero=new SpotLight('zero',Vector3.Zero(),Vector3.Zero(),1,1,s);
  expect(transfer(zero,effect=>zero.transferToEffect(effect,'0'))).toEqual(transfer(zero,effect=>before.spot.call(zero,effect,'0')));
  s.getEngine().dispose();
 });

 it('hemispheric lights send the same data and leave their colour alone',()=>{
  const s=scene();
  const hemi=new HemisphericLight('sky',new Vector3(.2,3,-1),s);hemi.groundColor=new Color3(.4,.3,.2);hemi.intensity=1.7;
  const original=transfer(hemi,effect=>before.hemi.call(hemi,effect,'1'));
  const cached=transfer(hemi,effect=>hemi.transferToEffect(effect,'1'));
  expect(cached).toEqual(original);
  expect(hemi.groundColor.asArray()).toEqual([.4,.3,.2]);expect(hemi.direction.asArray()).toEqual([.2,3,-1]);
  s.getEngine().dispose();
 });
});
