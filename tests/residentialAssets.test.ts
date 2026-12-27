import {readFileSync} from 'node:fs';import {it,expect} from 'vitest';
import {missing} from './localSources';
import {architectureRoles} from '../src/life/ArchitectureMaterials';
const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
it.skipIf(missing('public/assets/life/residential-v1/manifest.json'))('declares four owned envelopes and three complete LOD roots with explicit material roles',()=>{
 const manifest=read('public/assets/life/residential-v1/manifest.json');expect(manifest.buildings).toHaveLength(4);
 for(const b of manifest.buildings){
  expect(b.lodDistances).toEqual([25,140]);const bytes=readFileSync('public'+b.url),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  for(let i=0;i<3;i++)expect(g.nodes.some((n:any)=>n.name?.endsWith('_LOD'+i)&&n.children?.length)).toBe(true);
  for(const m of g.materials)expect(architectureRoles).toContain(b.materialRoles[m.name]);
  const roomMaterials=new Set(g.materials.map((m:any,i:number)=>['nearInterior','farInterior'].includes(b.materialRoles[m.name])?i:-1));
  for(const mesh of g.meshes)for(const p of mesh.primitives)if(roomMaterials.has(p.material))expect(p.attributes.TEXCOORD_0).toBeDefined();
  expect(b.windows.length).toBeGreaterThan(0);expect(new Set(b.windows.map((w:any)=>w.id)).size).toBe(b.windows.length);
 }
});
it.skipIf(missing('public/assets/life/residential-v1/gangnam.json'))('stages replacements without changing gameplay collision, spawn or existing lightmaps',()=>{
 for(const place of ['gangnam','apartment']){
  const before=read(`output/residential-v1/${place}-before.json`),after=read(`public/assets/life/residential-v1/${place}.json`);
  for(const key of ['collisionPolygons','colliders','walkBounds','spawn','destination','nightBake','facadeBake','architectureBake','signatureBake'])expect(after[key]).toEqual(before[key]);
  expect(after.architectureAssets.filter((a:any)=>a.materialRoles).length).toBe(place==='gangnam'?3:1);
 }
});
it.skipIf(missing('public/assets/life/residential-v1/gangnam.json'))('preserves all four irradiance channels in the stripped Gangnam context',()=>{
 const meta=read('public/assets/life/residential-v1/gangnam.json');const bytes=readFileSync('public'+meta.glb),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 for(const prefix of ['NightBaked ','FacadeBaked ','ArchitectureBaked ','SignatureBaked ']){
  const primitives=g.meshes.flatMap((m:any)=>m.primitives).filter((p:any)=>g.materials[p.material]?.name.startsWith(prefix));
  expect(primitives.length).toBeGreaterThan(0);for(const p of primitives)expect(p.attributes.TEXCOORD_1).toBeDefined();
 }
});
