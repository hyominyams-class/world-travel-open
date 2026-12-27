import {describe,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {SpotLight} from '@babylonjs/core/Lights/spotLight';
import {PointLight} from '@babylonjs/core/Lights/pointLight';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {enableLightBindCache} from '../src/life/lightBindCache';

function city(cached:boolean){
 const engine=new NullEngine();engine.disableUniformBuffers=true;
 const scene=new Scene(engine);new FreeCamera('eye',new Vector3(0,5,-20),scene).setTarget(Vector3.Zero());
 if(cached)enableLightBindCache(scene);
 const lamp=new SpotLight('lamp',new Vector3(0,3,0),new Vector3(0,-1,0),Math.PI*.88,2,scene);
 const material=new PBRMaterial('stone',scene);
 const meshes=Array.from({length:6},(_,i)=>{const m=MeshBuilder.CreateBox('box'+i,{size:1},scene);m.position.x=i*2-5;m.material=material;return m;});
 return {engine,scene,lamp,material,meshes};
}

describe('Light bind cache (3-5)',()=>{
 it('sends a light to a shader program once per frame instead of once per draw',async()=>{
  const counts:number[]=[];
  for(const cached of [false,true]){
   const {scene,lamp}=city(cached);
   await scene.whenReadyAsync();scene.render();
   const transfer=vi.spyOn(lamp,'transferToEffect');
   scene.render();counts.push(transfer.mock.calls.length);
   scene.render();counts.push(transfer.mock.calls.length);
   scene.dispose();
  }
  const [plainOne,plainTwo,cachedOne,cachedTwo]=counts;
  expect(plainOne).toBe(6);expect(plainTwo).toBe(12);
  // Each frame sends the light again, but only once for the shared program.
  expect(cachedOne).toBe(1);expect(cachedTwo).toBe(2);
 });
 it('sends again when another light takes the slot, and points shadow parameters at the program',async()=>{
  const {scene,lamp,meshes}=city(true);
  const other=new PointLight('other',new Vector3(0,3,0),scene);
  // Same program (two lights each), but slot 1 holds a different light for the last three meshes.
  for(const mesh of meshes.slice(0,3))other.excludedMeshes.push(mesh);
  const third=new PointLight('third',new Vector3(1,3,0),scene);
  for(const mesh of meshes.slice(3))third.excludedMeshes.push(mesh);
  await scene.whenReadyAsync();scene.render();
  const sendOther=vi.spyOn(other,'transferToEffect'),sendThird=vi.spyOn(third,'transferToEffect'),sendLamp=vi.spyOn(lamp,'transferToEffect');
  scene.render();
  expect(sendLamp.mock.calls.length).toBe(1);
  expect(sendThird.mock.calls.length+sendOther.mock.calls.length).toBe(2);
  const effect=meshes[0].subMeshes[0].effect;
  expect((lamp as unknown as {_uniformBuffer:{_currentEffect:unknown}})._uniformBuffer._currentEffect).toBe(meshes[5].subMeshes[0].effect);
  expect(effect).toBeTruthy();
  scene.dispose();
 });
 it('leaves scenes that did not ask for it unchanged',async()=>{
  const {scene,lamp}=city(false);await scene.whenReadyAsync();scene.render();
  const transfer=vi.spyOn(lamp,'transferToEffect');scene.render();
  expect(transfer.mock.calls.length).toBe(6);
  scene.dispose();
 });
});
