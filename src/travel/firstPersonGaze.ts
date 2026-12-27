import {Vector3} from '@babylonjs/core/Maths/math.vector';

/** Shared action/return damping; each world authors its own desired direction. */
export class FirstPersonGaze {
 private fpGaze?:{dir:Vector3;returning:boolean;seconds:number};
 private fpGazeNonce?:number;
 private fpLastForward?:Vector3;
 constructor(forward?:Vector3){this.remember(forward);}
 get lastForward(){return this.fpLastForward;}
 remember(forward?:Vector3){this.fpLastForward=forward?.clone();}
 clear(){this.fpGaze=undefined;this.fpGazeNonce=undefined;}
 update({nonce,driven,desired,dt}: {nonce?:number;driven:boolean;desired:Vector3;eye:Vector3;dt:number}):Vector3|undefined {
  if(driven&&nonce!==this.fpGazeNonce){this.fpGaze={dir:(this.fpLastForward??desired).clone(),returning:false,seconds:0};this.fpGazeNonce=nonce;}
  if(!driven&&this.fpGaze&&!this.fpGaze.returning){this.fpGaze.returning=true;this.fpGaze.seconds=0;this.fpGazeNonce=undefined;}
  if(!this.fpGaze)return undefined;
  const radians=Math.PI/180,gaze=this.fpGaze,yaw=Math.atan2(gaze.dir.x,-gaze.dir.z),currentPitch=Math.asin(Math.max(-1,Math.min(1,gaze.dir.y)));
  const wantYaw=Math.atan2(desired.x,-desired.z),yawDelta=Math.atan2(Math.sin(wantYaw-yaw),Math.cos(wantYaw-yaw));
  const pitchDelta=Math.asin(Math.max(-1,Math.min(1,desired.y)))-currentPitch,angle=Math.hypot(yawDelta,pitchDelta);
  const amount=Math.min(90*radians*dt,angle*(1-Math.exp(-dt/.12)));
  if(angle>1e-6&&amount>0){const nextYaw=yaw+yawDelta*amount/angle,nextPitch=currentPitch+pitchDelta*amount/angle;gaze.dir.set(Math.sin(nextYaw)*Math.cos(nextPitch),Math.sin(nextPitch),-Math.cos(nextYaw)*Math.cos(nextPitch));}
  if(gaze.returning)gaze.seconds+=dt;
  const direction=gaze.dir.clone();
  if(gaze.returning&&angle<.2*radians)this.clear();
  return direction;
 }
}
