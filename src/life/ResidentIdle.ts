import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';

function ease(x:number){
 const t=Math.min(1,Math.max(0,x));
 return t*t*(3-2*t);
}

// The two rigs use different bone axes. Apply the same small turn in rig space
// to the upper body and all independently keyed props, leaving the legs alone.
export class ResidentIdle{
 private readonly hips:TransformNode;
 private readonly spine:TransformNode;
 private readonly head:TransformNode;
 private readonly headParents:TransformNode[]=[];
 private readonly props:TransformNode[];
 /** Upper arms with their parent chains, when no prop is keyed to the hands. */
 private readonly arms:{node:TransformNode;parents:TransformNode[]}[]=[];
 private readonly swing=Quaternion.Identity();
 private readonly delta=Quaternion.Identity();
 private readonly turn=Quaternion.Identity();
 private readonly chain=Quaternion.Identity();
 private readonly inverse=Quaternion.Identity();
 private readonly local=Quaternion.Identity();
 private readonly pivot=Vector3.Zero();
 private readonly rise=Vector3.Zero();
 private readonly offset=Vector3.Zero();
 private seed=0;

 constructor(rig:TransformNode){
  const children=rig.getChildTransformNodes(true);
  this.hips=children.find(n=>n.name.endsWith('Hips'))!;
  this.spine=this.hips.getChildTransformNodes(true).find(n=>n.name.endsWith('Spine'))!;
  this.head=this.spine.getChildTransformNodes().find(n=>n.name.endsWith('Head'))!;
  for(let n=this.head.parent;n&&n!==rig;n=n.parent)this.headParents.unshift(n as TransformNode);
  this.props=children.filter(n=>/(?:Accessory(?:\.001)?|Camera|Strap\d+\.[LR])$/.test(n.name)&&n.rotationQuaternion);
  const handsFree=!children.some(n=>!n.name.endsWith('Hips')&&!n.name.includes('SeoulLOD'));
  if(handsFree)for(const side of ['UpperArm.L','UpperArm.R','LeftArm','RightArm']){
   const node=this.spine.getChildTransformNodes().find(n=>n.name.endsWith(side)&&n.rotationQuaternion);
   if(!node)continue;
   const parents:TransformNode[]=[];
   for(let n=node.parent;n&&n!==rig;n=n.parent)parents.unshift(n as TransformNode);
   this.arms.push({node,parents});
  }
  this.bind(rig.name);
 }
 bind(name:string){
  let hash=2166136261;
  for(let i=0;i<name.length;i++)hash=Math.imul(hash^name.charCodeAt(i),16777619);
  this.seed=((hash^(hash>>>16))>>>0)/4294967296;
 }
 private rotateJoint(node:TransformNode,parent:Quaternion,delta:Quaternion){
  parent.conjugateToRef(this.inverse);
  this.inverse.multiplyToRef(delta,this.local);
  this.local.multiplyInPlace(parent);
  this.local.multiplyToRef(node.rotationQuaternion!,node.rotationQuaternion!);
 }
 apply(time:number,clip:string){
  const seed=this.seed;
  const t=time+seed*31;
  const breath=Math.sin(t*(1.33+.33*seed));
  // Settle over one leg, pause for a while, then shift to the other side.
  const beat=t/(4.2+1.6*seed);
  const side=Math.floor(beat)%2===0?1:-1;
  const shift=side*(2*ease((beat%1)/.38)-1);
  const looking=clip.endsWith('Look');
  const shooting=clip.endsWith('Photo');
  const quiet=shooting ? .12 : looking ? 1 : .68;
  const glanceTime=(t+1.1)%(6.2+2.4*seed);
  const glance=ease(glanceTime/.68)*(1-ease((glanceTime-2.2)/.93))*
    (Math.floor((t+1.1)/(6.2+2.4*seed))%2===0?1:-1);
  const sway=quiet*(shift*.044+.007*Math.sin(t*1.13));
  const yaw=quiet*(.05*shift+.02*Math.sin(.77*t)+glance*(looking ? .14 : .06));
  Quaternion.RotationYawPitchRollToRef(yaw,quiet*(.011*breath+.005*Math.sin(t*.8)),sway,this.delta);
  const hips=this.hips.rotationQuaternion!;
  this.spine.position.rotateByQuaternionToRef(hips,this.pivot);
  this.pivot.addInPlace(this.hips.position);
  this.rise.set(0,.0027*breath*quiet,0);
  this.rotateJoint(this.spine,hips,this.delta);
  this.rise.rotateByQuaternionToRef(this.inverse,this.offset);
  this.spine.position.addInPlace(this.offset);
  for(const prop of this.props){
   prop.position.subtractToRef(this.pivot,this.offset);
   this.offset.rotateByQuaternionToRef(this.delta,prop.position);
   prop.position.addInPlace(this.pivot).addInPlace(this.rise);
   this.delta.multiplyToRef(prop.rotationQuaternion!,prop.rotationQuaternion!);
  }
  if(shooting)return;
  const interest=looking ? .42 : clip.endsWith('Idle') ? .3 : clip.endsWith('CheckPhone') ? .025 : .15;
  Quaternion.RotationYawPitchRollToRef(interest*glance+.021*Math.sin(t*.97),
    .016*Math.sin(t*1.18)+.026*glance,-.65*sway,this.turn);
  this.chain.set(0,0,0,1);
  for(const joint of this.headParents)this.chain.multiplyInPlace(joint.rotationQuaternion!);
  this.rotateJoint(this.head,this.chain,this.turn);
  if(!looking&&!clip.endsWith('Idle'))return;
  // Loose arms drift with the breath and the weight shift instead of hanging still.
  for(const [i,{node,parents}] of this.arms.entries()){
   const side=i%2===0?1:-1;
   Quaternion.RotationYawPitchRollToRef(0,.05*Math.sin(t*.83+i*2.1)+.035*shift*side+.012*breath,0,this.swing);
   this.chain.set(0,0,0,1);
   for(const joint of parents)this.chain.multiplyInPlace(joint.rotationQuaternion!);
   this.rotateJoint(node,this.chain,this.swing);
  }
 }
}
