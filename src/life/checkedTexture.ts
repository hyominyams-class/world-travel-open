import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type {Scene} from '@babylonjs/core/scene';
import {isGpuCompressedKtx2} from './ktx2';

interface CheckedTextureOptions {
 gammaSpace:boolean;
 invertY:boolean;
 useSRGBBuffer?:boolean;
 samplingMode?:number;
 compressed?:boolean;
 size?:{width:number;height:number};
 signal?:AbortSignal;
}

/** Wait for the actual image, including when Babylon installs a generic error texture. */
export function loadCheckedTexture(scene:Scene,url:string,options:CheckedTextureOptions):Promise<Texture|undefined>{
 if(scene.isDisposed||options.signal?.aborted)return Promise.resolve(undefined);
 return new Promise(resolve=>{
  let settled=false;
  const finish=(ready:boolean)=>queueMicrotask(()=>{
   if(settled)return;
   settled=true;
   scene.onDisposeObservable.remove(disposal);
   options.signal?.removeEventListener('abort',abort);
   if(!ready||scene.isDisposed||options.signal?.aborted){texture.dispose();resolve(undefined);}
   else {texture.gammaSpace=options.gammaSpace;resolve(texture);}
  });
  const abort=()=>finish(false);
  const disposal=scene.onDisposeObservable.addOnce(()=>finish(false));
  options.signal?.addEventListener('abort',abort,{once:true});
  const texture=new Texture(url,scene,{
   invertY:options.invertY,noMipmap:false,gammaSpace:options.gammaSpace,useSRGBBuffer:options.useSRGBBuffer??false,
   samplingMode:options.samplingMode,
   onLoad:()=>{
    const internal=texture.getInternalTexture();
    const size=options.size;
    finish(!!internal&&internal.url===url&&(!size||internal.width===size.width&&internal.height===size.height)&&
     (!options.compressed||isGpuCompressedKtx2(internal.format)));
   },onError:()=>finish(false),
  });
 });
}
