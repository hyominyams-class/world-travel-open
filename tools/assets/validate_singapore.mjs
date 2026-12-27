import fs from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
import {readGlb} from '../architecture/glb_geometry.mjs';
const files=[];for(const folder of ['public/assets/singapore','public/assets/singapore/models'])for(const name of await fs.readdir(folder))if(name.endsWith('.glb'))files.push(path.join(folder,name));
const report=[];
for(const file of files){const bytes=await fs.readFile(file);const validation=await validator.validateBytes(new Uint8Array(bytes),{uri:path.basename(file),maxIssues:100,externalResourceFunction:async uri=>new Uint8Array(await fs.readFile(path.resolve(path.dirname(file),uri)))});const {json:g}=await readGlb(file);report.push({file,bytes:bytes.length,triangles:g.meshes.reduce((n,m)=>n+m.primitives.reduce((a,p)=>a+(p.indices!==undefined?g.accessors[p.indices].count/3:0),0),0),materials:g.materials.length,errors:validation.issues.numErrors,warnings:validation.issues.numWarnings,messages:validation.issues.messages});}
await fs.writeFile('reports/SINGAPORE_ASSET_VALIDATION.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.map(({messages,...r})=>r),null,2));if(report.some(r=>r.errors))process.exitCode=1;
