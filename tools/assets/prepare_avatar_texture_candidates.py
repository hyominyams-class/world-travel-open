"""Extract and losslessly encode the two live 4K avatar atlases for GLB A/B."""
import io
import json
import struct
import sys
from pathlib import Path
from PIL import Image

output = Path(sys.argv[1] if len(sys.argv) > 1 else 'output/perf-candidates/avatar-textures')
output.mkdir(parents=True, exist_ok=True)
rows = []
for avatar, source in [
    ('woman', Path('public/assets/characters/player-cardigan-hair-v2.glb')),
    ('man', Path('public/assets/characters/player-man-combined.glb')),
]:
    glb = source.read_bytes()
    json_length = struct.unpack_from('<I', glb, 12)[0]
    document = json.loads(glb[20:20 + json_length])
    assert len(document['images']) == 1
    image = document['images'][0]
    assert image['mimeType'] == 'image/png'
    view = document['bufferViews'][image['bufferView']]
    assert view['buffer'] == 0
    start = 28 + json_length + view.get('byteOffset', 0)
    original = glb[start:start + view['byteLength']]
    (output / f'{avatar}-original.png').write_bytes(original)
    with Image.open(io.BytesIO(original)) as atlas:
        pixels = atlas.convert('RGBA' if 'A' in atlas.getbands() else 'RGB')
        webp_file = output / f'{avatar}-lossless.webp'
        pixels.save(webp_file, format='WEBP', lossless=True, quality=100, method=6)
        with Image.open(webp_file) as decoded:
            assert decoded.convert(pixels.mode).tobytes() == pixels.tobytes()
        rows.append({'avatar': avatar, 'glb': str(source), 'width': pixels.width, 'height': pixels.height,
                     'pngBytes': len(original), 'webpBytes': webp_file.stat().st_size,
                     'pixelsExactlyEqual': True})
print(json.dumps(rows, indent=2))
(output / 'report.json').write_text(json.dumps(rows, indent=2) + '\n')
