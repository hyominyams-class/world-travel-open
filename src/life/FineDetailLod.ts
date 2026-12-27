import '@babylonjs/core/Culling/ray';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Scene} from '@babylonjs/core/scene';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type {Matrix} from '@babylonjs/core/Maths/math.vector';
import {Vector3} from '@babylonjs/core/Maths/math.vector';

// Never classify whole facades, glazing, signs, vegetation or interactive props.
export function isFineStaticDetail(mesh:AbstractMesh):mesh is Mesh{
 const m=mesh.material;
 return mesh instanceof Mesh&&mesh.isWorldMatrixFrozen&&!mesh.hasInstances&&!mesh.hasThinInstances&&
  !mesh.skeleton&&!mesh.morphTargetManager&&!mesh.bakedVertexAnimationManager&&!mesh.actionManager&&
  mesh.billboardMode===0&&!mesh.getLODLevels().length&&!mesh.metadata?.renderLod&&!!m&&
  ['PBRMaterial','StandardMaterial'].includes(m.getClassName())&&!m.shadowDepthWrapper&&
  !m.needAlphaBlendingForMesh(mesh)&&!m.needAlphaTestingForMesh(mesh)&&
  /window[ _-]*(trim|frame)|mullion|door[ _-]*handle|\bbolt\b|\bscrew\b/i.test(m.name+' '+mesh.name)&&
  !/leaf|foliage|tree|grass|sign|lamp|glow/i.test(m.name+' '+mesh.name);
}
/** Orthographic shadow footprint in texels, conservatively enclosing the sphere. */
export function shadowDetailPixels(radius:number,matrix:Matrix,size:number):number{
 const m=matrix.m;
 // Perspective and invalid matrices retain the original caster.
 if(m[3]!==0||m[7]!==0||m[11]!==0||m[15]!==1)return Infinity;
 const p=radius*size*Math.max(Math.hypot(m[0],m[4],m[8]),Math.hypot(m[1],m[5],m[9]));
 return Number.isFinite(p)?p:Infinity;
}
export class FineDetailLod {
 private entries:{mesh:Mesh;mask:number;hidden:boolean}[];
 private members:Set<AbstractMesh>;
 private last=-Infinity;private original=false;private unbind:()=>void=()=>{};
 private cameraPosition=new Vector3(Infinity,Infinity,Infinity);private direction=new Vector3();
 private projection=0;private before;private disposed=false;
 constructor(private scene:Scene,meshes:readonly AbstractMesh[]){
  this.entries=meshes.filter(isFineStaticDetail).filter(m=>m.layerMask!==0).map(mesh=>({mesh,mask:mesh.layerMask,hidden:false}));
  this.members=new Set(this.entries.map(e=>e.mesh));
  this.before=scene.onBeforeRenderObservable.add(()=>this.update());
  scene.onDisposeObservable.addOnce(()=>this.dispose());
 }
 setOriginal(value:boolean){if(this.original!==value){this.original=value;this.update(true);}}
 update(force=false){
  if(this.disposed||!this.entries.length)return;
  const camera=this.scene.activeCamera;if(!camera)return;
  const now=performance.now(),projection=Math.abs(camera.getProjectionMatrix().m[5])*this.scene.getEngine().getRenderHeight()/2;
  const v=camera.getViewMatrix().m,turn=(v[2]-this.direction.x)**2+(v[6]-this.direction.y)**2+(v[10]-this.direction.z)**2;
  if(!force&&now-this.last<100&&projection===this.projection&&turn<.0001&&Vector3.DistanceSquared(camera.globalPosition,this.cameraPosition)<1)return;
  this.last=now;this.projection=projection;this.cameraPosition.copyFrom(camera.globalPosition);this.direction.set(v[2],v[6],v[10]);
  const forward=camera.getForwardRay().direction;
  for(const e of this.entries){
   const m=e.mesh;if(m.isDisposed()||!m.isEnabled())continue;
   if(!e.hidden&&m.layerMask!==e.mask){e.mask=m.layerMask;continue;}
   if(e.hidden&&m.layerMask!==0){e.mask=m.layerMask;e.hidden=false;}
   const sphere=m.getBoundingInfo().boundingSphere,p=sphere.centerWorld,c=camera.globalPosition;
   const depth=(p.x-c.x)*forward.x+(p.y-c.y)*forward.y+(p.z-c.z)*forward.z-sphere.radiusWorld;
   const size=camera.mode===1?2*sphere.radiusWorld*projection:2*sphere.radiusWorld*projection/Math.max(.01,depth);
   const hide=!this.original&&isFineStaticDetail(m)&&m.visibility===1&&depth>8&&size<(e.hidden?1:.85);
   if(hide!==e.hidden){m.layerMask=hide?0:e.mask;e.hidden=hide;}
  }
 }
 bind(shadow:ShadowGenerator){
  this.unbind();const map=shadow.getShadowMap();if(!map)return;
  let layer=0;const observer=map.onBeforeRenderObservable.add(i=>layer=i);
  const previous=shadow.customAllowRendering;
  const allow:NonNullable<ShadowGenerator['customAllowRendering']>=sub=>{
   if(previous&&!previous(sub))return false;
   const mesh=sub.getEffectiveMesh();
   if(this.original||!this.members.has(mesh)||!isFineStaticDetail(mesh)||mesh.visibility!==1)return true;
   const cascaded=shadow as ShadowGenerator&{getCascadeTransformMatrix?:(layer:number)=>Matrix};
   const matrix=cascaded.getCascadeTransformMatrix?.(layer)??shadow.getTransformMatrix();
   // Include normal bias so a nominally tiny displaced caster is not lost.
   return shadowDetailPixels(mesh.getBoundingInfo().boundingSphere.radiusWorld+Math.abs(shadow.normalBias),matrix,map.getSize().width)>=.85;
  };
  shadow.customAllowRendering=allow;
  this.unbind=()=>{map.onBeforeRenderObservable.remove(observer);if(shadow.customAllowRendering===allow)shadow.customAllowRendering=previous;this.unbind=()=>{};};
 }
 get stats(){return {parts:this.entries.length,hidden:this.entries.filter(e=>e.hidden).length,original:this.original};}
 dispose(){if(this.disposed)return;this.disposed=true;this.unbind();this.scene.onBeforeRenderObservable.remove(this.before);for(const e of this.entries)if(e.hidden&&!e.mesh.isDisposed()&&e.mesh.layerMask===0)e.mesh.layerMask=e.mask;}
}
