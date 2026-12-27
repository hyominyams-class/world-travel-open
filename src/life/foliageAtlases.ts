import type {Scene} from '@babylonjs/core/scene';
import {canUseKtx2Image,configureKtx2} from './ktx2';
import {loadCheckedTexture} from './checkedTexture';
import {foliageAtlasVariants} from './foliageAtlasAssets';

export async function loadFoliageAtlas(scene:Scene,source:string,invertY:boolean){
 const variant=foliageAtlasVariants[source],engine=scene.getEngine(),caps=engine.getCaps();
 if(variant?.ktx2&&canUseKtx2Image(caps,variant.ktx2)){
  await configureKtx2(engine);
  if(scene.isDisposed)return;
  if(canUseKtx2Image(caps,variant.ktx2)){
   // The regional atlas is vertically flipped at encode time to match the
   // original PNG's WebGL unpack orientation. Namsan never flips its atlas.
   const compressed=await loadCheckedTexture(scene,variant.ktx2,{gammaSpace:true,invertY:false,compressed:true,size:variant});
   if(compressed)return compressed;
  }
 }
 if(variant?.webp&&Math.max(variant.width,variant.height)<=caps.maxTextureSize){
  const lossless=await loadCheckedTexture(scene,variant.webp,{gammaSpace:true,invertY,size:variant});
  if(lossless)return lossless;
 }
 return loadCheckedTexture(scene,source,{gammaSpace:true,invertY});
}
