/** Reproducible texture-only avatar derivative; the original GLB is never rewritten. */
import fs from 'node:fs/promises';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
const firstPerson=process.argv.includes('--first-person'),apply=process.argv.includes('--apply'),source='/assets/characters/player-cardigan-hair-v2.glb',target=firstPerson?'src/life/playerAvatarFirstPersonRender.generated.json':'src/life/playerAvatarRender.generated.json',input=firstPerson?'output/map-optimization/avatar-fp-ktx2-input.json':'output/map-optimization/avatar-ktx2-input.json',reportFile=firstPerson?'reports/AVATAR_FIRST_PERSON_KTX2_BUILD_2026_12_03.json':'reports/AVATAR_KTX2_BUILD_2026_12_03.json';
const readOptional=async file=>{try{return await fs.readFile(file,'utf8');}catch(error){if(error.code==='ENOENT')return null;throw error;}};
const before=await readOptional(target);await fs.mkdir('output/map-optimization',{recursive:true});await fs.writeFile(input,JSON.stringify({id:firstPerson?'player_woman_first_person':'player_woman',glb:source},null,2)+'\n');
execFileSync(process.execPath,['tools/assets/build_ktx2_maps.mjs','--metadata='+input,'--asset-name=player-cardigan-hair-v2'+(firstPerson?'-first-person':''),...(firstPerson?['--max-texture-size=2048']:[]),'--apply','--report='+reportFile],{stdio:'inherit'});
const render=JSON.parse(await fs.readFile(input,'utf8'));
if(apply){
 assert.equal(await readOptional(target),before,'Concurrent avatar manifest edit');
 assert.equal(crypto.createHash('sha256').update(await fs.readFile('public'+source)).digest('hex'),render.ktx2.sourceSha256,'Avatar source changed before manifest publication');
 await fs.writeFile(target+'.tmp',JSON.stringify(render,null,2)+'\n');await fs.rename(target+'.tmp',target);
}
const report=JSON.parse(await fs.readFile(reportFile,'utf8'));report.runtimeManifest=target;report.runtimeManifestWritten=apply;report.scope='Generic converter updates its temporary input descriptor; runtimeManifestWritten records publication of the actual avatar manifest. Geometry/rig/animations and original image are preserved.';await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
