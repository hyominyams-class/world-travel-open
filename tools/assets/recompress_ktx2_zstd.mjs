import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {constants,zstdCompressSync} from 'node:zlib';

const args=process.argv.slice(2);
const minimum=Number(args.find(arg=>arg.startsWith('--min-savings='))?.slice('--min-savings='.length)??0);
assert(Number.isSafeInteger(minimum)&&minimum>=0,'Invalid minimum savings');
const [decoderPath,output,report,...inputs]=args.filter(arg=>!arg.startsWith('--min-savings='));
assert(decoderPath&&output&&report&&inputs.length,'Usage: recompress_ktx2_zstd.mjs DECODER OUT_DIR REPORT INPUT [...]');
const decoder=await fs.readFile(decoderPath);
const {instance}=await WebAssembly.instantiate(decoder,{env:{emscripten_notify_memory_growth(){}}});
const {memory,malloc,free,ZSTD_decompress,ZSTD_isError}=instance.exports;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

function decode(bytes,length){
 const input=malloc(bytes.length),output=malloc(length);
 try{
  assert(input&&output,'Cannot allocate KTX2 decode memory');
  new Uint8Array(memory.buffer,input,bytes.length).set(bytes);
  const written=ZSTD_decompress(output,length,input,bytes.length);
  assert(!ZSTD_isError(written)&&written===length,'Packaged decoder could not reproduce the KTX2 mip');
  return Buffer.from(new Uint8Array(memory.buffer,output,length));
 }finally{free(input);free(output);}
}
const offset64=(input,index)=>{
 const value=Number(input.readBigUInt64LE(index));
 assert(Number.isSafeInteger(value));
 return value;
};

await fs.mkdir(output,{recursive:true});
const results=[];
for(const asset of inputs){
 const input=await fs.readFile(asset);
 assert.equal(input.subarray(0,12).toString('hex'),'ab4b5458203230bb0d0a1a0a');
 assert.equal(input.readUInt32LE(44),2,'Expected Zstd supercompression');
 assert.equal(offset64(input,64),0);
 assert.equal(offset64(input,72),0);
 const levels=input.readUInt32LE(40);
 assert(levels>0&&80+24*levels<=input.length);
 const mips=Array.from({length:levels},(_,level)=>{
  const index=80+24*level;
  const from=offset64(input,index),stored=offset64(input,index+8),decoded=offset64(input,index+16);
  assert(stored>0&&decoded>0&&from+stored<=input.length);
  return {level,index,from,stored,decoded};
 }).sort((a,b)=>a.from-b.from);
 const start=mips[0].from;
 assert(start>=80+24*levels);
 for(const index of [48,56])assert(input.readUInt32LE(index)+input.readUInt32LE(index+4)<=start);
 assert.equal(mips.at(-1).from+mips.at(-1).stored,input.length);
 const prefix=Buffer.from(input.subarray(0,start));
 let at=start,previousEnd=start;
 const chunks=[prefix],checks=[];
 for(const mip of mips){
  assert(mip.from>=previousEnd);previousEnd=mip.from+mip.stored;
  const original=input.subarray(mip.from,previousEnd);
  const raw=decode(original,mip.decoded);
  const recompressed=zstdCompressSync(raw,{params:{[constants.ZSTD_c_compressionLevel]:19}});
  const chosen=recompressed.length<original.length?recompressed:original;
  assert(decode(chosen,mip.decoded).equals(raw));
  prefix.writeBigUInt64LE(BigInt(at),mip.index);
  prefix.writeBigUInt64LE(BigInt(chosen.length),mip.index+8);
  chunks.push(chosen);at+=chosen.length;
  checks.push({level:mip.level,decodedBytes:mip.decoded,decodedSha256:hash(raw),sourceBytes:mip.stored,candidateBytes:chosen.length});
 }
 const candidate=Buffer.concat(chunks,at);
 const sha256=hash(candidate),savedBytes=input.length-candidate.length;
 const file=savedBytes>=minimum?path.join(output,sha256+'.ktx2'):undefined;
 if(file)await fs.writeFile(file,candidate);
 results.push({asset,sourceSha256:hash(input),sourceBytes:input.length,sha256,file,bytes:candidate.length,
  savedBytes,width:input.readUInt32LE(20),height:input.readUInt32LE(24),levels:checks.sort((a,b)=>a.level-b.level)});
}
const result={scope:'Local lossless texture repack. Existing UASTC blocks, DFD and KVD preserved; each original and candidate mip decoded by the deployed Babylon Zstd WASM.',decoderSha256:hash(decoder),results};
await fs.writeFile(report,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(results.map(({sourceBytes,bytes,savedBytes,levels})=>({sourceBytes,bytes,savedBytes,levels:levels.length}))));
