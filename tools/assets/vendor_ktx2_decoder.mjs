import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),decoder=require('babylonjs-ktx2decoder');
const version=JSON.parse(await fs.readFile('node_modules/babylonjs-ktx2decoder/package.json','utf8')).version;
if(version!=='9.25.0')throw Error('Review decoder version before changing it');
const root=`public/assets/decoders/ktx2-${version}`;await fs.mkdir(root,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),files=[];
for(const file of ['babylon.ktx2Decoder.js','license.md']){const b=await fs.readFile('node_modules/babylonjs-ktx2decoder/'+file);await fs.writeFile(root+'/'+file,b);files.push({file,source:`npm:babylonjs-ktx2decoder@${version}/${file}`,sha256:hash(b),bytes:b.length});}
const classes=['LiteTranscoder_UASTC_ASTC','LiteTranscoder_UASTC_BC7','LiteTranscoder_UASTC_RGBA_UNORM','LiteTranscoder_UASTC_RGBA_SRGB','LiteTranscoder_UASTC_R8_UNORM','LiteTranscoder_UASTC_RG8_UNORM','MSCTranscoder','ZSTDDecoder'];
let previous;try{previous=JSON.parse(await fs.readFile(root+'/manifest.json','utf8'));}catch{}
for(const name of classes)for(const field of ['WasmModuleURL','JSModuleURL']){
 const source=decoder[name][field];if(!source)continue;
 if(!source.startsWith('https://cdn.babylonjs.com/'))throw Error('Unexpected decoder origin');
 const file=new URL(source).pathname.split('/').at(-1),response=await fetch(source);if(!response.ok)throw Error(`${source}: ${response.status}`);
 const b=Buffer.from(await response.arrayBuffer());if(file.endsWith('.wasm')&&b.subarray(0,4).toString('hex')!=='0061736d')throw Error('Invalid WASM');
 const sha256=hash(b),old=previous?.files.find(row=>row.file===file);if(old&&old.sha256!==sha256)throw Error('Upstream decoder changed; review required: '+file);
 await fs.writeFile(root+'/'+file,b);files.push({file,source,sha256,bytes:b.length});
}
await fs.writeFile(root+'/manifest.json',JSON.stringify({version,files},null,2)+'\n');console.log(JSON.stringify({version,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0)}));
