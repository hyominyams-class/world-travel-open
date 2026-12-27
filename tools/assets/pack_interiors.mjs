// Preserve positions and triangle order bit-for-bit. Flat normals come from
// fragment derivatives. Round the baked display tint to the nearest 8-bit
// value after the very same transfer function used by the review shader.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

// Blender duplicates vertices at every flat-shading seam. The game derives
// flat normals from screen-space derivatives, so only the exact 24 bytes
// consumed by the shader must be equal. Do not weld by position alone.
function compactGeometry(g,binary){
  const [position,uv,tint,faces]=g.bufferViews.map((view,i)=>{
    assert.equal(g.accessors[i].bufferView,i===0?0:i+1);
    assert(!view.byteStride&&!g.accessors[i].byteOffset);
    g.accessors[i].bufferView=i;
    return binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
  });
  const sourceCount=g.accessors[0].count;
  assert.equal(g.accessors[2].componentType,5123);
  const transfer=Uint8Array.from({length:65536},(_,i)=>Math.round(255*Math.pow(i/65535,.45455)));
  const colors=Buffer.alloc(sourceCount*4);
  for(let i=0;i<colors.length;i++)colors[i]=transfer[tint.readUInt16LE(i*2)];
  g.accessors[2].componentType=5121;
  const inputs=[position,uv,colors],strides=[12,8,4];
  const output=inputs.map(b=>Buffer.alloc(b.length));
  const key=Buffer.alloc(24),ids=new Map(),remap=new Uint32Array(sourceCount);
  for(let i=0;i<sourceCount;i++){
    position.copy(key,0,i*12,i*12+12);
    uv.copy(key,12,i*8,i*8+8);
    colors.copy(key,20,i*4,i*4+4);
    const value=key.toString('latin1');
    let dest=ids.get(value);
    if(dest===undefined){
      dest=ids.size;ids.set(value,dest);
      for(let k=0;k<3;k++){
        const stride=strides[k];
        inputs[k].copy(output[k],dest*stride,i*stride,(i+1)*stride);
      }
    }
    remap[i]=dest;
  }
  const count=ids.size;
  for(let k=0;k<3;k++){
    output[k]=output[k].subarray(0,count*strides[k]);
    g.accessors[k].count=count;
  }
  const oldWidth=faces.length/g.accessors[3].count,newWidth=count<65535?2:4;
  const indices=Buffer.alloc(g.accessors[3].count*newWidth);
  for(let i=0;i<g.accessors[3].count;i++){
    const old=faces.readUIntLE(i*oldWidth,oldWidth);
    assert(old<sourceCount);
    indices.writeUIntLE(remap[old],i*newWidth,newWidth);
  }
  g.accessors[3].componentType=newWidth===2?5123:5125;
  return {views:[...output,indices],sourceCount,count};
}

const clinic=process.argv.includes('--clinic');
const source=clinic?'output/clinic/source':'output/interiors-v2/source',dest=clinic?'public/assets/travel/clinic':'public/assets/travel/interiors';
const rooms=JSON.parse(await readFile(source+'/manifest.json','utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={};
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,mkdir(dest,{recursive:true})]);
for(const [place,room] of Object.entries(rooms)){
  const original=await readGlb(source+'/'+place+'.glb');
  const {json:g,binary}=original;
  const model=g.meshes[0].primitives[0];
  assert.deepEqual(model.attributes,{POSITION:0,NORMAL:1,TEXCOORD_0:2,COLOR_0:3});
  g.accessors.splice(1,1);
  g.bufferViews.splice(1,1);
  model.attributes={POSITION:0,TEXCOORD_0:1,COLOR_0:2};
  model.indices=3;
  const {views,sourceCount,count:vertices}=compactGeometry(g,binary);
  const parts=[];
  let decodedSize=0;
  let size=0;
  const extension='EXT_meshopt_compression';
  for(const [id,view] of g.bufferViews.entries()){
    const bytes=views[id],count=g.accessors[id].count;
    const mode=view.target===34963?'INDICES':'ATTRIBUTES';
    const byteStride=bytes.length/count;
    view.byteOffset=decodedSize;
    view.byteLength=bytes.length;
    decodedSize+=bytes.length;
    const packed=MeshoptEncoder.encodeGltfBuffer(bytes,count,byteStride,mode);
    const roundtrip=Buffer.alloc(bytes.length);
    MeshoptDecoder.decodeGltfBuffer(roundtrip,count,byteStride,packed,mode);
    assert(roundtrip.equals(bytes),place+' accessor '+id);
    const pad=(-size)&3;
    parts.push(Buffer.alloc(pad),packed);
    size+=pad;
    view.buffer=1;
    view.extensions={[extension]:{buffer:0,byteOffset:size,byteLength:packed.length,count,byteStride,mode}};
    size+=packed.length;
  }
  g.buffers=[{byteLength:size},{byteLength:decodedSize,extensions:{[extension]:{fallback:true}}}];
  g.extensionsUsed=[extension];
  g.extensionsRequired=[extension];
  const temp=source+'/'+place+'.packed.glb';
  await writeGlb(temp,g,Buffer.concat(parts));
  const packed=await readFile(temp);
  const gz=gzipSync(packed,{level:6});
  report[place]={sourceVertices:sourceCount,vertices,source:hash(original.bytes),sourceBytes:original.bytes.length,meshoptBytes:packed.length,gzipBytes:gz.length,triangles:room.triangles};
  console.log(place,original.bytes.length,packed.length,gz.length);
  room.url=dest.slice(6)+'/'+place+'-'+hash(packed).slice(0,12)+'.glb';
  room.bytes=packed.length;
  await writeFile('public'+room.url,packed);
}
await writeFile(clinic?'reports/KINIGI_CLINIC_PACK.json':'reports/INTERIOR_DETAIL_PACK.json',JSON.stringify(report,null,2)+'\n');
await writeFile(clinic?'src/travel/clinic.generated.json':'src/travel/interiors.generated.json',JSON.stringify(rooms,null,2)+'\n');
