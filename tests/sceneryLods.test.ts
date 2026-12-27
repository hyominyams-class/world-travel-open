import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {MeshoptEncoder} from 'meshoptimizer';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {AssetContainer} from '@babylonjs/core/assetContainer';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshoptCompression} from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import {selectSceneryLod} from '../src/life/sceneryLodPolicy';
import manifest from '../src/life/sceneryLods.generated.json';
const load=vi.hoisted(()=>vi.fn());
vi.mock('@babylonjs/core/Loading/sceneLoader',()=>({LoadAssetContainerAsync:load}));
import {SceneryMeshLods,type SceneryLodFamily} from '../src/life/SceneryMeshLods';
beforeEach(()=>vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}))));
afterEach(()=>vi.unstubAllGlobals());

it('protects near views/photos and uses hysteresis without exceeding one pixel',()=>{
 expect(selectSceneryLod([.1,.2],5,2)).toBe(0);
 expect(selectSceneryLod([.1,.2],50,2,true)).toBe(0);
 expect(selectSceneryLod([.7,.9],50,0)).toBe(1);
 expect(selectSceneryLod([.7,.9],50,2)).toBe(2);
 expect(selectSceneryLod([.7,1.01],50,2)).toBe(1);
 expect(selectSceneryLod([NaN,Infinity],50,2)).toBe(0);
 expect(selectSceneryLod([.1,.2],NaN,0)).toBe(0);
});
it('ships only useful, source-identified geometry with no duplicate textures',()=>{
 for(const family of Object.values(manifest.families)){
  const source=readFileSync('public'+family.sourceUrl);expect(createHash('sha256').update(source).digest('hex')).toBe(family.sha256);
  const sourceCount=family.parts.reduce((n,p)=>n+p.sourceIndices,0);
  expect(family.levels.at(-1)!.parts.reduce((n,p)=>n+p.indices,0)).toBeLessThan(sourceCount*.7);
  for(const level of family.levels){
   const b=readFileSync('public'+level.url);expect(createHash('sha256').update(b).digest('hex')).toBe(level.sha256);
   const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
   expect(g.images??[]).toHaveLength(0);expect(g.textures??[]).toHaveLength(0);expect(g.materials??[]).toHaveLength(0);
   expect(level.parts.map(p=>p.id)).toEqual(family.parts.map(p=>p.id));
   expect(level.parts.every(p=>Number.isFinite(p.localError)&&p.localError>=0)).toBe(true);
  }
 }
});
function fixture(inheritSourceLights=false,deferLoading=false){
 const engine=new NullEngine({renderWidth:1280,renderHeight:720,textureSize:512,deterministicLockstep:false,lockstepMaxSteps:4}),scene=new Scene(engine);
 const camera=new UniversalCamera('camera',Vector3.Zero(),scene);scene.activeCamera=camera;camera.setTarget(new Vector3(0,0,1));camera.getViewMatrix(true);
 const material=new StandardMaterial('source material',scene),sourceMesh=MeshBuilder.CreateSphere('high',{segments:16},scene);sourceMesh.material=material;sourceMesh._internalMetadata={gltf:{pointers:['/meshes/0/primitives/0']}};sourceMesh.setEnabled(false);
 const source=new AssetContainer(scene);source.meshes=[sourceMesh];
 const high=sourceMesh.createInstance('original');high.position.z=50;high.computeWorldMatrix(true);
 const low=new AssetContainer(scene),prototype=MeshBuilder.CreateBox('low',{},scene);prototype._internalMetadata=sourceMesh._internalMetadata;low.meshes=[prototype];
 const family:SceneryLodFamily={sourceUrl:'/source.glb',sha256:'unused',parts:[{id:'/meshes/0/primitives/0',sourceVertices:sourceMesh.getTotalVertices(),sourceIndices:sourceMesh.getTotalIndices()}],levels:[{url:'/low.glb',parts:[{id:'/meshes/0/primitives/0',indices:prototype.getTotalIndices(),localError:.001}]}]};
 const manager=new SceneryMeshLods(scene,{inheritSourceLights,deferLoading});manager.register(family,source,[high]);
 return {scene,engine,camera,material,sourceMesh,high,low,prototype,manager,family,dispose:()=>{manager.dispose();scene.dispose();engine.dispose();}};
}
describe('scenery geometry ownership and fallback',()=>{
 it('waits for the owner readiness latch and starts only once when deferred',async()=>{
  const f=fixture(false,true);load.mockClear();load.mockResolvedValueOnce(f.low);
  try{
   f.scene.onAfterRenderObservable.notifyObservers(f.scene);expect(load).not.toHaveBeenCalled();expect(f.manager.stats.started).toBe(false);
   const ready=f.manager.startLoading();expect(f.manager.startLoading()).toBe(ready);await ready;expect(load).toHaveBeenCalledTimes(1);expect(f.manager.stats.parts).toBe(1);
  }finally{f.dispose();}
 });
 it('does not start a deferred load after disposal',async()=>{
  const f=fixture(false,true);load.mockClear();f.manager.dispose();await f.manager.startLoading();expect(load).not.toHaveBeenCalled();f.dispose();
 });
 it('keeps the original visible until the selected instanced shader is ready',async()=>{
  const f=fixture(),mask=f.high.layerMask;load.mockResolvedValueOnce(f.low);
  const ready=vi.spyOn(f.prototype,'isReady').mockReturnValue(false);
  try{
   await f.manager.startLoading();f.manager.update(true);
   expect(ready).toHaveBeenCalledWith(true,true);
   expect(f.high.layerMask).toBe(mask);
   expect(f.manager.stats.levels).toEqual([1,0,0]);
   ready.mockReturnValue(true);f.manager.update(true);
   expect(f.high.layerMask).toBe(0);
   expect(f.manager.stats.levels).toEqual([0,1,0]);
  }finally{f.dispose();}
 });
 it('keeps selection independent when one- and two-level meshes share a scene',async()=>{
  const f=fixture();
  const source=new AssetContainer(f.scene);
  source.meshes=[f.sourceMesh];
  const second=f.sourceMesh.createInstance('two-level original');
  second.position.z=60;
  vi.spyOn(f.prototype,'isReady').mockReturnValue(true);
  load.mockResolvedValueOnce(f.low);
  const levels=[1,2].map(level=>{
   const container=new AssetContainer(f.scene);
   const prototype=MeshBuilder.CreateBox(`second level ${level}`,{},f.scene);
   prototype._internalMetadata=f.sourceMesh._internalMetadata;
   vi.spyOn(prototype,'isReady').mockReturnValue(true);
   container.meshes=[prototype];
   load.mockResolvedValueOnce(container);
   return {url:`/second-${level}.glb`,parts:[{id:'/meshes/0/primitives/0',indices:prototype.getTotalIndices(),localError:.001}]};
  });
  try{
   f.manager.register({sourceUrl:'/source.glb',sha256:'unused',parts:f.family.parts,levels},source,[second]);
   await f.manager.startLoading();
   f.manager.update(true);
   expect(f.manager.stats.levels).toEqual([0,1,1]);
   f.manager.update(true);
   expect(f.manager.stats.levels).toEqual([0,1,1]);
  }finally{f.dispose();}
 });
 it('can inherit the ordered effective lights without changing original light filters',async()=>{
  const f=fixture(true);load.mockResolvedValueOnce(f.low);
  try{
   const light=new DirectionalLight('container source light',new Vector3(0,-1,0),f.scene);light.includedOnlyMeshes=[f.sourceMesh];
   f.scene.onAfterRenderObservable.notifyObservers(f.scene);await f.manager.ready;f.manager.update(true);
   await vi.waitFor(()=>{f.manager.update(true);expect(f.manager.stats.levels).toEqual([0,1,0]);});
   expect(f.prototype.lightSources).toEqual(f.sourceMesh.lightSources);expect(Array.from(light.includedOnlyMeshes,m=>m.uniqueId)).toEqual([f.sourceMesh.uniqueId]);
   light.includedOnlyMeshes=[];f.manager.update(true);expect(f.prototype.lightSources).toEqual(f.sourceMesh.lightSources);
   f.manager.dispose();expect(Array.from(light.includedOnlyMeshes,m=>m.uniqueId)).toEqual([]);expect(f.sourceMesh.isDisposed()).toBe(false);
  }finally{f.dispose();}
 });
 it('keeps moving actors aligned between LOD selection updates',async()=>{
  const f=fixture(),root=new TransformNode('moving vehicle',f.scene);f.high.parent=root;load.mockResolvedValueOnce(f.low);
  try{
   f.scene.onAfterRenderObservable.notifyObservers(f.scene);await f.manager.ready;f.manager.update(true);
   const low=f.scene.meshes.find(m=>m.metadata?.renderLod)!;expect(low.isEnabled()).toBe(true);
   for(let frame=0;frame<30;frame++){
    root.position.set(frame*.2,.1,frame*.1);root.rotation.y=frame*.02;
    f.high.computeWorldMatrix(true);low.computeWorldMatrix(true);
    expect(Array.from(low.getWorldMatrix().m)).toEqual(Array.from(f.high.getWorldMatrix().m));
   }
   root.setEnabled(false);expect(low.isEnabled()).toBe(false);
   root.setEnabled(true);f.manager.setPinned(true);f.manager.update(true);expect(low.isEnabled()).toBe(false);expect(f.high.layerMask).not.toBe(0);
  }finally{f.dispose();}
 });
 it('keeps the render copy disabled when the authored leaf is hidden, then restores it',async()=>{
  const f=fixture(),mask=f.high.layerMask;load.mockResolvedValueOnce(f.low);
  try{
   await f.manager.startLoading();f.manager.update(true);
   const low=f.scene.meshes.find(mesh=>mesh.metadata?.renderLod)!;
   expect(low.isEnabled(false)).toBe(true);
   const write=vi.spyOn(low,'setEnabled');
   f.manager.update(true);expect(write).not.toHaveBeenCalled();
   f.high.setEnabled(false);f.manager.update(true);f.manager.update(true);
   expect(low.isEnabled(false)).toBe(false);expect(f.high.layerMask).toBe(mask);
   expect(write).toHaveBeenCalledExactlyOnceWith(false);
   f.high.setEnabled(true);f.manager.update(true);expect(low.isEnabled(false)).toBe(true);
  }finally{f.dispose();}
 });
 it('loads after first render, preserves query/source geometry and restores detail for photos/dispose',async()=>{
  const f=fixture(),mask=f.high.layerMask,geometry=f.sourceMesh.geometry;load.mockResolvedValueOnce(f.low);
  try{
   expect(f.manager.stats.started).toBe(false);f.scene.onAfterRenderObservable.notifyObservers(f.scene);await f.manager.ready;
   f.manager.update(true);expect(f.manager.stats.levels).toEqual([0,1,0]);expect(f.high.layerMask).toBe(0);
   expect(f.high.isEnabled()&&f.high.isVisible).toBe(true);expect(f.sourceMesh.geometry).toBe(geometry);expect(f.prototype.material).toBe(f.material);
   f.manager.setPinned(true);f.manager.update(true);expect(f.high.layerMask).toBe(mask);expect(f.manager.stats.levels).toEqual([1,0,0]);
   f.manager.setPinned(false);f.manager.update(true);f.manager.dispose();expect(f.high.layerMask).toBe(mask);expect(f.high.isDisposed()).toBe(false);expect(f.scene.materials).toContain(f.material);
  }finally{f.dispose();}
 });
 it('retains originals after load failure and mismatched source IDs',async()=>{
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  for(const mismatch of [false,true]){const f=fixture();if(mismatch)f.family.parts[0].id='/meshes/99/primitives/0';else load.mockRejectedValueOnce(Error('offline'));
   try{const mask=f.high.layerMask;f.scene.onAfterRenderObservable.notifyObservers(f.scene);await f.manager.ready;expect(f.manager.stats.failures).toHaveLength(1);expect(f.high.layerMask).toBe(mask);expect(f.manager.stats.parts).toBe(0);}finally{f.dispose();}}
  warn.mockRestore();
 });
 it('pins original meshes for overlapping captures independently of photo-preview state',async()=>{
  const f=fixture(),mask=f.high.layerMask;
  load.mockResolvedValueOnce(f.low);
  try{
   await f.manager.startLoading();f.manager.update(true);
   expect(f.high.layerMask).toBe(0);
   const first=f.manager.holdOriginal(),second=f.manager.holdOriginal();
   expect(f.high.layerMask).toBe(mask);
   expect(f.scene.meshes.filter(m=>m.metadata?.renderLod&&m.isEnabled())).toHaveLength(0);
   first();first();f.manager.setPinned(false);f.manager.update(true);
   expect(f.high.layerMask).toBe(mask);
   f.manager.setPinned(true);second();
   expect(f.high.layerMask).toBe(mask);
   f.manager.setPinned(false);f.manager.update();
   expect(f.high.layerMask).toBe(0);
  }finally{f.dispose();}
 });
 it('reselects geometry immediately after a turn without translation or zoom',async()=>{
  const now=vi.spyOn(performance,'now').mockReturnValue(10);
  const f=fixture(),mask=f.high.layerMask;
  load.mockResolvedValueOnce(f.low);
  try{
   await f.manager.startLoading();
   f.manager.update(true);expect(f.high.layerMask).toBe(0);
   f.camera.setTarget(new Vector3(0,0,-1));f.camera.getViewMatrix(true);
   f.manager.update();
   expect(f.high.layerMask).toBe(mask);
  }finally{now.mockRestore();f.dispose();}
 });
 it('disposes a late load instead of attaching it to a dead scene owner',async()=>{
  const f=fixture();let complete!:(c:AssetContainer)=>void;load.mockImplementationOnce(()=>new Promise(r=>complete=r));
  f.scene.onAfterRenderObservable.notifyObservers(f.scene);await vi.waitFor(()=>expect(complete).toBeTypeOf('function'));f.manager.dispose();await f.manager.ready;complete(f.low);
  await vi.waitFor(()=>expect(f.prototype.isDisposed()).toBe(true));expect(f.high.isDisposed()).toBe(false);f.dispose();
 });
 it('settles readiness and aborts a pending download on disposal',async()=>{
  let signal!:AbortSignal;vi.stubGlobal('fetch',vi.fn((_url,options)=>{signal=options.signal;return new Promise(()=>{});}));
  const f=fixture(false,true);try{const ready=f.manager.startLoading();expect(signal.aborted).toBe(false);f.manager.dispose();await ready;expect(signal.aborted).toBe(true);expect(f.high.isDisposed()).toBe(false);}finally{f.dispose();}
 });
 it('falls back for changed light membership and removes ghosts when the source is disposed',async()=>{
  const f=fixture();load.mockResolvedValueOnce(f.low);
  try{
   f.scene.onAfterRenderObservable.notifyObservers(f.scene);await f.manager.ready;f.manager.update(true);
   expect(f.manager.stats.levels).toEqual([0,1,0]);
   const light=new DirectionalLight('original-only',new Vector3(0,-1,0),f.scene);light.includedOnlyMeshes=[f.sourceMesh];f.manager.update(true);
   expect(f.manager.stats.levels).toEqual([1,0,0]);light.dispose();f.manager.update(true);expect(f.manager.stats.levels).toEqual([0,1,0]);
   f.high.dispose();f.manager.update(true);expect(f.scene.meshes.filter(m=>m.metadata?.renderLod&&m.isEnabled())).toHaveLength(0);
  }finally{f.dispose();}
 });
});

describe('index-only scenery LODs',()=>{
 async function setup(invalidIndex=false){
  const f=fixture(false,true);
  f.manager.dispose();
  const manager=new SceneryMeshLods(f.scene,{deferLoading:true});
  const source=new AssetContainer(f.scene);source.meshes=[f.sourceMesh];
  const id='/meshes/0/primitives/0',original=f.sourceMesh.getIndices()!;
  const levels=[{parts:[{id,localError:.001,indices:6}]},{parts:[{id,localError:.002,indices:3}]}];
  const blocks=levels.map(({parts:[{indices}]},level)=>{
   const values=Uint32Array.from(Array.from(original).slice(0,indices));
   if(invalidIndex&&level===1)values[0]=f.sourceMesh.getTotalVertices();
   return MeshoptEncoder.encodeGltfBuffer(new Uint8Array(values.buffer),values.length,4,'INDICES');
  });
  const payload=Uint8Array.from(Buffer.concat(blocks));
  const sha256=createHash('sha256').update(payload).digest('hex');
  const ranges=blocks.map((block,i)=>({level:i+1,id,offset:i===0?0:blocks[0].length,bytes:block.length,count:levels[i].parts[0].indices}));
  const family={sourceUrl:'/source.glb',sha256:'source',parts:f.family.parts,levels,
   indexBuffer:{url:'/lod.bin',sha256,bytes:payload.length,ranges}};
  manager.register(family,source,[f.high]);
  return {...f,manager,payload,dispose:()=>{manager.dispose();f.dispose();}};
 }
 beforeEach(async()=>{
  await MeshoptEncoder.ready;
  const decoder=runInNewContext(readFileSync('public/assets/decoders/meshopt_decoder.js','utf8')+'\nMeshoptDecoder',{WebAssembly,Uint8Array});
  await decoder.ready;
  vi.spyOn(MeshoptCompression,'Default','get').mockReturnValue({
   decodeGltfBufferAsync:async(encoded:Uint8Array,count:number,stride:number,mode:string)=>decoder.decodeGltfBufferAsync(count,stride,encoded,mode),
  } as MeshoptCompression);
 });
 afterEach(()=>vi.restoreAllMocks());
 it('fetches both levels once and restores source detail for near views, photos and removal',async()=>{
  const f=await setup(),source=f.sourceMesh.geometry!,mask=f.high.layerMask;
  const request=vi.fn(async(_url:string)=>new Response(f.payload));
  vi.stubGlobal('fetch',request);
  try{
   await f.manager.startLoading();
   expect(request).toHaveBeenCalledTimes(1);
   expect(request.mock.calls[0]?.[0]).toBe('/lod.bin?v='+createHash('sha256').update(f.payload).digest('hex'));
   const lows=f.scene.meshes.filter(m=>m.metadata?.renderLod);
   expect(lows.map(m=>m.getTotalIndices())).toEqual([6,3]);
   expect(lows.every(m=>m.getVertexBuffer('position')?.getBuffer()===source.getVertexBuffer('position')?.getBuffer())).toBe(true);
   f.manager.update(true);expect(f.manager.stats.levels).toEqual([0,0,1]);
   expect(f.high.layerMask).toBe(0);
   f.high.position.z=3;f.high.computeWorldMatrix(true);f.manager.update(true);expect(f.high.layerMask).toBe(mask);
   f.high.position.z=50;f.high.computeWorldMatrix(true);f.manager.update(true);expect(f.high.layerMask).toBe(0);
   f.manager.setPinned(true);f.manager.update(true);expect(f.high.layerMask).toBe(mask);
   f.manager.setPinned(false);f.manager.update(true);expect(f.high.layerMask).toBe(0);
   f.sourceMesh.setVerticesData('position',f.sourceMesh.getVerticesData('position')!);
   f.manager.update(true);expect(f.high.layerMask).toBe(mask);
   f.manager.dispose();
   expect(lows.every(m=>m.isDisposed())).toBe(true);
   expect(f.sourceMesh.geometry).toBe(source);
   expect(f.sourceMesh.getVerticesData('position')?.length).toBeGreaterThan(0);
  }finally{f.dispose();}
 });
 it('rejects modified data and index references beyond the source, keeping the whole original family visible',async()=>{
  vi.spyOn(console,'warn').mockImplementation(()=>{});
  for(const corrupt of ['bytes','index']){
   const f=await setup(corrupt==='index'),mask=f.high.layerMask;
   if(corrupt==='bytes')f.payload[0]^=1;
   vi.stubGlobal('fetch',vi.fn(async()=>new Response(f.payload)));
   try{
    await f.manager.startLoading();f.manager.update(true);
    expect(f.manager.stats.failures).toHaveLength(1);
    expect(f.manager.stats.parts).toBe(0);
    expect(f.high.layerMask).toBe(mask);
    expect(f.scene.meshes.some(m=>m.metadata?.renderLod)).toBe(false);
   }finally{f.dispose();}
  }
 });
});
