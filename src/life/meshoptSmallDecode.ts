import {MeshoptCompression} from '@babylonjs/core/Meshes/Compression/meshoptCompression';

type Decoder={decodeGltfBufferAsync(count:number,size:number,source:Uint8Array,mode:string,filter?:string):Promise<Uint8Array>};
type Decode=(source:Uint8Array,count:number,stride:number,mode:'ATTRIBUTES'|'TRIANGLES'|'INDICES',filter?:string)=>Promise<Uint8Array>;
type Compression={decodeGltfBufferAsync:Decode;_decoderModulePromise?:Promise<unknown>};

/** Below this many compressed bytes a buffer decodes on the main thread (a few ms at most). */
const SMALL_BUFFER=512*1024;
let installed=false;

/**
 * Babylon starts a decoder worker for every burst of meshopt buffers and stops it after a second
 * of idle time. Starting it builds the worker script from the decoder source on the main thread
 * (44–177 ms in the library, about one second after the reveal when the garden's detail levels
 * arrive). Small buffers skip that start: the decoder decodes them in place, or hands them to a
 * worker that is already running. Large buffers keep Babylon's worker path.
 */
export function decodeSmallMeshoptInPlace():void{
 if(installed)return;installed=true;
 const compression=MeshoptCompression.Default as unknown as Compression,base=compression.decodeGltfBufferAsync.bind(compression);
 const decode:Decode=async(source,count,stride,mode,filter)=>{
  if(source.byteLength>SMALL_BUFFER)return base(source,count,stride,mode,filter);
  await compression._decoderModulePromise;
  const decoder=(globalThis as {MeshoptDecoder?:Decoder}).MeshoptDecoder;
  return decoder?decoder.decodeGltfBufferAsync(count,stride,source,mode,filter):base(source,count,stride,mode,filter);
 };
 compression.decodeGltfBufferAsync=decode;
}
