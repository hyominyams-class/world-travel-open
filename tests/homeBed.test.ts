import {describe,expect,it} from 'vitest';
import {HOME_BED_APPROACH,HOME_BED_POSE,isNearHomeBed} from '../src/travel/homeBed';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {ThirdPersonPlayer} from '../src/life/ThirdPersonPlayer';

describe('apartment bed interaction',()=>{
 it('accepts the authored bedside interaction radius without making the mattress walkable',()=>{
  expect(isNearHomeBed([HOME_BED_APPROACH.x,0,HOME_BED_APPROACH.z])).toBe(true);
  expect(isNearHomeBed([0,0,.9])).toBe(false);
  expect(HOME_BED_POSE.x).toBeGreaterThan(HOME_BED_APPROACH.x);
  expect(HOME_BED_POSE.y).toBeGreaterThan(.7);
 });
 it('rests face-up with the head toward the pillow even after a movement sample, then restores upright',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
  const player=new ThirdPersonPlayer(scene,new UniversalCamera('camera',Vector3.Zero(),scene),'apartment',{addShadowCaster(){}} as unknown as ShadowGenerator);
  try{
   player.root.rotation.y=.74;player.setBedPose(1);
   player.animate(.1,{x:2,z:1},true,false);
   const matrix=player.root.computeWorldMatrix(true);
   const face=Vector3.TransformNormal(new Vector3(0,0,-1),matrix),head=Vector3.TransformNormal(Vector3.Up(),matrix);
   expect(face.y).toBeCloseTo(1);expect(head.z).toBeCloseTo(-1);expect(head.x).toBeCloseTo(0);
   player.setBedPose(0);
   expect(Vector3.TransformNormal(Vector3.Up(),player.root.computeWorldMatrix(true)).y).toBeCloseTo(1);
  }finally{player.dispose();scene.dispose();engine.dispose();}
 });
});
