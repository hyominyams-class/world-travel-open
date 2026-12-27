"""Extract auditable 3x3 climate cells from the pinned Beck et al. archive.

Run with .venv-data/bin/python; never infer a country's classification from its name.
The archive and Figshare metadata must already be in data/raw/climate/beck-v2/.
"""
import hashlib
from urllib.request import Request, urlopen
import json
import re
import zipfile
from pathlib import Path

import rasterio
from rasterio.io import MemoryFile
from rasterio.windows import Window

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / 'data/raw/climate/beck-v2'


def main():
    archive = RAW / 'koppen_geiger_tif.zip'
    metadata = json.loads((RAW / 'figshare.json').read_text())
    source = next(f for f in metadata['files'] if f['name'] == archive.name)
    if not archive.exists():
        with urlopen(Request(source['download_url'], headers={'User-Agent':'WorldTravelClimateExplorer/1.0'}), timeout=60) as response:
            downloaded = response.read()
        if hashlib.md5(downloaded).hexdigest() != source['computed_md5']:
            raise ValueError('Downloaded archive checksum mismatch')
        archive.write_bytes(downloaded)
    body = archive.read_bytes()
    if hashlib.md5(body).hexdigest() != source['computed_md5']:
        raise ValueError('Climate archive checksum does not match its publisher')
    archive_hash = hashlib.sha256(body).hexdigest()
    config = json.loads((ROOT / 'tools/geo/city_regions.json').read_text())
    with zipfile.ZipFile(archive) as z:
        names = z.namelist()
        candidates = [n for n in names if '1991_2020/' in n and 'koppen_geiger_' in n and n.endswith('.tif') and ('0p00833333' in n or '0p01.' in n) and 'confidence' not in n]
        if len(candidates) != 1:
            raise ValueError(f'Ambiguous baseline raster: {candidates}; entries: {names[:30]}')
        name = candidates[0]
        raster = z.read(name)
        # Preserve the publisher's legend/readme rather than reproducing codes from memory.
        legends = [n for n in names if n.lower().endswith('.txt')]
        for n in legends:
            (RAW / Path(n).name).write_bytes(z.read(n))
        legend = (RAW / 'legend.txt').read_text()
        codes = {int(number): code for number, code in re.findall(r'^\s*(\d+):\s+(\w+)', legend, re.M)}
        with MemoryFile(raster) as mem, mem.open() as ds:
            if ds.crs.to_epsg() != 4326:
                raise ValueError(f'Unexpected raster CRS: {ds.crs}')
            for country in ('rwanda', 'russia'):
                cells = []
                for zone, region in config[country]['zones'].items():
                    lon, lat = region['origin']
                    row, col = ds.index(lon, lat)
                    values = ds.read(1, window=Window(col - 1, row - 1, 3, 3)).tolist()
                    cells.append({'zone': zone, 'originWgs84': [lon, lat], 'row': row, 'column': col,
                                  'cellCenterWgs84': list(ds.xy(row, col)), 'classValue': values[1][1],
                                  'verifiedKoppenCode': codes.get(values[1][1]),
                                  'neighborhood3x3NorthToSouth': values,
                                  'boundary': len(set(v for line in values for v in line)) > 1,
                                  'neighborLandCodes': sorted(set(codes[v] for line in values for v in line if v in codes)),
                                  'includesNoData': any(v not in codes for line in values for v in line),
                                  'confidence': None})
                result = {'source': metadata['title'], 'doi': metadata['doi'], 'release': metadata['version'],
                          'period': '1991–2020', 'license': metadata['license'], 'downloadUrl': source['download_url'],
                          'archiveSha256': archive_hash, 'rasterPath': name, 'rasterSha256': hashlib.sha256(raster).hexdigest(),
                          'crs': str(ds.crs), 'resolutionDegrees': list(ds.res), 'nodata': ds.nodata, 'cells': cells,
                          'legendSha256': hashlib.sha256(legend.encode()).hexdigest(),
                          'limitations': ['Raster cell classification is not a local weather observation.',
                                          'The version 2 TIFF archive contains no confidence raster. Confidence is not invented.',
                                          'Authored walking paths and room floors are not surveyed elevations.']}
                out = ROOT / 'data/processed/climate' / country
                out.mkdir(parents=True, exist_ok=True)
                (out / 'koppen-1991-2020.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
                print(country, [(c['zone'], c['classValue'], c['boundary']) for c in cells])


if __name__ == '__main__':
    main()
