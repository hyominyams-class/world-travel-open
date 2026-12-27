import {expect,it} from 'vitest';
import {missing} from './localSources';
import {readFileSync} from 'node:fs';
import {gangnamNightLighting,gangnamLightingMinute} from '../src/life/gangnamNight';
it('keeps midnight on the night side of the evening lighting curve',()=>{
 expect(gangnamLightingMinute(0)).toBe(1440);expect(gangnamLightingMinute(120)).toBe(1560);expect(gangnamLightingMinute(840)).toBe(840);
});
it('uses baked night illumination without adding a second direct diffuse pass',()=>{
 const night=gangnamNightLighting(1),day=gangnamNightLighting(0);
 expect(night.sun).toBe(0);expect(night.directWeight).toBe(0);expect(night.bakedWeight).toBe(1);
 expect(day.bakedWeight).toBe(0);expect(day.directWeight).toBe(1);
 const transition=gangnamNightLighting(.5);expect(transition.bakedWeight+transition.directWeight).toBe(1);
 expect(gangnamNightLighting(2)).toEqual(night);expect(night.exposure).toBeCloseTo(1.08);expect(night.fill).toBeGreaterThan(.1);
});
it.skipIf(missing('public/assets/life/gangnam-night-v3/bake.json'))('preserves an atlas UV channel on every baked primitive',()=>{
 const meta=JSON.parse(readFileSync('public/assets/life/gangnam.json','utf8'));
 const b=readFileSync(`public${meta.glb}`);const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());let count=0;
 for(const mesh of g.meshes)for(const p of mesh.primitives)if(g.materials[p.material]?.name.startsWith('NightBaked ')){expect(p.attributes.TEXCOORD_1).toBeDefined();count++;}
 expect(count).toBeGreaterThan(15);
 const bake=JSON.parse(readFileSync('public/assets/life/gangnam-night-v3/bake.json','utf8'));expect(bake.scale).toBeGreaterThanOrEqual(bake.maximumLinearValue);expect(bake.maximumLinearValue).toBeGreaterThan(.1);
});
it.skipIf(missing('public/assets/life/gangnam-facade-v5/bake.json'))('keeps new facade lighting separate from the original storefront atlas',()=>{
 const meta=JSON.parse(readFileSync('public/assets/life/gangnam.json','utf8'));
 expect(meta.facadeBake.texture).not.toBe(meta.nightBake.texture);
 const bytes=readFileSync(`public${meta.glb}`),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 const baked=g.meshes.flatMap((m:any)=>m.primitives).filter((p:any)=>g.materials[p.material]?.name.startsWith('FacadeBaked '));
 expect(baked.length).toBeGreaterThan(20);
 for(const p of baked)expect(p.attributes.TEXCOORD_1).toBeDefined();
 const bake=JSON.parse(readFileSync('public/assets/life/gangnam-facade-v5/bake.json','utf8'));
 expect(meta.facadeBake.scale).toBeGreaterThanOrEqual(bake.maximumLinearValue);
 expect(bake.buildings).toHaveLength(3);expect(bake.occupiedNearRooms).toBeGreaterThan(50);
});
it.skipIf(missing('public/assets/life/gangnam-facade-v5/towers.json'))('differentiates residential towers from offices without changing mapped heights',()=>{
 const report=JSON.parse(readFileSync('public/assets/life/gangnam-facade-v5/towers.json','utf8'));
 const source=JSON.parse(readFileSync('data/processed/geo/gangnam/scene-input.json','utf8'));
 expect(report.count).toBe(70);expect(new Set(report.buildings.map((b:any)=>b.style)).size).toBeGreaterThanOrEqual(6);
 const homes=report.buildings.filter((b:any)=>['apartments','residential'].includes(b.sourceBuilding));
 expect(homes).toHaveLength(10);
 for(const b of homes)expect(b.style).toMatch(/^residential_/);
 for(const b of report.buildings)expect(b.height).toBe(source.buildings.find((s:any)=>s.id===b.id).height);
 expect(report.addedFaces).toBeLessThan(report.removedFaces);
});
it.skipIf(missing('public/assets/life/gangnam-architecture-v7/bake.json'))('ships independent architectural irradiance and PBR maps without altering mapped envelopes',()=>{
 const meta=JSON.parse(readFileSync('public/assets/life/gangnam.json','utf8'));
 const bake=JSON.parse(readFileSync('public/assets/life/gangnam-architecture-v7/bake.json','utf8'));
 const source=JSON.parse(readFileSync('data/processed/geo/gangnam/scene-input.json','utf8'));
 expect(meta.architectureBake.texture).not.toBe(meta.facadeBake.texture);
 expect(meta.architectureBake.scale).toBeGreaterThanOrEqual(bake.maximumLinearValue);
 expect(bake.occupiedNearRooms).toBeGreaterThan(0);
 for(const b of bake.buildings)expect(b.height).toBe(source.buildings.find((s:any)=>s.id===b.id).height);
 const bytes=readFileSync(`public${meta.glb}`),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 const materials=g.materials.filter((m:any)=>m.name.startsWith('ArchitectureBaked '));expect(materials.length).toBeGreaterThan(0);
 for(const m of materials.filter((m:any)=>/limestone|granite|panel/.test(m.name))){expect(m.normalTexture).toBeDefined();expect(m.pbrMetallicRoughness.baseColorTexture).toBeDefined();expect(m.pbrMetallicRoughness.metallicRoughnessTexture).toBeDefined();}
 for(const mesh of g.meshes)for(const p of mesh.primitives)if(g.materials[p.material]?.name.startsWith('ArchitectureBaked ')){expect(p.attributes.TEXCOORD_0).toBeDefined();expect(p.attributes.TEXCOORD_1).toBeDefined();}
});
