/** Exact image sharing for the six CURRENT new-map metadata references.
 * node tools/assets/share_map_images.mjs [--apply]
 * Candidates live beside their content-addressed images; originals remain intact.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import {readGlb, writeGlb} from '../architecture/glb_geometry.mjs';
import {externalizeImages} from './shared_glb_images.mjs';

const apply = process.argv.includes('--apply');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const directory = 'public/assets/map-render-v1';
const reportFile = process.argv.find(a=>a.startsWith('--report='))?.slice(9)??'reports/MAP_SHARED_IMAGES_2026_12_02.json';
const families = {rwanda: ['kigali','musanze','kinigi'], russia: ['tiksi_town','tiksi_station','tiksi_tundra']};
const sources = [], groups = new Map(), manifests = new Map();
for (const [country, places] of Object.entries(families)) {
  const manifestFile = `public/assets/${country}/models/manifest.json`;
  const text = await fs.readFile(manifestFile, 'utf8');
  manifests.set(country, {file: manifestFile, text, value: JSON.parse(text)});
  for (const id of places) {
    const file = `public/assets/${country}/${id}.json`, text = await fs.readFile(file, 'utf8'), meta = JSON.parse(text);
    const glb = await readGlb('public' + meta.glb);
    const record = {country, id, file, text, meta, glb, images: []};
    for (const [index, image] of (glb.json.images ?? []).entries()) {
      if (image.bufferView === undefined) continue;
      const v = glb.json.bufferViews[image.bufferView]; assert.equal(v.buffer, 0);
      const bytes = glb.binary.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
      const digest = hash(bytes), entry = {index, digest, bytes, mime: image.mimeType};
      record.images.push(entry);
      const group = groups.get(digest) ?? []; group.push(entry); groups.set(digest, group);
    }
    sources.push(record);
  }
}
const shared = new Map([...groups].filter(([, entries]) => entries.length > 1));
if (!shared.size) {
  console.log('No embedded duplicates in current map references; nothing changed.');
  process.exit(0);
}
await fs.mkdir(directory, {recursive: true});
const names = new Map();
for (const [digest, entries] of shared) {
  const extension = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp'}[entries[0].mime];
  assert(extension, 'Unsupported image MIME');
  const name = `${digest}.${extension}`;
  for (const image of entries) assert.deepEqual(image.bytes, entries[0].bytes);
  await fs.writeFile(path.join(directory, name), entries[0].bytes); names.set(digest, name);
}
const assets = [];
for (const source of sources) {
  const targets = new Map(source.images.filter(i => shared.has(i.digest)).map(i => [i.index, names.get(i.digest)]));
  if (!targets.size) continue;
  const candidate = externalizeImages(source.glb, targets);
  const temporary = path.join(directory, `${source.country}-${source.id}.candidate.glb`);
  await writeGlb(temporary, candidate.json, candidate.binary);
  const packed = await readGlb(temporary);
  assert.equal(packed.json.accessors.length, source.glb.json.accessors.length);
  for (let i = 0; i < packed.json.accessors.length; i++) assert.deepEqual(packed.accessor(i), source.glb.accessor(i), `Accessor ${i} changed`);
  for (const key of ['nodes','meshes','materials','textures','samplers','skins','animations','scenes']) assert.deepEqual(packed.json[key], source.glb.json[key], `${key} changed`);
  const validation = await validator.validateBytes(new Uint8Array(packed.bytes), {
    uri: path.basename(temporary), maxIssues: 1000,
    externalResourceFunction: async uri => new Uint8Array(await fs.readFile(path.join(directory, uri))),
  });
  assert.equal(validation.issues.numErrors, 0, JSON.stringify(validation.issues.messages));
  assert.equal(validation.issues.numWarnings, 0, JSON.stringify(validation.issues.messages));
  const sha256 = hash(packed.bytes), name = `${source.country}-${source.id}-${sha256.slice(0,12)}.glb`;
  await fs.rename(temporary, path.join(directory, name));
  const urls = [...new Set(targets.values())].map(n => '/assets/map-render-v1/' + n);
  source.updated = {...source.meta, glb: '/assets/map-render-v1/' + name, contentSha256: sha256, sharedTextures: urls};
  if(!packed.json.extensionsUsed?.includes('KHR_texture_basisu'))delete source.updated.ktx2;
  const manifest = manifests.get(source.country).value;
  assert(manifest.models[source.id], 'Missing current model manifest entry');
  manifest.models[source.id] = {...manifest.models[source.id], url: source.updated.glb, bytes: packed.bytes.length, sha256,source:'public'+source.meta.glb,sourceSha256:hash(source.glb.bytes),beforeBytes:source.glb.bytes.length,errors:validation.issues.numErrors,warnings:validation.issues.messages.filter(m=>m.severity===1),
    sharedTextures: urls, imageSharing: {version: 1, originalPackedPath: 'public' + source.meta.glb, originalPackedSha256: hash(source.glb.bytes)}};
  if(!source.updated.ktx2)delete manifest.models[source.id].ktx2;
  assets.push({country: source.country, place: source.meta.id, source: 'public' + source.meta.glb, sourceSha256: hash(source.glb.bytes),
    url: source.updated.glb, sha256, beforeBytes: source.glb.bytes.length, afterBytes: packed.bytes.length, imagesExternalized: targets.size,
    accessorsExact: true, bindingsExact: true, errors: 0, warnings: 0});
}
const images = [...shared].map(([sha256, entries]) => ({url: '/assets/map-render-v1/' + names.get(sha256), sha256, bytes: entries[0].bytes.length, occurrences: entries.length}));
const beforeBytes = assets.reduce((n,a) => n+a.beforeBytes,0);
const afterBytes = assets.reduce((n,a) => n+a.afterBytes,0) + images.reduce((n,i) => n+i.bytes,0);
const report = {version: 1, applied: false, beforeBytes, afterBytes, savedBytes: beforeBytes-afterBytes, images, assets};
// All outputs validate before switching references; refuse stale concurrent input.
if (apply) {
  for (const source of sources) assert.equal(await fs.readFile(source.file,'utf8'), source.text, 'Concurrent metadata change');
  for (const source of sources) assert.equal(hash(await fs.readFile('public'+source.meta.glb)),hash(source.glb.bytes),'Concurrent source GLB change');
  for (const manifest of manifests.values()) assert.equal(await fs.readFile(manifest.file,'utf8'), manifest.text, 'Concurrent manifest change');
  const snapshot = {files: [...sources.map(s => ({path:s.file,text:s.text})), ...[...manifests.values()].map(m => ({path:m.file,text:m.text}))]};
  const backup = `assets-src/runtime-originals/map-image-sharing-${hash(JSON.stringify(snapshot)).slice(0,12)}.json`;
  await fs.mkdir(path.dirname(backup),{recursive:true}); await fs.writeFile(backup, JSON.stringify(snapshot,null,2)+'\n');
  for (const source of sources) if (source.updated) await fs.writeFile(source.file, JSON.stringify(source.updated,null,2)+'\n');
  for (const manifest of manifests.values()) await fs.writeFile(manifest.file, JSON.stringify(manifest.value,null,2)+'\n');
  report.applied = true; report.rollback = backup;
}
await fs.writeFile(reportFile, JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({applied: report.applied, assets:assets.length, sharedImages:images.length, beforeBytes,afterBytes,savedBytes:report.savedBytes, report:reportFile}));
