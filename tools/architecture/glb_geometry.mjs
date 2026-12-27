// Preserve the deployed buffers exactly; decode only to inspect ownership.
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs/promises';

export async function readGlb(path) {
  return decodeGlb(await fs.readFile(path));
}

export async function decodeGlb(bytes) {
  if(bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('Invalid GLB header');
  const length=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+length).toString());
  const binStart=20+length;
  const binary=bytes.subarray(binStart+8,binStart+8+bytes.readUInt32LE(binStart));
  await MeshoptDecoder.ready;
  const views=new Map();
  function view(index){
    if(views.has(index))return views.get(index);
    const v=json.bufferViews[index],compression=v.extensions?.EXT_meshopt_compression;
    let result;
    if(compression){
      result=new Uint8Array(compression.count*compression.byteStride);
      MeshoptDecoder.decodeGltfBuffer(result,compression.count,compression.byteStride,
        binary.subarray(compression.byteOffset??0,(compression.byteOffset??0)+compression.byteLength),compression.mode,compression.filter??'NONE');
    } else result=binary.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);
    views.set(index,result);return result;
  }
  function accessor(index){
    const a=json.accessors[index],v=json.bufferViews[a.bufferView];
    if(a.sparse)throw Error('Sparse accessors require explicit support');
    const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
    const size={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType];
    const data=view(a.bufferView),reader=new DataView(data.buffer,data.byteOffset,data.byteLength);
    const stride=v.byteStride??components*size,values=new Array(a.count*components);
    const methods={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'};
    for(let i=0;i<a.count;i++)for(let c=0;c<components;c++)values[i*components+c]=reader[methods[a.componentType]]((a.byteOffset??0)+i*stride+c*size,true);
    return values;
  }
  return {json,binary,accessor,bytes};
}

export function connectedComponents(positions,indices){
  const parent=new Int32Array(positions.length/3);for(let i=0;i<parent.length;i++)parent[i]=i;
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  // glTF splits a geometric corner for flat normals/UV seams. Weld only the
  // connectivity lookup; leave all actual render attributes and indices intact.
  const geometric=new Map();
  for(let i=0;i<parent.length;i++){
    const key=positions.slice(i*3,i*3+3).join(',');
    if(geometric.has(key))parent[i]=geometric.get(key);else geometric.set(key,i);
  }
  for(let i=0;i<indices.length;i+=3){const r=root(indices[i]);parent[root(indices[i+1])]=r;parent[root(indices[i+2])]=r;}
  const groups=new Map();
  for(let i=0;i<indices.length;i+=3){const key=root(indices[i]);const g=groups.get(key)??{triangles:[],vertices:new Set()};g.triangles.push(i);for(let j=0;j<3;j++)g.vertices.add(indices[i+j]);groups.set(key,g);}
  return [...groups.values()].map(g=>{
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],center=[0,0,0];
    for(const i of g.vertices)for(let a=0;a<3;a++){const x=positions[i*3+a];min[a]=Math.min(min[a],x);max[a]=Math.max(max[a],x);center[a]+=x/g.vertices.size;}
    return {...g,min,max,center};
  });
}

export async function writeGlb(path,json,binary){
  const pad=(b,fill)=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,fill)]);
  const text=pad(Buffer.from(JSON.stringify(json)),0x20),bin=pad(Buffer.from(binary),0);
  const result=Buffer.alloc(12+8+text.length+8+bin.length);
  result.writeUInt32LE(0x46546c67,0);result.writeUInt32LE(2,4);result.writeUInt32LE(result.length,8);
  result.writeUInt32LE(text.length,12);result.writeUInt32LE(0x4e4f534a,16);text.copy(result,20);
  result.writeUInt32LE(bin.length,20+text.length);result.writeUInt32LE(0x004e4942,24+text.length);bin.copy(result,28+text.length);
  await fs.writeFile(path,result);
}
