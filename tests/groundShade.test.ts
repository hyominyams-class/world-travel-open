import {describe,it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {inGroundShade} from '../src/life/groundShade';
import {updateVitality,freshVitality} from '../src/travel/comfort';
import {nearbyBench,plazaBenches} from '../src/travel/benchRest';
describe('visible ground shadow and resting',()=>{
 it('uses distant shadow casters at the feet, not a short ray above the head',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const building=MeshBuilder.CreateBox('building',{width:5,height:50,depth:8},scene);building.position.set(-25,25,0);building.computeWorldMatrix(true);
  const direction=new Vector3(1,-1,0).normalize(),feet=Vector3.Zero();
  expect(inGroundShade(scene,feet,direction,[building],new Set())).toBe(true);
  expect(inGroundShade(scene,new Vector3(0,0,12),direction,[building],new Set())).toBe(false);
  expect(inGroundShade(scene,feet,direction,[building],new Set([building]))).toBe(false);
  building.setEnabled(false);expect(inGroundShade(scene,feet,direction,[building],new Set())).toBe(false);
  scene.dispose();engine.dispose();
 });
 it('recovers while walking in shade and resting on a sunlit bench',()=>{
  const v={...freshVitality(),stamina:0,runLocked:true,low:true};const env={summer:true,winter:false,indoors:false,shade:true,fire:false,stationary:false,running:false,coat:false,gloves:false};
  expect(updateVitality(v,1,env).stamina).toBeGreaterThan(0);
  expect(updateVitality(v,1,{...env,shade:false,stationary:true,resting:true}).stamina).toBeGreaterThan(1);
  expect(updateVitality(v,1,{...env,shade:false,indoors:true,stationary:true}).heatExposure).toBe(0);
 });
 it('offers seats only at visible plaza benches',()=>{
  expect(plazaBenches).toHaveLength(12);
  for(const b of plazaBenches)expect(nearbyBench('cityhall',[b.x+b.faceX*.8,0,b.z])?.id).toBe(b.id);
  expect(nearbyBench('cityhall',[0,0,0])).toBeUndefined();expect(nearbyBench('cafe',[-27.74,0,24.8])).toBeUndefined();
 });
});
