/** Decode the actual shipped buffers and check terrain fidelity, not just JSON schema. */
import fs from 'node:fs/promises';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const bytes=await fs.readFile(new URL('../../public/assets/cityhall/cityhall.glb',import.meta.url));
const jsonLength=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonLength));
const binary=bytes.subarray(28+jsonLength);
const mesh=gltf.meshes.find(m=>m.name.startsWith('GRASS_TURF_SURFACE'));
if(!mesh)throw Error('Grass surface missing');
const accessor=gltf.accessors[mesh.primitives[0].attributes.POSITION];
const ext=gltf.bufferViews[accessor.bufferView].extensions.EXT_meshopt_compression;
const decoded=new Uint8Array(ext.count*ext.byteStride);
MeshoptDecoder.decodeGltfBuffer(decoded,ext.count,ext.byteStride,binary.subarray(ext.byteOffset,ext.byteOffset+ext.byteLength),ext.mode,ext.filter);
const positions=new Float32Array(decoded.buffer);let maxError=0;const heights=new Set();
for(let i=0;i<positions.length;i+=3){
  const x=positions[i],y=-positions[i+2],height=positions[i+1];
  const expected=.172+.004*Math.sin(x*1.1+y*.67)+.004*Math.sin(x*.21-y*.34);
  maxError=Math.max(maxError,Math.abs(height-expected));heights.add(height);
}
const report={vertices:positions.length/3,distinctDecodedHeights:heights.size,maxHeightErrorMetres:maxError,toleranceMetres:.0005,passed:maxError<.0005&&heights.size>30,old12BitObservation:{distinctHeights:2,heights:[.125,.09375]}};
await fs.writeFile(new URL('../../reports/GRASS_PRECISION_QA.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
