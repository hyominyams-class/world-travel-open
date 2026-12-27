import {describe,it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {PointLight} from '@babylonjs/core/Lights/pointLight';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {syncSharedSceneryLights} from '../src/travel/singapore/sharedSceneryLights';
const lightIds=(lights:{uniqueId:number}[])=>lights.map(light=>light.uniqueId);
const flushLightEvents=()=>new Promise(resolve=>setTimeout(resolve,10));

function fixture(){
 const engine=new NullEngine(),scene=new Scene(engine),sun=new DirectionalLight('sun',new Vector3(0,-1,0),scene),source=MeshBuilder.CreateBox('plant template',{},scene),actor=MeshBuilder.CreateBox('actor',{},scene),instance=source.createInstance('plant');scene.removeMesh(source);
 return {engine,scene,sun,source,actor,instance,dispose:()=>{instance.dispose();source.dispose();scene.dispose();engine.dispose();}};
}
describe('shared scenery template lighting',()=>{
 it('repairs stale actor-fill membership on the first frame without changing the actor light',()=>{
  const f=fixture(),fill=new PointLight('actor fill',Vector3.Zero(),f.scene);fill.includedOnlyMeshes=[f.actor];f.source._lightSources.push(fill);const remove=syncSharedSceneryLights(f.scene,[f.source]);
  try{f.scene.onBeforeRenderObservable.notifyObservers(f.scene);expect(lightIds(f.instance.lightSources)).toEqual([f.sun.uniqueId]);expect(lightIds(f.actor.lightSources)).toContain(fill.uniqueId);}finally{remove();f.dispose();}
 });
 it('refreshes after late light scope assignment, enable changes and removal',async()=>{
  const f=fixture(),remove=syncSharedSceneryLights(f.scene,[f.source]);
  try{f.scene.onBeforeRenderObservable.notifyObservers(f.scene);const fill=new PointLight('late actor fill',Vector3.Zero(),f.scene);fill.includedOnlyMeshes=[f.actor];f.source._lightSources.push(fill);await flushLightEvents();expect(lightIds(f.instance.lightSources)).toEqual([f.sun.uniqueId]);f.sun.setEnabled(false);await flushLightEvents();expect(lightIds(f.instance.lightSources)).not.toContain(f.sun.uniqueId);f.sun.setEnabled(true);await flushLightEvents();expect(lightIds(f.instance.lightSources)).toContain(f.sun.uniqueId);f.scene.removeLight(f.sun);await flushLightEvents();expect(lightIds(f.instance.lightSources)).not.toContain(f.sun.uniqueId);f.sun.dispose();}finally{remove();f.dispose();}
 });
 it('removes scene listeners and permits repeated cleanup',async()=>{
  const f=fixture(),before=[f.scene.onNewLightAddedObservable.observers.length,f.scene.onLightRemovedObservable.observers.length,f.scene.onBeforeRenderObservable.observers.length],remove=syncSharedSceneryLights(f.scene,[f.source]);
  try{remove();remove();await flushLightEvents();expect([f.scene.onNewLightAddedObservable.observers.length,f.scene.onLightRemovedObservable.observers.length,f.scene.onBeforeRenderObservable.observers.length]).toEqual(before);}finally{f.dispose();}
 });
});
