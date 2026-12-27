"""Encode the approved ImageGen originals; no generation or artistic edits."""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageOps

ledger = Path('data/sources/new-map-loading-v2.json')
data = json.loads(ledger.read_text())
folder = Path('public/assets/travel/new-map-loading-v2')
folder.mkdir(parents=True, exist_ok=True)
for row in data['images']:
    source = Path(row['source'])
    assert hashlib.sha256(source.read_bytes()).hexdigest() == row['sourceSha256']
    row['variants'] = []
    for suffix, size, limit in [('', (1920, 1080), 450000), ('-mobile', (960, 540), 180000)]:
        target = folder / (row['id'] + suffix + '.webp')
        with Image.open(source) as original:
            image = ImageOps.fit(original.convert('RGB'), size, method=Image.Resampling.LANCZOS)
        for quality in [88, 84, 80, 76, 72]:
            image.save(target, 'WEBP', quality=quality, method=6)
            if target.stat().st_size <= limit:
                break
        assert target.stat().st_size <= limit, f'Re-author instead of overcompressing: {target}'
        row['variants'].append({'path': str(target), 'size': size, 'quality': quality,
                               'bytes': target.stat().st_size,
                               'sha256': hashlib.sha256(target.read_bytes()).hexdigest()})
ledger.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
