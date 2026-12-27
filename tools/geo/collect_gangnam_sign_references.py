"""Collect source-linked, unmodified research images. Not game textures."""
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import urljoin
from html.parser import HTMLParser
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from PIL import Image
import json,hashlib
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/references/gangnam/signage-research-2026-09-16';OUT.mkdir(parents=True,exist_ok=True);entries=[]
def add(id,group,page,img,author,date,rights):entries.append(dict(id=id,group=group,sourcePage=page,imageUrl=urljoin(page,img['src']),author=author,published=date,captureHint=img.get('data-filename'),rights=rights,purpose='Local visual research only; not bundled or applied as a game texture'))
for n,inds,page,author,date,rights in [
 ('night-walk',[6,8,10,12,14,18,20,22],'https://cognos57.tistory.com/15978330','요한의 사진이야기','2025-08-08','Page displays CC BY-NC-ND; keep original and source. Not cleared for commercial texture use.'),
 ('glight',[6,7,8],'https://visitgangnam.net/en/places/gangnam-square','Visit Gangnam',None,'Public tourism reference; image reuse licence not established. Research only.'),
 ('copyright-street',[6],'https://gongu.copyright.or.kr/gongu/wrt/wrt/view.do?menuNo=200018&wrtSn=11071401','한국저작권위원회','2014-11-07','CC BY as stated by source; verify original attribution details before reuse.')]:
 imgs=json.loads((ROOT/f'output/gangnam/research/{n}-images.json').read_text())
 for j,i in enumerate(inds):add(f'{n}-{j+1:02}',n,page,imgs[i],author,date,rights)
imgs=json.loads((ROOT/'output/gangnam/research/seocho-alley-images.json').read_text())
for j,img in enumerate([m for m in imgs if any(f'_{n}.jpg' in m.get('src','') for n in [24,27])]):add(f'seocho-alley-{j+1:02}','seocho-alley','https://www.welfarehello.com/community/hometownNews/31bdffa9-af75-4895-acfd-4f81f8d96c09',img,'서초구 / Wello 재게시','2023-03','Reuse licence not established; research only.')
class P(HTMLParser):
 def __init__(self):super().__init__();self.img=[]
 def handle_starttag(self,t,a):
  if t=='img':self.img.append(dict(a))
page='https://imawesome.tistory.com/997'
try:
 body=urlopen(Request(page,headers={'User-Agent':'Mozilla/5.0'}),timeout=20).read().decode();p=P();p.feed(body)
 (ROOT/'output/gangnam/research/artmonster.html').write_text(body)
 candidates=[m for m in p.img if 'kakaocdn' in m.get('src','')]
 for j,img in enumerate(candidates[:3]):add(f'artmonster-{j+1:02}','artmonster',page,img,'Life/맛집 정보 게시자',None,'Reuse licence not established; research only. Art Monster is a themed venue, not a typical boulevard frontage.')
except Exception as e:print('artmonster-page',e)
def fetch(e):
 try:
  req=Request(e['imageUrl'],headers={'User-Agent':'Mozilla/5.0','Referer':e['sourcePage']});data=urlopen(req,timeout=25).read()
  temp=OUT/(e['id']+'.image');temp.write_bytes(data)
  with Image.open(temp)as im:e['width'],e['height']=im.size;ext=Image.registered_extensions();fmt=im.format.lower()
  target=OUT/(e['id']+('.jpg'if fmt=='jpeg'else'.'+fmt));temp.rename(target);e.update(path=str(target.relative_to(ROOT)),sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),status='downloaded')
 except Exception as er:e.update(status='failed',error=str(er))
 return e
with ThreadPoolExecutor(max_workers=4)as pool:entries=list(pool.map(fetch,entries))
old_path=ROOT/'data/sources/gangnam/signage-image-ledger.json'
if old_path.exists():
 old={e['id']:e for e in json.loads(old_path.read_text()).get('images',[])}
 for e in entries:
  prev=old.get(e['id'],{})
  if e.get('sha256') and e['sha256']==prev.get('sha256'):
   for key in ['title','observation','locationEvidence','visuallyReviewed','rights','author','captureDate','seasonTimeNote']:
    if key in prev:e[key]=prev[key]
ledger=dict(retrievedAt=datetime.now(timezone.utc).isoformat(),scope='Gangnam Station / Gangnam-daero frontage, exit 11 vicinity, Seocho alley and Art Monster reference',images=entries)
(ROOT/'data/sources/gangnam/signage-image-ledger.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2))
print(json.dumps([dict(id=e['id'],status=e['status'],size=[e.get('width'),e.get('height')],error=e.get('error'))for e in entries],ensure_ascii=False))
