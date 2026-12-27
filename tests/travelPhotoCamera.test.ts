import {describe,it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import type {ThirdPersonPlayer} from '../src/life/ThirdPersonPlayer';
import {PhotoDirector} from '../src/travel/PhotoDirector';
import {isTravelSeated,newTravel} from '../src/travel/state';
import {travelCameraBlockers} from '../src/travel/cameraBlockers';
import {applyTravelLightBudget,installTravelLightBudget} from '../src/travel/lightingBudget';

describe('photograph the actual window view',()=>{
 it('accepts a visible panorama beside a narrow mullion but not a solid wall or an offscreen view',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('camera',new Vector3(0,2,1),scene);scene.activeCamera=camera;camera.maxZ=10000;
  const root=new TransformNode('Player',scene);root.position.set(.48,0,-10.134);
  const avatar=MeshBuilder.CreateBox('Player test',{},scene);avatar.parent=root;
  const player={root,position:root.position,meshes:[avatar],restoreCameraOcclusion(){}}as unknown as ThirdPersonPlayer;
  const city=MeshBuilder.CreateBox('seoul-north_City test',{width:1800,height:800,depth:50},scene);city.position.set(-650,-220,-2300);city.material=new StandardMaterial('city',scene);city.computeWorldMatrix(true);
  const mullion=MeshBuilder.CreateBox('observatory_metal',{width:.2,height:4,depth:.08},scene);mullion.position.set(-.009,1.5,-11.85);mullion.material=new StandardMaterial('metal',scene);mullion.computeWorldMatrix(true);
  const director=new PhotoDirector(scene,camera,player,'observatory');director.update({mission:'autumn_seoul',align:1},false,1,undefined,true);
  expect(director.evaluate()).toMatchObject({ready:true,reason:'ready'});
  mullion.scaling.x=100;mullion.computeWorldMatrix(true);expect(director.evaluate().reason).toBe('blocked');
  mullion.setEnabled(false);director.rotate(900,0);director.update({mission:'autumn_seoul',align:1},false,1,undefined,true);expect(director.evaluate().ready).toBe(false);
  expect(root.position.asArray()).toEqual([.48,0,-10.134]);director.dispose();scene.dispose();engine.dispose();
 });
 it('caps asynchronous materials before they exceed mobile shader uniform limits',()=>{const engine=new NullEngine(),scene=new Scene(engine),material=new StandardMaterial('late-loaded prop',scene);material.maxSimultaneousLights=22;applyTravelLightBudget(scene);expect(material.maxSimultaneousLights).toBe(4);scene.dispose();engine.dispose();});
 it('budgets late materials without rescanning old ones every frame',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);installTravelLightBudget(scene);
  const old=new StandardMaterial('old',scene);old.maxSimultaneousLights=12;
  scene.onBeforeRenderObservable.notifyObservers(scene);
  expect(old.maxSimultaneousLights).toBe(4);
  old.maxSimultaneousLights=3;
  const late=new StandardMaterial('late',scene);late.maxSimultaneousLights=22;
  scene.onBeforeRenderObservable.notifyObservers(scene);
  expect(old.maxSimultaneousLights).toBe(3);expect(late.maxSimultaneousLights).toBe(4);
  scene.dispose();engine.dispose();
 });
 it('excludes separate clothes and carried objects from the owners camera blockers',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),actor=new TransformNode('actor',scene),cupRoot=new TransformNode('cup',scene);
  const coat=MeshBuilder.CreateBox('Travel woman coat',{},scene);coat.parent=actor;
  const cup=MeshBuilder.CreateBox('Travel cup',{},scene);cup.parent=cupRoot;
  const truck=MeshBuilder.CreateBox('Travel truck',{},scene);
  expect(travelCameraBlockers(scene.meshes,[coat],actor,[cupRoot])).toEqual([truck]);
  scene.dispose();engine.dispose();
 });
 it('frames a real subject, rejects an opaque obstruction, permits glass and restores the camera and avatar',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('camera',new Vector3(0,2,1),scene);scene.activeCamera=camera;
  const root=new TransformNode('Player',scene);root.position.set(-3.1,.005,-1.7);const avatar=MeshBuilder.CreateBox('Player test',{},scene);avatar.parent=root;
  const player={root,position:root.position,meshes:[avatar],restoreCameraOcclusion(){}} as unknown as ThirdPersonPlayer;
  const cup=new TransformNode('Travel peach iced tea',scene);cup.position.set(-3.29,1.025,-1.25);
  const subject=MeshBuilder.CreateCylinder('cup shell',{height:.15,diameter:.085},scene);subject.parent=cup;subject.position.y=.075;subject.material=new StandardMaterial('clear cup',scene);subject.material.alpha=.42;subject.computeWorldMatrix(true);
  const saved=camera.position.clone(),pose=root.position.clone(),director=new PhotoDirector(scene,camera,player,'cafe');
  director.update({mission:'rain_window',align:1},true,1,undefined,true);
  expect(director.evaluate()).toMatchObject({ready:true,reason:'ready'});expect(root.position.equals(pose)).toBe(true);expect(avatar.isVisible).toBe(false);
  const blocker=MeshBuilder.CreateBox('solid frame',{width:.18,height:.24,depth:.22},scene);blocker.position.copyFrom(Vector3.Lerp(camera.position,new Vector3(-3.29,1.10,-1.25),.5));blocker.material=new StandardMaterial('wood',scene);blocker.computeWorldMatrix(true);
  expect(director.evaluate().reason).toBe('blocked');blocker.name='window glass';expect(director.evaluate().ready).toBe(true);
  cup.setEnabled(false);const facade=MeshBuilder.CreateBox('MD 05 facade',{size:5},scene);facade.position.set(-10,2,-2.8);facade.computeWorldMatrix(true);expect(director.evaluate().ready).toBe(false);cup.setEnabled(true);
  director.rotate(800,0);director.update({mission:'rain_window',align:1},true,1,undefined,true);expect(director.evaluate().ready).toBe(false);
  director.update(undefined,false,1);expect(camera.position.equals(saved)).toBe(true);expect(avatar.isVisible).toBe(true);expect(root.position.equals(pose)).toBe(true);
  director.dispose();scene.dispose();engine.dispose();
 });
 it('does not apply a saved country seat to the library hub',()=>{
  const s=newTravel();s.kr.seated=true;expect(isTravelSeated(s)).toBe(false);s.mode='country';expect(isTravelSeated(s)).toBe(true);
 });
});
