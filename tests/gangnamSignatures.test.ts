import {expect,it} from 'vitest';
import {missing} from './localSources';
import {readFileSync} from 'node:fs';
import {thirdPersonWorld,validPlayerPoint} from '../src/life/thirdPersonWorld';
const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
it('restores relation footprints as real collision geometry and preserves the 203m landmark',()=>{
 const input=read('data/processed/geo/gangnam/signature-input-v8.json'),meta=read('public/assets/life/gangnam.json');
 expect(input.buildings).toHaveLength(8);expect(input.routeIntersections).toEqual([]);
 expect(input.buildings.find((b:any)=>b.id==='relation/8311185').height).toBe(203);
 const world=thirdPersonWorld('gangnam',meta);
 for(const b of input.buildings.filter((b:any)=>b.id.startsWith('relation/'))){
  for(let i=0;i<b.rings.length;i++){
   const id=b.id+(b.rings.length>1?`/part-${i}`:'');
   expect(meta.collisionPolygons.find((p:any)=>p.id===id)?.ring).toEqual(b.rings[i].map(([x,y]:number[])=>[x,-y]));
  }
 }
 const samsung=input.buildings.find((b:any)=>b.id==='relation/8311185');
 expect(validPlayerPoint(world,samsung.centroid[0],-samsung.centroid[1])).toBe(false);
});
it.skipIf(missing('public/assets/life/gangnam-signatures-v8/bake.json'))('keeps landmark irradiation independent and retains all older baked UVs',()=>{
 const meta=read('public/assets/life/gangnam.json');
 expect(new Set([meta.nightBake.texture,meta.facadeBake.texture,meta.architectureBake.texture,meta.signatureBake.texture]).size).toBe(4);
 const bake=read('public/assets/life/gangnam-signatures-v8/bake.json');expect(meta.signatureBake.scale).toBeGreaterThanOrEqual(bake.maximumLinearValue);
 const bytes=readFileSync(`public${meta.glb}`),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 for(const prefix of ['NightBaked ','FacadeBaked ','ArchitectureBaked ','SignatureBaked ']){
  const primitives=g.meshes.flatMap((m:any)=>m.primitives).filter((p:any)=>g.materials[p.material]?.name.startsWith(prefix));
  expect(primitives.length).toBeGreaterThan(0);for(const p of primitives)expect(p.attributes.TEXCOORD_1).toBeDefined();
 }
 expect(new Set(bake.buildings.map((b:any)=>b.style)).size).toBe(8);
});
it('uses the address-bearing Montessori body rather than extruding only its narrow named strip',()=>{
 const input=read('data/processed/geo/gangnam/signature-input-v8.json');
 const monte=input.buildings.find((b:any)=>b.id==='way/504506979');
 expect(monte.sourceIds).toEqual(['way/504506976','way/504506979']);
 const ring=monte.rings[0];let twiceArea=0;for(let i=1;i<ring.length;i++)twiceArea+=ring[i-1][0]*ring[i][1]-ring[i][0]*ring[i-1][1];
 expect(Math.abs(twiceArea)/2).toBeGreaterThan(300);
 expect(monte.bodyHeight).toBe(35);
});
