"""Cache individually attributed reference photos; categories are not location proof."""
from urllib.request import Request,urlopen
from urllib.parse import urlencode,quote
from pathlib import Path
import json,re,hashlib,time
from urllib.error import HTTPError
ROOT=Path(__file__).resolve().parents[2]
SOURCES=[
 ('rw-kigali-skyline','rwanda','Kigali skyline.jpg','Kigali seen from Kimihurura; viewpoint differs from the authored walking area.'),
 ('rw-musanze-street','rwanda','Musanze (Ruhengeri), 2018.jpg','Musanze; file geotag near the selected town AOI. Dated 2018, not current signage evidence.'),
 ('rw-kinigi-sabyinyo','rwanda','Sabyinyo volcanoe view from Kinigi sector, Musanze district, Rwanda.jpg','Kinigi sector view of Sabyinyo. Exact camera coordinate unknown; seasonal weather differs.'),
 ('ru-tiksi-town-panorama','russia','Tiksi.jpg','Historical town panorama, summer/fall 2007. Not winter conditions or a precise current facade survey.'),
 ('ru-tiksi-town-noaa','russia','NOAA - Tiksi, Siberia.jpg','NOAA historical Tiksi town view; exact camera and date unavailable.'),
 ('ru-tiksi-station','russia','Tiksi Russia Weather Station.jpg','Historical weather station near Tiksi. Summary 2007 conflicts with EXIF 2006; no claim of current public access.'),
 ('ru-tiksi-tundra','russia','Ландшафт тундры. Тикси, август 2011 год..jpg','Tiksi tundra, August 2011. Exact camera unknown; not a surveyed tourist trail.'),
 ('ru-tiksi-caf','russia','Международная обсерватория климатического мониторинга.jpg','Clean Air Facility, Tiksi, August 2011; separate facility from the weather station.'),
]
HEAD={'User-Agent':'WorldTravelClimateExplorer/1.0 educational attribution archive'}
def get(url):
 for attempt in range(3):
  try:
   with urlopen(Request(url,headers=HEAD),timeout=40) as response:return response.read()
  except HTTPError as error:
   if error.code!=429 or attempt==2:raise
   delay=int(error.headers.get('Retry-After','60'))
   if delay>60:raise
   print('Rate limit; waiting',delay,'seconds',flush=True);time.sleep(max(1,delay))
def main():
 raw=ROOT/'data/raw/references/new-maps';raw.mkdir(parents=True,exist_ok=True);rows=[]
 for id,country,title,context in SOURCES:
  time.sleep(2)
  metadata=raw/(id+'.json')
  if not metadata.exists():metadata.write_bytes(get('https://commons.wikimedia.org/w/api.php?'+urlencode({'action':'query','format':'json','titles':'File:'+title,'prop':'imageinfo','iiprop':'url|extmetadata|size'})))
  page=next(iter(json.loads(metadata.read_text())['query']['pages'].values()));info=page['imageinfo'][0];ext=info['extmetadata']
  value=lambda key:re.sub('<[^>]+>','',ext.get(key,{}).get('value','')).strip()
  license=value('LicenseShortName')
  if license not in ['Public domain','CC BY-SA 4.0','CC BY-SA 3.0','CC BY-SA 2.0']:raise ValueError(f'Unreviewed license {license}')
  source=ROOT/'assets-src/references'/country/(id+'.jpg');source.parent.mkdir(parents=True,exist_ok=True)
  if not source.exists():source.write_bytes(get(info['url']))
  rows.append({'id':id,'country':country,'sourcePage':'https://commons.wikimedia.org/wiki/File:'+quote(title.replace(' ','_')),'originalUrl':info['url'],'creator':value('Artist'),'license':license,'licenseUrl':value('LicenseUrl') or 'https://commons.wikimedia.org/wiki/Template:PD-USGov-NOAA','date':value('DateTimeOriginal'),'locationContext':context,'gps':{'latitude':value('GPSLatitude') or None,'longitude':value('GPSLongitude') or None},'original':str(source.relative_to(ROOT)),'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'dimensions':[info['width'],info['height']],'status':'reference acquired; visual review required before in-game use'})
  print(id,source.stat().st_size,license,flush=True)
  (ROOT/'data/sources/new-map-reference-photos-v1.json').write_text(json.dumps({'retrievedDate':'2026-10-25','photos':rows},ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
