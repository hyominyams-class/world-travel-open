import fs from 'node:fs/promises';
import validator from 'gltf-validator';

const path = new URL('../../public/assets/studies/material-study.glb', import.meta.url);
const bytes = await fs.readFile(path);
const result = await validator.validateBytes(new Uint8Array(bytes), { uri: 'material-study.glb', maxIssues: 100 });
await fs.writeFile(new URL('../../reports/GLTF_VALIDATION.json', import.meta.url), JSON.stringify({ validatorVersion: validator.version(), ...result }, null, 2));
console.log(JSON.stringify({errors: result.issues.numErrors, warnings: result.issues.numWarnings, infos:result.issues.numInfos, hints:result.issues.numHints}));
if (result.issues.numErrors) process.exitCode = 1;
