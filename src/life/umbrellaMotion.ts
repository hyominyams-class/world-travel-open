import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import data from './animations/umbrellaOpen.generated.json';

/** Approved Blender v2, sampled in the original avatar's glTF joint coordinates. */
export const umbrellaMotion = data;
export const UMBRELLA_OPEN_SECONDS = data.duration;
export function umbrellaSample(seconds:number) {
  const frame=Math.min(data.prop.length-1,Math.max(0,Number.isFinite(seconds)?seconds:0)*data.fps);
  const from=Math.floor(frame),to=Math.min(data.prop.length-1,from+1),mix=frame-from;
  return {from,to,mix,opening:data.prop[from][0]*(1-mix)+data.prop[to][0]*mix,
    runner:data.prop[from][1]*(1-mix)+data.prop[to][1]*mix};
}
const qa=new Quaternion(),qb=new Quaternion();
export function applyUmbrellaPose(nodes:ReadonlyMap<string,TransformNode>,seconds:number,freeLeftArm=false):void {
  const {from,to,mix}=umbrellaSample(seconds);
  for(const [name,frames] of Object.entries(data.tracks)) {
    if(freeLeftArm&&name.startsWith('Left'))continue;
    const node=nodes.get(name);if(!node)continue;
    Quaternion.FromArrayToRef(frames[from],0,qa);Quaternion.FromArrayToRef(frames[to],0,qb);
    node.rotationQuaternion??=Quaternion.Identity();
    Quaternion.SlerpToRef(qa,qb,mix,node.rotationQuaternion);
    node.computeWorldMatrix(true);
  }
}
