import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import validator from 'gltf-validator';
import {readGlb} from '../architecture/glb_geometry.mjs';
const root='public/assets/world-polish-v1',rows=[],textures=new Set();
for(const name of (await fs.readdir(root)).filter(n=>n.endsWith('.glb'))){
 const file=path.join(root,name),g=await readGlb(file);
 for(let i=0;i<g.json.accessors.length;i++){const a=g.accessor(i);assert([...a].every(Number.isFinite),file+' nonfinite accessor '+i);}
 for(const image of g.json.images??[])if(image.uri){assert(!image.uri.includes('..'));const full=path.join(root,image.uri);await fs.access(full);textures.add(full);}
 const v=await validator.validateBytes(new Uint8Array(g.bytes),{uri:name,externalResourceFunction:async uri=>new Uint8Array(await fs.readFile(path.join(root,uri)))});
 assert.equal(v.issues.numErrors,0,JSON.stringify(v.issues.messages));
 rows.push({file,bytes:g.bytes.length,sha256:crypto.createHash('sha256').update(g.bytes).digest('hex'),errors:v.issues.numErrors,warnings:v.issues.numWarnings,triangles:g.json.meshes.reduce((sum,m)=>sum+m.primitives.reduce((s,p)=>s+g.json.accessors[p.indices].count/3,0),0)});
}
const textureBytes=(await Promise.all([...textures].map(f=>fs.stat(f)))).reduce((s,x)=>s+x.size,0);
await fs.writeFile('reports/WORLD_POLISH_ASSETS.json',JSON.stringify({files:rows,sharedTextureBytes:textureBytes,totalBytes:textureBytes+rows.reduce((s,x)=>s+x.bytes,0)},null,2)+'\n');console.log({files:rows.length,errors:0,textureBytes});
