import fs from 'node:fs/promises';
import validator from 'gltf-validator';
const files=['models/winter-truck.glb','models/bungeoppang.glb','open-props/bookcase.glb','open-props/hydrangea.glb'];
const reports=[];
for(const name of files){const b=await fs.readFile('public/assets/travel/'+name);const r=await validator.validateBytes(new Uint8Array(b),{uri:name,maxIssues:30});reports.push({file:name,bytes:b.length,issues:r.issues});}
await fs.mkdir('output/travel-implementation',{recursive:true});
await fs.writeFile('output/travel-implementation/gltf-validation.json',JSON.stringify(reports,null,2));
console.log(JSON.stringify(reports.map(r=>({file:r.file,bytes:r.bytes,errors:r.issues.numErrors,warnings:r.issues.numWarnings}))));
if(reports.some(r=>r.issues.numErrors))process.exitCode=1;
