import {describe,it,expect}from'vitest';
import {NullEngine}from'@babylonjs/core/Engines/nullEngine';
import {Scene}from'@babylonjs/core/scene';
import {UniversalCamera}from'@babylonjs/core/Cameras/universalCamera';
import {Vector3}from'@babylonjs/core/Maths/math.vector';
import {TransformNode}from'@babylonjs/core/Meshes/transformNode';
import {MeshBuilder}from'@babylonjs/core/Meshes/meshBuilder';
import {PhotoDirector}from'../src/travel/PhotoDirector';
import type {ThirdPersonPlayer}from'../src/life/ThirdPersonPlayer';
import {readFileSync}from'node:fs';
describe('Photo navigation anchor',()=>{
 it('aims at the protected oasis palm from the actual walking photo point',()=>{
  const meta=JSON.parse(readFileSync('public/assets/egypt/siwa.json','utf8'));
  const palm=meta.egyptTrees.find((t:{prefix:string})=>t.prefix==='EG Oasis Palm Photo');
  const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
  const camera=new UniversalCamera('Photo lens',Vector3.Zero(),scene);scene.activeCamera=camera;
  const root=new TransformNode('Photographer',scene);root.position.set(24,0,-45);
  const player={position:root.position,root,meshes:[],restoreCameraOcclusion:()=>{}}as unknown as ThirdPersonPlayer;
  const trunk=MeshBuilder.CreateCylinder('EG Oasis Palm Photo trunk',{height:8,diameter:.6},scene);trunk.position.set(palm.position[0],4,palm.position[2]);trunk.computeWorldMatrix(true);
  const director=new PhotoDirector(scene,camera,player,'eg_siwa');director.update({mission:'eg_oasis_farm',align:1},false,1,undefined,true);
  expect(director.evaluate()).toMatchObject({ready:true,reason:'ready'});expect(root.position.asArray()).toEqual([24,0,-45]);
  director.dispose();scene.dispose();engine.dispose();
 });
 it('allows a reachable camel photo at the edge while the saddle-mounted body lies outside the radius',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
  const camera=new UniversalCamera('Photo lens',Vector3.Zero(),scene);scene.activeCamera=camera;
  const root=new TransformNode('Test rider',scene),body=new Vector3(29.2529296875,1.5924626541,-11.5891914368),camel=new Vector3(29.0032731111,0,-11.7329456528);
  const player={position:body,root,meshes:[],riding:true,restoreCameraOcclusion:()=>{},eyePosition:()=>body.add(new Vector3(0,1.6,0))}as unknown as ThirdPersonPlayer;
  const subject=MeshBuilder.CreateBox('EG Pyramid Khufu test',{size:12},scene);subject.position.set(-90,66,-310);subject.computeWorldMatrix(true);
  const defaultDirector=new PhotoDirector(scene,camera,player,'eg_giza');defaultDirector.update({mission:'eg_pyramids',align:1},false,1);
  expect(defaultDirector.evaluate().reason).toBe('position');defaultDirector.dispose();
  const ridingDirector=new PhotoDirector(scene,camera,player,'eg_giza',()=>camel);ridingDirector.update({mission:'eg_pyramids',align:1},false,1);
  expect(ridingDirector.evaluate().ready).toBe(true);
  expect(player.position.asArray()).toEqual(body.asArray());expect(camel.y).toBe(0);
  ridingDirector.dispose();scene.dispose();engine.dispose();
 });
});
