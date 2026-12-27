"""Read-only scene audit: reconstruct selected cached OSM relations into a research sidecar."""
import json,xml.etree.ElementTree as ET
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import Polygon,LineString
from shapely.ops import polygonize,unary_union
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/references/gangnam/signature-2026-09-19'
d=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());xml=ET.parse(ROOT/'data/raw/geo/gangnam/gangnam.osm').getroot();nodes={e.attrib['id']:(float(e.attrib['lon']),float(e.attrib['lat']))for e in xml.findall('node')};ways={e.attrib['id']:e for e in xml.findall('way')};T=Transformer.from_crs(4326,32652,always_xy=True);ox,oy=d['projection']['originENM'];active={b['id']for b in d['buildings']}
def xy(ll):x,y=T.transform(*ll);return [round(x-ox,3),round(y-oy,3)]
features=[]
for b in d['buildings']:
 if b['id'] in ['way/301605795','way/504506979','way/194455125','way/194455161','way/194455123','way/557469327']:
  poly=Polygon(b['ring']);c=poly.centroid;features.append(dict(id=b['id'],name=b['tags'].get('name'),status='present_generic_facade',height=b['height'],heightSource=b['heightSource'],centroid=[round(c.x,2),round(c.y,2)],rings=[b['ring']],tags=b['tags']))
for e in xml.findall('relation'):
 if e.attrib['id']not in ['8311183','8311184','8311185','19640833']:continue
 tags={x.attrib['k']:x.attrib['v']for x in e.findall('tag')};lines={'outer':[],'inner':[]};members=[]
 for m in e.findall('member'):
  if m.attrib['type']!='way':continue
  refs=[n.attrib['ref']for n in ways[m.attrib['ref']].findall('nd')];assert all(n in nodes for n in refs),'Incomplete cached member'
  lines[m.attrib.get('role')or'outer'].append(LineString([xy(nodes[n])for n in refs]));members.append('way/'+m.attrib['ref'])
 polygons=list(polygonize(unary_union(lines['outer'])));assert polygons,'Cannot assemble closed outer rings'
 inner=list(polygonize(unary_union(lines['inner'])))if lines['inner']else[];p=unary_union(polygons).difference(unary_union(inner));assert p.is_valid and not p.is_empty
 parts=list(p.geoms)if hasattr(p,'geoms')else[p];c=p.centroid
 features.append(dict(id='relation/'+e.attrib['id'],name=tags['name'],status='missing_from_active_scene',height=float(tags['height']),heightSource='cached OSM relation height; compare architecture source before production',centroid=[round(c.x,2),round(c.y,2)],rings=[list(map(list,q.exterior.coords))for q in parts],holes=[list(map(list,h.coords))for q in parts for h in q.interiors],members=members,activeMembers=[m for m in members if m in active],tags=tags))
for feature in features:
 if not feature['status'].startswith('missing'):continue
 poly=unary_union([Polygon(r)for r in feature['rings']]);hits=[]
 for existing in d['buildings']:
  q=Polygon(existing['ring']);overlap=poly.intersection(q).area
  if overlap>5:hits.append({'id':existing['id'],'overlapArea':round(overlap,2),'fractionOfExisting':round(overlap/q.area,3)})
 feature['existingOverlapCandidates']=hits
report={'coordinateSystem':'EPSG:32652 local metres, x east / y north; web position [x,height,-y]','origin':d['projection'],'status':'research sidecar only; live scene unchanged','buildings':features,'issues':['XML fallback drops all relations','180m cap would truncate the 203m Samsung Electronics tower','Relation outer member ways must be stitched; never close each segment independently','OSM Samsung Life 136m conflicts with CTBUH complex listing 153m; do not silently select one']}
(OUT/'building-map.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
def points(rr):return ' '.join(f'{x+430:.2f},{390-y:.2f}'for x,y in rr)
svg=['<svg xmlns="http://www.w3.org/2000/svg" width="920" height="840" viewBox="0 0 920 840"><rect width="920" height="840" fill="#f5f3ee"/><g stroke="#d5d9d7" fill="#e5e7e4">']
for b in d['buildings']:svg.append(f'<polygon points="{points(b["ring"])}"/>')
svg.append('</g><g fill="none" stroke="#c2c8c8">')
for road in d['roads']:
 if road['tags'].get('highway') in ['primary','secondary']:svg.append(f'<polyline points="{points(road["points"])}" stroke-width="8"/>')
svg.append('</g>')
for i,b in enumerate(features,1):
 color='#bd643b'if b['status'].startswith('missing')else'#236777'
 for rr in b['rings']:svg.append(f'<polygon points="{points(rr)}" fill="{color}" fill-opacity=".32" stroke="{color}" stroke-width="2"/>')
 x,y=b['centroid'];svg.append(f'<circle cx="{x+430}" cy="{390-y}" r="11" fill="{color}"/><text x="{x+430}" y="{394-y}" text-anchor="middle" fill="white" font-size="12">{i}</text>')
svg.append('<g font-family="Arial, sans-serif" fill="#263638"><text x="25" y="30" font-size="20">Gangnam landmark audit — N ↑</text><text x="25" y="53" font-size="12">Blue: current footprint / Orange: missing relation footprint. Not a surveyed facade model.</text>')
for i,b in enumerate(features,1):svg.append(f'<text x="{25 if i<6 else 470}" y="{700+((i-1)%5)*23}" font-size="13">{i}. {b["name"]}</text>')
svg.append('<text x="25" y="825" font-size="11">© OpenStreetMap contributors · ODbL 1.0 · cached geometry · local metres</text></g></svg>');(OUT/'location-map.svg').write_text(''.join(svg))
print(json.dumps([{k:b[k]for k in ['id','name','status','centroid']}for b in features],ensure_ascii=False,indent=2))
