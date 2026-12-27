interface GroundPoint {x:number;z:number;}
/** Keep background people clear of the actor and the camera-to-actor corridor. */
export function blocksClothingView(person:GroundPoint,camera:GroundPoint,actor:GroundPoint):boolean {
 if(Math.hypot(person.x-actor.x,person.z-actor.z)<1.7)return true;
 const x=actor.x-camera.x,z=actor.z-camera.z,length=x*x+z*z;
 const t=length>1e-8?((person.x-camera.x)*x+(person.z-camera.z)*z)/length:0;
 if(t<0||t>1)return false;
 return Math.hypot(person.x-camera.x-x*t,person.z-camera.z-z*t)<.85;
}
