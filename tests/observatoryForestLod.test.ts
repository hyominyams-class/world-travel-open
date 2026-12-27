import {it,expect,vi} from 'vitest';
import {createHash} from 'node:crypto';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Observable} from '@babylonjs/core/Misc/observable';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import {MeshoptCompression} from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import {ObservatoryForestLod} from '../src/life/ObservatoryForestLod';
import {IndexRangeLod,type IndexRangeSidecarSpec} from '../src/life/IndexRangeLod';
import metadata from '../public/assets/life/observatory.json';
import type {ObservatoryForestLodSpec} from '../src/life/ObservatoryForestLod';

const forestParts=metadata.cityForestIndexLod.parts;

it('switches only the forest draw range and keeps original indices ready for photos or zoom',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 try{
  const spec:ObservatoryForestLodSpec={
   sourceUrl:'/base.glb',sourceSha256:'source',url:'/legacy.glb',sha256:'legacy',
   cameraBounds:{min:[-64,-32,-64],max:[64,48,64]},
   parts:forestParts.map(p=>({...p,originalIndices:36,reducedIndices:12}))};
  const meshes=spec.parts.map(p=>MeshBuilder.CreateBox(p.name,{},scene));
  const original=Array.from(meshes[0].getIndices()!);
  for(const mesh of meshes)mesh.setIndices([...original,...original.slice(0,12)]);
  const lod=new ObservatoryForestLod(meshes,spec),eye={x:0,y:1.6,z:-10.8};
  const ranges=()=>meshes.map(mesh=>[mesh.subMeshes[0].indexStart,mesh.subMeshes[0].indexCount]);
  expect(ranges()).toEqual(Array(8).fill([0,36]));
  lod.update(eye,.82,1080,false);
  expect(ranges()).toEqual(Array(8).fill([36,12]));
  const pass=()=>({onBeforeBindObservable:new Observable<RenderTargetTexture>(),onAfterUnbindObservable:new Observable<RenderTargetTexture>()});
  const reflection=pass(),shadow=pass();lod.useOriginalInPass(reflection);lod.useOriginalInPass(shadow);
  reflection.onBeforeBindObservable.notifyObservers(reflection as RenderTargetTexture);
  shadow.onBeforeBindObservable.notifyObservers(shadow as RenderTargetTexture);
  expect(ranges()).toEqual(Array(8).fill([0,36]));
  shadow.onAfterUnbindObservable.notifyObservers(shadow as RenderTargetTexture);
  expect(ranges()).toEqual(Array(8).fill([0,36]));
  reflection.onAfterUnbindObservable.notifyObservers(reflection as RenderTargetTexture);
  expect(ranges()).toEqual(Array(8).fill([36,12]));
  for(const [camera,fov,height,photo] of [[eye,.82,1080,true],[eye,.3,1080,false],[eye,.82,2160,false],[{...eye,x:70},.82,1080,false]] as const){
   lod.update(camera,fov,height,photo);
   expect(ranges()).toEqual(Array(8).fill([0,36]));
   lod.update(eye,.82,1080,false);
  }
  lod.useOriginal();
  expect(ranges()).toEqual(Array(8).fill([0,36]));
  expect(Array.from(meshes[0].getIndices()!).slice(0,36)).toEqual(original);
  expect(()=>new ObservatoryForestLod(meshes.slice(1),spec)).toThrow('Invalid observatory forest draw range');
 }finally{scene.dispose();engine.dispose();}
});

it.each([
 ['cafe room',['cafe_cement','cafe_oakLight']],
 ['cityhall windows',['BackgroundGlazing','OfficeWindowsCool','OfficeWindowsWarm']],
 ['observatory forest',forestParts.map(part=>part.name)],
])('installs %s index ranges and retains the original geometry on failure',async(label,names)=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
 const decoder=vi.spyOn(MeshoptCompression,'Default','get').mockReturnValue({
  async decodeGltfBufferAsync(encoded:Uint8Array,count:number,stride:number,mode:string){
   const result=new Uint8Array(count*stride);
   MeshoptDecoder.decodeGltfBuffer(result,count,stride,encoded,mode);
   return result;
  },
 } as MeshoptCompression);
 try{
  const meshes=names.map(name=>MeshBuilder.CreateBox(name,{},scene));
  const first=meshes.map(mesh=>Array.from(mesh.getIndices()!));
  const vertices=meshes.map(mesh=>mesh.getVertexBuffer('position'));
  const reduced=first.map(indices=>Uint32Array.from(indices.slice(0,12)));
  const blocks=reduced.map(indices=>MeshoptEncoder.encodeGltfBuffer(new Uint8Array(indices.buffer),indices.length,4,'INDICES'));
  const payload=Uint8Array.from(Buffer.concat(blocks));
  const spec:IndexRangeSidecarSpec={
   sourceUrl:'/base.glb',sourceSha256:'source',
   cameraBounds:{min:[-6,0,-6],max:[6,3.5,6]},
   parts:meshes.map(mesh=>({name:mesh.name,originalIndices:36,reducedIndices:12})),
   indexBuffer:{url:'/room.bin',sha256:createHash('sha256').update(payload).digest('hex'),bytes:payload.length,
    ranges:meshes.map((mesh,i)=>({level:1,id:mesh.name,offset:blocks.slice(0,i).reduce((n,block)=>n+block.length,0),bytes:blocks[i].length,count:12}))},
  };
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(Uint8Array.from(payload,value=>value^1))));
  await expect(IndexRangeLod.fromSidecar(meshes,spec,new AbortController().signal,meshes.length,label)).rejects.toThrow('digest mismatch');
  expect(meshes.map(mesh=>Array.from(mesh.getIndices()!))).toEqual(first);
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(payload)));
  const lod=await IndexRangeLod.fromSidecar(meshes,spec,new AbortController().signal,meshes.length,label);
  expect(meshes.every((mesh,i)=>mesh.getVertexBuffer('position')===vertices[i])).toBe(true);
  expect(meshes.map(mesh=>Array.from(mesh.getIndices()!))).toEqual(first.map((indices,i)=>[...indices,...reduced[i]]));
  lod.update({x:0,y:1.6,z:0},.82,1080,false);
  expect(meshes.map(mesh=>[mesh.subMeshes[0].indexStart,mesh.subMeshes[0].indexCount])).toEqual(meshes.map(()=>[36,12]));
  lod.useOriginal();
  expect(meshes.map(mesh=>[mesh.subMeshes[0].indexStart,mesh.subMeshes[0].indexCount])).toEqual(meshes.map(()=>[0,36]));
 }finally{
  vi.unstubAllGlobals();decoder.mockRestore();scene.dispose();engine.dispose();
 }
});
