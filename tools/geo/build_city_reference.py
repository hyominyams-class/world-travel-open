"""Cached OSM extraction; scene layouts remain authored, never survey claims.
Usage: .venv-data/bin/python tools/geo/build_city_reference.py singapore [--offline]
"""
import argparse, hashlib, json, time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from pyproj import Transformer
from process_osm import height

ROOT = Path(__file__).resolve().parents[2]

def join_rings(parts):
    remaining = [p[:] for p in parts if len(p)>1]; result=[]
    while remaining:
        ring=remaining.pop(0)
        while ring[0]!=ring[-1]:
            found=False
            for i,p in enumerate(remaining):
                if ring[-1]==p[0]:ring+=p[1:]
                elif ring[-1]==p[-1]:ring+=list(reversed(p))[1:]
                else:continue
                remaining.pop(i);found=True;break
            if not found:break
        if len(ring)>=4 and ring[0]==ring[-1]:result.append(ring)
    return result

def process(raw, config, epsg):
    transform=Transformer.from_crs(4326,epsg,always_xy=True)
    s,w,n,e=config['bbox'];origin=config.get('origin',[(w+e)/2,(s+n)/2]);ox,oy=transform.transform(*origin)
    def points(geom):return [[p['lon'],p['lat']] for p in geom if 'lon' in p]
    def local(ring):return [[round(transform.transform(*p)[0]-ox,3),round(-(transform.transform(*p)[1]-oy),3)] for p in ring]
    features=[];skipped=[]
    for element in raw.get('elements',[]):
        tags=element.get('tags',{});kind='building' if 'building' in tags else 'road' if 'highway' in tags else 'water' if tags.get('natural')=='water' or 'waterway' in tags else 'green' if tags.get('natural') in ('wood','scrub','grassland') or tags.get('landuse') in ('forest','grass','meadow','orchard','plant_nursery') or tags.get('leisure') in ('park','garden') else 'landuse'
        geom=points(element.get('geometry',[]));outers=[];inners=[]
        if element['type']=='relation':
            for role,target in [('outer',outers),('inner',inners)]:
                target.extend(join_rings([points(m.get('geometry',[])) for m in element.get('members',[]) if m.get('role', 'outer')==role]))
        elif geom:
            if kind=='road':outers=[geom]
            elif len(geom)>=4 and geom[0]==geom[-1]:outers=[geom]
        if not outers:skipped.append(f"{element['type']}/{element['id']}");continue
        f={'id':f"osm-{element['type']}-{element['id']}",'kind':kind,'tags':tags,'outer':list(map(local,outers)),'holes':list(map(local,inners))}
        if kind=='building':
            try:f['heightM'],f['heightSource']=height(tags)
            except ValueError:f['heightM'],f['heightSource']=10,'authored-invalid-tag-fallback'
        features.append(f)
    return {'projection':{'epsg':epsg,'originWgs84':origin,'originEN':[ox,oy],'webAxes':'X=east;Y=height;Z=south'},'features':features,'skippedGeometryIds':skipped,'source':'OpenStreetMap contributors','licence':'ODbL-1.0'}

def main():
    parser=argparse.ArgumentParser();parser.add_argument('city');parser.add_argument('--offline',action='store_true');args=parser.parse_args()
    cfg=json.loads(Path(__file__).with_name('city_regions.json').read_text())[args.city]
    rawdir=ROOT/'data/raw/geo'/args.city;out=ROOT/'data/processed/geo'/args.city;rawdir.mkdir(parents=True,exist_ok=True);out.mkdir(parents=True,exist_ok=True)
    for zone,region in cfg['zones'].items():
        file=rawdir/f'{zone}.overpass.json';bbox=','.join(map(str,region['bbox']))
        query=f'[out:json][timeout:90];(way[building]({bbox});relation[building]({bbox});way[highway]({bbox});way[natural=water]({bbox});relation[natural=water]({bbox});way[waterway]({bbox});way[landuse]({bbox});way[leisure=park]({bbox});relation[leisure=park]({bbox});way[natural=wood]({bbox}););out body geom;'
        if not file.exists():
            if args.offline:raise FileNotFoundError(file)
            failures=[]
            for endpoint in ['https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter']:
                try:
                    req=Request(endpoint,data=urlencode({'data':query}).encode(),headers={'User-Agent':'SingaporeClimateExplorer/1.0 (offline educational asset build)'})
                    with urlopen(req,timeout=105) as r:body=r.read()
                    json.loads(body);file.write_bytes(body);break
                except Exception as exc:failures.append(str(exc));time.sleep(1)
            else:
                south,west,north,east=region['bbox'];endpoint=f'https://api.openstreetmap.org/api/0.6/map?bbox={west},{south},{east},{north}'
                with urlopen(Request(endpoint,headers={'User-Agent':'SingaporeClimateExplorer/1.0'}),timeout=90) as response:xml=response.read()
                (rawdir/f'{zone}.osm').write_bytes(xml);root=ET.fromstring(xml)
                nodes={n.attrib['id']:{'lon':float(n.attrib['lon']),'lat':float(n.attrib['lat'])} for n in root.findall('node')}
                ways={};elements=[]
                for way in root.findall('way'):
                    feature={'type':'way','id':int(way.attrib['id']),'tags':{t.attrib['k']:t.attrib['v'] for t in way.findall('tag')},'geometry':[nodes[n.attrib['ref']] for n in way.findall('nd') if n.attrib['ref'] in nodes]};ways[way.attrib['id']]=feature;elements.append(feature)
                for relation in root.findall('relation'):
                    elements.append({'type':'relation','id':int(relation.attrib['id']),'tags':{t.attrib['k']:t.attrib['v'] for t in relation.findall('tag')},'members':[{'role':m.attrib.get('role','outer'),'geometry':ways[m.attrib['ref']]['geometry']} for m in relation.findall('member') if m.attrib['type']=='way' and m.attrib['ref'] in ways]})
                body=json.dumps({'elements':elements,'sourceFormat':'OSM 0.6 XML fallback'}).encode();file.write_bytes(body)
            (rawdir/f'{zone}.overpassql').write_text(query)
            (rawdir/f'{zone}.request.json').write_text(json.dumps({'retrievedAt':datetime.now(timezone.utc).isoformat(),'endpoint':endpoint,'bbox':region['bbox'],'sha256':hashlib.sha256(body).hexdigest(),'attribution':'© OpenStreetMap contributors, ODbL 1.0','failures':failures},indent=2))
        data=process(json.loads(file.read_text()),region,region.get('epsg',cfg['epsg']));(out/f'{zone}.json').write_text(json.dumps(data,ensure_ascii=False,indent=2));print(zone,len(data['features']),flush=True)
if __name__=='__main__':main()
