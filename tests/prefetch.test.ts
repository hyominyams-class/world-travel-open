import {afterEach,describe,it,expect,vi} from 'vitest';
import {prefetchPlace,allowPlacePrefetch} from '../src/travel/prefetch';
import {GlbJsonCapture,gltfPrefetchResources,assetUrl} from '../src/travel/prefetchResources';
import bakes from '../src/life/gangnamBakes.generated.json';
import {foliageAtlasVariants,regionalFoliageAtlas} from '../src/life/foliageAtlasAssets';
import {sharedGravelTexture} from '../src/travel/newMaps/gravelTexture';

const origin='https://game.test';
function glb(json:unknown,binary=100){const text=new TextEncoder().encode(JSON.stringify(json)),n=Math.ceil(text.length/4)*4,b=new Uint8Array(20+n+8+binary),d=new DataView(b.buffer);b.fill(32,20,20+n);d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,b.length,true);d.setUint32(12,n,true);d.setUint32(16,0x4e4f534a,true);b.set(text,20);d.setUint32(20+n,binary,true);d.setUint32(24+n,0x004e4942,true);return b;}
function response(bytes:Uint8Array|string,headers:Record<string,string>={}){return new Response(bytes as BodyInit,{status:200,headers});}
afterEach(()=>vi.unstubAllGlobals());
describe('cache-only map prefetch',()=>{
 it('captures JSON across arbitrary stream chunks without retaining the BIN payload',()=>{
  const json={images:[{uri:'texture.webp'}]},bytes=glb(json,1_000_000);
  for(const size of [1,7,19,20,64,65536]){const c=new GlbJsonCapture();for(let i=0;i<bytes.length;i+=size)c.add(bytes.subarray(i,i+size));expect(c.result()).toEqual(json);expect(c.retainedBytes).toBeLessThan(128);}
  const tooLarge=new GlbJsonCapture(8);tooLarge.add(bytes);expect(tooLarge.result()).toBeUndefined();expect(tooLarge.retainedBytes).toBe(20);
  const truncated=new GlbJsonCapture();truncated.add(bytes.subarray(0,25));expect(truncated.result()).toBeUndefined();
 });
 it('selects one texture path, deduplicates and excludes embedded/unreferenced or foreign data',()=>{
  const g={buffers:[{uri:'geometry.bin'},{uri:'data:x'}],images:[{uri:'fallback.png'},{uri:'compressed.ktx2'},{uri:'fallback.webp'},{uri:'unused.png'}],textures:[{source:0,extensions:{KHR_texture_basisu:{source:1},EXT_texture_webp:{source:2}}},{source:2}]};
  expect(gltfPrefetchResources(g,'/assets/map/main.glb',origin,()=>true)).toEqual(['/assets/map/geometry.bin','/assets/map/compressed.ktx2','/assets/map/fallback.webp']);
  expect(gltfPrefetchResources(g,'/assets/map/main.glb',origin)).toEqual(['/assets/map/geometry.bin','/assets/map/fallback.webp']);
  expect(gltfPrefetchResources({images:g.images,textures:[{extensions:{KHR_texture_basisu:{source:1}}}]},'/assets/map/main.glb',origin)).toEqual(['/assets/map/compressed.ktx2']);
  for(const url of ['https://other.test/assets/a','/private/a','data:image/png,x','/assets/%2f../private/a','/assets/%5c..%5cprivate'])expect(assetUrl(url,'/assets/a.glb',origin)).toBeUndefined();
 });
 it('does no work on data saver, slow networks or an already aborted request',async()=>{
  const fetchMock=vi.fn();vi.stubGlobal('fetch',fetchMock);
  for(const connection of [{saveData:true},{effectiveType:'2g'},{effectiveType:'3g'},{downlink:1},{rtt:400}]){expect(allowPlacePrefetch(connection)).toBe(false);expect((await prefetchPlace('cafe',new AbortController().signal,{origin,connection})).status).toBe('skipped');}
  const abort=new AbortController();abort.abort();expect((await prefetchPlace('cafe',abort.signal,{origin})).status).toBe('aborted');expect(fetchMock).not.toHaveBeenCalled();expect(allowPlacePrefetch()).toBe(true);
 });
 it('follows external dependencies once and avoids metadata source/fallback listings',async()=>{
  const paths:string[]=[];vi.stubGlobal('fetch',vi.fn(async(url:string,init:RequestInit)=>{paths.push(url);expect(init.priority).toBe('low');
   if(url.endsWith('.json'))return response(JSON.stringify({glb:'/assets/map/main.glb',sharedTextures:['/assets/unused.png'],sourceUrl:'/assets/old.glb',architectureAssets:[{url:'/assets/map/other.glb'}]}));
   if(url.endsWith('.glb'))return response(glb({buffers:[{uri:'buffer.bin'}],images:[{uri:'color.webp'}],textures:[{source:0}]}));return response('bytes');
  }));
  const r=await prefetchPlace('cafe',new AbortController().signal,{origin});expect(r.status).toBe('complete');expect(r.failed).toEqual([]);expect(paths).toEqual(['/assets/life/cafe.json','/assets/map/main.glb','/assets/map/buffer.bin','/assets/map/color.webp','/assets/map/other.glb']);expect(r.maxRetainedBytes).toBeLessThan(1024);
 });
 it.each([
  ['cafe','roomIndexLod','roomLod','glb'],
  ['observatory','cityForestIndexLod','cityForestLod','cityGlb'],
 ] as const)('warms the %s source and versioned index sidecar without warming the legacy variant',async(place,indexKey,legacyKey,sourceKey)=>{
  const model='/assets/map/source.glb',legacy='/assets/map/legacy.glb',url='/assets/map/ranges.bin';
  const sha256='a'.repeat(64);
  vi.stubGlobal('fetch',vi.fn(async(request:string)=>{
   if(request.endsWith('.json'))return response(JSON.stringify({
    glb:'/assets/map/base.glb',[sourceKey]:model,
    [indexKey]:{sourceUrl:model,indexBuffer:{url,sha256}},
    [legacyKey]:{sourceUrl:model,url:legacy},
   }));
   return request.endsWith('.glb')?response(glb({})):response('index bytes');
  }));
  const result=await prefetchPlace(place,new AbortController().signal,{origin});
  expect(result.fetched).toContain(model);
  expect(result.fetched).toContain(`${url}?v=${sha256}`);
  expect(result.fetched).not.toContain(legacy);
 });
 it('drops a compressed GLB after its header shows it exceeds the remaining warm budget',async()=>{
  const canceled=vi.fn(),large=glb({},50_000);
  const header=large.subarray(0,20);
  vi.stubGlobal('fetch',vi.fn(async url=>{
   if(url==='/assets/life/cafe.json')return response(JSON.stringify({glb:'/assets/large.glb',lightmap:'/assets/small.webp'}));
   if(url==='/assets/large.glb')return new Response(new ReadableStream({start(controller){controller.enqueue(header);},cancel:canceled}),
    {headers:{'Content-Encoding':'gzip','Content-Length':'100'}});
   return response('small texture');
  }));
  const result=await prefetchPlace('cafe',new AbortController().signal,{origin,byteBudget:1024});
  expect(canceled).toHaveBeenCalledTimes(1);
  expect(result.status).toBe('budget');
  expect(result.skipped).toEqual(['/assets/large.glb']);
  expect(result.fetched).toEqual(['/assets/life/cafe.json','/assets/small.webp']);
  expect(result.bytes).toBeLessThan(150);
 });
 it('warms the selected outdoor cubes before the GLB without warming unrelated skies',async()=>{
  const paths:string[]=[];
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
   paths.push(url);
   if(url.endsWith('.json'))return response(JSON.stringify({glb:'/assets/map/main.glb'}));
   if(url.endsWith('.glb'))return response(glb({}));
   return response('environment');
  }));
  await prefetchPlace('eg_siwa',new AbortController().signal,{origin});
  expect(paths.slice(0,5)).toEqual(['/assets/egypt/siwa.json','/assets/egypt/environment/siwa.env',
   '/assets/environment/architecture/overcast.env','/assets/environment/architecture/night.env','/assets/map/main.glb']);
  expect(paths).not.toContain('/assets/environment/architecture/clear.env');
  paths.length=0;
  await prefetchPlace('sg_rainforest',new AbortController().signal,{origin});
  expect(paths.filter(url=>url.endsWith('.env'))).toEqual(['clear','overcast','night'].map(sky=>`/assets/environment/architecture/${sky}.env`));
  paths.length=0;
  await prefetchPlace('observatory',new AbortController().signal,{origin});
  expect(paths.some(url=>url.endsWith('.env'))).toBe(false);
 });
 it('warms only the compatible Gangnam bake path',async()=>{
  const [original,bake]=Object.entries(bakes)[0];
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url==='/assets/life/gangnam.json'
   ?response(JSON.stringify({nightBake:{texture:original}})):response('bytes')));
  for(const canUseKtx2 of [()=>true,()=>false]){
   const {fetched}=await prefetchPlace('gangnam',new AbortController().signal,{origin,canUseKtx2});
   const choices=fetched.filter(url=>[original,bake.webp,bake.ktx2].includes(url));
   expect(choices).toEqual([canUseKtx2()?bake.ktx2:bake.webp]);
  }
 });
 it('warms only one shared frontage bake format for both places',async()=>{
  const texture='/assets/frontage-original.png',ktx2='/assets/frontage-2k.ktx2',webp='/assets/frontage-2k.webp';
  for(const place of ['myeongdong','cafe'] as const)for(const supported of [true,false]){
   vi.stubGlobal('fetch',vi.fn(async(url:string)=>url===`/assets/life/${place}.json`
    ?response(JSON.stringify({frontageBake:{texture,scale:9,variants:{ktx2,webp,width:2048,height:2048}}}))
    :response('bytes')));
   const {fetched}=await prefetchPlace(place,new AbortController().signal,{origin,canUseKtx2:()=>supported});
   expect(fetched.filter(url=>[texture,ktx2,webp].includes(url))).toEqual([supported?ktx2:webp]);
  }
 });
 it('warms only the Cairo geometry variant bound to the current source',async()=>{
  const sourceUrl='/assets/egypt/cairo.glb',url='/assets/egypt/cairo-nondegenerate.glb';
  for(const current of [sourceUrl,'/assets/egypt/cairo-revised.glb']){
   vi.stubGlobal('fetch',vi.fn(async requested=>requested==='/assets/egypt/cairo.json'
    ?response(JSON.stringify({glb:current,exactTopology:{sourceUrl,url}})):response(glb({}))));
   const {fetched}=await prefetchPlace('eg_cairo',new AbortController().signal,{origin});
   expect(fetched.filter(asset=>asset.endsWith('.glb'))).toEqual([current===sourceUrl?url:current]);
  }
 });
 it('warms a selected Giza prop texture tier without fetching the other models or the near albedo',async()=>{
  const urls=['/assets/props/near.glb','/assets/props/mid.glb','/assets/props/far.glb'];
  const models=urls.map(url=>({url:url.replace('.glb','-1k.glb')}));
  const textureUrl='/assets/props/albedo-1k.ktx2',originalUrl='/assets/props/albedo.webp';
  for(const supported of [true,false]){
   vi.stubGlobal('fetch',vi.fn(async(url:string)=>url==='/assets/egypt/giza.json'
    ?response(JSON.stringify({gizaPropAssets:[{urls,textureLod:{models,textureUrl,originalUrl}}]}))
    :response(glb({}))));
   const {fetched}=await prefetchPlace('eg_giza',new AbortController().signal,{origin,canUseKtx2:()=>supported});
   expect(fetched.filter(url=>url.endsWith('.glb'))).toEqual(supported?models.map(entry=>entry.url):urls);
   expect(fetched).not.toContain(originalUrl);
  }
 });
 it('warms the verified regional WebP map without fetching its alternate GLB',async()=>{
  const sourceUrl='/assets/map/kigali.glb',url='/assets/map/kigali-webp.glb';
  for(const current of [sourceUrl,'/assets/map/kigali-new.glb']){
   vi.stubGlobal('fetch',vi.fn(async requested=>{
    if(requested==='/assets/rwanda/kigali.json')return response(JSON.stringify({glb:current,gravelWebp:{sourceUrl,url}}));
    if(requested.endsWith('.glb'))return response(glb({images:[{uri:requested===url?'gravel.webp':'gravel.png'}],textures:[{source:0}]}));
    return response('image');
   }));
   const {fetched}=await prefetchPlace('rw_kigali',new AbortController().signal,{origin});
   expect(fetched.filter(asset=>asset.startsWith('/assets/map/'))).toEqual(current===sourceUrl?
    [url,'/assets/map/gravel.webp']:[current,'/assets/map/gravel.png']);
  }
 });
 it('warms the aliased gravel WebP through the original GLB and skips the PNG',async()=>{
  const map='/assets/map-render-v1/kigali.glb',textureUrl=`/assets/map-render-v1/${'b'.repeat(64)}.webp`;
  const stale='/assets/map-render-v1/kigali-old.glb';
  for(const sourceUrl of [map,stale]){
   vi.stubGlobal('fetch',vi.fn(async requested=>{
    if(requested==='/assets/rwanda/kigali.json')return response(JSON.stringify({glb:map,
     gravelWebp:{strategy:'image-alias',sourceUrl,textureUrl}}));
    if(requested.endsWith('.glb'))return response(glb({images:[{uri:sharedGravelTexture}],textures:[{source:0}]}));
    return response('image');
   }));
   const {fetched}=await prefetchPlace('rw_kigali',new AbortController().signal,{origin});
   expect(fetched.filter(asset=>[map,textureUrl,sharedGravelTexture].includes(asset))).toEqual([map,sourceUrl===map?textureUrl:sharedGravelTexture]);
  }
 });
 it('warms regional albedo WebPs only for the matching base GLB',async()=>{
  const map='/assets/map-render-v1/kigali.glb',sourceSha256='a'.repeat(64);
  const original=`/assets/map-render-v1/${sourceSha256}.png`,textureUrl=`/assets/map-render-v1/${'b'.repeat(64)}.webp`;
  const gravel=`/assets/map-render-v1/${'c'.repeat(64)}.webp`;
  for(const sourceUrl of [map,'/assets/map-render-v1/older.glb']){
   vi.stubGlobal('fetch',vi.fn(async requested=>{
    if(requested==='/assets/rwanda/kigali.json')return response(JSON.stringify({glb:map,
     gravelWebp:{strategy:'image-alias',sourceUrl:map,textureUrl:gravel},
     regionalBaseColorWebp:{sourceUrl,slots:[{sourceSha256,textureUrl}]}}));
    if(requested===map)return response(glb({images:[{uri:original},{uri:sharedGravelTexture}],textures:[{source:0},{source:1}]}));
    return response('image');
   }));
   const {fetched}=await prefetchPlace('rw_kigali',new AbortController().signal,{origin});
   expect(fetched.filter(asset=>[map,original,textureUrl,gravel,sharedGravelTexture].includes(asset))).toEqual([map,sourceUrl===map?textureUrl:original,gravel]);
  }
 });
 it('warms only the applicable Khufu GLB and color texture',async()=>{
  const sourceUrl='/assets/map/giza.glb',url='/assets/map/giza-khufu-2k.glb',textureUrl='/assets/map/khufu-2k.ktx2';
  const full='/assets/map/khufu-4k.ktx2',original='/assets/map/khufu.webp';
  vi.stubGlobal('fetch',vi.fn(async(request:string)=>{
   if(request.endsWith('.json'))return response(JSON.stringify({glb:sourceUrl,khufuTextureLod:{sourceUrl,url,textureUrl,fullUrl:full,center:[-90,0,-308]}}));
   if(request.endsWith('.glb'))return response(glb({images:[{uri:original},{uri:request===url?textureUrl:full}],
    textures:[{source:0,extensions:{KHR_texture_basisu:{source:1}}}]}));
   return response('bytes');
  }));
  for(const supported of [true,false]){
   const {fetched}=await prefetchPlace('eg_giza',new AbortController().signal,{origin,canUseKtx2:()=>supported});
   expect(fetched.filter(asset=>[sourceUrl,url,textureUrl,full,original].includes(asset))).toEqual(supported?[url,textureUrl]:[sourceUrl,original]);
  }
 });
 it('warms the original Khufu GLB with only the aliased low-resolution texture',async()=>{
  const sourceUrl='/assets/map/giza.glb',url='/assets/map/giza-khufu-2k.glb',textureUrl='/assets/map/khufu-2k.ktx2';
  const fullUrl='/assets/map/khufu-4k.ktx2',original='/assets/map/khufu.webp';
  vi.stubGlobal('fetch',vi.fn(async(request:string)=>{
   if(request.endsWith('.json'))return response(JSON.stringify({glb:sourceUrl,
    khufuTextureLod:{sourceUrl,url,textureUrl,fullUrl,center:[-90,0,-308],strategy:'image-alias'}}));
   if(request.endsWith('.glb'))return response(glb({images:[{uri:original},{uri:fullUrl}],
    textures:[{source:0,extensions:{KHR_texture_basisu:{source:1}}}]}));
   return response('bytes');
  }));
  const {fetched}=await prefetchPlace('eg_giza',new AbortController().signal,{origin,canUseKtx2:uri=>uri===textureUrl});
  expect(fetched.filter(asset=>[sourceUrl,url,textureUrl,fullUrl,original].includes(asset))).toEqual([sourceUrl,textureUrl]);
 });
 it('selects one Namsan or regional foliage atlas path per image',async()=>{
  const wood='/assets/life/namsan-backdrop-v1/forest-wood.webp';
  const leaves='/assets/life/namsan-backdrop-v1/forest-leaves.webp';
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.endsWith('.json')
   ?response(JSON.stringify(url.endsWith('/namsan.json')?{backdrop:{woodAtlas:wood,leavesAtlas:leaves}}:{})):response('bytes')));
  for(const place of ['namsan','rw_kinigi','ru_tiksi_tundra'] as const)for(const supported of [false,true]){
   const {fetched}=await prefetchPlace(place,new AbortController().signal,{origin,canUseKtx2:()=>supported});
   for(const source of place==='namsan'?[wood,leaves]:[regionalFoliageAtlas(place)]){
    const variant=foliageAtlasVariants[source]!;
    expect(fetched.filter(url=>[source,variant.ktx2,variant.webp].includes(url)))
     .toEqual([supported?variant.ktx2:variant.webp??source]);
   }
  }
 });
 it('skips an oversized advertised asset and stops an unadvertised stream at the byte budget',async()=>{
  const meta=JSON.stringify({glb:'/assets/large.glb'});let cancelled=0;
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.endsWith('.json')?response(meta):response(new Uint8Array(1000),{'Content-Length':'1000'})));
  const a=await prefetchPlace('cafe',new AbortController().signal,{origin,byteBudget:100});expect(a.status).toBe('budget');expect(a.skipped).toContain('/assets/large.glb');
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.endsWith('.json')?response(meta):new Response(new ReadableStream({pull(c){c.enqueue(new Uint8Array(30));},cancel(){cancelled++;}}))));
  const b=await prefetchPlace('cafe',new AbortController().signal,{origin,byteBudget:100});expect(b.status).toBe('budget');expect(b.bytes).toBeLessThanOrEqual(130);expect(cancelled).toBe(1);
 });
 it('aborts an in-flight request when connection policy changes',async()=>{
  const connection=Object.assign(new EventTarget(),{saveData:false});let entered!:()=>void;const started=new Promise<void>(r=>entered=r);
  vi.stubGlobal('fetch',vi.fn((_url:string,init:RequestInit)=>new Promise<Response>((_resolve,reject)=>{entered();init.signal!.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')));} )));
  const p=prefetchPlace('cafe',new AbortController().signal,{origin,connection});await started;connection.saveData=true;connection.dispatchEvent(new Event('change'));expect((await p).status).toBe('aborted');
 });
 it('continues after optional HTTP failures without starting decoding or a second scene',async()=>{
  const paths:string[]=[];vi.stubGlobal('fetch',vi.fn(async(url:string)=>{paths.push(url);if(url.endsWith('.json'))return response(JSON.stringify({glb:'/assets/bad.glb',lightmap:'/assets/light.png'}));return url.endsWith('.glb')?new Response('',{status:404}):response('image');}));
  const r=await prefetchPlace('cafe',new AbortController().signal,{origin});expect(r.failed).toEqual(['/assets/bad.glb']);expect(r.fetched).toContain('/assets/light.png');
 });
});
