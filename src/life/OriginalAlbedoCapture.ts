import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {Scene} from '@babylonjs/core/scene';
import {loadCheckedTexture} from './checkedTexture';
import {copyAlbedoSampling} from './DistanceAlbedoLod';

type OriginalAlbedo={url:string;width:number;height:number};
type Binding={material:PBRMaterial;gameplay:Texture;original:OriginalAlbedo};

/** Keep the authored textures out of gameplay memory until canvas capture. */
export class OriginalAlbedoCapture {
 private readonly bindings:Binding[]=[];
 private queue=Promise.resolve();
 private capturing=false;
 constructor(private readonly scene:Scene){}

 get isCapturing(){return this.capturing;}

 register(material:PBRMaterial,gameplayUrl:string,original:OriginalAlbedo){
  const gameplay=material.albedoTexture;
  if(gameplay instanceof Texture&&gameplay.url?.endsWith(gameplayUrl))this.bindings.push({material,gameplay,original});
 }

 capture<T>(capture:()=>Promise<T>):Promise<T>{
  const result=this.queue.then(async()=>{
   this.capturing=true;
   try{return await this.withOriginals(capture);}
   finally{this.capturing=false;}
  });
  this.queue=result.then(()=>{},()=>{});
  return result;
 }

 private async withOriginals<T>(capture:()=>Promise<T>):Promise<T>{
  const {scene}=this;
  if(scene.isDisposed)throw Error('Scene no longer available');
  const bindings=[...this.bindings];
  if(!bindings.length)return capture();
  const pending=new Map<string,Promise<Texture|undefined>>();
  const max=scene.getEngine().getCaps().maxTextureSize;
  for(const {original,gameplay} of bindings)if(!pending.has(original.url)){
   pending.set(original.url,loadCheckedTexture(scene,original.url,{
    gammaSpace:true,invertY:gameplay.invertY,useSRGBBuffer:gameplay.getInternalTexture()?._useSRGBBuffer,
    samplingMode:gameplay.samplingMode,size:Math.max(original.width,original.height)<=max?original:undefined,
   }));
  }
  const results=await Promise.allSettled([...pending].map(async ([url,texture])=>[url,await texture] as const));
  const originals=new Map(results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]));
  const previous=bindings.map(({material})=>({material,albedo:material.albedoTexture}));
  try{
   if(scene.isDisposed||originals.size!==pending.size||[...originals.values()].some(texture=>!texture))throw Error('Original textures not ready for capture');
   for(const {material,gameplay,original} of bindings){
    const source=originals.get(original.url);
    if(!source)continue;
    copyAlbedoSampling(gameplay,source);
    material.albedoTexture=source;
   }
   return await capture();
  }finally{
   if(!scene.isDisposed)for(const {material,albedo} of previous)material.albedoTexture=albedo;
   for(const original of originals.values())original?.dispose();
  }
 }
}
