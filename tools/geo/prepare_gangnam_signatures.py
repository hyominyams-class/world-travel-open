"""Frozen landmark input and collision/route audit; never regenerate unrelated scene geometry."""
import json
from pathlib import Path
from shapely.geometry import Polygon,LineString,Point
from shapely.ops import unary_union
ROOT=Path(__file__).resolve().parents[2]
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());R=json.loads((ROOT/'assets-src/references/gangnam/signature-2026-09-19/building-map.json').read_text());M=json.loads((ROOT/'output/gangnam/signatures-v8/gangnam-before.json').read_text())
selected=['way/301605795','way/504506979','way/194455125','way/194455161','relation/8311183','relation/8311184','relation/8311185','relation/19640833']
styles=['wave_glass','corner_media','horizontal_glass','stone_frame','interlocking_horizontal','interlocking_vertical','interlocking_tall','carved_residential']
bs=[];new=[]
for id,style in zip(selected,styles):
 b=next(x for x in R['buildings']if x['id']==id).copy();b['style']=style;b['geometryBasis']='cached OSM footprint; photo-guided authored facade';b['heightStatus']='cached OSM retained; Samsung Life height discrepancy remains'if id=='relation/8311183'else'cached OSM retained'
 if id=='way/504506979':
  main=next(x for x in D['buildings']if x['id']=='way/504506976');union=unary_union([Polygon(main['ring']),Polygon(b['rings'][0])]);assert union.geom_type=='Polygon'
  b['rings']=[list(map(list,union.exterior.coords))];b['centroid']=[union.centroid.x,union.centroid.y];b['sourceIds']=['way/504506976','way/504506979'];b['geometryBasis']='399 Gangnam-daero address footprint plus adjacent named upper/front strip; union of cached OSM outlines';b['bodyHeight']=35
 b['polygons']=[{'outer':ring,'holes':[]}for ring in b['rings']];assert not b.get('holes'),'Review holes explicitly before applying'
 for i,ring in enumerate(b['rings']):
  poly=Polygon(ring);assert poly.is_valid and poly.area>0
  if id.startswith('relation/'):
   new.append(poly);M['collisionPolygons'].append({'id':id+(f'/part-{i}'if len(b['rings'])>1 else''),'ring':[[x,-y]for x,y in ring]})
 bs.append(b)
obstacle=unary_union(new);routes=json.loads((ROOT/'public/assets/life/gangnam-street-v4/routes.json').read_text());intersections=[]
for kind in ['traffic','walk']:
 for i,r in enumerate(routes[kind]):
  line=LineString([(p[0],-p[2])for p in r['points']]);cross=line.intersection(obstacle.buffer(.6 if kind=='walk'else 1.8)).length
  if cross>.05:intersections.append({'kind':kind,'index':i,'length':cross})
assert not intersections,intersections
for key in ['spawn','destination']:
 p=M[key];assert not obstacle.buffer(.5).contains(Point(p[0],-p[2])),key
M['glb']='/assets/life/gangnam-signatures-v8/gangnam.glb';M['signatureRevision']=8
out=ROOT/'data/processed/geo/gangnam/signature-input-v8.json';out.write_text(json.dumps({'buildings':bs,'projection':D['projection'],'collisionAdditions':len(M['collisionPolygons'])-len(D['buildings']),'routeIntersections':intersections},ensure_ascii=False,indent=2))
(ROOT/'output/gangnam/signatures-v8/gangnam-pending.json').write_text(json.dumps(M,ensure_ascii=False,indent=2));print('Prepared',len(bs),'landmarks;',len(new),'new collision polygons; routes clear')
