import fs from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
const files=[];
async function walk(dir){for(const entry of await fs.readdir(dir,{withFileTypes:true})){const full=path.join(dir,entry.name);if(entry.isDirectory())await walk(full);else if(full.endsWith('.glb'))files.push(full);}}
for(const country of ['rwanda','russia'])await walk('public/assets/'+country);
const results=[];
for(const file of files){const bytes=await fs.readFile(file);const result=await validator.validateBytes(new Uint8Array(bytes),{uri:path.basename(file),maxIssues:1000});results.push({file,bytes:bytes.length,issues:result.issues});}
await fs.writeFile('reports/NEW_MAP_GLTF_VALIDATION_2026_10_25.json',JSON.stringify({validator:validator.version(),results},null,2)+'\n');
console.log(JSON.stringify(results.map(r=>({file:r.file,errors:r.issues.numErrors,warnings:r.issues.numWarnings}))));
if(results.some(r=>r.issues.numErrors))process.exitCode=1;
