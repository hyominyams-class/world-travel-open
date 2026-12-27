import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readGlb} from '../architecture/glb_geometry.mjs';
import {repackGlbIndices} from '../architecture/repack_glb_indices.mjs';

const place=process.argv.find(arg=>arg.startsWith('--place='))?.slice('--place='.length)??'eg_cairo';
const apply=process.argv.includes('--apply');
assert(!apply||place==='eg_cairo','Only Cairo has completed the initial screen comparison');
const sites={eg_cairo:{name:'cairo',folder:'egypt'},cafe:{name:'cafe',folder:'life'},library:{name:'library',folder:'life'}};
const site=sites[place];assert(site,'Unsupported topology candidate');
const audit=JSON.parse(await fs.readFile('reports/BASE_GLB_COINCIDENT_TRIANGLES_2026_12_03.json'));
const entry=audit.rows.find(row=>row.places.includes(place));
assert(entry?.candidates.length);
const sourcePath='public'+entry.url;
const source=await readGlb(sourcePath);
const digest=data=>createHash('sha256').update(data).digest('hex');
assert.equal(digest(source.bytes),entry.sha256,`${place} source changed after the scan`);
const metadataPath=`public/assets/${site.folder}/${site.name}.json`;
const initialMeta=await fs.readFile(metadataPath,'utf8'),meta=JSON.parse(initialMeta);
assert.equal(meta.glb,entry.url,`${place} primary model changed after the scan`);
const replacements=new Map(),changes=[];
for(const item of entry.candidates){
 if(place==='library'&&item.alphaMode!=='OPAQUE')continue;
 const primitive=source.json.meshes[item.meshId].primitives[item.primitive];
 assert.equal(primitive.indices,item.indicesAccessor);
 assert.equal(item.alphaMode,'OPAQUE');assert(!primitive.targets?.length);
 const attributes=Object.values(primitive.attributes).map(id=>{
  const accessor=source.json.accessors[id];
  return {values:source.accessor(id),width:accessor.type==='SCALAR'?1:Number(accessor.type.at(-1))};
 });
 const indices=source.accessor(item.indicesAccessor),kept=[];
 const same=(a,b)=>attributes.every(({values,width})=>{
  for(let component=0;component<width;component++)if(values[a*width+component]!==values[b*width+component])return false;
  return true;
 });
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  if(!same(a,b)&&!same(a,c)&&!same(b,c))kept.push(indices[i],indices[i+1],indices[i+2]);
 }
 if(kept.length===indices.length)continue;
 assert((indices.length-kept.length)/3<=item.coincidentTriangles);
 replacements.set(item.indicesAccessor,kept);
 changes.push({material:item.material,nodes:item.nodes,before:indices.length/3,after:kept.length/3});
}
const dir=`output/map-optimization/${site.name}-topology`;
await fs.mkdir(dir,{recursive:true});
assert(replacements.size>0);
const candidate=await repackGlbIndices(source,sourcePath,replacements,`${dir}/${site.name}-nondegenerate.glb`,
 {preserveTriangleCodec:place==='library'});
const report={scope:'Local candidate removes triangles only when two vertices match in every authored attribute, including their shadow-bias normal. Other buffers and retained face order are unchanged.',
 source:entry.url,sourceSha256:entry.sha256,coincidentTriangles:entry.coincidentTriangles,
 removedTriangles:changes.reduce((count,change)=>count+change.before-change.after,0),changes,candidate};
if(apply){
 const visual=JSON.parse(await fs.readFile('reports/CAIRO_TOPOLOGY_PIXELS_2026_12_03.json','utf8'));
 assert.equal(visual.sourceSha256,report.sourceSha256);
 assert.equal(visual.candidateSha256,candidate.sha256);
 const market=visual.rows.find(item=>item.view==='market'),street=visual.rows.find(item=>item.view==='street');
 assert.equal(market?.candidate.changedPixels,0);
 assert.equal(market?.restored.changedPixels,0);
 assert(street?.candidate.changedPixels<=street?.restored.changedPixels&&street.candidate.mean<=street.restored.mean);
 assert.equal(report.removedTriangles,entry.coincidentTriangles);
 assert.equal(await fs.readFile(metadataPath,'utf8'),initialMeta,'Cairo metadata changed during generation');
 assert.equal(digest(await fs.readFile(sourcePath)),entry.sha256,'Cairo source changed during generation');
 const url=`/assets/egypt/cairo-nondegenerate-${candidate.sha256.slice(0,12)}.glb`;
 await fs.copyFile(candidate.file,'public'+url);
 meta.exactTopology={sourceUrl:report.source,sourceSha256:report.sourceSha256,url,sha256:candidate.sha256,removedTriangles:report.removedTriangles};
 const temporary=`${metadataPath}.${process.pid}.tmp`;
 await fs.writeFile(temporary,JSON.stringify(meta,null,2)+'\n');
 await fs.rename(temporary,metadataPath);
 report.appliedUrl=url;
}
const date=place==='library'?'2026_12_04':'2026_12_03';
await fs.writeFile(`reports/${site.name.toUpperCase()}_TOPOLOGY_CANDIDATE_${date}.json`,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
