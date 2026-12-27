"""Tessellate only the existing lawn outline at a useful vertex-color spacing."""
from pathlib import Path
import json
from shapely.geometry import Polygon, box
from shapely.ops import triangulate
ROOT=Path(__file__).resolve().parents[2]
ring=json.loads((ROOT/'data/processed/geo/cityhall/scene-input.json').read_text())['landmarks']['plaza']['rings'][0]
polygon=Polygon(ring);xmin,ymin,xmax,ymax=polygon.bounds;triangles=[];spacing=.8
y=ymin
while y<ymax:
    x=xmin
    while x<xmax:
        clipped=polygon.intersection(box(x,y,x+spacing,y+spacing))
        for tri in triangulate(clipped):
            if clipped.covers(tri.representative_point()):triangles.append([list(v) for v in list(tri.exterior.coords)[:3]])
        x+=spacing
    y+=spacing
area=sum(Polygon(t).area for t in triangles)
if abs(area-polygon.area)>.001:raise ValueError('Lawn tessellation area differs from source')
output={'source':'cityhall scene-input plaza ring','ring':ring,'areaM2':polygon.area,'bounds':list(polygon.bounds),'gridM':spacing,'triangles':triangles}
(ROOT/'data/processed/geo/cityhall/grass-surface.json').write_text(json.dumps(output,separators=(',',':')))
print(json.dumps({'areaM2':area,'triangles':len(triangles)}))
