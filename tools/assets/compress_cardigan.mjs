import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readGlb, writeGlb } from '../architecture/glb_geometry.mjs';

const input='assets-src/characters/cardigan-protagonist-v1/combined-lossless.glb';
const output='public/assets/characters/player-cardigan-v1.glb';
const source=await readGlb(input),json=structuredClone(source.json);
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const chunks=[];let length=0,fallback=0;
function append(bytes){const padding=Buffer.alloc((4-length%4)%4);chunks.push(padding);length+=padding.length;const offset=length;chunks.push(Buffer.from(bytes));length+=bytes.length;return offset;}
for(const [index,view] of json.bufferViews.entries()) {
  const original=source.json.bufferViews[index];
  const bytes=source.binary.subarray(original.byteOffset??0,(original.byteOffset??0)+original.byteLength);
  const accessors=json.accessors.filter(a=>a.bufferView===index);
  // Preserve raw IEEE float bytes, UVs, skin weights and index ordering. No quantization.
  if(accessors.length===1 && !accessors[0].sparse && !(accessors[0].byteOffset??0)) {
    const a=accessors[0],components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
    const componentBytes={5121:1,5123:2,5125:4,5126:4}[a.componentType];
    const stride=original.byteStride??components*componentBytes;
    if(stride%4===0 && stride<=256 && bytes.length===a.count*stride) {
      const mode=original.target===34963?'INDICES':'ATTRIBUTES';
      const compressed=MeshoptEncoder.encodeGltfBuffer(new Uint8Array(bytes),a.count,stride,mode);
      const decoded=new Uint8Array(bytes.length);
      MeshoptDecoder.decodeGltfBuffer(decoded,a.count,stride,compressed,mode);
      assert.deepEqual(Buffer.from(decoded),bytes,`View ${index} must decode exactly`);
      if(compressed.length<bytes.length){
        view.buffer=1;view.byteOffset=fallback;fallback+=bytes.length;
        view.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:append(compressed),byteLength:compressed.length,byteStride:stride,count:a.count,mode}};
        continue;
      }
    }
  }
  view.buffer=0;view.byteOffset=append(bytes);
}
json.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];
json.extensionsUsed=[...new Set([...(json.extensionsUsed??[]),'EXT_meshopt_compression'])];
json.extensionsRequired=[...new Set([...(json.extensionsRequired??[]),'EXT_meshopt_compression'])];
await writeGlb(output,json,Buffer.concat(chunks));
const packed=await readGlb(output);
for(let i=0;i<json.accessors.length;i++)assert.deepEqual(packed.accessor(i),source.accessor(i));
const report={input,output,beforeBytes:source.bytes.length,afterBytes:packed.bytes.length,vertices:json.accessors[json.meshes[0].primitives[0].attributes.POSITION].count,triangles:json.accessors[json.meshes[0].primitives[0].indices].count/3,allAccessorsExact:true,textureBytesUnchanged:true,clips:json.animations.map(a=>a.name)};
await fs.writeFile('reports/CARDIGAN_COMPRESSION.json',JSON.stringify(report,null,2)+'\n');console.log(report);
