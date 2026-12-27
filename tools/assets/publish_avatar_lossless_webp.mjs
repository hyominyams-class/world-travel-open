/** Promote the pixel-exact WebP avatar candidates, preserving deployed PNG GLBs. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const folder=path.resolve(process.argv[2]??'output/perf-candidates/avatar-textures');
const rows=JSON.parse(await fs.readFile(path.join(folder,'glb-report.json'),'utf8'));
const backup='assets-src/runtime-originals/avatar-atlases-2026-09-25';
await fs.mkdir(backup,{recursive:true});
for(const row of rows){
  const candidate=await fs.readFile(row.candidate);
  assert.equal(crypto.createHash('sha256').update(candidate).digest('hex'),row.sha256);
  const target=path.resolve(row.source),original=path.join(backup,path.basename(target));
  try { await fs.access(original); }
  catch { await fs.copyFile(target,original); }
  await fs.writeFile(target,candidate);
  console.log(JSON.stringify({avatar:row.avatar,source:row.source,backup:original,
    beforeBytes:row.beforeBytes,afterBytes:row.afterBytes,savedBytes:row.savedBytes}));
}
