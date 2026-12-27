"""Deterministic authored PBR tiles. No photographic texture redistribution.
All source PNGs retained; textures have no baked sunlight or UI text.
"""
from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image,ImageFilter
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/textures/egypt-v1';OUT.mkdir(parents=True,exist_ok=True)
N=1024;rng=np.random.default_rng(2601001);yy,xx=np.mgrid[:N,:N]
def noise(scale):
 a=rng.random((scale,scale))*255
 return np.asarray(Image.fromarray(a.astype('uint8')).resize((N,N),Image.Resampling.BICUBIC)).astype(float)/255-.5
def store(name,color,height):
 color=np.clip(color,0,255).astype('uint8');Image.fromarray(color).save(OUT/f'{name}-base.png')
 # Periodic centred differences avoid discontinuous tile edges.
 dx=(np.roll(height,-1,1)-np.roll(height,1,1))*2;dy=(np.roll(height,-1,0)-np.roll(height,1,0))*2
 norm=np.stack([-dx,-dy,np.ones_like(dx)],-1);norm/=np.linalg.norm(norm,axis=-1,keepdims=True);Image.fromarray(np.clip((norm*.5+.5)*255,0,255).astype('uint8')).save(OUT/f'{name}-normal.png')
coarse=noise(16);fine=noise(160);grain=rng.normal(0,1,(N,N));variation=coarse*22+fine*9+grain*2
for name,rows,cols,tone in [('limestone',4,3,[196,172,126]),('pavement',8,5,[178,163,129])]:
 height=np.zeros((N,N));colors=np.zeros((N,N,3));rh=N/rows;cw=N/cols
 for row in range(rows):
  v=yy>=row*rh;v&=yy<(row+1)*rh
  offset=(row%2)*cw*.5
  for col in range(-1,cols+1):
   mask=v&(xx>=col*cw+offset)&(xx<(col+1)*cw+offset)
   rnd=rng.uniform(-14,14);colors[mask]=np.array(tone)+rnd;height[mask]=rng.uniform(.5,.9)
 joints=(np.minimum(yy%rh,rh-yy%rh)<2.5)|(np.where((yy//rh)%2==0,np.minimum(xx%cw,cw-xx%cw),np.minimum((xx-cw*.5)%cw,cw-(xx-cw*.5)%cw))<2.5)
 colors+=variation[:,:,None];colors[joints]*=.66;height+=coarse*.04+fine*.10;height[joints]=-.15
 store(name,colors,height)
store('plaster',np.array([197,169,121])+ (coarse*21+fine*9+grain*2)[:,:,None],coarse*.14+fine*.2)
ripples=np.sin(xx*.06+np.sin(yy*.012)*2)*1.4
store('sand',np.array([211,179,128])+(coarse*10+fine*7+grain*2+ripples)[:,:,None],fine*.04+np.sin(xx*.06+np.sin(yy*.012)*2)*.08)
store('soil',np.array([108,90,54])+(coarse*17+fine*12+grain*3)[:,:,None],coarse*.1+fine*.3)
grain_wood=np.sin(xx*.35+np.sin(yy*.008)*1.5)*5+np.sin(xx*.93+np.sin(yy*.02)*2)*2
store('wood',np.array([142,102,57])+(coarse*17+grain_wood+fine*5)[:,:,None],grain_wood*.016+fine*.04)
stripes=((xx//128)%2==0);cloth=np.where(stripes[:,:,None],np.array([219,201,168]),np.array([139,73,50])).astype(float)+(fine*5+grain*1.5)[:,:,None]
weave=(np.sin(xx*np.pi/2)+np.sin(yy*np.pi/2))*.022;store('canvas',cloth,weave)
y,x=np.mgrid[:256,:256];height=.11*np.sin(y*.09+np.sin(x*.036)*1.8)+.035*np.sin(y*.3-x*.08);dx=(np.roll(height,-1,1)-np.roll(height,1,1))*2;dy=(np.roll(height,-1,0)-np.roll(height,1,0))*2;normal=np.stack([-dx,-dy,np.ones_like(height)],-1);normal/=np.linalg.norm(normal,axis=-1,keepdims=True);image=Image.fromarray(((normal*.5+.5)*255).astype('uint8'));image.save(OUT/'water-flow-normal.png');image.save(ROOT/'public/assets/egypt/textures/water-flow-normal-v1.webp',lossless=True,method=6)
report={'seed':2601001,'resolution':[N,N],'sourceKind':'authored procedural tile','noBakedLight':True,'files':[{'path':str(p.relative_to(ROOT)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for p in sorted(OUT.glob('*.png'))]};(ROOT/'reports/EGYPT_SURFACES.json').write_text(json.dumps(report,indent=2)+'\n')
print('Egypt surfaces',len(report['files']))
