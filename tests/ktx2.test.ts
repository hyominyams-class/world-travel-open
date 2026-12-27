import {it,expect,vi,beforeEach} from 'vitest';
import {Observable} from '@babylonjs/core/Misc/observable';
import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
beforeEach(()=>vi.resetModules());
function fixture(caps:Record<string,unknown>,reject=false,resolvedFormat=37808){
 const original={uri:'original.png',index:0},compressed={uri:'compressed.ktx2',index:1},owner={textures:[] as unknown[]};
 const scene={isDisposed:false,textures:[] as unknown[],getEngine:()=>({getCaps:()=>caps})};
 const texture={source:0,extensions:{KHR_texture_basisu:{source:1}},_textureInfo:{nonColorData:true}};
 const parent={onCompleteObservable:new Observable<void>(),onErrorObservable:new Observable<unknown>()};
 const created:unknown[]=[];
 const loader={isExtensionUsed:()=>true,gltf:{images:[original,compressed]},parent,babylonScene:scene,
  _createTextureAsync:vi.fn((_context,_sampler,image,assign,_options,color)=>{const result={_parentContainer:owner,dispose:vi.fn(),getInternalTexture:()=>({format:image===compressed?resolvedFormat:5}),image,color};created.push(result);assign(result);return image===compressed&&reject?Promise.reject(Error('decode failed')):Promise.resolve(result);})};
 return {loader,texture,original,compressed,parent,owner,scene,created};
}
it('uses the original if ASTC/BC7 are unavailable, including normal-map color space',async()=>{
 const {ResilientBasisTexture,supportsKtx2}=await import('../src/life/ktx2');const f=fixture({etc2:{}});
 expect(supportsKtx2({bptc:{}})).toBe(true);expect(supportsKtx2({astc:{}})).toBe(true);
 await new ResilientBasisTexture(f.loader as never)._loadTextureAsync('/textures/0',f.texture as never,()=>{});
 expect(f.loader._createTextureAsync).toHaveBeenCalledTimes(1);expect(f.loader._createTextureAsync.mock.calls[0][2]).toBe(f.original);expect(f.loader._createTextureAsync.mock.calls[0][5]).toBe(false);
});
it('loads only KTX2 on supported devices and preserves the color-data flag',async()=>{
 const {ResilientBasisTexture}=await import('../src/life/ktx2');const f=fixture({astc:{}});f.texture._textureInfo.nonColorData=false;
 await new ResilientBasisTexture(f.loader as never)._loadTextureAsync('/textures/0',f.texture as never,()=>{});
 expect(f.loader._createTextureAsync).toHaveBeenCalledTimes(1);expect(f.loader._createTextureAsync.mock.calls[0][2]).toBe(f.compressed);expect(f.loader._createTextureAsync.mock.calls[0][5]).toBe(true);
});
it('uses resizable originals when a compressed image exceeds the GPU dimension limit',async()=>{
 const {ResilientBasisTexture}=await import('../src/life/ktx2');const sizes=(await import('../src/life/ktx2Sizes.generated.json')).default;
 const f=fixture({astc:{},maxTextureSize:2048});f.compressed.uri=Object.entries(sizes).find(([,s])=>s.width===4096)![0];
 await new ResilientBasisTexture(f.loader as never)._loadTextureAsync('/textures/0',f.texture as never,()=>{});
 expect(f.loader._createTextureAsync.mock.calls[0][2]).toBe(f.original);
});
it('disposes failed candidates, removes delayed container entries and falls back once',async()=>{
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{
  const {ResilientBasisTexture}=await import('../src/life/ktx2');const f=fixture({bptc:{}},true),assign=vi.fn(t=>{if(t.image===f.compressed)t.hasAlpha=true;});
  const extension=new ResilientBasisTexture(f.loader as never);await extension._loadTextureAsync('/textures/0',f.texture as never,assign);
  const [bad,good]=f.created as {dispose:ReturnType<typeof vi.fn>;hasAlpha:boolean}[];expect(bad.dispose).toHaveBeenCalledTimes(1);expect(assign).toHaveBeenLastCalledWith(good);expect(good.hasAlpha).toBe(true);
  f.owner.textures.push(bad,good);f.scene.textures.push(bad,good);f.parent.onCompleteObservable.notifyObservers(undefined);
  expect(f.owner.textures).toEqual([good]);expect(f.scene.textures).toEqual([good]);
  await extension._loadTextureAsync('/textures/0',f.texture as never,assign);expect(f.loader._createTextureAsync.mock.calls.map(c=>c[2])).toEqual([f.compressed,f.original,f.original]);
 }finally{warn.mockRestore();}
});
it('ships the pinned decoder and each JS/WASM dependency with its recorded hash',()=>{
 const root='public/assets/decoders/ktx2-9.25.0/',manifest=JSON.parse(readFileSync(root+'manifest.json','utf8'));
 expect(manifest.version).toBe('9.25.0');expect(manifest.files).toHaveLength(11);
 for(const file of manifest.files){const b=readFileSync(root+file.file);expect(createHash('sha256').update(b).digest('hex')).toBe(file.sha256);if(file.file.endsWith('.wasm'))expect(WebAssembly.validate(b)).toBe(true);}
});

it('verifies the UASTC startup set before navigation and leaves optional transcoders local',async()=>{
 const {configureKtx2}=await import('../src/life/ktx2');
 const {KhronosTextureContainer2}=await import('@babylonjs/core/Misc/khronosTextureContainer2');
 const root='/assets/decoders/ktx2-9.25.0/';
 const fetchMock=vi.fn(async(url:string)=>new Response(new Uint8Array(readFileSync('public'+url))));
 vi.stubGlobal('fetch',fetchMock);
 const caps={getCaps:()=>({astc:{}})};
 try{
  await configureKtx2(caps as never);
  expect(fetchMock.mock.calls.map(([url])=>url).sort()).toEqual([
   'babylon.ktx2Decoder.js','uastc_astc.wasm','uastc_bc7.wasm','zstddec.wasm',
  ].map(name=>root+name));
  expect(KhronosTextureContainer2.URLConfig.wasmUASTCToASTC).toMatch(/^blob:/);
  expect(KhronosTextureContainer2.URLConfig.wasmMSCTranscoder).toBe(root+'msc_basis_transcoder.wasm');
  await configureKtx2(caps as never);
  expect(fetchMock).toHaveBeenCalledTimes(4);
 }finally{
  for(const url of Object.values(KhronosTextureContainer2.URLConfig))if(typeof url==='string'&&url.startsWith('blob:'))URL.revokeObjectURL(url);
  vi.unstubAllGlobals();
 }
});

it('replaces an engine checkerboard that resolves successfully after a shared-image failure',async()=>{
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{
  const {ResilientBasisTexture}=await import('../src/life/ktx2');const f=fixture({astc:{}},false,5),assign=vi.fn();
  const result=await new ResilientBasisTexture(f.loader as never)._loadTextureAsync('/textures/1',f.texture as never,assign);
  expect(f.loader._createTextureAsync.mock.calls.map(c=>c[2])).toEqual([f.compressed,f.original]);
  expect(result).toBe(f.created[1]);expect(assign).toHaveBeenLastCalledWith(f.created[1]);
 }
 finally{warn.mockRestore();}
});

it('accepts ETC2 only for a tagged tree albedo and retries the same image in a new scene',async()=>{
 vi.doMock('../src/life/ktx2Sizes.generated.json',()=>({default:{'tree.ktx2':{width:2048,height:2048,codec:'etc1s'}}}));
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{
  const {ResilientBasisTexture,canUseKtx2Image}=await import('../src/life/ktx2');
  const caps={etc2:{},maxTextureSize:4096};
  expect(canUseKtx2Image(caps,'tree.ktx2')).toBe(true);
  expect(canUseKtx2Image(caps,'unmarked.ktx2')).toBe(false);
  const valid=fixture(caps,false,37492);valid.compressed.uri='tree.ktx2';
  expect(await new ResilientBasisTexture(valid.loader as never)._loadTextureAsync('/textures/0',valid.texture as never,()=>{})).toBe(valid.created[0]);
  const failure=fixture(caps,false,5);failure.compressed.uri='tree.ktx2';
  expect(await new ResilientBasisTexture(failure.loader as never)._loadTextureAsync('/textures/0',failure.texture as never,()=>{})).toBe(failure.created[1]);
  expect(canUseKtx2Image(caps,'tree.ktx2')).toBe(true);
  const revisit=fixture(caps,false,37492);revisit.compressed.uri='tree.ktx2';
  expect(await new ResilientBasisTexture(revisit.loader as never)._loadTextureAsync('/textures/0',revisit.texture as never,()=>{})).toBe(revisit.created[0]);
  expect(canUseKtx2Image({astc:{},maxTextureSize:4096},'unmarked.ktx2')).toBe(true);
 }finally{warn.mockRestore();vi.doUnmock('../src/life/ktx2Sizes.generated.json');}
});

it('preserves another same-codec image in the same scene after one texture fails',async()=>{
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{
  const {ResilientBasisTexture}=await import('../src/life/ktx2');
  const failed=fixture({astc:{}},true),healthy=fixture({astc:{}});
  failed.compressed.uri='missing.ktx2';healthy.compressed.uri='present.ktx2';
  healthy.loader.babylonScene=failed.scene;
  await new ResilientBasisTexture(failed.loader as never)._loadTextureAsync('/textures/0',failed.texture as never,()=>{});
  const result=await new ResilientBasisTexture(healthy.loader as never)._loadTextureAsync('/textures/1',healthy.texture as never,()=>{});
  expect(result).toBe(healthy.created[0]);
  expect(healthy.loader._createTextureAsync).toHaveBeenCalledTimes(1);
 }finally{warn.mockRestore();}
});

it('suppresses a repeated failure of one embedded image without disabling other embedded images',async()=>{
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{
  const {ResilientBasisTexture}=await import('../src/life/ktx2');
  const failed=fixture({astc:{}},true),healthy=fixture({astc:{}});
  Object.assign(failed.compressed,{uri:undefined});Object.assign(healthy.compressed,{uri:undefined});
  healthy.loader.babylonScene=failed.scene;
  const extension=new ResilientBasisTexture(failed.loader as never);
  await extension._loadTextureAsync('/textures/0',failed.texture as never,()=>{});
  await extension._loadTextureAsync('/textures/1',failed.texture as never,()=>{});
  expect(failed.loader._createTextureAsync.mock.calls.map(call=>call[2])).toEqual([failed.compressed,failed.original,failed.original]);
  expect(await new ResilientBasisTexture(healthy.loader as never)._loadTextureAsync('/textures/2',healthy.texture as never,()=>{})).toBe(healthy.created[0]);
 }finally{warn.mockRestore();}
});

it('recognizes an ETC1S image registered for one scene and the matching GLB directory',async()=>{
 const {ResilientBasisTexture,canUseKtx2Image,registerSceneKtx2Profiles}=await import('../src/life/ktx2');
 const caps={etc2:{},maxTextureSize:1024},f=fixture(caps,false,37492);
 f.compressed.uri='roughness-candidate.ktx2';
 Object.assign(f.loader,{rootUrl:'http://localhost/assets/map-render-v1/'});
 const url='/assets/map-render-v1/'+f.compressed.uri;
 registerSceneKtx2Profiles(f.scene as never,{[url]:{width:1024,height:1024,codec:'etc1s'}});
 expect(canUseKtx2Image(caps,url,f.scene as never)).toBe(true);
 expect(canUseKtx2Image(caps,'/assets/other/'+f.compressed.uri,f.scene as never)).toBe(false);
 expect(canUseKtx2Image(caps,url,fixture(caps).scene as never)).toBe(false);
 expect(canUseKtx2Image({...caps,maxTextureSize:512},url,f.scene as never)).toBe(false);
 expect(await new ResilientBasisTexture(f.loader as never)._loadTextureAsync('/textures/0',f.texture as never,()=>{})).toBe(f.created[0]);
});

it('uses the low-resolution KTX2 URI only for the registered scene and load',async()=>{
 const {registerSceneKtx2Alias,ResilientBasisTexture}=await import('../src/life/ktx2');
 const root='/assets/map-render-v1/',name='a'.repeat(64)+'.ktx2',low='b'.repeat(64)+'.ktx2';
 const f=fixture({astc:{}}),another=fixture({astc:{}});
 for(const sample of [f,another]){
  sample.compressed.uri=name;
  Object.assign(sample.loader,{rootUrl:root});
  sample.loader._createTextureAsync.mockImplementation((_context,_sampler,image,assign)=>{
   const result={image,getInternalTexture:()=>({format:37808})};assign(result);return Promise.resolve(result);
  });
 }
 const clear=registerSceneKtx2Alias(f.scene as never,root+name,root+low);
 const load=async(sample:typeof f)=>{
  await new ResilientBasisTexture(sample.loader as never)._loadTextureAsync('/textures/0',sample.texture as never,()=>{});
  return sample.loader._createTextureAsync.mock.lastCall?.[2].uri;
 };
 expect(await load(f)).toBe(low);
 expect(await load(another)).toBe(name);
 clear();
 expect(await load(f)).toBe(name);
});
