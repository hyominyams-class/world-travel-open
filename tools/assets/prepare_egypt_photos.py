"""Collect verified, licensed place photographs; preserve full source originals."""
import urllib.request,urllib.parse,json,re,html,hashlib
from pathlib import Path
from PIL import Image,ImageOps
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/references/egypt/places';OUT=ROOT/'public/assets/travel/field-guide/places';SRC.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
class Response:
 def __init__(self,url):
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'ClimateTravel/1.0 educational reference collection'}),timeout=90)as r:self.content=r.read()
 def raise_for_status(self):pass
 def json(self):return json.loads(self.content)
class Session:
 def get(self,url,params=None,timeout=90):return Response(url+('?' + urllib.parse.urlencode(params)if params else ''))
session=Session()
entries=[('egypt-giza-pyramids','File:All Gizah Pyramids.jpg','Giza pyramid complex'),('egypt-siwa-palms','File:SIWA PALMS.jpg','Siwa oasis date-palm plantations'),('egypt-cairo-street','File:Muizz Street Cairo (1).jpg','Al-Muizz Street, Cairo')]
clean=lambda s:html.unescape(re.sub('<[^>]*>','',s)).strip()
rows=[]
for ident,title,location in entries:
 response=session.get('https://commons.wikimedia.org/w/api.php',params={'action':'query','format':'json','titles':title,'prop':'imageinfo','iiprop':'url|extmetadata','iiurlwidth':1280},timeout=60);response.raise_for_status();raw=response.json();(SRC/(ident+'-metadata.json')).write_text(json.dumps(raw,ensure_ascii=False,indent=2))
 info=next(iter(raw['query']['pages'].values()))['imageinfo'][0];ext=info['extmetadata'];license=clean(ext['LicenseShortName']['value']);license_url=ext['LicenseUrl']['value'];author=clean(ext['Artist']['value']);date=clean(ext.get('DateTimeOriginal',ext.get('DateTime',{})).get('value',''))
 if not license.startswith(('CC BY','Public domain')):raise RuntimeError('Unapproved image licence '+license)
 source=SRC/(ident+'.jpg')
 if not source.exists():download=session.get(info.get('thumburl',info['url']),timeout=90);download.raise_for_status();source.write_bytes(download.content)
 im=ImageOps.exif_transpose(Image.open(source)).convert('RGB');im.thumbnail((1280,960));path=OUT/(ident+'.webp');im.save(path,'WEBP',quality=87,method=6)
 rows.append({'id':ident,'sourcePath':str(source.relative_to(ROOT)),'sourcePage':info['descriptionurl'],'creator':author,'license':license,'licenseUrl':license_url,'date':date,'location':location,'url':'/assets/travel/field-guide/places/'+path.name,'runtimePath':str(path.relative_to(ROOT)),'change':'Resized and converted to WebP; full composition preserved.','sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'retrievedAt':'2026-10-01','aiGenerated':False})
ledger=ROOT/'data/sources/field-guide-photos.json';data=json.loads(ledger.read_text());data['photos']=[p for p in data['photos']if not p['id'].startswith('egypt-')]+rows;ledger.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
(ROOT/'data/sources/egypt-photo-ledger.json').write_text(json.dumps({'schemaVersion':1,'photos':rows},ensure_ascii=False,indent=2)+'\n')
(OUT/'ATTRIBUTION.md').write_text('# Place photographs\n\n'+'\n\n'.join(f"- **{p['id']}** — {p['creator']}; [{p['license']}]({p['licenseUrl']}); [source]({p['sourcePage']}). {p['date']}. {p['change']}"for p in data['photos'])+'\n');print([(p['id'],p['creator'],p['license'])for p in rows])
