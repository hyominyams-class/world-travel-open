import fs from 'node:fs/promises';
import validator from 'gltf-validator';
const bytes=await fs.readFile(new URL('../../public/assets/cityhall/cityhall.glb',import.meta.url));
const result=await validator.validateBytes(new Uint8Array(bytes),{uri:'cityhall.glb',maxIssues:2000});
await fs.writeFile(new URL('../../reports/CITYHALL_GLTF_VALIDATION.json',import.meta.url),JSON.stringify({validatorVersion:validator.version(),...result},null,2));
console.log(JSON.stringify({errors:result.issues.numErrors,warnings:result.issues.numWarnings,infos:result.issues.numInfos,limited:result.issues.truncated,compressionValidation:'Meshopt payload must additionally be tested by loading in the browser; validator does not decode this extension.'}));
if(result.issues.numErrors)process.exitCode=1;
