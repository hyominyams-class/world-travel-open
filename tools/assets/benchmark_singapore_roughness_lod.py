"""Compare linear metallic/roughness KTX2 candidates for scenery with existing normal compression."""

import hashlib
import json
from pathlib import Path
import struct
import subprocess

import numpy as np
from PIL import Image


PUBLIC = Path('public')
ROOT = Path('output/map-optimization/singapore-roughness-lod')
REPORT = Path('reports/SINGAPORE_ROUGHNESS_LOD_FEASIBILITY_2026_12_03.json')
SLUGS = ['merlion', 'rain-tree', 'buttress-tree', 'palm', 'broadleaf-shrub', 'fern']
FORMATS = {
    'etc1s-2k': (2048, ['-q', '255', '-comp_level', '2']),
    'etc1s-1k': (1024, ['-q', '255', '-comp_level', '2']),
    'uastc-1k': (1024, ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.0']),
}


def sha(value):
    return hashlib.sha256(value).hexdigest()


def run_basis(args):
    result = subprocess.run(['basisu', *args], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)


def source_texture(model):
    path = PUBLIC / model['url'].lstrip('/')
    data = path.read_bytes()
    assert sha(data) == model['sha256']
    magic, version, _, size = struct.unpack_from('<4I', data)
    assert magic == 0x46546c67 and version == 2
    gltf = json.loads(data[20:20 + size])
    groups = set()
    for material in gltf['materials']:
        pbr = material.get('pbrMetallicRoughness', {})
        slot = pbr.get('metallicRoughnessTexture')
        if slot is not None:
            groups.add(slot['index'])
    assert groups
    for material in gltf['materials']:
        pbr = material.get('pbrMetallicRoughness', {})
        for slot in [pbr.get('baseColorTexture'), material.get('normalTexture'), material.get('emissiveTexture'), material.get('occlusionTexture')]:
            assert slot is None or slot['index'] not in groups
        assert not material.get('extensions'), 'Inspect extension texture roles before changing the sampler'
    sources = set()
    for index in groups:
        texture = gltf['textures'][index]
        assert not texture.get('extensions', {}).get('KHR_texture_basisu')
        image = texture.get('extensions', {}).get('EXT_texture_webp', {}).get('source', texture.get('source'))
        sources.add(gltf['images'][image]['uri'])
    assert len(sources) == 1
    return path.parent / sources.pop(), sorted(groups)


def differences(reference, decoded):
    delta = np.abs(np.asarray(reference, dtype=np.int16) - np.asarray(decoded, dtype=np.int16))
    return {channel: {'mean': float(delta[:, :, i].mean()), 'p99': float(np.percentile(delta[:, :, i], 99))}
            for channel, i in [('roughness', 1), ('metallic', 2)]}


def compare(slug, source):
    variants = []
    with Image.open(source) as image:
        original = image.convert('RGB')
    assert original.size == (2048, 2048)
    for size in {size for size, _ in FORMATS.values()}:
        original.resize((size, size), Image.Resampling.BOX).save(ROOT / f'{slug}-{size}.png')
    for name, (size, options) in FORMATS.items():
        png, ktx, dds = [ROOT / file for file in [f'{slug}-{size}.png', f'{slug}-{name}.ktx2', f'{slug}-{name}.dds']]
        run_basis(['-ktx2', '-linear', '-mipmap', '-mip_filter', 'box', '-mip_clamp', '-max_threads', '1',
                   *options, '-file', str(png), '-output_file', str(ktx)])
        run_basis(['-validate', '-max_threads', '1', str(ktx)])
        run_basis(['-export_dds', 'RGBA32', '-file', str(ktx), '-output_file', str(dds)])
        data = ktx.read_bytes()
        assert data[:12] == bytes.fromhex('ab4b5458203230bb0d0a1a0a')
        width, height = struct.unpack_from('<II', data, 20)
        levels = struct.unpack_from('<I', data, 40)[0]
        dfd = struct.unpack_from('<I', data, 48)[0]
        assert (width, height) == (size, size) and levels == size.bit_length() and data[dfd + 14] == 1
        with Image.open(dds) as image, Image.open(png) as reference:
            decoded = image.convert('RGB')
            assert decoded.size == reference.size
            metrics = differences(reference, decoded)
            full = differences(original, decoded.resize(original.size, Image.Resampling.BILINEAR))
        variants.append(dict(name=name, file=str(ktx), size=size, levels=levels, bytes=len(data), sha256=sha(data),
                             encodeError=metrics, errorAgainstFullResolution=full))
    return variants


def main():
    manifest = json.loads((PUBLIC / 'assets/singapore/models/manifest.json').read_text())
    ROOT.mkdir(parents=True, exist_ok=True)
    report = dict(scope='Linear roughness G and metallic B bytes only. Keeps the deployed color and normals separate. '
                        'Error is measured in sampler values and is not a rendered material comparison.', complete=False, rows=[])
    for slug in SLUGS:
        model = manifest[slug]
        source, slots = source_texture(model)
        payload = source.read_bytes()
        row = dict(slug=slug, model=model['url'], modelSha256=model['sha256'], textureIndices=slots,
                   source='/' + str(source.relative_to(PUBLIC)), sourceBytes=len(payload), sourceSha256=sha(payload),
                   variants=compare(slug, source))
        report['rows'].append(row)
        print(json.dumps(row), flush=True)
        REPORT.write_text(json.dumps(report, indent=2) + '\n')
    report['complete'] = True
    REPORT.write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
