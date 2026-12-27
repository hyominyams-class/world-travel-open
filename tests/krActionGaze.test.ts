import {describe,it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {ThirdPersonPlayer} from '../src/life/ThirdPersonPlayer';
import {TravelWorld} from '../src/travel/TravelWorld';

describe('Seoul first-person action gaze',()=>{
 it.each(['full','off'])('limits a 60 Hz action and its return without changing the exploration view (%s)',sensory=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('camera',Vector3.Zero(),scene);
  const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene),shadow=new ShadowGenerator(32,light);
  const player=new ThirdPersonPlayer(scene,camera,'gangnam',shadow,true);
  player.yaw=.7;player.pitch=.05;player.frameFirstPerson(.82);
  const world={player,camera,baseFov:.82,actionTime:0,alignTime:0,bridge:{sensory},reduceCameraMotion:true,fpLastForward:camera.getForwardRay(1).direction.clone(),fpGaze:undefined};
  const frame=Reflect.get(TravelWorld.prototype,'frameFirstPersonGaze');
  const request={id:'coat',kind:'clothe',seconds:2.4,nonce:1};
  let previous=camera.getForwardRay(1).direction.clone(),maxAngle=0,maxJump=0,position=camera.position.clone();
  try{
   for(let i=0;i<240;i++){
    world.actionTime=i/60;player.frameFirstPerson(.82);
    frame.call(world,i<144?request:undefined,undefined,false,1/60);
    const dir=camera.getForwardRay(1).direction.clone();
    maxAngle=Math.max(maxAngle,Math.acos(Math.max(-1,Math.min(1,Vector3.Dot(previous,dir))))*180/Math.PI);
    maxJump=Math.max(maxJump,Vector3.Distance(position,camera.position));previous=dir;position=camera.position.clone();world.fpLastForward=dir;
   }
   expect(maxAngle).toBeLessThanOrEqual(1.5001);expect(maxJump).toBe(0);
   expect(world.fpGaze).toBeUndefined();expect(player.yaw).toBe(.7);expect(player.pitch).toBe(.05);
   expect(Math.asin(previous.y)).toBeCloseTo(-.05,4);
  }finally{player.dispose();scene.dispose();engine.dispose();}
 });
});
