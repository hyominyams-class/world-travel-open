import {describe,expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Stage} from '@babylonjs/core/sceneComponent';
import '@babylonjs/core/Rendering/outlineRenderer';
import '@babylonjs/core/Rendering/boundingBoxRenderer';
import {enableStageArrays} from '../src/life/stageArrays';

type Step={index:number;component:{name:string};action:(...args:unknown[])=>unknown};
const stageKeys=(scene:Scene)=>Object.keys(scene).filter(key=>/^_[a-zA-Z]+Stage$/.test(key)&&(scene as unknown as Record<string,unknown>)[key]!=null).sort();
const stage=(scene:Scene,key:string)=>(scene as unknown as Record<string,Step[]&{registerStep(i:number,c:unknown,a:unknown):void;clear():void}>)[key];

/** A scene with components that register steps in several stages, rendered for a few frames. */
function fixture(){
 const engine=new NullEngine();const scene=new Scene(engine);
 new FreeCamera('camera',new Vector3(0,2,-6),scene).setTarget(Vector3.Zero());
 const light=new DirectionalLight('sun',new Vector3(-1,-2,1),scene);light.position=new Vector3(4,8,-4);
 const box=MeshBuilder.CreateBox('box',{},scene),ground=MeshBuilder.CreateGround('ground',{width:6,height:6},scene);
 const shadows=new ShadowGenerator(256,light);shadows.addShadowCaster(box);ground.receiveShadows=true;
 box.renderOutline=true;box.showBoundingBox=true;scene.getOutlineRenderer();scene.getBoundingBoxRenderer();
 for(let i=0;i<3;i++)scene.render();
 const layout=Object.fromEntries(stageKeys(scene).map(key=>[key,[...stage(scene,key)].map(step=>[step.index,step.component.name])]));
 return {engine,scene,layout};
}

describe('scene stages as arrays',()=>{
 const original=fixture();
 it('Babylon stages start as array-like objects',()=>{
  expect(stageKeys(original.scene).length).toBeGreaterThanOrEqual(20);
  expect(stageKeys(original.scene).every(key=>!Array.isArray(stage(original.scene,key))&&stage(original.scene,key) instanceof Stage)).toBe(true);
 });

 it('registers, orders and clears steps exactly like Babylon',()=>{
  enableStageArrays();enableStageArrays();
  const patched=Stage.Create(),plain=Object.create(Stage.prototype) as Stage<()=>void>;
  expect(Array.isArray(patched)).toBe(true);
  const component={name:'c',scene:undefined as never,register(){},rebuild(){},dispose(){}};
  for(const [index,name] of [[3,'a'],[1,'b'],[2,'c'],[1,'d'],[5,'e'],[0,'f']] as const){
   const action=function(this:unknown){return name;};
   patched.registerStep(index,component,action);plain.registerStep(index,component,action);
  }
  const read=(s:ArrayLike<{index:number;action:()=>unknown}>)=>Array.from(s,step=>[step.index,step.action()]);
  expect(read(patched)).toEqual(read(plain));
  expect(Object.keys(patched)).toEqual(['0','1','2','3','4','5']);
  patched.clear();expect(patched.length).toBe(0);
 });

 it('a scene made afterwards has array stages with the same steps and still renders',()=>{
  const next=fixture();
  expect(stageKeys(next.scene)).toEqual(stageKeys(original.scene));
  expect(stageKeys(next.scene).every(key=>Array.isArray(stage(next.scene,key)))).toBe(true);
  expect(next.layout).toEqual(original.layout);
  expect(Object.values(next.layout).some(steps=>steps.length>0)).toBe(true);
  next.scene.dispose();expect(stageKeys(next.scene).every(key=>stage(next.scene,key).length===0)).toBe(true);
  next.engine.dispose();original.scene.dispose();original.engine.dispose();
 });
});
