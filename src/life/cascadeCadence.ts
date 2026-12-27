import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {CascadedShadowGenerator} from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture';

/** Largest NDC shift of the far slice between the stale and the fresh cascade that
 * still reuses the stale layer: 0.5% of its width (about 0.6m at 120m). */
export const FAR_CASCADE_SHIFT=.01;

/** True when the corners of the current far slice land within `shift` NDC of where
 * the fresh cascade puts them, so last frame's depth layer still covers what is on
 * screen. The fresh fit places corners on its own edge, so a guard band inside the
 * stale layer would reject even a still camera. */
export function staleCascadeHolds(corners:readonly Vector3[],stale:Matrix,fresh:Matrix,shift=FAR_CASCADE_SHIFT,a=new Vector3(),b=new Vector3()):boolean{
 if(!corners.length)return false;
 for(const corner of corners){
  Vector3.TransformCoordinatesToRef(corner,stale,a);Vector3.TransformCoordinatesToRef(corner,fresh,b);
  if(!(Math.abs(a.x-b.x)<=shift&&Math.abs(a.y-b.y)<=shift))return false;
 }
 return true;
}

type Internals={_numCascades:number;_viewMatrices:Matrix[];_projectionMatrices:Matrix[];_transformMatrices:Matrix[];
 _transformMatricesAsArray:Float32Array;_frustumCornersWorldSpace:Vector3[][];_cascadeMinExtents:Vector3[];_cascadeMaxExtents:Vector3[]};

/** 2-4 (`farCascadeAlternate`): draw the far cascade on every other frame. On a
 * skipped frame the far layer keeps last frame's depth and its light matrix is
 * restored with it, so lookups stay aligned; casters there update at 15Hz. A
 * frame is never skipped twice in a row or when the far slice has shifted in
 * it (fast turns, teleports, sun moves). Call after the generator is configured:
 * Babylon clears the map observers when cascades are re-initialised. */
export function alternateFarCascade(shadow:CascadedShadowGenerator):{dispose():void;readonly skipped:number}{
 const csm=shadow as unknown as Internals,map=shadow.getShadowMap() as RenderTargetTexture|null;
 const result={dispose(){},skipped:0};
 if(!map||csm._numCascades<2)return result;
 const far=csm._numCascades-1,a=new Vector3(),b=new Vector3();
 const saved={view:new Matrix(),projection:new Matrix(),transform:new Matrix(),array:new Float32Array(16),min:new Vector3(),max:new Vector3()};
 let stored=false,skip=false,skippedLast=false,layer=0;
 const save=()=>{
  saved.view.copyFrom(csm._viewMatrices[far]);saved.projection.copyFrom(csm._projectionMatrices[far]);saved.transform.copyFrom(csm._transformMatrices[far]);
  saved.array.set(csm._transformMatricesAsArray.subarray(far*16,far*16+16));saved.min.copyFrom(csm._cascadeMinExtents[far]);saved.max.copyFrom(csm._cascadeMaxExtents[far]);stored=true;
 };
 const restore=()=>{
  csm._viewMatrices[far].copyFrom(saved.view);csm._projectionMatrices[far].copyFrom(saved.projection);csm._transformMatrices[far].copyFrom(saved.transform);
  csm._transformMatricesAsArray.set(saved.array,far*16);csm._cascadeMinExtents[far].copyFrom(saved.min);csm._cascadeMaxExtents[far].copyFrom(saved.max);
 };
 // Added after the generator's own observer, so the matrices are this frame's.
 const bind=map.onBeforeBindObservable.add(()=>{
  skip=stored&&!skippedLast&&staleCascadeHolds(csm._frustumCornersWorldSpace[far]??[],saved.transform,csm._transformMatrices[far],FAR_CASCADE_SHIFT,a,b);
  if(skip){restore();result.skipped++;}else save();
  skippedLast=skip;
 });
 const before=map.onBeforeRenderObservable.add(index=>{layer=index;});
 const clear=map.onClearObservable.add((_engine,state)=>{if(skip&&layer===far)state.skipNextObservers=true;},undefined,true);
 const after=map.onAfterUnbindObservable.add(()=>{skip=false;});
 const previous=map.getCustomRenderList;
 const selector:NonNullable<RenderTargetTexture['getCustomRenderList']>=(pass,list,length)=>skip&&pass===far?[]:previous?.(pass,list,length)??null;
 map.getCustomRenderList=selector;
 result.dispose=()=>{
  map.onBeforeBindObservable.remove(bind);map.onBeforeRenderObservable.remove(before);map.onClearObservable.remove(clear);map.onAfterUnbindObservable.remove(after);
  if(map.getCustomRenderList===selector)map.getCustomRenderList=previous;
 };
 return result;
}
