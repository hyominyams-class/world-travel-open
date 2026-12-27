import {posix} from 'node:path';

/** Resolve glTF external images/buffers against the actual model URL. */
export function glbResources(bytes:Buffer,assetPath:string):string[]{
 if(bytes.length<20||bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length||bytes.readUInt32LE(16)!==0x4e4f534a)throw Error(`Invalid GLB: ${assetPath}`);
 const end=20+bytes.readUInt32LE(12);if(end>bytes.length)throw Error(`Truncated GLB: ${assetPath}`);
 const gltf=JSON.parse(bytes.subarray(20,end).toString()) as {images?:{uri?:string}[];buffers?:{uri?:string}[]};
 const resources=new Set<string>();
 for(const {uri}of [...gltf.images??[],...gltf.buffers??[]]){
  if(!uri||uri.startsWith('data:'))continue;
  const resolved=new URL(uri,`https://asset.invalid/${assetPath}`);
  if(resolved.origin!=='https://asset.invalid')throw Error(`External GLB dependency: ${assetPath}: ${uri}`);
  const file=posix.normalize(decodeURIComponent(resolved.pathname).slice(1));
  if(!file.startsWith('assets/')||file.includes('\\'))throw Error(`Invalid GLB dependency: ${assetPath}: ${uri}`);
  resources.add(file);
 }
 return [...resources];
}
