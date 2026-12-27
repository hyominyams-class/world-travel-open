import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import validator from 'gltf-validator';

const root = path.resolve(import.meta.dirname, '../..');
const catalog = JSON.parse(await fs.readFile(path.join(root, 'public/assets/scenery-kit-v1/catalog.json'), 'utf8'));
const results = [];
for (const asset of catalog.assets) {
  const bytes = await fs.readFile(path.join(root, 'public', asset.glb));
  const document = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const result = await validator.validateBytes(new Uint8Array(bytes), { uri: asset.id + '.glb', maxIssues: 100 });
  const failures = [];
  if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256) failures.push('Catalog hash differs');
  if (!['ko', 'en', 'es'].every(locale => typeof asset.name[locale] === 'string' && asset.name[locale].trim())) failures.push('Missing localized name');
  if (asset.boundsBlender.min[2] < -0.025) failures.push('Geometry below placement ground');
  if (!asset.dimensionsM.every(value => Number.isFinite(value) && value > 0)) failures.push('Invalid dimensions');
  if (!(document.nodes ?? []).some(node => node.name === asset.id && node.extras?.asset_id === asset.id)) failures.push('Missing stable asset root');
  if ((document.nodes ?? []).some(node => /Studio floor|Asset camera|PREVIEW_ONLY/.test(node.name ?? ''))) failures.push('Preview stage leaked into export');
  if (asset.id === 'wall-clock') {
    if (Math.abs(asset.dimensionsM[0] - asset.dimensionsM[2]) > 0.002) failures.push('Clock bezel is not circular');
    for (const hand of ['hour-hand', 'minute-hand']) {
      if (!(document.nodes ?? []).some(node => node.name?.endsWith(hand) && node.extras?.pivot)) failures.push('Missing clock-hand pivot: ' + hand);
    }
  }
  if (document.images?.some(image => !Number.isInteger(image.bufferView))) failures.push('Texture not embedded');
  for (const primitive of (document.meshes ?? []).flatMap(mesh => mesh.primitives)) {
    if (primitive.attributes.NORMAL === undefined) failures.push('Missing surface normals');
  }
  for (const file of [asset.blend, 'public' + asset.preview]) {
    try { await fs.access(path.join(root, file)); } catch { failures.push('Missing ' + file); }
  }
  results.push({ id: asset.id, errors: result.issues.numErrors, warnings: result.issues.numWarnings, failures, issues: result.issues.messages, bytes: bytes.length, triangles: asset.triangles, drawBatches: asset.drawBatches, dimensionsM: asset.dimensionsM });
}
const report = { checkedAt: new Date().toISOString(), validatorVersion: validator.version(), assets: results, errors: results.reduce((n, r) => n + r.errors + r.failures.length, 0), warnings: results.reduce((n, r) => n + r.warnings, 0) };
await fs.writeFile(path.join(root, 'reports/SCENERY_KIT_V1_VALIDATION.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ assets: results.length, errors: report.errors, warnings: report.warnings, failures: results.filter(r => r.errors || r.failures.length) }, null, 2));
if (report.errors) process.exitCode = 1;
