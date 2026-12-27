import test from 'node:test';
import assert from 'node:assert/strict';
import { externalizeImages } from './shared_glb_images.mjs';
const uri = 'a'.repeat(64) + '.png';
const fixture = () => ({json: {
  buffers: [{byteLength: 12}, {byteLength: 100}],
  bufferViews: [{buffer: 0, byteOffset: 0, byteLength: 4}, {buffer: 0, byteOffset: 4, byteLength: 3},
    {buffer: 1, byteOffset: 0, byteLength: 100, extensions: {EXT_meshopt_compression: {buffer: 0, byteOffset: 8, byteLength: 4}}}],
  accessors: [{bufferView: 2}], images: [{bufferView: 1, mimeType: 'image/png'}],
  textures: [{source: 0}], materials: [{normalTexture: {index: 0, scale: .5}}],
}, binary: Buffer.from([1,2,3,4,5,6,7,0,8,9,10,11])});
test('preserves compressed bytes and bindings while moving physical offsets', () => {
  const source = fixture(), before = structuredClone(source.json);
  const result = externalizeImages(source, new Map([[0, uri]]));
  assert.deepEqual(result.binary, Buffer.from([1,2,3,4,8,9,10,11]));
  assert.equal(result.json.bufferViews[1].extensions.EXT_meshopt_compression.byteOffset, 4);
  assert.equal(result.json.accessors[0].bufferView, 1);
  assert.deepEqual(result.json.images, [{uri}]);
  assert.deepEqual(result.json.materials, before.materials);
  assert.deepEqual(source.json, before);
});
test('supports multiple images sharing one image-only view', () => {
  const source = fixture(); source.json.images.push({...source.json.images[0]});
  assert.equal(externalizeImages(source, new Map([[0, uri], [1, uri]])).binary.length, 8);
  assert.throws(() => externalizeImages(source, new Map([[0, uri]])), /also used/);
});
test('refuses a view referenced by an accessor or overlapping compressed range', () => {
  const source = fixture(); source.json.accessors.push({bufferView: 1});
  assert.throws(() => externalizeImages(source, new Map([[0, uri]])), /also used/);
  const overlapping = fixture(); overlapping.json.bufferViews[2].extensions.EXT_meshopt_compression.byteOffset = 4;
  assert.throws(() => externalizeImages(overlapping, new Map([[0, uri]])), /Overlapping/);
});
