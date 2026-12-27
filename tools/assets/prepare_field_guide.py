"""Ship attributed place photographs; preserve originals and record resizing only."""
from pathlib import Path
from PIL import Image, ImageOps
import hashlib
import json

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/assets/travel/field-guide/places'
OUT.mkdir(parents=True, exist_ok=True)
LEDGER = ROOT / 'data/sources/field-guide-photos.json'
rows = []
for ledger, ids in [
    ('seoul-reference-ledger.json', ['cityhall-plaza']),
    ('namsan-reference-ledger.json', ['tower-day-flickr', 'autumn-park', 'tower-sunset']),
    ('gangnam-photo-ledger.json', ['gangnam-station-street']),
]:
    data = json.loads((ROOT / 'data/sources' / ledger).read_text())
    for x in data['assets']:
        if x['id'] not in ids:
            continue
        row = {'id': x['id'], 'sourcePath': x['localPath'], 'sourcePage': x['filePage'],
               'creator': x['author'], 'license': x['license'], 'licenseUrl': x['licenseUrl'],
               'date': x.get('dateTimeOriginal', '')}
        for key in ('creditVerifiedAt', 'rightsNote'):
            if key in x:
                row[key] = x[key]
        rows.append(row)

data = json.loads((ROOT / 'data/sources/singapore-photo-ledger.json').read_text())
# The two new dates come from the Commons file-page metadata, not upload dates.
years = {
    'marina-merlion-axadem-waterfront': '2019',
    'kampong-glam-bussorah-axis': '2023',
    'kampong-glam-kandahar-facade': '2016',
    'marina-cbd-merlion-skyline': '2005-08-14',
    'kampong-glam-gareth-street': '2013-08-03',
}
for x in data['photos']:
    if x['id'] not in years:
        continue
    rows.append({'id': x['id'], 'sourcePath': x['path'], 'sourcePage': x['sourcePage'],
                 'creator': x['creator'], 'license': x['licence'],
                 'licenseUrl': x.get('licenseUrl', 'https://creativecommons.org/licenses/by-sa/4.0/'),
                 'date': years[x['id']]})
rows.append({'id': 'botanic-rainforest', 'sourcePath': 'assets-src/references/singapore/photos/botanic-gardens-rain-forest/daniel-case-rainforest-2023.jpg',
             'sourcePage': 'https://commons.wikimedia.org/wiki/File:Rainforest_at_Singapore_Botanic_Gardens.jpg',
             'creator': 'Daniel Case', 'license': 'CC BY-SA 4.0', 'licenseUrl': 'https://creativecommons.org/licenses/by-sa/4.0/',
             'date': '2023-08-15', 'retrievedAt': '2026-09-26'})
for x in rows:
    with Image.open(ROOT / x['sourcePath']) as original:
        im = ImageOps.exif_transpose(original).convert('RGB')
    im.thumbnail((1280, 960))
    p = OUT / (x['id'] + '.webp')
    im.save(p, 'WEBP', quality=86, method=6)
    x['runtimePath'] = str(p.relative_to(ROOT))
    x['url'] = '/' + str(p.relative_to(ROOT / 'public'))
    x['change'] = 'Resized and converted to WebP; full composition preserved.'
    x['sha256'] = hashlib.sha256(p.read_bytes()).hexdigest()
    x['bytes'] = p.stat().st_size

# Other city pipelines also add photos here. Regeneration must preserve their entries.
existing = json.loads(LEDGER.read_text()) if LEDGER.exists() else {}
managed_ids = {x['id'] for x in rows}
rows.extend(x for x in existing.get('photos', []) if x['id'] not in managed_ids)
LEDGER.write_text(json.dumps({**existing, 'schemaVersion': 1, 'date': '2026-10-02',
    'purpose': 'Actual place photographs displayed with author, source and licence in the travel field guide. Historical views, not current conditions. Adapted photo files retain their respective licence.',
    'photos': rows}, ensure_ascii=False, indent=2) + '\n')
(OUT / 'ATTRIBUTION.md').write_text('# Place photographs\n\n' + '\n\n'.join(
    f"- **{x['id']}** — {x['creator']}; [{x['license']}]({x['licenseUrl']}); [source]({x['sourcePage']}). {x['date']}. {x['change']}"
    + (f" Rights note: {x['rightsNote']}" if x.get('rightsNote') else '') for x in rows) + '\n')
print([(x['id'], x.get('bytes', 'preserved')) for x in rows])
