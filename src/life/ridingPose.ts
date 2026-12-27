import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {RestTransform} from './contactIK';

export interface RidingTargets{seat:Vector3;leftHand:Vector3;rightHand:Vector3;leftFoot:Vector3;rightFoot:Vector3;yaw:number;blend:number;
 /** Mount body sway in radians; the first-person lens leans with it. */
 roll?:number;pitch?:number;}
export const riderRigProfiles={
 woman:{spine:['Spine','Spine1','Spine2'],neck:'Neck'},
 man:{spine:['Spine02','Spine01','Spine'],neck:'neck'},
} as const;
const axes=(direction:Vector3,normal:Vector3)=>{const x=direction.normalizeToNew(),z=Vector3.Cross(x,normal).normalize(),y=Vector3.Cross(z,x).normalize(),matrix=Matrix.Identity();Matrix.FromXYZAxesToRef(x,y,z,matrix);return Quaternion.FromRotationMatrix(matrix);};
function worldRotation(node:TransformNode,q:Quaternion){const parent=Quaternion.Identity();(node.parent as TransformNode|null)?.computeWorldMatrix(true).decompose(undefined,parent);node.rotationQuaternion=parent.conjugate().multiply(q);node.computeWorldMatrix(true);}
/** Two-bone world-space leg solve; original skin, bone lengths and rest axes are preserved. */
export function solveRiderLeg(nodes:ReadonlyMap<string,TransformNode>,rest:ReadonlyMap<string,RestTransform>,side:'Left'|'Right',target:Vector3,actor:TransformNode):number{
 const upper=nodes.get(side+'UpLeg'),lower=nodes.get(side+'Leg'),foot=nodes.get(side+'Foot');if(!upper||!lower||!foot)return Infinity;
 for(const n of [upper,lower,foot]){const r=rest.get(n.name.replace(/^mixamorig:/,''));if(r){n.position.copyFrom(r.position);n.rotationQuaternion=r.rotation.clone();}n.computeWorldMatrix(true);}
 const a=upper.getAbsolutePosition().clone(),b=lower.getAbsolutePosition().clone(),c=foot.getAbsolutePosition().clone(),r1=b.subtract(a),r2=c.subtract(b),l1=r1.length(),l2=r2.length();
 // Bend the knees forward while keeping the feet on the saddle supports.
 const pole=Vector3.TransformNormal(new Vector3(side==='Left'?-.12:.12,0,-1),actor.computeWorldMatrix(true)).normalize();
 let normal=Vector3.Cross(r1,r2);if(normal.lengthSquared()<1e-9)normal=Vector3.Cross(r1,pole);if(normal.lengthSquared()<1e-9)return Infinity;
 const originals=[upper,lower,foot].map(n=>{const q=Quaternion.Identity();n.getWorldMatrix().decompose(undefined,q);return q;});
 const base1=axes(r1,normal),base2=axes(r2,normal),delta=target.subtract(a),dir=delta.normalizeToNew(),distance=Math.max(Math.abs(l1-l2)+.001,Math.min(l1+l2-.003,delta.length()));
 let plane=pole.subtract(dir.scale(Vector3.Dot(pole,dir)));if(plane.lengthSquared()<1e-8)plane=Vector3.Cross(dir,Vector3.Up());plane.normalize();
 const along=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-along*along));
 const knee=a.add(dir.scale(along)).add(plane.scale(height)),end=a.add(dir.scale(distance)),d1=knee.subtract(a),d2=end.subtract(knee),n=Vector3.Cross(d1,d2);
 worldRotation(upper,axes(d1,n).multiply(base1.conjugate()).multiply(originals[0]));
 worldRotation(lower,axes(d2,n).multiply(base2.conjugate()).multiply(originals[1]));
 worldRotation(foot,originals[2]);return Vector3.Distance(target,foot.getAbsolutePosition());
}
