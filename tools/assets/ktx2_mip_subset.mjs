import assert from 'node:assert/strict';

const headerSize=80,levelSize=24,magic='ab4b5458203230bb0d0a1a0a';
const u32=(data,offset)=>data.readUInt32LE(offset);
const u64=(data,offset)=>Number(data.readBigUInt64LE(offset));
function level(data,index){
 const start=headerSize+index*levelSize,offset=u64(data,start),size=u64(data,start+8),decoded=u64(data,start+16);
 assert(Number.isSafeInteger(offset)&&Number.isSafeInteger(size)&&offset+size<=data.length);
 return {bytes:data.subarray(offset,offset+size),decoded};
}

/** Drop only the highest mips of a 2D Zstd KTX2. Preserve retained encoded blocks. */
export function ktx2MipSubset(full,skip){
 assert.equal(full.subarray(0,12).toString('hex'),magic);
 assert.deepEqual([u32(full,28),u32(full,32),u32(full,36),u32(full,44)],[0,0,1,2]);
 assert.equal(u64(full,64),0);assert.equal(u64(full,72),0);
 const sourceWidth=u32(full,20),sourceHeight=u32(full,24),sourceLevels=u32(full,40);
 assert(Number.isInteger(skip)&&skip>0&&skip<sourceLevels&&sourceLevels===Math.floor(Math.log2(Math.max(sourceWidth,sourceHeight)))+1);
 assert(headerSize+sourceLevels*levelSize<=full.length);
 const kept=Array.from({length:sourceLevels-skip},(_,i)=>level(full,i+skip));
 const width=Math.max(1,Math.floor(sourceWidth/2**skip)),height=Math.max(1,Math.floor(sourceHeight/2**skip));
 const header=Buffer.from(full.subarray(0,headerSize)),levels=Buffer.alloc(kept.length*levelSize);
 header.writeUInt32LE(width,20);header.writeUInt32LE(height,24);header.writeUInt32LE(kept.length,40);
 let length=header.length+levels.length;
 const blocks=[header,levels];
 const append=(bytes,alignment)=>{
  const gap=(alignment-length%alignment)%alignment;
  if(gap)blocks.push(Buffer.alloc(gap));
  const offset=length+gap;
  blocks.push(bytes);length=offset+bytes.length;
  return offset;
 };
 for(const [offsetIndex,lengthIndex] of [[48,52],[56,60]]){
  const from=u32(full,offsetIndex),size=u32(full,lengthIndex);
  assert(from+size<=full.length);
  header.writeUInt32LE(size?append(full.subarray(from,from+size),4):0,offsetIndex);
 }
 // Keep the KTX2 file order from smallest to largest while indexing from mip 0.
 for(let i=kept.length-1;i>=0;i--){
  const {bytes,decoded}=kept[i],index=i*levelSize;
  levels.writeBigUInt64LE(BigInt(append(bytes,16)),index);
  levels.writeBigUInt64LE(BigInt(bytes.length),index+8);
  levels.writeBigUInt64LE(BigInt(decoded),index+16);
 }
 const bytes=Buffer.concat(blocks);
 assert.equal(bytes.length,length);
 for(let i=0;i<kept.length;i++)assert.deepEqual(level(bytes,i),kept[i]);
 return {bytes,width,height,levels:kept.length,transfer:bytes[u32(bytes,48)+14]};
}
