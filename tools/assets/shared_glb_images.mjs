import assert from 'node:assert/strict';

/** Remove image-only physical ranges without decoding/re-encoding geometry.
 * Keep every image index (and therefore every material/texture binding) stable.
 * targets maps image index to a same-directory content-addressed filename.
 */
export function externalizeImages(source, targets) {
  const json = structuredClone(source.json);
  let binary = Buffer.from(source.binary.subarray(0, json.buffers[0].byteLength));
  const views = new Set();
  for (const [index, uri] of targets) {
    assert(/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(uri), 'Expected a content-addressed image');
    const image = json.images[index];
    assert(image && Number.isInteger(image.bufferView), 'Expected embedded image');
    views.add(image.bufferView);
    image.uri = uri;
    delete image.bufferView;
    delete image.mimeType;
  }
  const remap = (value, removed) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (key === 'bufferView' && typeof item === 'number') {
        assert.notEqual(item, removed, 'Image range is also used by another resource');
        if (item > removed) value[key]--;
      } else remap(item, removed);
    }
  };
  // Descending indices keep the original view IDs valid while removing entries.
  for (const index of [...views].sort((a, b) => b - a)) {
    const view = json.bufferViews[index];
    assert.equal(view.buffer, 0);
    assert(!view.extensions?.EXT_meshopt_compression, 'Compressed image view unsupported');
    const from = view.byteOffset ?? 0;
    const end = Math.min((from + view.byteLength + 3) & ~3, binary.length);
    assert(from % 4 === 0 && end >= from && end <= binary.length);
    const oldViews = structuredClone(json.bufferViews);
    const ranges = v => [v.buffer === 0 ? v : null, v.extensions?.EXT_meshopt_compression?.buffer === 0 ? v.extensions.EXT_meshopt_compression : null];
    for (const [otherIndex, other] of oldViews.entries()) if (otherIndex !== index) {
      for (const range of ranges(other)) if (range) {
        const start = range.byteOffset ?? 0;
        assert(start + range.byteLength <= from || start >= end, 'Overlapping image/geometry ranges');
      }
    }
    json.bufferViews.splice(index, 1);
    remap(json, index);
    const next = Buffer.concat([binary.subarray(0, from), binary.subarray(end)]);
    for (const other of json.bufferViews) for (const range of ranges(other)) {
      if (range && (range.byteOffset ?? 0) >= end) range.byteOffset = (range.byteOffset ?? 0) - (end - from);
    }
    for (const [oldIndex, oldView] of oldViews.entries()) if (oldIndex !== index) {
      const newView = json.bufferViews[oldIndex > index ? oldIndex - 1 : oldIndex];
      ranges(oldView).forEach((oldRange, slot) => {
        if (!oldRange) return;
        const newRange = ranges(newView)[slot];
        assert.deepEqual(next.subarray(newRange.byteOffset ?? 0, (newRange.byteOffset ?? 0) + newRange.byteLength),
          binary.subarray(oldRange.byteOffset ?? 0, (oldRange.byteOffset ?? 0) + oldRange.byteLength), 'Non-image bytes changed');
      });
    }
    binary = next;
    json.buffers[0].byteLength = binary.length;
  }
  return { json, binary };
}
