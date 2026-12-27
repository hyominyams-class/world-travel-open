import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {glbResources} from '../tools/assets/glbResources';
import {travelImage,travelModel,travelResource,gardenAssets,lawnTexture} from '../src/life/travelLite';
import {prefetchPlace} from '../src/travel/prefetch';
import lite from '../src/life/travelLite.generated.json';
import rooms from '../src/life/travelRooms.generated.json';

const origin='https://game.example';
const read=(url:string)=>readFileSync('public'+url);
const gltf=(url:string)=>{
 const bytes=read(url);
 return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
};
afterEach(()=>vi.unstubAllGlobals());
describe('travel performance assets',()=>{
 it('keeps the garden small, with valid same-directory dependencies and hashes',()=>{
  const garden=new Set([...Object.values(gardenAssets),lawnTexture]);
  for(const url of Object.values(gardenAssets))for(const path of glbResources(read(url),url.slice(1)))garden.add('/'+path);
  expect([...garden].reduce((n,u)=>n+statSync('public'+u).size,0)).toBeLessThan(3_000_000);
  const all=new Set([...garden,...Object.values(lite.images),...Object.values(rooms)]);
  for(const url of Object.values(rooms))for(const path of glbResources(read(url),url.slice(1)))all.add('/'+path);
  for(const url of all){
   const digest=createHash('sha256').update(read(url)).digest('hex');
   expect(url).toContain('/'+digest+'.');
  }
 });
 it('keeps mesh names, node binding, indices and position counts for existing LOD controllers',()=>{
  for(const [source,variant] of Object.entries(rooms)){
   const layout=(g:ReturnType<typeof gltf>)=>[g.nodes,g.meshes.map((m:{name:string;primitives:{indices:number;attributes:{POSITION:number}}[]})=>
    [m.name,m.primitives.map(p=>[g.accessors[p.indices].count,g.accessors[p.attributes.POSITION].count])])];
   expect(layout(gltf(variant))).toEqual(layout(gltf(source)));
  }
 });
 it('preserves image format and uses smaller files with the same origin',async()=>{
  vi.stubGlobal('location',{origin});
  for(const [url,out] of Object.entries(lite.images)){
   expect(await travelResource(origin+url)).toBe(out);
   expect(out.split('.').pop()).toBe(url.split('.').pop());
   const a=read(url),b=read(out);
   expect(b.length).toBeLessThan(a.length);
   if(url.endsWith('.ktx2')){
    expect(b.readUInt32LE(40)).toBe(a.readUInt32LE(40)-1);
    expect(b.readUInt32LE(20)).toBe(a.readUInt32LE(20)/2);
    expect(b.readUInt32LE(24)).toBe(a.readUInt32LE(24)/2);
   }
  }
  expect(travelImage('/assets/a.jpg')).toBe('/assets/a.jpg');
  for(const url of ['https://other.test/assets/a','/private/a','/assets/../a','/assets/x/%2e%2e/a'])
   await expect(travelResource(url)).rejects.toThrow();
 });
 it('warms the exact compact room and its index sidecar only in performance mode',async()=>{
  const meta=JSON.parse(read('/assets/life/cafe.json').toString());
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(url.endsWith('.json')?JSON.stringify(meta):'bytes')));
  for(const compact of [false,true]){
   const {fetched}=await prefetchPlace('cafe',new AbortController().signal,{origin,lite:compact});
   expect(fetched).toContain(compact?travelModel(meta.glb):meta.glb);
   expect(fetched).not.toContain(compact?meta.glb:travelModel(meta.glb));
   expect(fetched.some(u=>u.startsWith(meta.roomIndexLod.indexBuffer.url))).toBe(true);
  }
 });
});
