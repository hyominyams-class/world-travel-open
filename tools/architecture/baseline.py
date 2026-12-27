"""Freeze the running life-city inputs and reconstruct its authored building ledger.

Run from any directory: python3 tools/architecture/baseline.py
Never regenerates or replaces a shipping model. A changed input needs a new --name.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import struct

ROOT = Path(__file__).resolve().parents[2]


def read_glb(path):
    data = path.read_bytes()
    magic, version, size = struct.unpack_from('<III', data)
    assert magic == 0x46546C67 and version == 2 and size == len(data)
    length, kind = struct.unpack_from('<II', data, 12)
    assert kind == 0x4E4F534A
    return json.loads(data[20:20+length])


def wx(x):
    return 5 + (x - 5) * .78


def wz(z):
    return z if z <= 20 else 20 + (z - 20) * .48


def buildings(data, glb, meta):
    chosen, rows = [], []
    batches = [n['name'] for n in glb['nodes'] if n.get('name', '').startswith('GEN_30_')]
    # Match build_cityhall.background_buildings in source order, including exclusions.
    for b in data['contextBuildings']:
        ring = b['ringsLocalXY'][0]
        if len(ring) < 4:
            continue
        xs, ys = zip(*ring)
        a, c, d, e = min(xs), max(xs), min(ys), max(ys)
        x, y = (a+c)/2, (d+e)/2
        if (max(abs(x), abs(y)) > 340 or (-59 < x < 111 and -145 < y < 76)
                or b['id'] == 'osm-way-768398467' or (c-a)*(e-d) < 45
                or any(a >= v[0] and c <= v[1] and d >= v[2] and e <= v[3] for v in chosen)):
            continue
        chosen.append((a, c, d, e))
        bounds = [wx(a), wx(c), wz(-e), wz(-d)]
        w = meta['walkBounds']
        gap = math.hypot(max(w['minX']-bounds[1], bounds[0]-w['maxX'], 0),
                         max(w['minZ']-bounds[3], bounds[2]-w['maxZ'], 0))
        colliders = [i for i, v in enumerate(meta['colliders'])
                     if abs(v['x']-(bounds[0]+bounds[1])/2) < .02
                     and abs(v['z']-(bounds[2]+bounds[3])/2) < .02]
        rows.append(dict(id=b['id'], category='midground' if gap < 40 else 'background',
                         heightM=b['heightM'], heightSource=b['heightSource'],
                         ringXZ=[[wx(p[0]), wz(-p[1])] for p in ring], boundsXZ=bounds,
                         distanceToWalkBoundsLowerBoundM=round(gap, 3), colliderIndices=colliders,
                         entrance=None, material='officeStone' if len(chosen) % 3 else 'officeDark',
                         sourceScript='tools/blender/build_cityhall.py',
                         editable='assets-src/blender/life/cityhall-facade.blend',
                         deployed='public/assets/life/cityhall.glb', sharedMeshBatches=batches,
                         mapping='Reconstructed source footprint; merged batches have no per-building ID. '
                                 'Do not replace a whole batch to edit this building.'))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--name', default='architecture-b0-2026-09-13')
    args = parser.parse_args()
    if Path(args.name).name != args.name:
        parser.error('--name must be a single directory name')
    output = ROOT / 'output' / args.name
    paths = [ROOT/p for p in [
        'assets-src/blender/life/cityhall-facade.blend',
        'assets-src/blender/life/cityhall-quality.blend',
        'assets-src/blender/cityhall/versions/seoul_plaza-before-grass.blend',
        'data/processed/geo/cityhall/scene-input.json', 'package-lock.json',
        'public/assets/characters/meshy-man-casual-walk.glb',
    ]]
    for directory in ['src/life', 'src/i18n', 'tools/blender', 'public/assets/life',
                      'public/assets/scenery-kit-v1', 'public/assets/cityhall/environment']:
        paths.extend(p for p in (ROOT/directory).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
    records = []
    for source in sorted(set(paths)):
        relative = source.relative_to(ROOT)
        digest = hashlib.sha256(source.read_bytes()).hexdigest()
        target = output/'restore'/relative
        if target.exists():
            if hashlib.sha256(target.read_bytes()).hexdigest() != digest:
                raise SystemExit(f'Frozen input differs: {relative}. Choose a new --name; baseline kept.')
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, target)
        records.append(dict(path=str(relative), sha256=digest, bytes=source.stat().st_size))
    glb = read_glb(ROOT/'public/assets/life/cityhall.glb')
    meta = json.loads((ROOT/'public/assets/life/cityhall.json').read_text())
    data = json.loads((ROOT/'data/processed/geo/cityhall/scene-input.json').read_text())
    ledger = buildings(data, glb, meta)
    report = dict(schemaVersion=1, baseline=args.name, inputs=records,
                  activeAsset=meta['glb'], source=meta['source'],
                  contextBuildings=ledger,
                  landmarks=[dict(id='old-hall', osm='relation/10757525',
                                  nodes=[n['name'] for n in glb['nodes'] if n.get('name','').startswith(('LibraryFacade_', 'GEN_20_'))]),
                             dict(id='new-hall', osm='way/198561926',
                                  nodes=[n['name'] for n in glb['nodes'] if n.get('name','').startswith('GEN_21_')])],
                  meshDefinitions=len(glb['meshes']), materials=glb['materials'],
                  limitations=['Bounds distance is a lower bound, not a walkability or visibility test.',
                               'Blender source mapping must be checked before changing merged context geometry.',
                               'No tablet measurement; no quality or FPS pass inferred from asset counts.'])
    (output/'inventory.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps(dict(output=str(output), frozenFiles=len(records), buildings=len(ledger),
                          meshes=report['meshDefinitions']), ensure_ascii=False))


if __name__ == '__main__':
    main()
