"""Prepare cached City Hall sources and non-overlapping road surfaces for Blender."""
from pathlib import Path
import json
from pyproj import Transformer
from shapely.geometry import LineString, box
from shapely.ops import unary_union, triangulate

ROOT=Path(__file__).resolve().parents[2]
zones=json.loads((ROOT/'data/processed/geo/seoul-buildings.json').read_text())['zones']
zone=next(z for z in zones if z['id']=='cityhall')
e0,n0=zone['projection']['originENM']
transform=Transformer.from_crs(4326,32652,always_xy=True)
raw=json.loads((ROOT/'data/raw/geo/seoul/cityhall.overpass.json').read_text())
output={'projection':zone['projection'],'landmarks':{},'contextBuildings':zone['buildings'],'roads':zone['roads']}
for item in raw['elements']:
    if item['id'] not in (370019676,10757525):continue
    geoms=[item['geometry']] if 'geometry'in item else [m['geometry'] for m in item.get('members',[]) if 'geometry'in m and m.get('role')=='outer']
    rings=[]
    for geom in geoms:
        points=[transform.transform(p['lon'],p['lat']) for p in geom]
        rings.append([[round(x-e0,3),round(y-n0,3)] for x,y in points])
    output['landmarks']['plaza' if item['id']==370019676 else 'library']={'osmId':item['id'],'tags':item['tags'],'rings':rings}
surfaces=[]
for road in zone['roads']:
    typ=road['highway']
    if typ in ('footway','steps','path','pedestrian','cycleway','service'):continue
    width={'primary':24,'secondary':16,'tertiary':12,'residential':8,'unclassified':7}.get(typ,7)
    if len(road['pointsLocalXY'])>=2:surfaces.append(LineString(road['pointsLocalXY']).buffer(width/2,cap_style=2,join_style=2))
surface=unary_union(surfaces).intersection(box(-545,-545,545,545))
parts=list(surface.geoms) if hasattr(surface,'geoms') else [surface]
triangles=[]
for part in parts:
    for tri in triangulate(part):
        if part.covers(tri.representative_point()):triangles.append([list(v) for v in list(tri.exterior.coords)[:3]])
output['roadSurfaceTriangles']=triangles
dest=ROOT/'data/processed/geo/cityhall/scene-input.json';dest.parent.mkdir(parents=True,exist_ok=True)
dest.write_text(json.dumps(output,ensure_ascii=False,indent=2))
print(json.dumps({'landmarks':list(output['landmarks']),'roadTriangles':len(triangles)}))
