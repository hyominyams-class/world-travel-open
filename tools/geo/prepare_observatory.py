"""Freeze source data for the north-facing observatory. Photos are reference-only."""
import concurrent.futures, hashlib, json, math, re, urllib.request, urllib.parse
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT/'data/raw/geo/observatory'
REF = ROOT/'assets-src/preproduction/references/observatory'
RAW.mkdir(parents=True, exist_ok=True); REF.mkdir(parents=True, exist_ok=True)
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent':'SeoulFieldStudio/0.1 (local educational scene research)'}), timeout=160).read()
def reference(title):
    page='https://commons.wikimedia.org/wiki/File:'+urllib.parse.quote(title)
    html=get(page).decode('utf-8')
    (REF/(title+'.html')).write_text(html)
    url=re.search(r'class="fullImageLink"[^>]*>\s*<a href="([^"]+)"',html).group(1).replace('&amp;','&')
    dest=REF/title; dest.write_bytes(get(url))
    return {'file':str(dest.relative_to(ROOT)),'sourcePage':page,'originalUrl':url,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'use':'reference-only; never shipped in runtime'}
def tiles():
    # z12 at Seoul is approximately 30m per pixel; never described as surveyed ground.
    n=4096
    def tile(lon,lat):return ((lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
    a=tile(126.89,37.70);b=tile(127.09,37.53)
    jobs=[(x,y) for x in range(int(a[0]),int(b[0])+1) for y in range(int(a[1]),int(b[1])+1)]
    def download(p):
        x,y=p; dest=RAW/f'12-{x}-{y}.png'
        if not dest.exists():dest.write_bytes(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{x}/{y}.png'))
        return p,Image.open(dest).convert('RGB')
    ims=dict(concurrent.futures.ThreadPoolExecutor(6).map(download,jobs))
    def sample(x,z):
        lon=126.98822+x/(111320*math.cos(math.radians(37.5512)));lat=37.5512-z/111320
        tx,ty=tile(lon,lat); im=ims.get((int(tx),int(ty)))
        if not im:return 0
        r,g,b=im.getpixel((min(255,int((tx%1)*256)),min(255,int((ty%1)*256))))
        return round(r*256+g+b/256-32768,2)
    grid={'originWgs84':[126.98822,37.5512],'minX':-8000,'minZ':-15000,'step':80,'columns':201,'rows':216}
    grid['heights']=[sample(grid['minX']+x*80,grid['minZ']+z*80) for z in range(grid['rows']) for x in range(grid['columns'])]
    (RAW/'terrain.json').write_text(json.dumps(grid,separators=(',',':')))
    return {'source':'https://registry.opendata.aws/terrain-tiles/','tiles':[f'12/{x}/{y}' for x,y in jobs],'encoding':'Terrarium R*256+G+B/256-32768','gridMetres':80,'limitations':'DEM samples, not survey; interior floor is authored at official approximate 400m ASL'}
def osm():
    dest=RAW/'north-seoul.overpass.json'
    query='[out:json][timeout:120];(way[building](37.553,126.960,37.590,127.011);way[highway~"primary|secondary|tertiary|trunk"](37.549,126.960,37.590,127.011););out tags geom;'
    (RAW/'north-seoul.overpassql').write_text(query)
    if not dest.exists():
        for endpoint in ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']:
            try:
                payload=get(endpoint+'?data='+urllib.parse.quote(query)); data=json.loads(payload)
                if 'elements' not in data:raise ValueError('Missing OSM elements')
                dest.write_bytes(payload);break
            except Exception as e:print(endpoint,str(e),flush=True)
    data=json.loads(dest.read_text());return {'source':'OpenStreetMap contributors','licence':'ODbL 1.0','query':str((RAW/'north-seoul.overpassql').relative_to(ROOT)),'elements':len(data['elements']),'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()}
if __name__=='__main__':
    tasks={'terrain':tiles,'osm':osm,'northPhoto':lambda:reference('N Seoul Tower view north.jpg'),'interiorPhoto':lambda:reference('N Seoul Tower (6).jpg'),'interiorPhoto2':lambda:reference('Seoul tower - panoramio.jpg')}
    out={'retrievedAt':'2026-09-10','official':['https://www.nseoultower.co.kr/eng/visit/observatory.asp','https://www.nseoultower.co.kr/eng/visit/floor.asp','https://www.nseoultower.co.kr/eng/global/intro2.asp']}
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        fs={pool.submit(fn):k for k,fn in tasks.items()}
        for f in concurrent.futures.as_completed(fs):
            k=fs[f]
            try:out[k]=f.result();print(k,'ready',flush=True)
            except Exception as e:out[k]={'error':str(e)};print(k,e,flush=True)
    (ROOT/'data/sources/observatory-reference-ledger.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
