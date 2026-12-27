"""Author original stone/sand/plaster/soil tiles; no photographic texture reuse."""
from pathlib import Path
import numpy as np,json,hashlib
from PIL import Image
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/textures/egypt-v3';OUT.mkdir(parents=True,exist_ok=True)
N=1024;rng=np.random.default_rng(2601003);yy,xx=np.mgrid[:N,:N]
def noise(size):return np.asarray(Image.fromarray((rng.random((size,size))*255).astype('uint8')).resize((N,N),Image.Resampling.BICUBIC)).astype(float)/255-.5
macro=noise(9);medium=noise(56);micro=noise(360);grain=rng.normal(0,1,(N,N))
for name,tone,variation,relief in [('limestone',[187,178,158],macro*20+medium*9+micro*7+grain*2,medium*.08+micro*.12),('sand',[197,178,142],macro*16+medium*6+micro*4+grain*2,medium*.03+micro*.05),('plaster',[204,195,175],macro*12+medium*7+micro*3+grain,medium*.05+micro*.06),('soil',[105,98,66],macro*18+medium*10+micro*6+grain*2,medium*.08+micro*.20)]:
 color=np.clip(np.array(tone)+variation[:,:,None],0,255).astype('uint8');Image.fromarray(color).save(OUT/(name+'-base.png'))
 dx=(np.roll(relief,-1,1)-np.roll(relief,1,1))*1.8;dy=(np.roll(relief,-1,0)-np.roll(relief,1,0))*1.8
 normals=np.stack([-dx,-dy,np.ones_like(dx)],-1);normals/=np.linalg.norm(normals,axis=-1,keepdims=True);Image.fromarray(((normals*.5+.5)*255).astype('uint8')).save(OUT/(name+'-normal.png'))
report={'version':3,'source':'Project-authored procedural texture; photos informed palette only','seed':2601003,'noBakedSunlight':True,'files':[{'path':str(p.relative_to(ROOT)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for p in OUT.glob('*.png')]}
(ROOT/'reports/EGYPT_SURFACES_V3.json').write_text(json.dumps(report,indent=2)+'\n')
