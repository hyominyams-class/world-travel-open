"""Original masonry atlases for distant pyramids; palette informed by source photos.
No photographic pixels or sunlight are baked into these materials.
"""
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
import json,hashlib
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/textures/egypt-v4';OUT.mkdir(parents=True,exist_ok=True)
N=2048
for slug,width,height in [('khufu',228,138.8),('khafre',212,136),('menkaure',105,66),('queen',47,29)]:
 rng=np.random.default_rng(2601004+len(slug));relief=Image.new('L',(N,N),128);color=Image.new('RGB',(N,N),(188,169,136));d=ImageDraw.Draw(color);h=ImageDraw.Draw(relief);y=0
 while y<N:
  course=max(3,round(rng.uniform(.7,1.0)*N/height));x=-int(rng.uniform(0,3)*N/width)
  while x<N:
   stone=max(6,round(rng.uniform(1.7,3.3)*N/width));tone=float(rng.normal(0,3.4))
   d.rectangle((x,y,x+stone,y+course),fill=tuple(int(np.clip(v+tone,0,255))for v in (188,169,136)))
   h.rectangle((x+1,y+1,x+stone-1,y+course-1),fill=int(rng.integers(134,150)))
   d.line((x,y,x+stone,y),fill=(177,159,128),width=1);h.line((x,y,x+stone,y),fill=112,width=1)
   d.line((x,y,x,y+course),fill=(180,162,131),width=1);h.line((x,y,x,y+course),fill=120,width=1);x+=stone
  y+=course
 def noise(size):return np.asarray(Image.fromarray((rng.random((size,size))*255).astype('uint8')).resize((N,N),Image.Resampling.BICUBIC)).astype('float32')/255-.5
 a=np.asarray(color).astype('float32');macro=noise(14)*34+noise(56)*12;grain=rng.normal(0,1.5,(N,N)).astype('float32')
 # Broad weathering survives minification without high-contrast repeated bricks.
 a+=macro[:,:,None]+grain[:,:,None];a*=np.linspace(.98,1.02,N,dtype='float32')[:,None,None]
 Image.fromarray(np.clip(a,0,255).astype('uint8')).save(OUT/(slug+'-base.png'))
 r=np.asarray(relief.filter(ImageFilter.GaussianBlur(.8))).astype('float32')/255
 dy,dx=np.gradient(r);normal=np.stack((-dx*1.9,dy*1.9,np.ones_like(dx)),axis=-1);normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
 Image.fromarray(np.clip((normal*.5+.5)*255,0,255).astype('uint8')).save(OUT/(slug+'-normal.png'))
report={'version':4,'source':'Authored masonry/color/normal atlas; existing licensed Giza photos informed palette; no photographic pixel reuse','noBakedSunlight':True,'files':[{'path':str(p.relative_to(ROOT)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for p in sorted(OUT.glob('*.png'))]}
(ROOT/'reports/GIZA_MASONRY_V4.json').write_text(json.dumps(report,indent=2)+'\n')
