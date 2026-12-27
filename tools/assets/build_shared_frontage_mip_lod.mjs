import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {ktx2MipSubset} from './ktx2_mip_subset.mjs';

const sourceReport='reports/SHARED_FRONTAGE_BAKE_FORMATS_2026_12_04.json';
const {places,rows:[row]}=JSON.parse(await readFile(sourceReport));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const original=await readFile('public'+row.source),full=await readFile(row.files.ktx2);
assert.equal(hash(original),row.pngSha256);
assert.equal(hash(full),row.ktx2Sha256);
const {bytes,width,height,levels,transfer}=ktx2MipSubset(full,1);
assert.deepEqual([width,height,levels,transfer],[1024,1024,11,1],'Irradiance must remain linear');
const sha256=hash(bytes),file=join(dirname(row.files.ktx2),`frontage-1k-${sha256.slice(0,12)}.ktx2`);
await writeFile(file,bytes);
execFileSync('basisu',['-validate',file],{stdio:'pipe',maxBuffer:4*1024*1024});
const allocation=(size,levels,compressed)=>Array.from({length:levels},(_,i)=>{
 const d=Math.max(1,size>>i);
 return compressed?Math.ceil(d/4)**2*16:d*d*4;
}).reduce((sum,bytes)=>sum+bytes,0);
const result={
 scope:'Local linear irradiance candidate for two places. Every retained 1K mip is byte-identical to the corresponding full-size compressed mip. Estimates cover one complete 2D texture without driver overhead. Page visual review is pending.',
 places,sourceReport,original:{url:row.source,sha256:row.pngSha256,bytes:original.length,rgba8MipBytes:allocation(row.width,12,false)},
 full:{file:row.files.ktx2,sha256:row.ktx2Sha256,bytes:full.length,width:row.width,height:row.height,
  gpuBlockBytes:allocation(row.width,12,true),sourceMeanError:row.ktxMean,sourceP99Error:row.ktxP99},
 lower:{file,sha256,bytes:bytes.length,width,height,levels,gpuBlockBytes:allocation(width,levels,true)},
 fallback:{file:row.files.webp,sha256:row.webpSha256,bytes:row.webp,decodedPixelsExact:row.exactWebp},
};
await writeFile('reports/SHARED_FRONTAGE_TEXTURE_LOD_2026_12_04.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
