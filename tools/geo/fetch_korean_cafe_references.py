#!/usr/bin/env python3
"""Download small CC/public-domain Korean cafe and Seoul street reference images."""
from __future__ import annotations
import hashlib, html, json, re, time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen

ROOT=Path(__file__).resolve().parents[2]; OUT=ROOT/'assets-src/references/korean-cafe-v2'; LEDGER=ROOT/'data/processed/korean-cafe-reference-ledger.json'
HEADERS={'User-Agent':'CodexKoreanCafeResearch/1.0 (offline design reference archive)'}
FILES={
 'hollys-seoul-interior':'File:할리스커피 신논현점.jpg',
 'droptop-seoul-service':'File:Coffee and Tea at Droptop Cafe, Seoul.jpg',
 'coffee-prince-interior':'File:Coffee Prince interior.JPG',
 'korea-cafe-2020-1020':'File:2020-08-24 things places in south korea IMG 1020.jpg',
 'korea-cafe-2020-0682':'File:2020-08-17 things places in south korea IMG 0682.jpg',
 'myeongdong-night-market':'File:Myeongdong night market seoul 1.jpg',
 'namdaemun-ro-night':'File:Namdaemun-ro and Aloft Seoul Myeongdong by night.jpg',
 'namsan-trail-stairs':'File:Korea Namsan Trail Turtle WalkAThon 04 (14841740617).jpg'
}
NOTES={
 'hollys-seoul-interior':('우드 카운터와 유리 디저트 진열, 계산·제조대 뒤 메뉴판, 2인 원형 테이블·장테이블·부스의 서로 다른 머무름 좌석, 낮은 펜던트 조명.','2011년 체인 매장 콜라주다. 브랜드, 벽화, 정확한 가구를 복제하거나 현재 명동 매장이라고 주장하지 않는다.'),
 'droptop-seoul-service':('트레이 위에 함께 놓인 커피·차·작은 디저트와 냅킨, 2인이 나누어 앉는 목재 테이블 표면.','2014년 특정 체인 메뉴·컵·포장이다. 가상 카페의 메뉴나 상표로 쓰지 않는다.'),
 'coffee-prince-interior':('창가 장테이블, 서로 다른 의자, 노출 목재 천장, 벽면 메모와 소형 조명으로 만들어진 체류 공간.','드라마 관련 카페의 특정 장식과 낙서는 복제하지 않는다. 주문·픽업 흐름 자료로도 충분하지 않다.'),
 'korea-cafe-2020-1020':('넓은 트레이, 아이스 라테의 층, 개별 코스터, 도자기·식기 진열 선반, 목재 테이블과 부드러운 좌석.','서울/명동 위치나 특정 상점을 확인하지 못한 CC0 사진이다. 음료 제공 방식과 재질 대비만 참고한다.'),
 'korea-cafe-2020-0682':('큰 창 앞 바 좌석, 벽돌·목재·어두운 금속의 조합, 연속 펜던트와 매입 조명, 벤치·2인 테이블의 혼합.','서울/명동 위치나 현재 상점을 확인하지 못한 CC0 사진이다. 실제 간판·외부 광고는 사용하지 않는다.'),
 'myeongdong-night-market':('보행자 폭이 좁아지는 야간 상권, 유리 전면, 수직 표지의 리듬, 임시 포장마차 천막과 줄 서거나 걷는 사람들.','2024년의 특정 브랜드·간판·인파·노점 배치다. 가상 거리에는 직접 복사하지 않는다.'),
 'namdaemun-ro-night':('버스·택시가 섞인 넓은 도로, 밀도 높은 중층 전면, 가로등·도로 표지와 밤의 창 빛.','2019년 노출과 현재성이 다른 상업 표지다. 명동 카페의 외관·간판 도안으로 사용하지 않는다.'),
 'namsan-trail-stairs':('직사각 석재 계단, 이끼 낀 낮은 석축, 흙 가장자리와 수목 아래 보행 행동.','군중 행사 사진이며 완만한 카페 접근로나 빈 산책로의 증거가 아니다.')
}
OFFICIAL_ASSETS=[
 ('luft-myeongdong-official-01.jpg','https://www.luft.kr/web/img/sub/visit_01.jpg','에스프레소 머신·그라인더가 있는 길게 열린 제조대와 큰 식물 그래픽.','LUFT 공식 매장 사진; All rights reserved. 내부 분석·로컬 참고 라이브러리 전용, 웹 공개·런타임 텍스처·재배포 금지.'),
 ('luft-myeongdong-official-02.jpg','https://www.luft.kr/web/img/sub/visit_02.jpg','낮은 진열/픽업대, 작은 굿즈·포장물, 밝은 창가 좌석의 전후 공간 분리.','LUFT 공식 매장 사진; All rights reserved. 내부 분석·로컬 참고 라이브러리 전용, 웹 공개·런타임 텍스처·재배포 금지.'),
 ('luft-myeongdong-official-03.jpg','https://www.luft.kr/web/img/sub/visit_03.jpg','높은 창, 실내 식재 플랜터, 밝은 테라조/콘크리트 바닥과 가벼운 철제 의자의 오래 머무는 창가 좌석.','LUFT 공식 매장 사진; All rights reserved. 내부 분석·로컬 참고 라이브러리 전용, 웹 공개·런타임 텍스처·재배포 금지.')
]
def text(v):return re.sub(r'<[^>]+>','',html.unescape((v or {}).get('value',''))).strip()
def api(params):return json.load(urlopen(Request('https://commons.wikimedia.org/w/api.php?'+urlencode(params),headers=HEADERS),timeout=45))
def main():
 OUT.mkdir(parents=True,exist_ok=True); data=api({'action':'query','titles':'|'.join(FILES.values()),'prop':'imageinfo','iiprop':'url|size|extmetadata','iiurlwidth':1920,'format':'json','formatversion':2}); assets=[]
 for key,title in FILES.items():
  page=next((x for x in data['query']['pages'] if x['title']==title),None)
  if not page or 'imageinfo' not in page:raise RuntimeError('missing '+title)
  info=page['imageinfo'][0];meta=info.get('extmetadata',{});licence=text(meta.get('LicenseShortName'))
  if not(licence.startswith('CC ') or licence.startswith('CC0') or 'Public domain' in licence):raise RuntimeError(f'non-reusable {title}: {licence}')
  source=info.get('thumburl') or info['url'];ext=Path(source.split('?')[0]).suffix or '.jpg';target=OUT/f'{key}{ext.lower()}'
  body=urlopen(Request(source,headers=HEADERS),timeout=60).read();target.write_bytes(body)
  visual,limits=NOTES[key]
  assets.append({'id':key,'localPath':str(target.relative_to(ROOT)),'reuseClass':'cc-or-public-domain-reference','visualFeatures':visual,'limitations':limits,'commonsTitle':title,'filePage':'https://commons.wikimedia.org/wiki/'+quote(title.replace(' ','_')),'downloadUrl':source,'storedVariant':'1920px Commons thumbnail when supplied; original otherwise','sha256':hashlib.sha256(body).hexdigest(),'bytes':len(body),'author':text(meta.get('Artist')),'credit':text(meta.get('Credit')),'license':licence,'licenseUrl':text(meta.get('LicenseUrl')),'dateTimeOriginal':text(meta.get('DateTimeOriginal')) or None,'retrievedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z')});time.sleep(.4)
 for filename,url,visual,limits in OFFICIAL_ASSETS:
  target=OUT/filename;body=target.read_bytes()
  assets.append({'id':Path(filename).stem,'localPath':str(target.relative_to(ROOT)),'reuseClass':'official-copyrighted-private-study-only','visualFeatures':visual,'limitations':limits,'sourcePage':'https://www.luft.kr/store/visit.html','downloadUrl':url,'sha256':hashlib.sha256(body).hexdigest(),'bytes':len(body),'author':'LUFT (official store source; individual photographer not stated)','license':'All rights reserved','licenseUrl':None,'dateTimeOriginal':None,'retrievedAt':datetime.now(timezone.utc).isoformat().replace('+00:00','Z')})
 official=[
  {'id':'luft-myeongdong-visit','url':'https://www.luft.kr/store/visit.html','publisher':'LUFT','use':'Official Myeongdong interior viewing source; three locally stored images are private-study-only.'},
  {'id':'hoehyeon-stair-house','url':'https://www.limtaeheestudio.com/indexes/projects/hoehyeon-dong-stair-house','publisher':'Lim Tae Hee Studio','use':'Hoehyeon-dong Stair House, 2019, 66㎡, photographs credited to Choi Yong-jun; online viewing reference only.'},
  {'id':'the-spot-fabulous','url':'https://english.visitseoul.net/City-Hall-Area/The-Spot-Fabulous-/ENP039727','publisher':'Seoul Tourism Organization','use':'Official tourism description of a Myeongdong cafe with window seating and desserts; online reference only.'},
  {'id':'the-bus-stop','url':'https://english.visitkorea.or.kr/svc/whereToGo/locIntrdn/rgnContentsView.do?vcontsId=56996','publisher':'Korea Tourism Organization','use':'Official listing for a cafe between Myeongdong and Namsan; online reference only.'}
 ]
 LEDGER.write_text(json.dumps({'schemaVersion':1,'purpose':'Unmodified local design-reference display only. These are neither generated images nor game textures, and no actual cafe identity, tenant, current signage, menu, or layout is represented by the fictional 산책 카페.','assets':assets,'officialViewingSources':official},ensure_ascii=False,indent=2)+'\n');print('downloaded',len(assets))
if __name__=='__main__':main()
