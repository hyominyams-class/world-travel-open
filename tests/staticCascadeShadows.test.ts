import {describe,it,expect,vi,afterEach} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Plane} from '@babylonjs/core/Maths/math.plane';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Skeleton} from '@babylonjs/core/Bones/skeleton';
import type {Effect} from '@babylonjs/core/Materials/effect';
import {CascadedShadowGenerator} from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import {StaticCascadeShadows} from '../src/life/StaticCascadeShadows';

afterEach(()=>vi.restoreAllMocks());
// NullEngine has no GL depth target. These tests exercise readiness and
// invalidation; the actual CSM rendering/pixels are checked in Chrome.
class ReadinessOnlyShadows extends StaticCascadeShadows{
 protected override _initializeShadowMap():void{this._shadowMap=null;}
 protected override _applyFilterValues():void{}
}
function fixture(updatable=false){
 const engine=new NullEngine();engine._features.supportCSM=true;engine._features.supportShadowSamplers=true;
 const scene=new Scene(engine);scene.activeCamera=new UniversalCamera('camera',new Vector3(0,3,-6),scene);
 const shadow=new ReadinessOnlyShadows(1024,new DirectionalLight('sun',new Vector3(0,-1,1),scene));shadow.usePercentageCloserFiltering=true;shadow.normalBias=.04;
 const mesh=MeshBuilder.CreateBox('fixed source',{updatable},scene);mesh.material=new StandardMaterial('opaque',scene);mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
 const effect={isReady:()=>true,dispose:()=>{},getEngine:()=>engine}as unknown as Effect;
 const native=vi.spyOn(CascadedShadowGenerator.prototype,'isReady').mockImplementation(function(sub){sub.setEffect(effect);(this as unknown as {_opacityTexture:unknown})._opacityTexture=null;return true;});
 return {engine,scene,shadow,mesh,sub:mesh.subMeshes[0],effect,native,dispose:()=>{shadow.dispose();scene.dispose();engine.dispose();}};
}
describe('immutable opaque cascade depth readiness',()=>{
 it('keeps query-only LOD surfaces out of the visual shadow pass',()=>{
  const f=fixture();try{
   expect(f.shadow.customAllowRendering!(f.sub)).toBe(true);f.mesh.metadata={queryOnly:true};expect(f.shadow.customAllowRendering!(f.sub)).toBe(false);
  }finally{f.dispose();}
 });
 it('reuses only an already ready effect in the same pass and preserves the opacity reset',()=>{
  const f=fixture();try{
   expect(f.shadow.isReady(f.sub,false,false)).toBe(true);expect(f.native).toHaveBeenCalledTimes(1);
   (f.shadow as unknown as {_opacityTexture:unknown})._opacityTexture={previousAlphaCaster:true};
   expect(f.shadow.isReady(f.sub,false,false)).toBe(true);expect(f.native).toHaveBeenCalledTimes(1);
   expect((f.shadow as unknown as {_opacityTexture:unknown})._opacityTexture).toBeNull();
   f.engine.currentRenderPassId++;f.shadow.isReady(f.sub,false,false);expect(f.native).toHaveBeenCalledTimes(2);
  }finally{f.dispose();}
 });
 it('rechecks effect, material, bias, clipping, and restored context changes',()=>{
  const f=fixture();try{
   f.shadow.isReady(f.sub,false,false);f.shadow.normalBias=0;f.shadow.isReady(f.sub,false,false);expect(f.native).toHaveBeenCalledTimes(2);
   f.sub.setEffect({isReady:()=>false,dispose:()=>{},getEngine:()=>f.engine}as unknown as Effect);f.shadow.isReady(f.sub,false,false);expect(f.native).toHaveBeenCalledTimes(3);
   f.mesh.material=new StandardMaterial('replacement',f.scene);f.shadow.isReady(f.sub,false,false);expect(f.native).toHaveBeenCalledTimes(4);
   f.mesh.material.clipPlane=new Plane(0,1,0,0);f.shadow.isReady(f.sub,false,false);f.shadow.isReady(f.sub,false,false);expect(f.native).toHaveBeenCalledTimes(6);f.mesh.material.clipPlane=null;
   f.engine.onContextRestoredObservable.notifyObservers(f.engine);f.shadow.isReady(f.sub,false,false);expect(f.native).toHaveBeenCalledTimes(7);
  }finally{f.dispose();}
 });
 it.each(['skinned','instances','transparent','mutable','moving','custom'] as const)('keeps %s casters on the original path',kind=>{
  const f=fixture(kind==='mutable');try{
   if(kind==='skinned')f.mesh.skeleton=new Skeleton('actor','actor',f.scene);
   if(kind==='instances')f.mesh.createInstance('instance');
   if(kind==='transparent')f.mesh.material!.alpha=.5;
   if(kind==='moving')f.mesh.unfreezeWorldMatrix();
   if(kind==='custom')f.shadow.customShaderOptions={shaderName:'custom'};
   f.shadow.isReady(f.sub,false,kind==='transparent');f.shadow.isReady(f.sub,false,kind==='transparent');expect(f.native).toHaveBeenCalledTimes(2);
  }finally{f.dispose();}
 });
});
