"""Licensed scenery research, separate from the existing runtime photo ledger.
Photos are references, not textures. Uncertain headings remain explicitly unknown.
"""
import hashlib, html, json, re, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets-src/references/egypt/scenery-v3/photos';OUT.mkdir(parents=True,exist_ok=True)
LEDGER=ROOT/'data/sources/egypt-scenery-photos-v3.json'
clean=lambda s:html.unescape(re.sub('<[^>]*>','',s)).strip()
chosen={
 'giza':['All Gizah Pyramids.jpg','Giza Plateau - Great Sphinx - vender selling to tourists.JPG','Guiza, varios 1999 02.jpg','Shooting Pyramids (47579515632).jpg','Tourist at Sphinx, Giza plateau.jpg','Western Giza Plateau (30129075407).jpg'],
 'siwa':['SIWA PALMS.jpg',"Siwa Oasis, Cleopatra's Bath, Egypt.jpg",'Siwa Oasis, Houses in the desert, Egypt.jpg','Siwa Oasis, Village houses, Sahara Desert, Egypt.jpg','Siwa Streets (4).jpg','Siwa Oasis homes (May 2007).jpg'],
 'cairo':['Muizz Street Cairo (1).jpg','Muizz Street Cairo (2).jpg','An alley in Muizz street..JPG','Egypt, Cairo, Muizz Market Street, Islamic Cairo.jpg','Islamic-cairo-street.jpg','Madrasa of al-Nasir Muhammad - Muizz Street Cairo (1).jpg'],
}
def get(url,timeout=90,limit=-1):
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'ClimateTravel/1.0 educational photo research'}),timeout=timeout)as r:return r.read(limit)

def restore_verified():
 ledger=json.loads(LEDGER.read_text())
 def restore(photo):
  path=(ROOT/photo['sourcePath']).resolve()
  if path.parent!=OUT.resolve() or not re.fullmatch(r'[a-f0-9]{64}',photo['sha256']):
   raise ValueError(f'Unexpected source record: {photo["id"]}')
  try:
   if path.exists():
    status='present' if hashlib.sha256(path.read_bytes()).hexdigest()==photo['sha256'] else 'existing-hash-mismatch'
   else:
    url=urllib.parse.urlparse(photo['downloadUrl'])
    if url.scheme!='https' or url.hostname not in ('thumb.wikimedia.org','upload.wikimedia.org'):
     raise ValueError('Reference URL is outside Wikimedia')
    data=get(photo['downloadUrl'],timeout=20,limit=16*1024*1024+1)
    if hashlib.sha256(data).hexdigest()!=photo['sha256']:
     status='download-hash-mismatch'
    else:
     with path.open('xb') as target:target.write(data)
     status='restored'
  except OSError as error:
   return {'id':photo['id'],'sourcePath':photo['sourcePath'],'status':'failed','error':str(error)}
  return {'id':photo['id'],'sourcePath':photo['sourcePath'],'status':status,'sha256':photo['sha256']}
 with ThreadPoolExecutor(max_workers=2) as pool:
  results=list(pool.map(restore,ledger['photos']))
 report={'scope':'Verified restoration from the existing Wikimedia source ledger. The ledger and runtime assets were not rewritten.',
  'ledger':str(LEDGER.relative_to(ROOT)),'photos':results}
 (ROOT/'reports/EGYPT_SCENERY_V3_REFERENCE_RESTORE_2026_12_04.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 for row in results:print(row['id'],row['status'],flush=True)
 return all(row['status'] in ('restored','present') for row in results)

if '--restore-verified' in sys.argv:
 raise SystemExit(0 if restore_verified() else 1)

rows=[]
for zone,titles in chosen.items():
 query=urllib.parse.urlencode({'action':'query','format':'json','titles':'|'.join('File:'+v for v in titles),'prop':'imageinfo','iiprop':'url|extmetadata','iiurlwidth':1280})
 raw=json.loads(get('https://commons.wikimedia.org/w/api.php?'+query))
 (OUT/(zone+'-metadata.json')).write_text(json.dumps(raw,ensure_ascii=False,indent=2)+'\n')
 pages={p['title']:p for p in raw['query']['pages'].values()}
 for i,title in enumerate(titles):
  page=pages['File:'+title];info=page['imageinfo'][0];ext=info['extmetadata']
  license=clean(ext['LicenseShortName']['value'])
  if not license.startswith(('CC BY','Public domain','CC0')):raise ValueError(license)
  path=OUT/f'{zone}-{i+1:02}.jpg'
  if not path.exists():path.write_bytes(get(info.get('thumburl',info['url'])))
  date=clean(ext.get('DateTimeOriginal',ext.get('DateTime',{})).get('value',''))
  rows.append({'id':f'{zone}-{i+1:02}','zone':zone,'title':title,'sourcePage':info['descriptionurl'],'downloadUrl':info.get('thumburl',info['url']),'originalUrl':info['url'],'creator':clean(ext['Artist']['value']),'license':license,'licenseUrl':ext['LicenseUrl']['value'],'date':date,'locationDescription':clean(ext.get('ImageDescription',{}).get('value','')),'cameraCoordinates':clean(ext.get('GPSLatitude',{}).get('value',''))+','+clean(ext.get('GPSLongitude',{}).get('value','')),'heading':'Unknown unless stated in source metadata; not inferred as surveyed truth','sourcePath':str(path.relative_to(ROOT)),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'retrievedAt':'2026-10-01','aiGenerated':False,'use':'Reference only; do not reproduce identifying faces in game NPCs','eraPolicy':'Predates 2023 unless source date states otherwise. Present-day services are not inferred from old photos.'})
  print(zone,i+1,title,flush=True)
LEDGER.write_text(json.dumps({'version':3,'photos':rows},ensure_ascii=False,indent=2)+'\n')
print('REFERENCES_COMPLETE',len(rows),flush=True)
