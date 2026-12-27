import {travelImage,travelModel} from '../life/travelLite';
import {placeAssetUrl,countryDefinitions} from './countries';
import type {Place} from '../life/state';
import {assetUrl,GlbJsonCapture,gltfPrefetchResources,type PrefetchGltf} from './prefetchResources';
import {regionalGravelWebpUri,sharedGravelTexture,type RegionalBaseColorWebpSpec} from './newMaps/gravelTexture';
import {foliageAtlasVariants,regionalFoliageAtlas} from '../life/foliageAtlasAssets';
import {irradianceBakeVariant} from '../life/irradianceBakeAssets';
import {ktx2DecoderRoot,ktx2StartupDecoderFiles} from '../life/ktx2DecoderResources';
import egyptTreeTextures from './egypt/treeTextures.generated.json';
import {outdoorEnvironmentAssets} from '../life/outdoorEnvironmentAssets';

type Connection={saveData?:boolean;effectiveType?:string;downlink?:number;rtt?:number;addEventListener?:EventTarget['addEventListener'];removeEventListener?:EventTarget['removeEventListener']};
export function allowPlacePrefetch(connection?:Connection):boolean{
 return !connection?.saveData&&!['slow-2g','2g','3g'].includes(connection?.effectiveType??'')&&!(typeof connection?.downlink==='number'&&connection.downlink<1.5)&&!(typeof connection?.rtt==='number'&&connection.rtt>=400);
}
export interface PrefetchOptions{lite?:boolean;canUseKtx2?:(url:string)=>boolean;byteBudget?:number;connection?:Connection;origin?:string;}
export interface PrefetchResult{place:Place;status:'complete'|'budget'|'skipped'|'aborted';bytes:number;fetched:string[];failed:string[];skipped:string[];maxRetainedBytes:number;}
/** Core map/scenery resources only, one request at a time. No Engine, Scene,
 * texture decode, persistent CacheStorage, or retained binary asset buffers. */
export async function prefetchPlace(place:Place,signal:AbortSignal,options:PrefetchOptions={}):Promise<PrefetchResult>{
 const connection=options.connection??(typeof navigator==='undefined'?undefined:(navigator as Navigator&{connection?:Connection}).connection);
 const result:PrefetchResult={place,status:'complete',bytes:0,fetched:[],failed:[],skipped:[],maxRetainedBytes:0};
 if(!allowPlacePrefetch(connection)){result.status='skipped';return result;}
 if(signal.aborted){result.status='aborted';return result;}
 const origin=options.origin??location.origin,budget=options.byteBudget??((typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches)?24:64)*1024*1024;
 const controller=new AbortController(),abort=()=>controller.abort(),changed=()=>{if(!allowPlacePrefetch(connection))abort();};
 signal.addEventListener('abort',abort,{once:true});connection?.addEventListener?.('change',changed);
 const visited=new Set<string>();
 const consume=async(url:string,json=false):Promise<unknown>=>{
  if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');
  if(visited.has(url))return;visited.add(url);
  if(result.bytes>=budget){result.status='budget';result.skipped.push(url);return;}
  try{
   const response=await fetch(url,{signal:controller.signal,cache:'default',priority:'low'});
   if(!response.ok)throw Error('HTTP '+response.status);
   const remaining=budget-result.bytes;
   const advertised=Number(response.headers.get('Content-Length'));
   if(advertised>remaining){result.status='budget';result.skipped.push(url);await response.body?.cancel();return;}
   // A streamless implementation must not allocate an unbounded arrayBuffer.
   if(!response.body){result.skipped.push(url);return;}
   const reader=response.body.getReader(),capture=url.split('?')[0].endsWith('.glb')?new GlbJsonCapture():undefined;
   const jsonChunks:Uint8Array[]=[];let jsonLength=0;
   try{while(true){const{value,done}=await reader.read();if(done)break;result.bytes+=value.length;
    if(result.bytes>budget){result.status='budget';result.skipped.push(url);await reader.cancel();return;}
    capture?.add(value);
    // HTTP Content-Length can describe the compressed response. The GLB
    // header describes the bytes the browser will actually stream to us.
    if(capture?.declaredLength!==undefined&&capture.declaredLength>remaining){
     result.status='budget';result.skipped.push(url);await reader.cancel();return;
    }
    if(json){jsonLength+=value.length;if(jsonLength>2*1024*1024){result.skipped.push(url);await reader.cancel();return;}jsonChunks.push(value.slice());}
    result.maxRetainedBytes=Math.max(result.maxRetainedBytes,capture?.retainedBytes??jsonLength);
   }}finally{reader.releaseLock();}
   result.fetched.push(url);
   if(json){const bytes=new Uint8Array(jsonLength);let offset=0;for(const chunk of jsonChunks){bytes.set(chunk,offset);offset+=chunk.length;}result.maxRetainedBytes=Math.max(result.maxRetainedBytes,jsonLength*2);return JSON.parse(new TextDecoder().decode(bytes));}
   return capture?.result();
  }catch(error){if(controller.signal.aborted)throw error;result.failed.push(url);return;}
 };
 try{
  const meta=await consume(placeAssetUrl(place),true) as Record<string,any>|undefined;if(!meta)return result;
  const roots:string[]=[],add=(value:unknown)=>{if(typeof value!=='string'||!value.startsWith('/assets/'))return;const url=assetUrl(value,placeAssetUrl(place),origin);if(url)roots.push(url);};
  for(const environment of outdoorEnvironmentAssets(place)??[])add(environment);
  const khufu=place==='eg_giza'&&meta.khufuTextureLod?.fullUrl&&meta.khufuTextureLod.center&&
   options.canUseKtx2?.(meta.khufuTextureLod.textureUrl)?meta.khufuTextureLod:undefined;
  const khufuAlias=khufu?.strategy==='image-alias'&&khufu.sourceUrl===meta.glb?khufu:undefined;
  const regional=place.startsWith('rw_')||place.startsWith('ru_');
  const gravel=regional?meta.gravelWebp:undefined;
  const gravelAlias=gravel?.strategy==='image-alias'&&gravel.sourceUrl===meta.glb&&
   typeof gravel.textureUrl==='string'&&regionalGravelWebpUri(gravel.textureUrl)?gravel.textureUrl:undefined;
  const regionalSpec:RegionalBaseColorWebpSpec|undefined=regional?meta.regionalBaseColorWebp:undefined;
  const regionalAliases=new Map<string,string>();
  if(regionalSpec&&regionalSpec.sourceUrl===meta.glb&&(!gravel||gravelAlias)){
   for(const {sourceSha256,textureUrl} of regionalSpec.slots){
    if(regionalGravelWebpUri(textureUrl)&&/^[a-f0-9]{64}$/.test(sourceSha256)){
     regionalAliases.set(`/assets/map-render-v1/${sourceSha256}.png`,textureUrl);
    }
   }
  }
  const sidecar=place==='cafe'?meta.roomIndexLod:place==='cityhall'?meta.windowIndexLod:
   place==='observatory'?meta.cityForestIndexLod:undefined;
  const sidecarSource=place==='observatory'?meta.cityGlb:meta.glb;
  const index=sidecarSource&&sidecar?.sourceUrl===sidecarSource?sidecar.indexBuffer:undefined;
  const legacyRange=place==='cafe'?meta.roomLod:meta.windowLod;
  const variant=place==='gangnam'?meta.farArchitecture:place==='cafe'||place==='cityhall'?(!index?legacyRange:undefined):
   place==='eg_cairo'?meta.exactTopology:
   regional?(gravel?.strategy==='image-alias'?undefined:gravel):
   khufuAlias?undefined:khufu;
  const base=variant?.sourceUrl===meta.glb?variant?.url??meta.glb:meta.glb;
  add(options.lite&&base?travelModel(base):base);
  const city=!index&&meta.cityForestLod?.sourceUrl===meta.cityGlb?meta.cityForestLod?.url??meta.cityGlb:meta.cityGlb;
  add(options.lite&&city?travelModel(city):city);
  if(typeof index?.url==='string'&&/^[a-f0-9]{64}$/.test(index.sha256))add(`${index.url}?v=${index.sha256}`);
  for(const asset of meta.architectureAssets??[])add(asset.url);
  // Explicit runtime fields avoid fetching source ledgers, fallback texture
  // listings, screenshots, or older GLBs stored alongside the actual references.
  const walk=(value:unknown)=>{if(Array.isArray(value))value.forEach(walk);else if(value&&typeof value==='object')Object.values(value).forEach(walk);else add(value);};
  for(const key of ['lightmap','facadeTextures','sceneryAssets','sceneryLods','pyramidLods'])walk(meta[key]);
  for(const asset of meta.gizaPropAssets??[]){
   const candidate=asset.textureLod;
   const urls=Array.isArray(candidate?.models)&&candidate.models.length===asset.urls?.length&&options.canUseKtx2?.(candidate.textureUrl)
    ?candidate.models.map((model:{url:string})=>model.url):asset.urls??[];
   for(const url of urls)add(url);
  }
  for(const key of ['frontageBake','nightBake','facadeBake','architectureBake','signatureBake']){
   const {texture:source,variants}=meta[key]??{};
   const variant=irradianceBakeVariant(source,variants);
   add(variant?(options.canUseKtx2?.(variant.ktx2)?variant.ktx2:variant.webp):source);
  }
  const addFoliage=(source:unknown)=>{
   if(typeof source!=='string')return;
   const variant=foliageAtlasVariants[source];
   add(variant?.ktx2&&options.canUseKtx2?.(variant.ktx2)?variant.ktx2:variant?.webp??source);
  };
  if(meta.backdrop){
   const {woodAtlas,leavesAtlas,...rest}=meta.backdrop;
   walk(rest);addFoliage(woodAtlas);addFoliage(leavesAtlas);
  }
  if(regional)addFoliage(regionalFoliageAtlas(place));
  if(place.startsWith('sg_')){
   const manifest=await consume(countryDefinitions.sg.modelManifest,true) as Record<string,{url?:string}>|undefined;
   for(const asset of meta.heroAssets??[])add(manifest?.[asset.slug]?.url);
   if(place==='sg_kampong')for(const slug of ['curry-puff','curry-puff-bitten'])add(manifest?.[slug]?.url);
  }
  if(place.startsWith('eg_'))for(const slug of new Set<string>((meta.egyptTrees??[]).map((tree:{slug:string})=>tree.slug)))for(const suffix of ['v1','lod1','lod2']){
   const original=`/assets/egypt/models/${slug}-${suffix}.glb`;
   const variant=(egyptTreeTextures as Record<string,{url:string;textureUrl:string}|undefined>)[original];
   add(variant&&options.canUseKtx2?.(variant.textureUrl)?variant.url:original);
  }
  const queue=[...new Set(roots)];let decoderQueued=false;
  while(queue.length&&!controller.signal.aborted){
   if(result.bytes>=budget){result.status='budget';result.skipped.push(...queue.filter(url=>!visited.has(url)));break;}
   const url=queue.shift()!;if(visited.has(url))continue;
   const gltf=await consume(url);
   if(gltf){
    const alias=url===meta.glb?khufuAlias:undefined;
    const selected=(texture:string)=>alias&&texture===alias.fullUrl?alias.textureUrl:
     url===meta.glb?(gravelAlias&&texture===sharedGravelTexture?gravelAlias:regionalAliases.get(texture)??texture):texture;
    const dependencies=gltfPrefetchResources(gltf as PrefetchGltf,url,origin,texture=>options.canUseKtx2?.(selected(texture))??false);
    queue.unshift(...dependencies.map(selected).map(dep=>options.lite&&url===base?travelImage(dep):dep).filter(dep=>!visited.has(dep)));
   }
   if(url.endsWith('.ktx2')&&result.fetched.includes(url)&&!decoderQueued){decoderQueued=true;queue.push(...ktx2StartupDecoderFiles.map(file=>ktx2DecoderRoot+file.file));}
  }
  if(controller.signal.aborted)result.status='aborted';
 }catch(error){if(controller.signal.aborted)result.status='aborted';else throw error;}
 finally{signal.removeEventListener('abort',abort);connection?.removeEventListener?.('change',changed);}
 return result;
}
