import {Ray} from '@babylonjs/core/Culling/ray';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';

type Intersects=(ray:Ray,mesh:AbstractMesh)=>boolean;
type Indexed=(ray:Ray,mesh:AbstractMesh)=>boolean|undefined;
type Bounds=Map<AbstractMesh,{min:Vector3;max:Vector3;padding:number}>;
type Footprint={towardSun:Vector3;eligible:Set<AbstractMesh>;bounds?:Bounds};

/** Footprint samples around the feet; two hits mean shade. */
export const GROUND_SHADE_OFFSETS=[[0,0],[-.18,0],[.18,0],[0,-.18],[0,.18]] as const;
const SHADE_HITS=2;

function prepareFootprint(sunDirection:Vector3,casters:readonly AbstractMesh[],excluded:ReadonlySet<AbstractMesh>,filterWorldBounds:boolean):Footprint|undefined{
 const towardSun=sunDirection.negate().normalize();
 if(towardSun.y<=0)return;
 const eligible=new Set(casters.filter(mesh=>!excluded.has(mesh)&&mesh.isEnabled()&&mesh.isVisible&&mesh.visibility>0&&mesh.getTotalVertices()>0));
 const bounds=filterWorldBounds?new Map<AbstractMesh,{min:Vector3;max:Vector3;padding:number}>():undefined;
 if(bounds){
  const epsilon=Ray.Zero().epsilon;
  for(const mesh of eligible){
   // Native picking handles per-instance and deformed bounds itself.
   if(mesh.hasThinInstances||mesh.skeleton||mesh.morphTargetManager||mesh.bakedVertexAnimationManager||
      mesh.isWorldMatrixCameraDependent()||mesh.doNotSyncBoundingInfo||mesh.getVertexBuffer('position')?.isUpdatable())continue;
   mesh.computeWorldMatrix();
   const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
   const extent=Math.hypot(max.x-min.x,max.y-min.y,max.z-min.z);
   if(Number.isFinite(extent))bounds.set(mesh,{min,max,padding:Math.max(.002,extent*epsilon*2)});
  }
 }
 return {towardSun,eligible,bounds};
}

function footprintHit(scene:Scene,feet:Vector3,sample:number,{towardSun,eligible,bounds}:Footprint,intersects?:Intersects,indexed?:Indexed):boolean{
 const [x,z]=GROUND_SHADE_OFFSETS[sample];
 const origin=feet.add(new Vector3(x,.08,z));
 const ray=new Ray(origin,towardSun,300);
 const withinBounds=(mesh:AbstractMesh)=>{
  const box=bounds?.get(mesh);
  return !box||ray.intersectsBoxMinMax(box.min,box.max,box.padding);
 };
 if(intersects)return [...eligible].some(mesh=>intersects(ray,mesh));
 const screened=indexed?new Set<AbstractMesh>():undefined;
 if(indexed&&screened)for(const mesh of eligible){
  if(!withinBounds(mesh))continue;
  const match=indexed(ray,mesh);
  if(match)return true;
  if(match===false)screened.add(mesh);
 }
 return !!scene.pickWithRay(ray,mesh=>eligible.has(mesh)&&!screened?.has(mesh)&&withinBounds(mesh),true)?.hit;
}

/** Sample the shadow at the player's feet using the same casters and sun as rendering.
 * The player/held items never count as shelter. Two footprint samples avoid edge flicker. */
export function inGroundShade(scene:Scene,feet:Vector3,sunDirection:Vector3,casters:readonly AbstractMesh[],excluded:ReadonlySet<AbstractMesh>,
 intersects?:Intersects,filterWorldBounds=false,indexed?:Indexed):boolean {
 const footprint=prepareFootprint(sunDirection,casters,excluded,filterWorldBounds);
 if(!footprint)return false;
 let hits=0;
 for(let sample=0;sample<GROUND_SHADE_OFFSETS.length;sample++)if(footprintHit(scene,feet,sample,footprint,intersects,indexed)&&++hits>=SHADE_HITS)return true;
 return false;
}

export type GroundShadeQuery={scene:Scene;feet:Vector3;sunDirection:Vector3;casters:readonly AbstractMesh[];excluded:ReadonlySet<AbstractMesh>;
 intersects?:Intersects;filterWorldBounds?:boolean;indexed?:Indexed};

/** Phase 1-0 (`shadeSpread`): the same five footprint samples and two-hit rule as
 * inGroundShade, cast one per rendered frame between exposure ticks instead of all
 * in one frame. take() returns the finished decision; if the frames since the last
 * tick were too few, it casts the remaining samples immediately. */
export class GroundShadeSampler{
 private footprint?:Footprint;private sample=0;private hits=0;
 private decided?:boolean;
 /** Cast at most one footprint ray toward the next decision. */
 step(query:GroundShadeQuery){
  if(this.decided!==undefined)return;
  if(!this.footprint){
   const footprint=prepareFootprint(query.sunDirection,query.casters,query.excluded,query.filterWorldBounds??false);
   if(!footprint){this.decided=false;return;}
   this.footprint=footprint;this.sample=0;this.hits=0;
  }
  if(footprintHit(query.scene,query.feet,this.sample++,this.footprint,query.intersects,query.indexed)&&++this.hits>=SHADE_HITS)this.finish(true);
  else if(this.sample>=GROUND_SHADE_OFFSETS.length)this.finish(false);
 }
 /** The decision for this exposure tick; the next decision starts on the next step. */
 take(query:GroundShadeQuery):boolean{
  while(this.decided===undefined)this.step(query);
  const decided=this.decided;this.decided=undefined;return decided;
 }
 reset(){this.footprint=undefined;this.decided=undefined;this.sample=0;this.hits=0;}
 private finish(value:boolean){this.decided=value;this.footprint=undefined;}
}
