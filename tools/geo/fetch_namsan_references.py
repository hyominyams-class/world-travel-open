#!/usr/bin/env python3
"""Download small, licensed Wikimedia Commons Namsan reference images with metadata."""
from __future__ import annotations
import hashlib, html, json, re, time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen

ROOT=Path(__file__).resolve().parents[2]; OUT=ROOT/'assets-src/references/namsan/photos'; LEDGER=ROOT/'data/sources/namsan-reference-ledger.json'
HEADERS={'User-Agent':'CodexSeoulReferenceResearch/1.0 (offline educational reference archive)'}
# Queries verified visually through the file pages after download. These are references, not game textures.
FILES={
 'tower-itaewon-pinhole':('File:N-Seoul tower from Itaewon bridge pinhole.jpg','Distant Namsan ridge and tower silhouette above a multi-lane city street.','Low-light pinhole treatment, blur and deep perspective make this unsuitable for architectural dimensions.'),
 'tower-day-flickr':('File:N Seoul Tower (13952097192).jpg','Blue-hour tower-and-Namsan Palgakjeong composition: octagonal pavilion, red columns, green dancheong, dark grey tiled deep eaves, plaza steps, and tower lower/upper silhouette.','Extreme wide-angle low view and coloured illumination distort apparent proportions and colours; use for component language, not measurements.'),
 'tower-sunset':('File:Namsan Tower sunset, Seoul.jpg','Backlit full tower silhouette, mast segmentation, Namsan ridge line, and a small pavilion silhouette.','Strong backlight hides materials, openings, colour and lower-site details.'),
 'tower-park':('File:N-Seoul-Tower and Namsan Park (26876783888).jpg','Late-November park setting: leafless deciduous canopy, evergreen pines, dry grass, paved branching paths, rocks, and tower ridge context.','No snow is visible; this is late-autumn/leaf-off context, not a verified winter snow reference. Foreground buildings are outside the target scene.'),
 'tower-park-view':('File:Seoul Tower from Namsan Park (9595146693).jpg','Night tower lighting, sloped foreground park, repeated path lamps, and a stepped stone-wall/fortification edge.','Long-exposure lighting and dark shadows conceal surface colour and exact path geometry.'),
 'autumn-park':('File:Namsan Park Orange Leaves, Seoul.jpg','Dense broadleaf understory and autumn canopy in mixed green, yellow, orange and red foliage.','No tower, pavilion, paving or clear walking route is visible; use only for vegetation layering and autumn colour range.'),
 'trail-event':('File:Korea Namsan Trail Turtle WalkAThon 04 (14841740617).jpg','Granite stair flight and broad rectangular stone paving beside a mossy stone wall, soil shoulder, dense summer vegetation and mature trees.','A crowded event image on stairs; it is not evidence for a gentle or empty walking path, and does not establish a universal route width.'),
 'plaza-locks':('File:Locks atop Namsan - Seoul, Korea.jpg','Timber deck boards, low timber-clad parapet, metal posts, horizontal rail, chain-link infill and dense love-lock display.','A dated, visitor-specific viewing-deck detail; do not infer all plaza paving, railings or current lock density from it.'),
}
def text(v): return re.sub(r'<[^>]+>','',html.unescape((v or {}).get('value',''))).strip()
def api(params):
    url='https://commons.wikimedia.org/w/api.php?'+urlencode(params)
    return json.load(urlopen(Request(url,headers=HEADERS),timeout=45))
def main():
    OUT.mkdir(parents=True,exist_ok=True); titles='|'.join(v[0] for v in FILES.values())
    data=api({'action':'query','titles':titles,'prop':'imageinfo','iiprop':'url|size|extmetadata','iiurlwidth':1920,'format':'json','formatversion':2})
    entries=[]
    for key,(title,purpose,limitations) in FILES.items():
        page=next((x for x in data['query']['pages'] if x['title']==title),None)
        if not page or 'imageinfo' not in page: raise RuntimeError('missing Commons file '+title)
        info=page['imageinfo'][0]; meta=info.get('extmetadata',{}); licence=text(meta.get('LicenseShortName'))
        # Only store images whose Commons metadata explicitly identifies an open CC or public-domain licence.
        if not (licence.startswith('CC ') or 'Public domain' in licence or licence.startswith('CC0')): raise RuntimeError(f'non-reusable/unknown licence {title}: {licence}')
        source=info.get('thumburl') or info['url']; ext=Path((info.get('thumburl') or info['url']).split('?')[0]).suffix or '.jpg'; target=OUT/f'{key}{ext.lower()}'
        body=urlopen(Request(source,headers=HEADERS),timeout=60).read(); target.write_bytes(body)
        entries.append({'id':key,'localPath':str(target.relative_to(ROOT)),'visualFeatures':purpose,'limitations':limitations,'commonsTitle':title,'filePage':'https://commons.wikimedia.org/wiki/'+quote(title.replace(' ','_')),'downloadUrl':source,'storedVariant':'1920px thumbnail when supplied by Commons; original otherwise','sha256':hashlib.sha256(body).hexdigest(),'bytes':len(body),'author':text(meta.get('Artist')),'credit':text(meta.get('Credit')),'license':licence,'licenseUrl':text(meta.get('LicenseUrl')),'dateTimeOriginal':text(meta.get('DateTimeOriginal')) or None,'retrievedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z')})
        time.sleep(.5)
    LEDGER.write_text(json.dumps({'schemaVersion':1,'purpose':'Local reference-library display and production reference. Preserve each original unmodified and show the linked author, source page and licence. Any separate asset reuse or redistribution must follow that asset\'s stated licence.','provider':'Wikimedia Commons','retrievedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z'),'assets':entries,'researchSources':[{'id':'ytn-seoul-tower-brand','url':'https://www.seoultower.co.kr/en/intro/brand','publisher':'YTNSeoulTower','use':'Verified tower/summit height statement and address.','rights':'Viewing reference only; site states its contents are copyrighted. No site images downloaded.'},{'id':'seoul-metropolitan-government-namsan-park','url':'https://english.seoul.go.kr/%EA%B3%B5%EC%9B%90/?pidx=26&sub=2','publisher':'Seoul Metropolitan Government','use':'Verified Namsan Palgakjeong location/history and listed tower dimensions.','rights':'Viewing reference only; no site images downloaded.'},{'id':'seoul-parks-namsan-map','url':'https://parks.seoul.go.kr/maps/namsan_map_KR%26EN.pdf','publisher':'Seoul Parks','use':'Official map reference URL from project research.','status':'404 at retrieval on 2026-09-09; no local copy stored.'},{'id':'seoul-parks-namsan-dulle-gil-map','url':'https://parks.seoul.go.kr/maps/namsan/namsandulegil_map_KR%26EN.pdf','publisher':'Seoul Parks','use':'Official trail-map reference URL from project research.','status':'404 at retrieval on 2026-09-09; no local copy stored.'}]},ensure_ascii=False,indent=2)+'\n')
    print('downloaded',len(entries),'licensed Commons references')
if __name__=='__main__':main()
