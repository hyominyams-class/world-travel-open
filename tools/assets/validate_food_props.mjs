import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import validator from 'gltf-validator';
const root='public/assets/travel/food-3d';
const manifest=JSON.parse(await fs.readFile('data/sources/food-journey-v1.json','utf8'));
for(const item of manifest.assets){
 const sha=file=>fs.readFile(file).then(data=>createHash('sha256').update(data).digest('hex'));
 if(item.sha256!==await sha(item.file))throw Error('Changed modelling reference '+item.file);
 for(const tile of item.tiles??[]){
  if(tile.sha256!==await sha(tile.file))throw Error('Texture packing changed '+tile.id);
 }
 item.guide=Object.fromEntries(await Promise.all(item.foods.map(async id=>[id,await sha('public/assets/travel/field-guide/food/'+id+'-v1.webp')])));
}
const models=[];
for(const file of (await fs.readdir(root,{recursive:true})).sort()){
 if(!file.endsWith('.glb'))continue;
 const id=path.basename(file,'-v1.glb'),data=await fs.readFile(path.join(root,file));
 const {issues}=await validator.validateBytes(new Uint8Array(data),{uri:file});
 const doc=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
 const tile=manifest.assets.flatMap(a=>a.tiles??[]).find(t=>t.id===id);
 if(tile&&(!doc.images?.length||doc.images.length!==1||doc.images[0].bufferView==null||
    !doc.meshes.some(m=>m.primitives.some(p=>p.attributes.TEXCOORD_0!==undefined&&doc.materials[p.material]?.pbrMetallicRoughness?.baseColorTexture))))throw Error('Missing or duplicated packed texture '+id);
 const nodes=doc.nodes.map(n=>n.name);
 const triangles=doc.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+doc.accessors[p.indices].count/3,0);
 const entry={id,bytes:data.length,triangles,nodes,errors:issues.numErrors,warnings:issues.numWarnings,sha256:createHash('sha256').update(data).digest('hex')};
 models.push(entry);
 if(issues.numErrors||issues.numWarnings||!nodes.includes('portion')&&!nodes.includes('liquid')||!file.startsWith((({tea:'kr',broth:'kr',bandung:'sg'})[id]??id.slice(0,2))+'/')||data.length>350000){
  console.error(entry,issues.messages.slice(0,2));process.exitCode=1;
 }
}
if(!models.length)throw Error('no food models found');
await fs.writeFile('reports/food-journey/models.json',JSON.stringify({manifest,models},null,2)+'\n');
console.log(models.length,'models',models.reduce((sum,m)=>sum+m.bytes,0),'bytes');
