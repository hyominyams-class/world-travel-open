// Rebuild from the public source assets. Install build-only codecs outside the game:
// npm install --prefix /tmp/city-codecs sharp@0.35.6 gltfpack@1.3.0 ktx-parse@2.0.0
// node tools/assets/build_travel_lite.mjs /tmp/city-codecs
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,basename} from 'node:path';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import assert from 'node:assert/strict';
import validator from 'gltf-validator';

const codecs=resolve(process.argv[2]??'/tmp/city-codecs','node_modules');
const sharp=createRequire(import.meta.url)(join(codecs,'sharp'));
const temp=await mkdtemp(join(tmpdir(),'travel-lite-'));
const root='/assets/travel-lite/';
await mkdir('public'+root,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const emit=async(bytes,ext)=>{
 const url=root+sha(bytes)+'.'+ext;
 await writeFile('public'+url,bytes);
 return url;
};
const manifest={garden:{},turf:'',images:{}};
const resized=(input,size)=>sharp(input).resize({width:size,height:size,fit:'inside',withoutEnlargement:true});
const kit='public/assets/scenery-kit-v1/';
try{
 for(const id of ['fan-leaf-tree','multi-stem-tree','evergreen-shrub','ornamental-grass','park-bench','granite-rocks']){
  const file=join(temp,id+'.glb');
  execFileSync(join(codecs,'.bin/gltfpack'),['-i',kit+id+'.glb','-o',file,'-cc','-kn','-km','-si',id==='granite-rocks'?'1':'0.35','-sp','-tr']);
  const {json,binary}=await readGlb(file);
  for(const image of json.images??[]){
   const view=json.bufferViews[image.bufferView];
   const bytes=view?binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength):await readFile(kit+image.uri);
   const size=id==='park-bench'?384:id==='granite-rocks'?256:512;
   const jpg=await resized(bytes,size).jpeg({quality:85,chromaSubsampling:'4:4:4'}).toBuffer();
   assert(!(await sharp(bytes).metadata()).hasAlpha,'Preserve alpha for '+id);
   const url=await emit(jpg,'jpg');
   if(image.uri==='shared-772d7a35b1d9.jpg')manifest.images['/assets/scenery-kit-v1/'+image.uri]=url;
   image.uri=basename(url);
   delete image.bufferView;delete image.mimeType;
  }
  // gltfpack places embedded rock textures before geometry. Repack referenced ranges.
  let offset=0;const chunks=[];
  for(const view of json.bufferViews){
   const range=view.extensions?.EXT_meshopt_compression??view;
   if(range.buffer!==0)continue;
   const start=range.byteOffset??0,end=start+range.byteLength;
   if(id==='granite-rocks'&&!view.extensions)continue;
   const pad=(-offset)&3;
   chunks.push(Buffer.alloc(pad),binary.subarray(start,end));
   range.byteOffset=offset+pad;offset=range.byteOffset+range.byteLength;
  }
  if(id==='granite-rocks'){
   assert(json.bufferViews.slice(0,3).every(v=>v.buffer===0&&!v.extensions));
   json.bufferViews.splice(0,3);
   for(const a of json.accessors){assert(a.bufferView>=3);a.bufferView-=3;}
  }
  json.buffers[0].byteLength=offset;
  await writeGlb(file,json,Buffer.concat(chunks));
  const bytes=await readFile(file);
  const {issues}=await validator.validateBytes(bytes,{externalResourceFunction:uri=>readFile('public'+root+uri)});
  assert.equal(issues.numErrors,0,JSON.stringify(issues.messages.slice(0,4)));
  manifest.garden[id]=await emit(bytes,'glb');
 }
 manifest.turf=await emit(await resized('public/assets/cityhall/seoul-turf-basecolor.jpg',512).webp({quality:78}).toBuffer(),'webp');
}finally{await rm(temp,{recursive:true,force:true});}
// Keep source formats. A UASTC mip is independently compressed, so skip the
// highest resolution without recompressing normal maps or changing color space.
const ktx=createRequire(import.meta.url)(join(codecs,'ktx-parse'));
const inventory=JSON.parse(await readFile('reports/MAP_DELIVERY_2026_12_12.json','utf8')).places;
const urls=new Set();
for(const [place,entry] of Object.entries(inventory)){
 if(!/^(sg_|eg_|rw_|ru_|myeongdong|cityhall|namsan)/.test(place))continue;
 for(const url of [...entry.basisImages,...entry.fallbackImages])urls.add(url);
}
const khufu=JSON.parse(await readFile('public/assets/egypt/giza.json','utf8')).khufuTextureLod;
for(const url of [...urls].sort()){
 if([khufu.fullUrl,khufu.textureUrl,khufu.originalUrl].includes(url))continue;
 const input=await readFile('public'+url).catch(err=>{if(err.code!=='ENOENT')throw err;});
 // Packaging can externalize formerly embedded images. They have no source URL in development.
 if(!input||input.length<300000)continue;
 const ext=url.split('.').pop();
 let out;
 if(ext==='ktx2'){
  const image=ktx.read(input);
  if(image.supercompressionScheme!==2||image.levels.length<2||image.pixelWidth<1024||image.pixelHeight<1024)continue;
  image.levels.shift();image.pixelWidth>>=1;image.pixelHeight>>=1;
  image.levelCount=image.levels.length;
  out=Buffer.from(ktx.write(image));
  const verify=ktx.read(out);
  assert.equal(verify.levels.length,image.levels.length);
  for(const [i,level] of image.levels.entries())assert(Buffer.from(level.levelData).equals(verify.levels[i].levelData));
 }else if(ext==='webp'){
  const {width,height}=await sharp(input).metadata();
  // Regional gravel and base colour have a dimension contract with the loader.
  const size=width===1254&&height===1254?1254:1024;
  out=await resized(input,size).webp({quality:88,alphaQuality:100,smartSubsample:true}).toBuffer();
 }else if(ext==='jpg'){
  out=await resized(input,768).jpeg({quality:86,chromaSubsampling:'4:4:4'}).toBuffer();
 }else continue;
 if(out.length<input.length*.9)manifest.images[url]=await emit(out,ext);
}
await writeFile('src/life/travelLite.generated.json',JSON.stringify(manifest,null,2)+'\n');
