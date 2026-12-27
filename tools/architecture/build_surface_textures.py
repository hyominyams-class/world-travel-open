"""Deterministic authored PBR maps; dimensions in metres, no photographed/baked light."""
from pathlib import Path
from PIL import Image
import math,random,json
OUT=Path('assets-src/textures/architecture-surfaces');OUT.mkdir(parents=True,exist_ok=True)
N=512
for kind,period in [('porcelain',1.2),('limestone',1.25),('cement',1.3),('terrazzo',.4),('glaze',.25)]:
 rng=random.Random(90213); height=[]; colors=[]; rough=[]
 chips=[(rng.random()*N,rng.random()*N,rng.uniform(1.4,5),rng.choice([(148,144,132),(202,198,185),(114,126,120),(228,224,210)])) for _ in range(700)] if kind=='terrazzo' else []
 for y in range(N):
  for x in range(N):
   grain=rng.uniform(-1,1);cloud=math.sin(x/N*math.tau*3+math.sin(y/N*math.tau*2))*math.cos(y/N*math.tau*4)
   seam=False;h=.000012*cloud+.000002*grain
   base={'porcelain':(197,195,186),'limestone':(199,195,182),'cement':(192,191,184),'terrazzo':(208,204,190),'glaze':(255,255,255)}[kind]
   if kind in ('limestone','cement'):
    py=1 if kind=='limestone' else 1.25
    d=min(min(x,N-x)*period/N,min(y,N-y)*py/N)
    seam=d<.0025;h-=.0005*max(0,1-d/.0035)
    if seam:base=(163,161,151) if kind=='limestone' else (165,165,159)
   if kind=='porcelain':
    d=min(x%(N/2),N/2-x%(N/2),y%(N/2),N/2-y%(N/2))*period/N
    seam=d<.0015;h-=.0006*max(0,1-d/.0025)
    if seam:base=(151,149,141)
   col=tuple(round(v+cloud*1.5+grain*1.3) for v in base)
   colors.append(tuple(max(0,min(255,v)) for v in col));height.append(h)
   rough.append(round(255*({'porcelain':.54 if not seam else .88,'limestone':.69,'cement':.82,'terrazzo':.42,'glaze':.3}[kind]+grain*.012)))
 if chips:
  # Wrap every chip at texture boundaries to keep the surface repeatable.
  for cx,cy,r,col in chips:
   for yy in range(math.floor(cy-r),math.ceil(cy+r)+1):
    for xx in range(math.floor(cx-r),math.ceil(cx+r)+1):
     if ((xx-cx)/r)**2+((yy-cy)/(r*.67))**2<1:colors[(yy%N)*N+xx%N]=col
 normal=[]
 for y in range(N):
  for x in range(N):
   dx=(height[y*N+(x+1)%N]-height[y*N+(x-1)%N])/(2*period/N)
   dy=(height[((y+1)%N)*N+x]-height[((y-1)%N)*N+x])/(2*period/N)
   length=math.sqrt(dx*dx+dy*dy+1);normal.append(tuple(round(127.5*(v/length+1)) for v in (-dx,-dy,1)))
 for suffix,data in [('color',colors),('normal',normal),('orm',[(255,r,0) for r in rough])]:
  im=Image.new('RGB',(N,N));im.putdata(data);im.save(OUT/f'{kind}-{suffix}.png')
(OUT/'manifest.json').write_text(json.dumps({'author':'Project procedural material authoring','size':N,'units':'metres','porcelain':{'tile':.6,'joint':.003,'recess':.0006},'texturePeriods':{'porcelain':1.2,'limestone':[1.25,1],'cement':[1.3,1.25],'terrazzo':.4,'glaze':.25},'seed':90213},indent=2)+'\n')
