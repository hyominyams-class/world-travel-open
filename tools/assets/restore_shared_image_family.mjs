/** Roll back one exact-image-deduplication family after a rejected A/B. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const folder=path.resolve(process.argv[2]);
const manifest=JSON.parse(await fs.readFile(path.join(folder,'manifest.json'),'utf8'));
assert(['scenery','staff'].includes(manifest.family));
const backup=path.join('assets-src/runtime-originals',`${manifest.family}-shared-images-2026-09-25`);
for(const asset of manifest.assets)await fs.copyFile(path.join(backup,path.basename(asset.source)),asset.source);
for(const image of manifest.sharedImages){
  const target=path.join(manifest.sourceDir,image.name);
  await fs.unlink(target);
}
console.log(JSON.stringify({restored:manifest.family,assets:manifest.assets.length,removedSharedImages:manifest.sharedImages.length}));
