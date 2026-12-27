import { Matrix,Quaternion,Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import palms from './animations/contactRig.generated.json';

export interface ContactTargets {right?:Vector3;left?:Vector3;crouch?:number;lean?:number;
  /** 0..1: the right palm lies open on the target (see OpenHand); the IK still aims the wrist. */
  openHand?:number;}
export interface RestTransform {position:Vector3;rotation:Quaternion;}
function axes(direction:Vector3,normal:Vector3):Quaternion {
  const x=direction.normalizeToNew(),y=normal.normalizeToNew(),z=Vector3.Cross(x,y).normalize();
  const matrix=Matrix.Identity();Matrix.FromXYZAxesToRef(x,y,z,matrix);return Quaternion.FromRotationMatrix(matrix);
}
function setWorldRotation(node:TransformNode,world:Quaternion):void {
  const parent=Quaternion.Identity();(node.parent as TransformNode|null)?.computeWorldMatrix(true).decompose(undefined,parent);
  node.rotationQuaternion=parent.conjugate().multiply(world);node.computeWorldMatrix(true);
}
/** Forward waist bend in radians, shared by the spine chain about the actor's lateral axis.
 * Apply before solvePalm so the shoulders carry the arms toward the object. */
export function bendWaist(nodes:ReadonlyMap<string,TransformNode>,chain:readonly string[],actor:TransformNode,angle:number):void {
  const forward=Vector3.TransformNormal(new Vector3(0,0,-1),actor.computeWorldMatrix(true));forward.y=0;
  const bones=chain.map(name=>nodes.get(name)).filter((node):node is TransformNode=>!!node?.rotationQuaternion&&!!node.parent);
  if(angle<=0||!bones.length||forward.lengthSquared()<1e-8)return;
  forward.normalize();const share=angle/bones.length,up=Vector3.Up(),bent=up.scale(Math.cos(share)).add(forward.scale(Math.sin(share)));
  for(const node of bones){
    // Rotations about one world axis commute, so chain order does not change the result.
    const inverse=(node.parent as TransformNode).computeWorldMatrix(true).clone().invert();
    const delta=Quaternion.Identity();Quaternion.FromUnitVectorsToRef(Vector3.TransformNormal(up,inverse).normalize(),Vector3.TransformNormal(bent,inverse).normalize(),delta);
    node.rotationQuaternion=delta.multiply(node.rotationQuaternion!);
  }
  const top=bones.find(node=>!bones.some(other=>other!==node&&node.isDescendantOf(other)))??bones[0];
  top.computeWorldMatrix(true);for(const node of top.getDescendants(false))(node as TransformNode).computeWorldMatrix?.(true);
}
/** Two-bone solve with a stable elbow plane and the wrist following the forearm.
 * Targets are actual palm centres, not wrist origins. Source clips stay unchanged. */
export function solvePalm(nodes:ReadonlyMap<string,TransformNode>,rest:ReadonlyMap<string,RestTransform>,side:'Right'|'Left',target:Vector3,actor:TransformNode,calibrated=true,allowStraight=false):number {
  const upper=nodes.get(side+'Arm'),fore=nodes.get(side+'ForeArm'),hand=nodes.get(side+'Hand');
  if(!upper||!fore||!hand)return Infinity;
  for(const node of [upper,fore,hand]){const r=rest.get(node.name.replace(/^mixamorig:/,''));if(r){node.rotationQuaternion=r.rotation.clone();node.position.copyFrom(r.position);}node.computeWorldMatrix(true);}
  const shoulder=upper.getAbsolutePosition().clone(),elbow=fore.getAbsolutePosition().clone(),wrist=hand.getAbsolutePosition().clone();
  const r1=elbow.subtract(shoulder),r2=wrist.subtract(elbow);let normal=Vector3.Cross(r1,r2);
  if(normal.lengthSquared()<1e-10){if(!allowStraight)return Infinity;normal=Vector3.Cross(r1,Vector3.TransformNormal(Vector3.Forward(),actor.computeWorldMatrix(true)));if(normal.lengthSquared()<1e-10)return Infinity;}
  const base=[upper,fore,hand].map(node=>{const q=Quaternion.Identity();node.getWorldMatrix().decompose(undefined,q);return q;});
  const b1=axes(r1,normal),b2=axes(r2,normal),l1=r1.length(),l2=r2.length();
  const model=upper.getScene().getTransformNodeByName('Player avatar');
  const pole=Vector3.TransformNormal(new Vector3(side==='Right'?-.25:.25,-1,-.05),model?.computeWorldMatrix(true)??actor.computeWorldMatrix(true)).normalize();
  const offset=calibrated?Vector3.FromArray(palms[side]):new Vector3(0,7,0);
  let goal=target.clone();
  const solve=(w:Vector3)=>{
    const dir=w.subtract(shoulder).normalize(),distance=Vector3.Distance(w,shoulder),d=Math.max(Math.abs(l1-l2)+.002,Math.min(l1+l2-.008,distance));
    const plane=pole.subtract(dir.scale(Vector3.Dot(pole,dir))).normalize();
    const along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
    const e=shoulder.add(dir.scale(along)).add(plane.scale(height)),end=shoulder.add(dir.scale(d));
    const t1=e.subtract(shoulder),t2=end.subtract(e),n=Vector3.Cross(t1,t2);
    const q1=axes(t1,n).multiply(b1.conjugate()),q2=axes(t2,n).multiply(b2.conjugate());
    setWorldRotation(upper,q1.multiply(base[0]));setWorldRotation(fore,q2.multiply(base[1]));setWorldRotation(hand,q2.multiply(base[2]));
  };
  for(let i=0;i<5;i++){solve(goal);const centre=Vector3.TransformCoordinates(offset,hand.getWorldMatrix());goal.addInPlace(target.subtract(centre).scale(.85));}
  solve(goal);return Vector3.Distance(target,Vector3.TransformCoordinates(offset,hand.getWorldMatrix()));
}
