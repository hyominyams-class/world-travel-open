import {it,expect} from 'vitest';
import fs from 'node:fs';import crypto from 'node:crypto';
import manifest from '../src/life/trafficLods.generated.json';
// The asset reader decodes EXT_meshopt_compression without normalizing values.
// @ts-expect-error asset tooling is intentionally JavaScript
import {readGlb} from '../tools/architecture/glb_geometry.mjs';
it.each(Object.entries(manifest.families))('preserves exact attributes, node transforms and bounded index counts for %s',async(_id,family)=>{
 const source=await readGlb('public'+family.sourceUrl),p=source.json.meshes[0].primitives[0];
 expect(crypto.createHash('sha256').update(source.bytes).digest('hex')).toBe(family.sha256);
 const names=Object.keys(p.attributes).sort(),widths:Record<string,number>={VEC2:2,VEC3:3,VEC4:4};
 const data=Object.fromEntries(names.map(n=>[n,source.accessor(p.attributes[n])]));
 const tuple=(values:Record<string,number[]>,g:typeof source.json,primitive:typeof p,i:number)=>names.flatMap(n=>{const width=widths[g.accessors[primitive.attributes[n]].type];return values[n].slice(i*width,(i+1)*width);}).join(',');
 const vertices=new Set(Array.from({length:family.parts[0].sourceVertices},(_,i)=>tuple(data,source.json,p,i)));
 for(const level of family.levels){
  const lod=await readGlb('public'+level.url),lp=lod.json.meshes[0].primitives[0];
  expect(crypto.createHash('sha256').update(lod.bytes).digest('hex')).toBe(level.sha256);expect(lod.json.nodes).toEqual(source.json.nodes);
  for(const key of ['images','textures','materials','skins','animations'])expect(lod.json[key]??[]).toHaveLength(0);
  expect(Object.keys(lp.attributes).sort()).toEqual(names);expect(level.parts[0].indices).toBeLessThan(family.parts[0].sourceIndices*.7);
  const attributes=Object.fromEntries(names.map(n=>[n,lod.accessor(lp.attributes[n])]));
  for(const name of names){const a=lod.json.accessors[lp.attributes[name]],old=source.json.accessors[p.attributes[name]];expect([a.componentType,a.normalized]).toEqual([old.componentType,old.normalized]);}
  for(let i=0;i<level.parts[0].vertices;i++)expect(vertices.has(tuple(attributes,lod.json,lp,i))).toBe(true);
  expect(lod.accessor(lp.indices).every((i:number)=>i<level.parts[0].vertices)).toBe(true);
 }
 expect(fs.existsSync('public'+family.sourceUrl)).toBe(true);
});
