"""Reproduce foliage atlas candidates and publish selected variants by content hash."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

import numpy as np
from PIL import Image


ROOT = Path('output/map-optimization/foliage-atlas')
SOURCES = [
    '/assets/life/namsan-backdrop-v1/forest-wood.webp',
    '/assets/life/namsan-backdrop-v1/forest-leaves.webp',
    '/assets/new-map-nature-v1/rwanda-foliage.png',
    '/assets/new-map-nature-v1/tundra-foliage.png',
]
REPORT = Path('reports/FOLIAGE_ATLAS_FORMATS_SOURCE_2026_12_03.json')


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def inspect_source(source, encode):
    path = Path('public' + source)
    png, ktx, webp, dds = (ROOT / f'{path.stem}.{suffix}' for suffix in ('png', 'ktx2', 'webp', 'dds'))
    flip_for_unpack = '/new-map-nature-v1/' in source
    if encode:
        with Image.open(path) as original:
            original.convert('RGBA').save(png)
        subprocess.run(['cwebp', '-quiet', '-lossless', '-m', '6', '-exact', str(png), '-o', str(webp)], check=True)
        if flip_for_unpack:
            with Image.open(png) as image:
                flipped = image.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            flipped.save(png)
        subprocess.run(['basisu', '-ktx2', '-uastc', '-uastc_level', '3', '-linear', '-mipmap', '-mip_filter', 'box',
                        '-mip_clamp', '-max_threads', '2', '-file', str(png), '-output_file', str(ktx)], check=True)
        subprocess.run(['basisu', '-export_dds', 'RGBA32', '-file', str(ktx), '-output_file', str(dds)], check=True)
    with Image.open(path) as original, Image.open(dds) as decoded, Image.open(webp) as lossless:
        rgb = np.asarray(original.convert('RGBA'), dtype=np.int16)
        candidate = np.asarray(decoded.convert('RGBA'), dtype=np.int16)
        if flip_for_unpack:
            candidate = candidate[::-1]
        assert np.array_equal(rgb, np.asarray(lossless.convert('RGBA'))), webp
        cutoff = 64 if path.stem.startswith('forest') else 159
        mask = rgb[:, :, 3] >= cutoff
        flips = np.logical_xor(mask, candidate[:, :, 3] >= cutoff)
        delta = abs(rgb - candidate)
        data = ktx.read_bytes()
        def u32(offset):
            return int.from_bytes(data[offset:offset+4], 'little')
        assert (u32(20), u32(24)) == original.size
        assert u32(40) == max(original.size).bit_length()
        assert data[u32(48)+14] == 1, 'Raw sampler bytes use a linear KTX2 DFD'
        return dict(source=source, width=original.width, height=original.height, mipLevels=u32(40),
                    sourceBytes=path.stat().st_size, sourceSha256=digest(path), webpBytes=webp.stat().st_size,
                    webpSha256=digest(webp), ktx2Bytes=ktx.stat().st_size, ktx2Sha256=digest(ktx),
                    webpExact=True, flipForUnpack=flip_for_unpack, cutoff=cutoff, alphaMaskChangedPixels=int(flips.sum()),
                    alphaMaskChangedFraction=float(flips.mean()), alphaP99=float(np.percentile(delta[:,:,3],99)),
                    visibleRgbMean=float(delta[mask,:3].mean()))


def publish(rows, ktx2):
    manifest = {}
    sizes_path = Path('src/life/ktx2Sizes.generated.json')
    sizes = json.loads(sizes_path.read_text())
    for row in rows:
        path = Path(row['source'])
        assert digest(Path('public' + row['source'])) == row['sourceSha256']
        entry = {key: row[key] for key in ('width','height','sourceSha256')}
        formats = (['ktx2'] if path.stem in ktx2 else []) + (['webp'] if path.suffix == '.png' else [])
        if not formats:
            continue
        for suffix in formats:
            candidate = ROOT / f'{path.stem}.{suffix}'
            content_hash = row[suffix + 'Sha256']
            assert digest(candidate) == content_hash
            entry[suffix] = f'/assets/map-render-v1/{content_hash}.{suffix}'
            entry[suffix + 'Sha256'] = content_hash
            shutil.copyfile(candidate, 'public' + entry[suffix])
            if suffix == 'ktx2':
                sizes[Path(entry[suffix]).name] = {key: row[key] for key in ('width','height')}
        manifest[row['source']] = entry
    sizes_path.write_text(json.dumps(sizes, indent=2) + '\n')
    Path('src/life/foliageAtlases.generated.json').write_text(json.dumps(manifest, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inspect-only', action='store_true', help='Inspect previously generated candidates')
    parser.add_argument('--publish', action='store_true', help='Publish previously verified derivatives')
    parser.add_argument('--ktx2', nargs='*', default=[], choices=[Path(source).stem for source in SOURCES])
    args = parser.parse_args()
    if args.publish:
        publish(json.loads(REPORT.read_text())['rows'], args.ktx2)
        return
    ROOT.mkdir(parents=True, exist_ok=True)
    report = dict(rows=[inspect_source(source, not args.inspect_only) for source in SOURCES])
    REPORT.write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
