import {CascadedShadowGenerator} from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import type {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import type {Geometry} from '@babylonjs/core/Meshes/geometry';
import type {Material} from '@babylonjs/core/Materials/material';
import type {Effect} from '@babylonjs/core/Materials/effect';
import type {VertexBuffer} from '@babylonjs/core/Buffers/buffer';

type Entry={effect:Effect;geometry:Geometry;material:Material;positionBuffer:VertexBuffer;normalBuffer:VertexBuffer|null;normalBias:number;depthClamp:boolean;textureType:number;nonUniformScaling:boolean;vertices:number;indices:number};
type ClipPlanes={clipPlane:unknown;clipPlane2:unknown;clipPlane3:unknown;clipPlane4:unknown;clipPlane5:unknown;clipPlane6:unknown};
const clipped=(value:ClipPlanes)=>!!(value.clipPlane||value.clipPlane2||value.clipPlane3||value.clipPlane4||value.clipPlane5||value.clipPlane6);

/** Reuse the already compiled depth effect for immutable opaque scenery meshes.
 * Per-draw uniforms, wind/weather updates, geometry and casting stay native.
 * Every dynamic/alpha/custom path still executes Babylon's full readiness check.
 */
export class StaticCascadeShadows extends CascadedShadowGenerator {
 private readiness=new WeakMap<SubMesh,Map<number,Entry>>();
 private removeContextObserver:()=>void;
 constructor(mapSize:number,light:DirectionalLight){
  super(mapSize,light);
  this.customAllowRendering=sub=>!sub.getEffectiveMesh().metadata?.queryOnly;
  const engine=this._scene.getEngine(),observer=engine.onContextRestoredObservable.add(()=>{this.readiness=new WeakMap();});
  this.removeContextObserver=()=>engine.onContextRestoredObservable.remove(observer);
 }
 override isReady(sub:SubMesh,useInstances:boolean,isTransparent:boolean):boolean{
  const mesh=sub.getMesh(),material=sub.getMaterial(),scene=this._scene;
  if(!(mesh instanceof Mesh)||sub.getRenderingMesh()!==mesh||sub.getEffectiveMesh()!==mesh||!mesh.isWorldMatrixFrozen||mesh.skeleton||mesh.morphTargetManager||mesh.bakedVertexAnimationManager||mesh.hasInstances||mesh.hasThinInstances||useInstances||isTransparent||!material||material.fillMode!==0||material.shadowDepthWrapper||material.needAlphaTestingForMesh(mesh)||material.needAlphaBlendingForMesh(mesh)||clipped(material)||clipped(scene)||this.customShaderOptions||!this.usePercentageCloserFiltering)return super.isReady(sub,useInstances,isTransparent);
  const geometry=mesh.geometry,positionBuffer=mesh.getVertexBuffer('position'),normalBuffer=mesh.getVertexBuffer('normal');
  if(!geometry||!positionBuffer||positionBuffer.isUpdatable()||normalBuffer?.isUpdatable())return super.isReady(sub,useInstances,isTransparent);
  const pass=scene.getEngine().currentRenderPassId,entries=this.readiness.get(sub),previous=entries?.get(pass),effect=sub.effect;
  if(previous&&previous.effect===effect&&previous.geometry===geometry&&previous.material===material&&previous.positionBuffer===positionBuffer&&previous.normalBuffer===normalBuffer&&previous.normalBias===this.normalBias&&previous.depthClamp===this.depthClamp&&previous.textureType===this._textureType&&previous.nonUniformScaling===mesh.nonUniformScaling&&previous.vertices===mesh.getTotalVertices()&&previous.indices===mesh.getTotalIndices()&&effect?.isReady()){
   // Native isReady clears this before checking an opaque effect. Preserve that
   // side effect even when the preceding caster used an opacity texture.
   this._opacityTexture=null;return true;
  }
  const ready=super.isReady(sub,useInstances,isTransparent),prepared=sub.effect;
  if(ready&&prepared){
   const target=entries??new Map<number,Entry>();if(!entries)this.readiness.set(sub,target);
   target.set(pass,{effect:prepared,geometry,material,positionBuffer,normalBuffer,normalBias:this.normalBias,depthClamp:this.depthClamp,textureType:this._textureType,nonUniformScaling:mesh.nonUniformScaling,vertices:mesh.getTotalVertices(),indices:mesh.getTotalIndices()});
  }
  return ready;
 }
 override dispose():void{this.removeContextObserver?.();this.readiness=new WeakMap();super.dispose();}
}
