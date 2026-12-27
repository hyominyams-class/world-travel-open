"""Cache Gangnam OSM, retain provenance, project footprints/roads/POIs for Blender."""
import json,hashlib,sys,math
from pathlib import Path
from datetime import datetime,timezone
from urllib.request import Request,urlopen
from urllib.parse import urlencode
from pyproj import Transformer
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union,triangulate
from shapely import constrained_delaunay_triangles
ROOT=Path(__file__).resolve().parents[2];raw=ROOT/'data/raw/geo/gangnam';raw.mkdir(parents=True,exist_ok=True)
bbox=[37.4955,127.0238,37.5012,127.0315]
query='[out:json][timeout:45];(nwr[building](%s);way[highway](%s);node[amenity](%s);node[shop](%s);node[highway=bus_stop](%s);node[railway=subway_entrance](%s););out body geom;'%tuple([','.join(map(str,bbox))]*6)
f=raw/'gangnam.overpass.json'
if not f.exists():
 errors=[]
 for endpoint in ([] if '--osm-api' in sys.argv else ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']):
  try:
   url=endpoint+'?'+urlencode({'data':query});b=urlopen(Request(url,headers={'User-Agent':'SeoulClimateExplorer-offline-build/1.0'}),timeout=55).read();payload=json.loads(b)
   if not payload.get('elements'):raise ValueError('empty')
   f.write_bytes(b);(raw/'query.overpassql').write_text(query)
   (raw/'request.json').write_text(json.dumps(dict(endpoint=endpoint,bbox=bbox,retrievedAt=datetime.now(timezone.utc).isoformat(),sha256=hashlib.sha256(b).hexdigest(),count=len(payload['elements']),license='© OpenStreetMap contributors, ODbL 1.0',errors=errors),indent=2));break
  except Exception as e:errors.append(str(e))
 else:
  import xml.etree.ElementTree as ET
  url='https://api.openstreetmap.org/api/0.6/map?bbox='+','.join(map(str,[bbox[1],bbox[0],bbox[3],bbox[2]]))
  xml=urlopen(Request(url,headers={'User-Agent':'SeoulClimateExplorer-offline-build/1.0'}),timeout=55).read()
  (raw/'gangnam.osm').write_bytes(xml);root=ET.fromstring(xml)
  nodes={n.attrib['id']:{'lat':float(n.attrib['lat']),'lon':float(n.attrib['lon'])} for n in root.findall('node')}
  elements=[]
  for n in root:
   if n.tag not in ('node','way'):continue
   tags={t.attrib['k']:t.attrib['v'] for t in n.findall('tag')}
   el=dict(type=n.tag,id=int(n.attrib['id']),tags=tags)
   if n.tag=='node':el.update(nodes[n.attrib['id']])
   else:el['geometry']=[nodes[ref.attrib['ref']] for ref in n.findall('nd') if ref.attrib['ref']in nodes]
   elements.append(el)
  f.write_text(json.dumps({'elements':elements}))
  (raw/'request.json').write_text(json.dumps(dict(endpoint=url,bbox=bbox,retrievedAt=datetime.now(timezone.utc).isoformat(),sha256=hashlib.sha256(xml).hexdigest(),count=len(elements),license='© OpenStreetMap contributors, ODbL 1.0',errors=errors,format='OSM API XML converted to element JSON'),indent=2))

rawdata=json.loads(f.read_text());project=Transformer.from_crs(4326,32652,always_xy=True);origin=project.transform(127.02762,37.49808)
def xy(p):
 x,y=project.transform(p['lon'],p['lat']);return [round(x-origin[0],3),round(y-origin[1],3)]
def num(v,default):
 try:return float(str(v).split(';')[0].replace('m','').strip())
 except:return default
buildings=[];roads=[];pois=[];seen=set()
for el in rawdata['elements']:
 t=el.get('tags',{});geom=el.get('geometry',[])
 if 'building'in t and t.get('location')!='underground' and num(t.get('layer'),0)>=0 and '지하' not in t.get('name',''):
  rings=[geom] if geom else [m['geometry'] for m in el.get('members',[]) if m.get('role')=='outer' and 'geometry'in m]
  for ring in rings:
   pts=[xy(p) for p in ring];poly=Polygon(pts) if len(pts)>3 else None
   if poly is None or not poly.is_valid or poly.area<15:continue
   if poly.centroid.distance(Point(0,0))>390:continue
   sig=tuple(round(v,1) for v in poly.bounds)
   if sig in seen:continue
   seen.add(sig);levels=num(t.get('building:levels'),6 if poly.area<600 else 16)
   h=num(t.get('height'),levels*3.45)
   buildings.append(dict(id=f"{el['type']}/{el['id']}",tags=t,ring=pts,height=min(180,max(7,h)),heightSource='OSM height' if 'height'in t else 'OSM levels × 3.45m' if 'building:levels'in t else 'authored estimate',area=poly.area))
 if t.get('highway') and len(geom)>1:
  typ=t['highway'];pts=[xy(p) for p in geom]
  width=num(t.get('width'),num(t.get('lanes'),0)*3.2 or {'primary':18,'secondary':14,'tertiary':10,'residential':6,'service':4,'footway':2.6,'pedestrian':5,'steps':2}.get(typ,5))
  roads.append(dict(id=f"way/{el['id']}",tags=t,points=pts,width=width,widthSource='OSM width' if 'width'in t else 'OSM lanes estimate' if 'lanes'in t else 'road class estimate'))
 if el['type']=='node' and 'lat'in el:pois.append(dict(id=f"node/{el['id']}",tags=t,position=xy(el)))
roadpolys=[LineString(r['points']).buffer(r['width']/2,cap_style=2,join_style=2) for r in roads if r['tags']['highway'] not in ['footway','path','steps','cycleway','pedestrian']]
road=unary_union(roadpolys).intersection(box(-450,-450,450,450))
tris=[]
for p in getattr(road,'geoms',[road]):
 if p.geom_type!='Polygon':continue
 for tri in constrained_delaunay_triangles(p).geoms:
  if p.covers(tri.representative_point()):tris.append([list(v) for v in list(tri.exterior.coords)[:3]])
# Assign each above-ground business to its nearest footprint, once.
for b in buildings:b['businesses']=[]
for p in pois:
 t=p['tags']
 if num(t.get('level'),0)<0 or t.get('location')=='underground':continue
 if 'shop'not in t and t.get('amenity')not in ['restaurant','cafe','fast_food','bar','pharmacy']:continue
 owner=min(buildings,key=lambda b:Polygon(b['ring']).distance(Point(p['position'])))
 if Polygon(owner['ring']).distance(Point(p['position']))<12:owner['businesses'].append(p)
obstacles=unary_union([Polygon(b['ring'])for b in buildings]);sidewalk=road.buffer(6).difference(road).difference(obstacles).intersection(box(-400,-400,400,400))
walktris=[]
for part in getattr(sidewalk,'geoms',[sidewalk]):
 if part.geom_type!='Polygon':continue
 for tri in constrained_delaunay_triangles(part).geoms:
  if part.covers(tri):walktris.append([list(v)for v in list(tri.exterior.coords)[:3]])
# Street-life anchors on actual pedestrian ways; inferred sidewalk sampling fills gaps.
walkers=[]
for r in roads:
 if r['tags']['highway']not in ['footway','pedestrian'] or r['tags'].get('footway')=='crossing':continue
 line=LineString(r['points'])
 for d in range(2,int(line.length),7):
  p=line.interpolate(d)
  if p.distance(Point(0,0))<180 and obstacles.distance(p)>.6 and not road.contains(p):
   q=line.interpolate(min(d+1,line.length));walkers.append({'position':list(p.coords[0]),'angle':math.atan2(q.y-p.y,q.x-p.x)})
out=dict(projection=dict(crs='EPSG:32652',originENM=origin,originWgs84=[127.02762,37.49808]),buildings=buildings,roads=roads,pois=pois,roadTriangles=tris,sidewalkTriangles=walktris,walkers=walkers)
dest=ROOT/'data/processed/geo/gangnam/scene-input.json';dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(json.dumps(dict(buildings=len(buildings),roads=len(roads),pois=len(pois),roadTriangles=len(tris),businesses=sum(len(b['businesses']) for b in buildings))))
