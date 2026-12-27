import {describe,it,expect} from 'vitest';
import {readGlb,connectedComponents} from '../tools/architecture/glb_geometry.mjs';

describe('Giza distant canopy silhouette',()=>{
 it('keeps four complete support poles and a closed full-area cloth without increasing distant geometry cost',async()=>{
  const g=await readGlb('public/assets/egypt/props-v1/canopy-lod2.glb');
  const [cloth,wood]=g.json.meshes[0].primitives;
  const cp=g.accessor(cloth.attributes.POSITION),ci=g.accessor(cloth.indices),wp=g.accessor(wood.attributes.POSITION),wi=g.accessor(wood.indices);
  expect((ci.length+wi.length)/3).toBeLessThan(279);
  const groups=connectedComponents(wp,wi);
  const poles=groups.filter((p:{min:number[];max:number[]})=>p.min[1]<.01&&p.max[1]>3.09);
  expect(poles).toHaveLength(4);
  for(const x of [-4.5,4.5])for(const z of [-4.5,4.5])expect(poles.some((p:{center:number[]})=>Math.abs(p.center[0]-x)<.01&&Math.abs(p.center[2]-z)<.01)).toBe(true);
  let clothArea=0;
  for(let k=0;k<ci.length;k+=3){const q=ci.slice(k,k+3).map((i:number)=>cp.slice(i*3,i*3+3)),u=q[1].map((v:number,i:number)=>v-q[0][i]),v=q[2].map((v:number,i:number)=>v-q[0][i]);clothArea+=Math.hypot(...u.map((_:number,i:number)=>u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3]))/2;}
  expect(clothArea).toBeGreaterThan(209);
  expect(clothArea).toBeLessThan(211);
 });
 it('uses the original materials, textures, placement origin and outward faces',async()=>{
  const source=await readGlb('public/assets/egypt/props-v1/canopy-v1.glb'),g=await readGlb('public/assets/egypt/props-v1/canopy-lod2.glb');
  expect(g.json.materials).toEqual(source.json.materials);expect(g.json.images).toEqual(source.json.images);expect(g.json.nodes).toEqual(source.json.nodes);
  for(const p of g.json.meshes[0].primitives){const pos=g.accessor(p.attributes.POSITION),norm=g.accessor(p.attributes.NORMAL),ix=g.accessor(p.indices);
   for(let k=0;k<ix.length;k+=3){const q=ix.slice(k,k+3).map((i:number)=>pos.slice(i*3,i*3+3)),u=q[1].map((v:number,i:number)=>v-q[0][i]),v=q[2].map((v:number,i:number)=>v-q[0][i]),face=u.map((_:number,i:number)=>u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3]),n=norm.slice(ix[k]*3,ix[k]*3+3);expect(face.reduce((sum:number,v:number,i:number)=>sum+v*n[i],0)).toBeGreaterThan(0);}
  }
 });
});
