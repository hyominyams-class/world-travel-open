#!/usr/bin/env python3
"""Download a small licensed Commons reference set for the Seoul journey zones."""
from __future__ import annotations
import hashlib, html, json, re, time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen

ROOT=Path(__file__).resolve().parents[2]; OUT=ROOT/'assets-src/references/seoul/photos'; LEDGER=ROOT/'data/sources/seoul-reference-ledger.json'
HEADERS={'User-Agent':'CodexSeoulReferenceResearch/1.0 (offline educational reference archive)'}
FILES={
 'cityhall-plaza': 'File:Seoul City Hall Building and City Hall Plaza.jpg',
 'myeongdong-street-01': 'File:Seoul-Myeongdong-01.jpg',
 'myeongdong-night-market': 'File:Myeongdong night market seoul 1.jpg',
 'namdaemun-ro-night': 'File:Namdaemun-ro and Aloft Seoul Myeongdong by night.jpg',
 'hoehyeon-intersection': 'File:Hoehyeon intersection.JPG',
 'sungnyemun-kocis': 'File:KOCIS Korea Seoul Sungnyemun(20130426) 06 (8683665430).jpg',
}
NOTES={
 'cityhall-plaza':('City Hall civic composition: historic stone facade and clock in front of the broad curved glass new hall; foreground crosswalk, buses and urban plaza edge.','A single street-facing view with temporary cones, traffic and dated signs; it is not a plan, elevation, or current-signage reference.'),
 'myeongdong-street-01':('Bronze, map-like Myeongdong wayfinding plaque embedded in dark block paving, with Korean, English, Chinese and Japanese directional labels.','It is a close-up pavement detail, not a street-scene reference; copy neither its wording nor its exact wayfinding information.'),
 'myeongdong-night-market':('Dense pedestrian retail lane at night: narrow paving, glass shopfronts, stacked vertical signs, bright storefront light and a temporary covered food stall.','The current brands, sign text, crowd density and stall arrangement are date-specific and must not be claimed or copied.'),
 'namdaemun-ro-night':('Wide night arterial context near Myeongdong/Hoehyeon: dense mid-rise frontage, buses/taxis, Korean road signs, street lights and a curved hotel mass.','Long-exposure/night presentation and dated brands/signage make this unsuitable as a current street inventory or daylight material reference.'),
 'hoehyeon-intersection':('Large Hoehyeon-area multi-lane intersection with bus movement, tall glazed office/hotel masses, street furniture and a distant Namsan slope.','Dated vehicles, billboards and skyline use; use only for broad urban scale and traffic-street composition.'),
 'sungnyemun-kocis':('Close interior construction/detail view of Sungnyemun: red timber members, green/blue dancheong-painted brackets and ceiling, timber floor boards.','It is an interior restoration/documentation view, not a nearby street-context image and not evidence for Namsan pavilion geometry.'),
}
def text(v): return re.sub(r'<[^>]+>','',html.unescape((v or {}).get('value',''))).strip()
def api(params):
    return json.load(urlopen(Request('https://commons.wikimedia.org/w/api.php?'+urlencode(params),headers=HEADERS),timeout=45))
def main():
    OUT.mkdir(parents=True,exist_ok=True); titles='|'.join(FILES.values())
    data=api({'action':'query','titles':titles,'prop':'imageinfo','iiprop':'url|size|extmetadata','iiurlwidth':1920,'format':'json','formatversion':2})
    assets=[]
    for key,title in FILES.items():
        page=next((x for x in data['query']['pages'] if x['title']==title),None)
        if not page or 'imageinfo' not in page: raise RuntimeError('missing Commons file '+title)
        info=page['imageinfo'][0]; meta=info.get('extmetadata',{}); licence=text(meta.get('LicenseShortName'))
        if not (licence.startswith('CC ') or 'Public domain' in licence or licence.startswith('CC0')): raise RuntimeError(f'non-reusable/unknown licence {title}: {licence}')
        source=info.get('thumburl') or info['url']; ext=Path(source.split('?')[0]).suffix or '.jpg'; target=OUT/f'{key}{ext.lower()}'
        body=urlopen(Request(source,headers=HEADERS),timeout=60).read(); target.write_bytes(body)
        features, limitations=NOTES[key]
        assets.append({'id':key,'localPath':str(target.relative_to(ROOT)),'visualFeatures':features,'limitations':limitations,'commonsTitle':title,'filePage':'https://commons.wikimedia.org/wiki/'+quote(title.replace(' ','_')),'downloadUrl':source,'storedVariant':'1920px thumbnail when supplied by Commons; original otherwise','sha256':hashlib.sha256(body).hexdigest(),'bytes':len(body),'author':text(meta.get('Artist')),'credit':text(meta.get('Credit')),'license':licence,'licenseUrl':text(meta.get('LicenseUrl')),'dateTimeOriginal':text(meta.get('DateTimeOriginal')) or None,'retrievedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z')})
        time.sleep(.5)
    LEDGER.write_text(json.dumps({'schemaVersion':1,'purpose':'Local reference-library display and production reference. Preserve each original unmodified and show the linked author, source page and licence. These photographs are dated views; do not claim present-day signage or streetscape from them.','provider':'Wikimedia Commons','retrievedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z'),'assets':assets},ensure_ascii=False,indent=2)+'\n')
    print('downloaded',len(assets),'licensed Commons references')
if __name__=='__main__':main()
