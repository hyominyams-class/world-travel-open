"""Verify exported road triangulation covers the source road union without holes."""
import json
from pathlib import Path
from shapely.geometry import Polygon,LineString,box
from shapely.ops import unary_union
ROOT=Path(__file__).resolve().parents[2];s=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text())
roads=unary_union([LineString(r['points']).buffer(r['width']/2,cap_style=2,join_style=2)for r in s['roads']if r['tags']['highway']not in ['footway','path','steps','cycleway','pedestrian']]).intersection(box(-450,-450,450,450))
triangles=unary_union([Polygon(p)for p in s['roadTriangles']]);missing=roads.difference(triangles).area;extra=triangles.difference(roads).area
assert missing<.01,(missing,extra)
assert extra<.01,(missing,extra)
report=dict(buildings=len(s['buildings']),roadAreaM2=roads.area,missingAreaM2=missing,extraAreaM2=extra)
(ROOT/'output/gangnam/geo-verification.json').write_text(json.dumps(report,indent=2));print(report)
