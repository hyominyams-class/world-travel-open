#!/usr/bin/env python3
"""Project cached OSM footprints to EPSG:32652 local metres for Blender input."""
from __future__ import annotations
import json, re
from datetime import datetime, timezone
from pathlib import Path
from pyproj import Transformer

ROOT=Path(__file__).resolve().parents[2]; RAW=ROOT/'data/raw/geo/seoul'; OUT=ROOT/'data/processed/geo'
T=Transformer.from_crs('EPSG:4326','EPSG:32652',always_xy=True)
DEFAULTS={'residential':12,'apartments':18,'commercial':15,'retail':12,'office':18,'hotel':20,'yes':10}
HEIGHT_RE=re.compile(r'^\s*([-+]?(?:\d*\.\d+|\d+))\s*(m|metre(?:s)?|meter(?:s)?|ft|feet|foot)?\s*$',re.I)
def numeric(value):
    m=re.search(r'[-+]?(?:\d*\.\d+|\d+)',value or '')
    return float(m.group()) if m else None
def height(tags):
    raw=tags.get('height')
    if raw is not None:
        match=HEIGHT_RE.match(raw)
        if not match: raise ValueError(f"unsupported OSM height value: {raw!r}")
        direct=float(match.group(1)); unit=(match.group(2) or 'm').lower()
        if unit in ('ft','feet','foot'): direct*=0.3048
        if direct>0:return round(direct,2),'tag-height'
    levels=numeric(tags.get('building:levels'))
    if levels is not None and levels>0:return round(levels*3.1,2),'building-levels'
    return DEFAULTS.get(tags.get('building'),10),'type-default'
def line(geometry):
    """Return an OSM way's ordered geometry without inventing a closing segment."""
    r=[(p['lon'],p['lat']) for p in geometry if 'lon'in p and 'lat'in p]
    return r if len(r)>=2 else None
def ring(geometry):
    r=line(geometry)
    if r is None or len(r)<3:return None
    if r[0]!=r[-1]:r.append(r[0])
    return r
def project(r,origin):
    return [[round(T.transform(lon,lat)[0]-origin[0],3),round(T.transform(lon,lat)[1]-origin[1],3)] for lon,lat in r]
def get_zone(zone):
    raw=json.loads((RAW/f'{zone}.overpass.json').read_text()); meta=json.loads((RAW/f'{zone}.request.json').read_text())
    aoi=meta['bboxWgs84']; center=((aoi[1]+aoi[3])/2,(aoi[0]+aoi[2])/2); origin=T.transform(*center)
    buildings=[]; roads=[]; skipped=[]
    for x in raw.get('elements',[]):
        tags=x.get('tags',{}); geometry=x.get('geometry',[])
        building_ring=ring(geometry) if tags.get('building') else None
        road_line=line(geometry) if tags.get('highway') else None
        if tags.get('building') and building_ring:
            h,source=height(tags)
            buildings.append({'id':f"osm-{x['type']}-{x['id']}",'osmType':x['type'],'osmId':x['id'],'ringsWgs84':[[[round(a,7),round(b,7)] for a,b in building_ring]],'ringsLocalXY':[project(building_ring,origin)],'heightM':h,'heightSource':source,'tags':{k:tags[k] for k in ('building','building:levels','height','name') if k in tags}})
        elif tags.get('highway') and road_line:
            roads.append({'id':f"osm-{x['type']}-{x['id']}",'osmType':x['type'],'osmId':x['id'],'pointsWgs84':[[round(a,7),round(b,7)] for a,b in road_line],'pointsLocalXY':project(road_line,origin),'highway':tags['highway'],'name':tags.get('name')})
        elif tags.get('building') or tags.get('highway'): skipped.append(f"{x['type']}/{x['id']}")
    return {'id':zone,'label':meta['label'],'rawReferenceAoiId':zone,'bboxWgs84':aoi,'projection':{'epsg':32652,'originENM':[round(origin[0],3),round(origin[1],3)],'originWgs84':[round(center[0],7),round(center[1],7)],'transform':'localX=E-originE; localY=N-originN; Blender X=localX, Y=localY, Z=H-H0; glTF/web X=localX, Y=H-H0, Z=-localY'},'buildings':buildings,'roads':roads,'quality':{'skippedGeometryIds':skipped,'guessedHeightCount':sum(x['heightSource']=='type-default' for x in buildings),'buildingLevelEstimatedCount':sum(x['heightSource']=='building-levels' for x in buildings)}}
def main():
    OUT.mkdir(parents=True,exist_ok=True); zones=[get_zone(x) for x in ('cityhall','city','namsan')]
    payload={'schemaVersion':1,'coordinateSpace':'EPSG:32652-local-meters','generatedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z'),'source':{'provider':'OpenStreetMap via Overpass API','licence':'Open Database License (ODbL) 1.0','attribution':'© OpenStreetMap contributors','rawDirectory':'data/raw/geo/seoul','projectionLibrary':'pyproj 3.7.2'},'zones':zones}
    (OUT/'seoul-buildings.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n')
    print('wrote',sum(len(x['buildings']) for x in zones),'buildings',sum(len(x['roads']) for x in zones),'roads')
if __name__=='__main__':main()
