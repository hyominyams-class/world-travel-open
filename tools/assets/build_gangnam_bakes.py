"""Encode full-resolution Gangnam irradiance maps and record exact source checks."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import shutil

import numpy as np
from PIL import Image


ROOT = Path('output/map-optimization/gangnam-bakes')
METADATA = Path('public/assets/life/gangnam.json')
KEYS = ('nightBake', 'facadeBake', 'architectureBake', 'signatureBake')


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def bake_rows(metadata_file=METADATA, keys=KEYS, output=ROOT):
    output.mkdir(parents=True, exist_ok=True)
    metadata = json.loads(metadata_file.read_text())
    for key in keys:
        authored = metadata[key]
        source = authored['texture']
        png = Path('public' + source)
        part = png.parent.name.removeprefix('gangnam-')
        webp, ktx, dds = (output / f'{part}.{suffix}' for suffix in ('webp', 'ktx2', 'dds'))
        subprocess.run(['cwebp', '-quiet', '-lossless', '-m', '6', '-exact', str(png), '-o', str(webp)], check=True)
        subprocess.run(['basisu', '-ktx2', '-uastc', '-uastc_level', '3', '-linear', '-mipmap', '-mip_filter', 'box',
                        '-mip_clamp', '-max_threads', '2', '-file', str(png), '-output_file', str(ktx)], check=True)
        subprocess.run(['basisu', '-validate', str(ktx)], check=True)
        subprocess.run(['basisu', '-export_dds', 'RGBA32', '-file', str(ktx), '-output_file', str(dds)], check=True)
        with Image.open(png) as original, Image.open(webp) as lossless, Image.open(dds) as compressed:
            if original.mode != 'RGB' or 'icc_profile' in original.info or 'transparency' in original.info:
                raise ValueError(f'Unexpected color profile or alpha in {png}')
            source_pixels = np.asarray(original, dtype=np.int16)
            assert np.array_equal(source_pixels, np.asarray(lossless.convert('RGB'))), webp
            error = abs(source_pixels - np.asarray(compressed.convert('RGB'), dtype=np.int16))
            data = ktx.read_bytes()
            u32 = lambda offset: int.from_bytes(data[offset:offset+4], 'little')
            assert (u32(20), u32(24)) == original.size
            assert u32(40) == max(original.size).bit_length()
            assert data[u32(48) + 14] == 1, 'KTX2 must be linear'
            yield dict(key=key, source=source, scale=authored['scale'], width=original.width, height=original.height,
                       files={'webp':str(webp),'ktx2':str(ktx)},
                       png=png.stat().st_size, webp=webp.stat().st_size, ktx2=ktx.stat().st_size,
                       pngSha256=digest(png), webpSha256=digest(webp), ktx2Sha256=digest(ktx),
                       exactWebp=True, ktxMean=float(error.mean()), ktxP99=float(np.percentile(error, 99)),
                       ktxMax=int(error.max()), hasProfile=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report', type=Path)
    parser.add_argument('--publish', action='store_true', help='Publish the previously verified candidates from the report')
    parser.add_argument('--shared-frontage', action='store_true', help='Build a local candidate for the irradiance shared by Myeongdong and the cafe')
    options = parser.parse_args()
    if options.shared_frontage:
        if options.publish:
            parser.error('The shared-frontage candidate requires visual review before publication')
        street = Path('public/assets/life/myeongdong.json')
        cafe = Path('public/assets/life/cafe.json')
        assert json.loads(street.read_text())['frontageBake'] == json.loads(cafe.read_text())['frontageBake']
        report = {'places':['myeongdong','cafe'],
                  'rows':list(bake_rows(street, ('frontageBake',), Path('output/map-optimization/shared-frontage-bake')))}
        target = options.report or Path('reports/SHARED_FRONTAGE_BAKE_FORMATS_2026_12_04.json')
        target.write_text(json.dumps(report, indent=2) + '\n')
        return
    report_path = options.report or Path('reports/GANGNAM_BAKE_FORMATS_SOURCE_2026_12_03.json')
    if options.publish:
        publish(json.loads(report_path.read_text())['rows'])
        return
    report = {'rows': list(bake_rows())}
    report_path.write_text(json.dumps(report, indent=2) + '\n')


def publish(rows):
    metadata = json.loads(METADATA.read_text())
    assert {row['key'] for row in rows} == set(KEYS)
    manifest = {}
    sizes_path = Path('src/life/ktx2Sizes.generated.json')
    sizes = json.loads(sizes_path.read_text())
    for row in rows:
        source = row['source']
        assert source == metadata[row['key']]['texture']
        assert digest(Path('public' + source)) == row['pngSha256']
        part = Path(source).parent.name.removeprefix('gangnam-')
        entry = {key: row[key] for key in ('width','height','pngSha256','webpSha256','ktx2Sha256')}
        for suffix in ('webp','ktx2'):
            encoded = ROOT / f'{part}.{suffix}'
            content_hash = row[suffix + 'Sha256']
            assert digest(encoded) == content_hash
            entry[suffix] = f'/assets/map-render-v1/{content_hash}.{suffix}'
            shutil.copyfile(encoded, 'public' + entry[suffix])
        sizes[Path(entry['ktx2']).name] = {key: row[key] for key in ('width','height')}
        manifest[source] = entry
    sizes_path.write_text(json.dumps(sizes, indent=2) + '\n')
    Path('src/life/gangnamBakes.generated.json').write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    main()
