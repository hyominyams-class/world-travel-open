import {it,expect} from 'vitest';
import {createHash} from 'node:crypto';
import manifest from '../src/life/sceneryLods.generated.json';
// @ts-expect-error asset tooling is intentionally JavaScript
import {readGlb} from '../tools/architecture/glb_geometry.mjs';

it('keeps every grass-blade triangle and attribute while reducing the seed-head part',async()=>{
 const family=manifest.families['ornamental-grass'],source=await readGlb('public'+family.sourceUrl);
 function triangles(glb:typeof source,mesh:number){
  const p=glb.json.meshes[mesh].primitives[0],names=Object.keys(p.attributes).sort(),data=Object.fromEntries(names.map(n=>[n,glb.accessor(p.attributes[n])])),count=glb.json.accessors[p.attributes.POSITION].count;
  const vertex=Array.from({length:count},(_,i)=>createHash('sha256').update(JSON.stringify(names.map(n=>{const width=data[n].length/count;return[n,...data[n].slice(i*width,(i+1)*width)];}))).digest('hex'));
  const indices=glb.accessor(p.indices),faces=[];for(let i=0;i<indices.length;i+=3){const a=vertex[indices[i]],b=vertex[indices[i+1]],c=vertex[indices[i+2]];faces.push([a+b+c,b+c+a,c+a+b].sort()[0]);}return faces.sort();
 }
 const blades=triangles(source,1);
 for(const level of family.levels){
  const lod=await readGlb('public'+level.url);expect(lod.json.nodes).toEqual(source.json.nodes);expect(triangles(lod,1)).toEqual(blades);
  expect(level.parts[1].localError).toBe(0);expect(level.parts[1].indices).toBe(family.parts[1].sourceIndices);
  expect(level.parts[0].indices).toBeLessThan(family.parts[0].sourceIndices*.7);
 }
});
