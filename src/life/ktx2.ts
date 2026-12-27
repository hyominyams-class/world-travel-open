import {KhronosTextureContainer2} from '@babylonjs/core/Misc/khronosTextureContainer2';
import '@babylonjs/core/Materials/Textures/Loaders/ktxTextureLoader';
import {GLTFLoader,ArrayItem} from '@babylonjs/loaders/glTF/2.0/glTFLoader';
import {registerGLTFExtension,unregisterGLTFExtension} from '@babylonjs/loaders/glTF/2.0/glTFLoaderExtensionRegistry';
import type {IGLTFLoaderExtension} from '@babylonjs/loaders/glTF/2.0/glTFLoaderExtension';
import type {IImage,ITexture} from '@babylonjs/loaders/glTF/2.0/glTFLoaderInterfaces';
import type {BaseTexture} from '@babylonjs/core/Materials/Textures/baseTexture';
import type {AbstractEngine} from '@babylonjs/core/Engines/abstractEngine';
import type {Scene} from '@babylonjs/core/scene';
import {Constants} from '@babylonjs/core/Engines/constants';
import {ktx2DecoderRoot,ktx2StartupDecoderFiles} from './ktx2DecoderResources';
import textureSizes from './ktx2Sizes.generated.json';

const NAME='KHR_texture_basisu';
const compressedFormats:number[]=[Constants.TEXTUREFORMAT_COMPRESSED_RGBA_ASTC_4x4,Constants.TEXTUREFORMAT_COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR,Constants.TEXTUREFORMAT_COMPRESSED_RGBA_BPTC_UNORM,Constants.TEXTUREFORMAT_COMPRESSED_SRGB_ALPHA_BPTC_UNORM];
const etcColorFormats:number[]=[Constants.TEXTUREFORMAT_COMPRESSED_RGB8_ETC2,Constants.TEXTUREFORMAT_COMPRESSED_SRGB8_ETC2,
 Constants.TEXTUREFORMAT_COMPRESSED_RGBA_BPTC_UNORM,Constants.TEXTUREFORMAT_COMPRESSED_SRGB_ALPHA_BPTC_UNORM];
type Ktx2Codec='uastc'|'etc1s';
type KtxCaps={astc?:unknown;bptc?:unknown;etc2?:unknown;maxTextureSize:number};
export type Ktx2ImageProfile={width:number;height:number;codec?:Ktx2Codec};
let configured=false,failed=false,initialization:Promise<void>|undefined;
const failedImagesByScene=new WeakMap<Scene,Set<string>>();
const failedEmbeddedImages=new WeakSet<IImage>();
const sceneImageProfiles=new WeakMap<Scene,Map<string,Ktx2ImageProfile>>();
const sceneImageAliases=new WeakMap<Scene,Map<string,{url:string}>>();
export function supportsKtx2(caps:{astc?:unknown;bptc?:unknown}):boolean{return !!(caps.astc||caps.bptc);}
export function isGpuCompressedKtx2(format:number):boolean{return compressedFormats.includes(format);}
function assetPath(uri?:string,rootUrl?:string):string|undefined{
 if(!uri||uri.startsWith('data:'))return;
 try{return new URL(uri,new URL(rootUrl||'/','https://asset.invalid')).pathname;}
 catch{return;}
}
export function registerSceneKtx2Profiles(scene:Scene,profiles:Readonly<Record<string,Ktx2ImageProfile>>){
 let registered=sceneImageProfiles.get(scene);
 if(!registered){registered=new Map();sceneImageProfiles.set(scene,registered);}
 for(const [uri,profile] of Object.entries(profiles)){
  if(!profile||!/^\/assets\/[\w/-]+\.ktx2$/.test(uri)||!Number.isInteger(profile.width)||!Number.isInteger(profile.height)||
     profile.width<1||profile.height<1||profile.codec&&profile.codec!=='uastc'&&profile.codec!=='etc1s')continue;
  registered.set(uri,profile);
 }
}
export function registerSceneKtx2Alias(scene:Scene,source:string,variant:string):()=>void{
 const contentAddressed=/^\/assets\/map-render-v1\/[a-f0-9]{64}\.ktx2$/;
 if(!contentAddressed.test(source)||!contentAddressed.test(variant)||source===variant)return ()=>{};
 let registered=sceneImageAliases.get(scene);
 if(!registered){registered=new Map();sceneImageAliases.set(scene,registered);}
 const registration={url:variant};
 registered.set(source,registration);
 return ()=>{if(registered.get(source)===registration)registered.delete(source);};
}
function imageProfile(uri?:string,scene?:Scene,rootUrl?:string):Ktx2ImageProfile|undefined{
 const asset=assetPath(uri,rootUrl);
 return (textureSizes as Record<string,Ktx2ImageProfile>)[asset?.split('/').at(-1)??'']??
  (scene&&asset?sceneImageProfiles.get(scene)?.get(asset):undefined);
}
export function canUseKtx2Image(caps:KtxCaps,uri?:string,scene?:Scene,rootUrl?:string):boolean{
 const size=imageProfile(uri,scene,rootUrl),codec=size?.codec??'uastc';
 const supported=codec==='etc1s'?!!(caps.etc2||caps.bptc):supportsKtx2(caps);
 return !failed&&supported&&(!size||Math.max(size.width,size.height)<=caps.maxTextureSize);
}
/** Use native glTF texture/sampler/UV handling for both paths. A failed candidate
 * is disposed before loading the original image, without abandoning a container.
 */
export class ResilientBasisTexture implements IGLTFLoaderExtension{
 readonly name=NAME;readonly order=-100;enabled:boolean;
 constructor(private loader:GLTFLoader){this.enabled=loader.isExtensionUsed(NAME);}
 dispose(){}
 _loadTextureAsync(context:string,texture:ITexture,assign:(texture:BaseTexture)=>void):Promise<BaseTexture>|null{
  const extension=texture.extensions?.[NAME] as {source:number}|undefined;if(!extension)return null;
  const loader=this.loader,gltf=loader.gltf;
  const scene=loader.babylonScene;
  const sampler=texture.sampler===undefined?GLTFLoader.DefaultSampler:ArrayItem.Get(`${context}/sampler`,gltf.samplers,texture.sampler);
  const fallbackIndex=(texture.extensions?.EXT_texture_webp as {source?:number}|undefined)?.source??texture.source;
  const fallback=fallbackIndex===undefined?undefined:ArrayItem.Get(`${context}/source`,gltf.images,fallbackIndex);
  const color=!texture._textureInfo.nonColorData;
  const sourceImage=ArrayItem.Get(`${context}/extensions/${NAME}/source`,gltf.images,extension.source);
  const sourcePath=assetPath(sourceImage.uri,loader.rootUrl??undefined);
  const alias=sourcePath&&sceneImageAliases.get(scene)?.get(sourcePath)?.url;
  const image:IImage=alias?{...sourceImage,uri:alias.split('/').at(-1),_data:undefined}:sourceImage;
  const codec=imageProfile(image.uri,scene,loader.rootUrl??undefined)?.codec??'uastc';
  const imageKey=image.uri?JSON.stringify([loader.rootUrl??'',image.uri]):undefined;
  let preserveAlpha:boolean|undefined;
  const original=()=>{if(!fallback)throw Error('KTX2 texture has no original fallback');return loader._createTextureAsync(context,sampler,fallback,t=>{if(preserveAlpha!==undefined)t.hasAlpha=preserveAlpha;assign(t);},undefined,color);};
  if(!fallback)return loader._createTextureAsync(context,sampler,image,assign,undefined,color);
  const caps=scene.getEngine().getCaps();
  const previousFailure=imageKey?failedImagesByScene.get(scene)?.has(imageKey):failedEmbeddedImages.has(image);
  if(!canUseKtx2Image(caps,image.uri,scene,loader.rootUrl??undefined)||previousFailure)return original();
  let candidate:BaseTexture|undefined;
  return loader._createTextureAsync(context,sampler,image,t=>{candidate=t;assign(t);},{useRGBAIfASTCBC7NotAvailableWhenUASTC:true},color).then(result=>{
   // Concurrent material slots can share an InternalTexture. After one errors,
   // Babylon may resolve the other with its generic checkerboard fallback.
   // A resolved promise alone therefore does not prove this KTX2 decoded.
   const format=result.getInternalTexture()?.format??-1;
   if(!(codec==='etc1s'?etcColorFormats.includes(format):isGpuCompressedKtx2(format)))throw Error('KTX2 resolved without the requested compressed image');
   return result;
  }).catch(error=>{
   if(candidate){
    preserveAlpha=candidate.hasAlpha;
    // glTFFileLoader records assigned textures in a temporary array, then fills
    // AssetContainer after import resolves. Remove its failed entry once filled.
    const disposed=candidate,owner=disposed._parentContainer,scene=loader.babylonScene;
    const clean=()=>{for(const list of [owner?.textures,scene.textures]){const index=list?.indexOf(disposed)??-1;if(index>=0)list!.splice(index,1);}};
    loader.parent.onCompleteObservable.addOnce(clean);loader.parent.onErrorObservable.addOnce(clean);disposed.dispose();
   }
   if(scene.isDisposed)throw error;
   // A missing or corrupt asset must not disable every other compressed image
   // with the same codec. A new scene may retry the affected URL.
   if(imageKey){
    let images=failedImagesByScene.get(scene);
    if(!images){images=new Set();failedImagesByScene.set(scene,images);}
    images.add(imageKey);
   }else failedEmbeddedImages.add(image);
   console.warn('Compressed texture unavailable; using original images',error);
   return original();
  });
 }
}
export function configureKtx2(engine:AbstractEngine,needed=true,codec:Ktx2Codec='uastc'):Promise<void>{
 if(!configured){configured=true;unregisterGLTFExtension(NAME);registerGLTFExtension(NAME,true,loader=>new ResilientBasisTexture(loader));}
 const caps=engine.getCaps();
 if(!needed||!(codec==='etc1s'?caps.etc2||caps.bptc:supportsKtx2(caps)))return Promise.resolve();
 return initialization??=prepareDecoder();
}
async function prepareDecoder():Promise<void>{
 const urls=new Map<string,string>();
 try{
  // Native worker startup does not propagate every initialization rejection.
  // Fetch and verify the startup set first; the worker uses those local blobs.
  const pending=[...ktx2StartupDecoderFiles];
  await Promise.all(Array.from({length:2},async()=>{
   while(pending.length&&!failed){const entry=pending.shift()!;
    const response=await fetch(ktx2DecoderRoot+entry.file,{signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Decoder HTTP '+response.status);
    const bytes=await response.arrayBuffer(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest!==entry.sha256)throw Error('Decoder hash mismatch: '+entry.file);
    if(entry.file.endsWith('.wasm')&&!WebAssembly.validate(bytes))throw Error('Invalid decoder WASM');
    if(!failed)urls.set(entry.file,URL.createObjectURL(new Blob([bytes],{type:entry.file.endsWith('.wasm')?'application/wasm':'text/javascript'})));
   }
  }));
  const url=(file:string)=>urls.get(file)??ktx2DecoderRoot+file;
  KhronosTextureContainer2.URLConfig={jsDecoderModule:url('babylon.ktx2Decoder.js'),wasmUASTCToASTC:url('uastc_astc.wasm'),wasmUASTCToBC7:url('uastc_bc7.wasm'),wasmUASTCToRGBA_UNORM:url('uastc_rgba8_unorm_v2.wasm'),wasmUASTCToRGBA_SRGB:url('uastc_rgba8_srgb_v2.wasm'),wasmUASTCToR8_UNORM:url('uastc_r8_unorm.wasm'),wasmUASTCToRG8_UNORM:url('uastc_rg8_unorm.wasm'),jsMSCTranscoder:url('msc_basis_transcoder.js'),wasmMSCTranscoder:url('msc_basis_transcoder.wasm'),wasmZSTDDecoder:url('zstddec.wasm')};
  KhronosTextureContainer2.DefaultNumWorkers=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches?1:2;
 }catch(error){failed=true;for(const url of urls.values())URL.revokeObjectURL(url);console.warn('Texture decoder unavailable; using original images',error);}
}
