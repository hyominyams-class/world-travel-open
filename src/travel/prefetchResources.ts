export interface PrefetchGltf{
 buffers?:{uri?:string}[];images?:{uri?:string}[];
 textures?:{source?:number;extensions?:{KHR_texture_basisu?:{source:number};EXT_texture_webp?:{source:number}}}[];
}
/** Only same-origin runtime assets; data URIs are already inside their parent. */
export function assetUrl(value:unknown,parent:string,origin:string):string|undefined{
 if(typeof value!=='string'||value.startsWith('data:'))return;
 try{const url=new URL(value,new URL(parent,origin)),decoded=decodeURIComponent(url.pathname);if(url.origin!==origin||/%2f|%5c/i.test(url.pathname)||decoded.includes('\\')||!new URL(decoded,origin).pathname.startsWith('/assets/'))return;return url.pathname+url.search;}catch{return;}
}
export function gltfPrefetchResources(gltf:PrefetchGltf,parent:string,origin:string,ktx2:(url:string)=>boolean=()=>false):string[]{
 const urls=new Set<string>(),add=(uri:unknown)=>{const url=assetUrl(uri,parent,origin);if(url)urls.add(url);};
 for(const buffer of gltf.buffers??[])add(buffer.uri);
 for(const texture of gltf.textures??[]){
  const basis=texture.extensions?.KHR_texture_basisu?.source;
  const fallback=texture.extensions?.EXT_texture_webp?.source??texture.source;
  const candidate=basis===undefined?undefined:assetUrl(gltf.images?.[basis]?.uri,parent,origin);
  const selected=basis!==undefined&&(fallback===undefined||candidate&&ktx2(candidate))?basis:fallback;
  if(selected!==undefined)add(gltf.images?.[selected]?.uri);
 }
 return [...urls];
}
/** Retain only the GLB JSON chunk, never the potentially huge BIN payload. */
export class GlbJsonCapture{
 private header=new Uint8Array(20);private headerBytes=0;private json?:Uint8Array;private jsonBytes=0;private done=false;
 private length?:number;
 constructor(private limit=2*1024*1024){}
 add(chunk:Uint8Array){
  if(this.done)return;let offset=0;
  if(this.headerBytes<20){const n=Math.min(20-this.headerBytes,chunk.length);this.header.set(chunk.subarray(0,n),this.headerBytes);this.headerBytes+=n;offset=n;if(this.headerBytes<20)return;
   const h=new DataView(this.header.buffer),length=h.getUint32(12,true),total=h.getUint32(8,true);
   if(h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||h.getUint32(16,true)!==0x4e4f534a||length>total-20){this.done=true;return;}
   this.length=total;
   if(length>this.limit){this.done=true;return;}
   this.json=new Uint8Array(length);
  }
  const n=Math.min(this.json!.length-this.jsonBytes,chunk.length-offset);this.json!.set(chunk.subarray(offset,offset+n),this.jsonBytes);this.jsonBytes+=n;if(this.jsonBytes===this.json!.length)this.done=true;
 }
 result():PrefetchGltf|undefined{if(!this.json||this.jsonBytes!==this.json.length)return;try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(this.json));}catch{return;}}
 get declaredLength(){return this.length;}
 get retainedBytes(){return this.header.byteLength+(this.json?.byteLength??0);}
}
