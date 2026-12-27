import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Scene} from '@babylonjs/core/scene';
import {expect,it,vi} from 'vitest';
import {loadCheckedTexture} from '../src/life/checkedTexture';
import {KhufuAlbedoLod,khufuWantsFull} from '../src/life/KhufuAlbedoLod';
import {OriginalAlbedoCapture} from '../src/life/OriginalAlbedoCapture';
import {DistanceAlbedoLod} from '../src/life/DistanceAlbedoLod';
import {gizaPropWantsOriginal} from '../src/travel/egypt/gizaPropPolicy';

vi.mock('../src/life/checkedTexture',()=>({loadCheckedTexture:vi.fn()}));

it('uses the reference distance, render height and zoom with hysteresis',()=>{
 expect(khufuWantsFull(434,.82,1080,false)).toBe(false);
 expect(khufuWantsFull(434,.55,1080,false)).toBe(true);
 expect(khufuWantsFull(335,.82,1080,false)).toBe(false);
 expect(khufuWantsFull(335,.82,1080,true)).toBe(true);
 expect(khufuWantsFull(370,.82,1080,true)).toBe(false);
 expect(khufuWantsFull(270,.82,720,false)).toBe(false);
});

it('keeps a ready image during switches and restores the active close texture after a photo',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine),load=vi.mocked(loadCheckedTexture);
 const low=new Texture(null,scene),full=new Texture(null,scene),original=new Texture(null,scene);
 const material=new PBRMaterial('limestone',scene);
 try{
  engine.getCaps().maxTextureSize=4096;
  low.url='/2k.ktx2';material.albedoTexture=low;
  low.uScale=2;low.wrapU=Texture.CLAMP_ADDRESSMODE;
  load.mockReset().mockResolvedValueOnce(full).mockResolvedValueOnce(original);
  const lod=KhufuAlbedoLod.create(scene,material,{sourceUrl:'/source.glb',url:'/variant.glb',textureUrl:low.url,
   fullUrl:'/4k.ktx2',originalUrl:'/4k.webp',center:[0,0,0]})!;
  const photos=new OriginalAlbedoCapture(scene);
  photos.register(material,low.url,{url:'/4k.webp',width:4096,height:4096});
  const near={x:0,y:0,z:250},far={x:0,y:0,z:500};
  lod.update(near,.82,1080,false);
  expect(material.albedoTexture).toBe(low);
  await vi.waitFor(()=>expect(lod.state.loading).toBe(false));
  lod.update(near,.82,1080,false);
  expect(material.albedoTexture).toBe(full);
  expect(full.uScale).toBe(2);
  expect(full.wrapU).toBe(Texture.CLAMP_ADDRESSMODE);
  await photos.capture(async()=>{
   expect(photos.isCapturing).toBe(true);
   lod.update(far,.82,1080,photos.isCapturing);
   expect(material.albedoTexture).toBe(original);
  });
  expect(material.albedoTexture).toBe(full);
  lod.update(far,.82,1080,false);
  expect(material.albedoTexture).toBe(low);
  expect(load.mock.calls.map(call=>call[1])).toEqual(['/4k.ktx2','/4k.webp']);
 }finally{scene.dispose();engine.dispose();}
});

it('discards a late near texture after returning to the far view',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine),load=vi.mocked(loadCheckedTexture);
 const low=new Texture(null,scene),late=new Texture(null,scene);
 const material=new PBRMaterial('limestone',scene);
 try{
  engine.getCaps().maxTextureSize=4096;
  low.url='/2k.ktx2';material.albedoTexture=low;
  let finish!:(texture:Texture)=>void;
  load.mockReset().mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  const dispose=vi.spyOn(late,'dispose');
  const lod=KhufuAlbedoLod.create(scene,material,{sourceUrl:'/source.glb',url:'/variant.glb',textureUrl:low.url,
   fullUrl:'/4k.ktx2',originalUrl:'/4k.webp',center:[0,0,0]})!;
  lod.update({x:0,y:0,z:250},.82,1080,false);
  lod.update({x:0,y:0,z:500},.82,1080,false);
  expect(load.mock.calls[0][2].signal?.aborted).toBe(true);
  finish(late);
  await vi.waitFor(()=>expect(dispose).toHaveBeenCalledOnce());
  expect(material.albedoTexture).toBe(low);
 }finally{scene.dispose();engine.dispose();}
});

it('requests Giza prop detail based on projected distance with a stable return threshold',()=>{
 expect(gizaPropWantsOriginal('rubble',16,.78,1080,false)).toBe(false);
 expect(gizaPropWantsOriginal('rubble',16,.78,1080,true)).toBe(true);
 expect(gizaPropWantsOriginal('rubble',16,.52,1080,false)).toBe(true);
 expect(gizaPropWantsOriginal('rubble',12,.78,720,false)).toBe(false);
 expect(gizaPropWantsOriginal('basket',8,.78,1080,false)).toBe(false);
 expect(gizaPropWantsOriginal('basket',8,.78,1080,true)).toBe(true);
 expect(gizaPropWantsOriginal('basket',.1,.78,0,false)).toBe(false);
});

it('loads the original Giza prop albedo once nearby and safely releases it after returning to distance',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine),load=vi.mocked(loadCheckedTexture);
 const low=new Texture(null,scene),near=new Texture(null,scene);
 const material=new PBRMaterial('basket',scene);
 try{
  material.albedoTexture=low;low.wrapV=Texture.MIRROR_ADDRESSMODE;low.uOffset=.2;
  load.mockReset().mockResolvedValueOnce(undefined).mockResolvedValueOnce(near);
  const lod=new DistanceAlbedoLod(scene,material,low,{width:2048,height:2048,originalUrl:'/basket.webp'});
  lod.setNear(true);await vi.waitFor(()=>expect(lod.state.loading).toBe(false));
  lod.setNear(true);expect(material.albedoTexture).toBe(low);
  expect(load).toHaveBeenCalledTimes(1);
  lod.setNear(false);lod.setNear(true);await vi.waitFor(()=>expect(lod.state.loading).toBe(false));
  lod.setNear(true);expect(material.albedoTexture).toBe(near);
  expect(near.wrapV).toBe(Texture.MIRROR_ADDRESSMODE);expect(near.uOffset).toBe(.2);
  const release=vi.spyOn(near,'dispose');
  lod.setNear(false);
  expect(release).toHaveBeenCalledTimes(1);expect(material.albedoTexture).toBe(low);
 }finally{scene.dispose();engine.dispose();}
});
