import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type {Scene} from '@babylonjs/core/scene';
import {canUseKtx2Image,configureKtx2} from './ktx2';
import {loadCheckedTexture} from './checkedTexture';
import {irradianceBakeVariant,type AuthoredIrradianceBakeVariant} from './irradianceBakeAssets';

/** Load exactly one variant at a time. Dispose failed textures before falling back. */
export async function loadIrradianceBake(scene:Scene,source:string|undefined,authored?:AuthoredIrradianceBakeVariant):Promise<Texture|undefined>{
 if(!source||scene.isDisposed)return;
 const variant=irradianceBakeVariant(source,authored);
 if(variant){
  const engine=scene.getEngine(),caps=engine.getCaps();
  const fits=Math.max(variant.width,variant.height)<=caps.maxTextureSize;
  if(fits&&canUseKtx2Image(caps,variant.ktx2)){
   await configureKtx2(engine);
   if(scene.isDisposed)return;
   if(canUseKtx2Image(caps,variant.ktx2)){
    const compressed=await loadCheckedTexture(scene,variant.ktx2,{gammaSpace:false,invertY:false,compressed:true,size:variant});
    if(compressed)return compressed;
   }
  }
  if(scene.isDisposed)return;
  if(fits){
   const lossless=await loadCheckedTexture(scene,variant.webp,{gammaSpace:false,invertY:false,size:variant});
   if(lossless)return lossless;
  }
 }
 if(!scene.isDisposed)return new Texture(source,scene,false,false);
}
