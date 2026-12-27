"""Select OSM footprints for the existing authored map routes. Run with .venv-data/bin/python."""
import argparse
import hashlib
import json
import math
import re
from pathlib import Path

from shapely import constrained_delaunay_triangles, orient_polygons
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
ZONES = ('kigali', 'musanze', 'kinigi', 'tiksi_town', 'tiksi_station', 'tiksi_tundra')
ROOMS = {
    'musanze': (-25, -38, 1, -3), 'kinigi': (-19, 3, -5, 17),
    'tiksi_town': (-24, -25, -2, 3),
    'tiksi_station': (33, -59, 57, -34), 'tiksi_tundra': (33, -59, 57, -34),
}
PHOTO = {'kigali': ('rw_hills', (16, 8)), 'kinigi': ('rw_volcanoes', (12, -48))}
STYLE_REFS = {'musanze': ['rw-musanze-street'], 'tiksi_town': ['ru-tiksi-town-panorama', 'ru-tiksi-town-noaa']}
EXTRA_CLEAR = {'tiksi_town': [(-2,50),(18,16),(11,-36)], 'tiksi_station': [(65,-31)], 'tiksi_tundra': [(65,-31)]}


def vertical(feature):
    tags = feature['tags']
    raw = tags.get('building:levels', '').strip()
    levels = int(raw) if re.fullmatch(r'[1-9][0-9]?', raw) else None
    levels_source = 'osm:building:levels' if levels else None
    if feature.get('heightSource') == 'tag-height':
        height = float(feature['heightM'])
        if not math.isfinite(height) or height <= 0:
            raise ValueError('invalid height')
        height_source = 'osm:height'
    elif levels:
        height, height_source = 3.1 * levels, 'estimated:levels×3.1m'
    else:
        height, height_source = 3.3, 'estimated:single-storey'
    if not levels:
        levels = max(1, int(height / 3.1))
        levels_source = 'estimated:height' if height_source == 'osm:height' else 'estimated:single-storey'
    return height, levels, height_source, levels_source


def model_part(poly):
    outer = list(poly.exterior.coords)[:-1]
    holes = [list(r.coords)[:-1] for r in poly.interiors]
    triangles = [list(t.exterior.coords)[:-1] for t in constrained_delaunay_triangles(orient_polygons(poly)).geoms]
    assert math.isclose(sum(Polygon(t).area for t in triangles),poly.area,abs_tol=.00001)
    return {'outer': outer, 'holes': holes, 'roofTriangles': triangles}


def prepare(zone):
    country = 'russia' if zone.startswith('tiksi') else 'rwanda'
    prefix = 'ru' if country == 'russia' else 'rw'
    place = f'{prefix}_{zone}'
    path = ROOT / 'data/processed/geo' / country / f'{zone}.json'
    source_bytes = path.read_bytes()
    source = json.loads(source_bytes)
    layout = json.loads((ROOT/'src/travel/newMaps/spatialLayout.json').read_text())[place]
    meta = json.loads((ROOT/'public/assets'/country/f'{zone}.json').read_text())
    steps = (ROOT/'src/travel'/country/'story.ts').read_text().split('Steps:TravelStep[] = ')[1]
    anchors = [s['at'] for s in json.loads(steps.strip().rstrip(';')) if s['place'] == place]
    anchors.append([meta['spawn'][0], meta['spawn'][2]])
    roads = [LineString(r['points']).buffer(r['width']/2 + r['sidewalkWidth'] + 3) for r in layout['roads']]
    # The delivered sampled curves catch corner bulges beyond the authored control lines.
    roads += [LineString(r['points']).buffer(r['width']/2 + 1) for r in meta.get('preferredPaths', [])]
    masks = {'road': unary_union(roads), 'quest': unary_union([Point(p).buffer(4) for p in anchors])}
    clearings = [box(x-w/2-1,z-d/2-1,x+w/2+1,z+d/2+1) for x,z,w,d in layout['clearings']+layout['fields']]
    clearings.extend(Point(p).buffer(5) for p in EXTRA_CLEAR.get(zone, []))
    if zone in ROOMS:
        clearings.append(box(*ROOMS[zone]).buffer(1))
    masks['facility_or_parcel'] = unary_union(clearings)
    if zone in PHOTO:
        mission, camera = PHOTO[zone]
        target = json.loads((ROOT/'src/travel/newMaps/photoTargets.generated.json').read_text())[mission]
        masks['photo_corridor'] = LineString([camera, (target[0],target[2])]).buffer(9)
    if zone in ('tiksi_station','tiksi_tundra'):
        masks['authored_sea'] = box(84,-250,300,190)
    play = box(meta['walkBounds']['minX'],meta['walkBounds']['minZ'],meta['walkBounds']['maxX'],meta['walkBounds']['maxZ'])
    extent = 600 if zone in ('tiksi_station','tiksi_tundra') else 260
    extent_box = box(-extent,-extent,extent,extent)
    candidates, excluded = [], {}
    for feature in source['features']:
        if feature['kind'] != 'building':
            continue
        id = feature['id']
        try:
            height, levels, hs, ls = vertical(feature)
            shells = [Polygon(ring) for ring in feature['outer']]
            holes = [Polygon(ring) for ring in feature['holes']]
            if any(sum(shell.covers(hole) for shell in shells) != 1 for hole in holes):
                raise ValueError('unmatched courtyard')
            polygons = [orient_polygons(Polygon(shell.exterior, [h.exterior for h in holes if shell.covers(h)])) for shell in shells]
            if any(not poly.is_valid or poly.area < 5 for poly in polygons):
                raise ValueError('invalid or very small footprint')
            footprint = unary_union(polygons)
        except (ValueError, TypeError):
            excluded[id] = 'invalid_or_small_geometry'
            continue
        reason = next((name for name,area in masks.items() if footprint.intersects(area)), None)
        if reason or not extent_box.covers(footprint) or feature['tags'].get('building') == 'roof':
            excluded[id] = reason or ('non_enclosed_roof' if feature['tags'].get('building') == 'roof' else 'outside_context')
            continue
        near = footprint.intersects(play)
        candidates.append((not near, hs.startswith('estimated:single'), footprint.distance(play), -footprint.area, id, footprint, polygons, feature, height, levels, hs, ls))
    selected, covered = [], []
    for remote, _, _, _, id, footprint, polygons, feature, height, levels, hs, ls in sorted(candidates, key=lambda x:x[:5]):
        if len(selected) >= (14 if extent == 600 else 64):
            excluded[id] = 'context_budget'
            continue
        if any(footprint.intersection(old).area > .5 for old in covered):
            excluded[id] = 'overlapping_osm_footprint'
            continue
        parts = [model_part(poly) for poly in polygons]
        tags = feature['tags']
        selected.append({'id':id,'name':tags.get('name'),'type':tags.get('building'),'heightM':height,'levels':levels,
                         'heightSource':hs,'levelsSource':ls,'heightTag':tags.get('height'),'levelsTag':tags.get('building:levels'),
                         'near':not remote,'parts':parts})
        covered.append(footprint)
    return {'place':place,'source':str(path.relative_to(ROOT)), 'sourceSha256':hashlib.sha256(source_bytes).hexdigest(),
            'projection':source['projection'],'selected':selected,'excluded':excluded,'styleReferences':STYLE_REFS.get(zone, []),
            'styleReferenceScope':'regional appearance only, no per-building measurements',
            'authoredFacility': 'historical station photo reference, shared authored dimensions' if extent == 600 else 'existing authored shelter/eatery' if zone in ROOMS else None}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zones',nargs='*')
    args = parser.parse_args()
    output = ROOT/'data/processed/geo/new-map-buildings'
    output.mkdir(parents=True,exist_ok=True)
    for zone in args.zones or ZONES:
        row = prepare(zone)
        (output/f'{zone}.json').write_text(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
        print(zone,len(row['selected']),sum(b['near'] for b in row['selected']),sum(b['levelsSource']=='osm:building:levels' for b in row['selected']))
