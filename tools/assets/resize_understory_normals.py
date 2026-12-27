"""1K delivery normal maps for small understory species; 2K color/ORM remain intact."""
from pathlib import Path
import io,json,struct,hashlib
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[2];report=[]
for slug in ['broadleaf-shrub','fern']:
 p=ROOT/f'public/assets/singapore/models/{slug}.glb';raw=p.read_bytes();n=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+n]);binary=raw[28+n:]
 backup=ROOT/f'assets-src/runtime-originals/understory-normal-2k/{slug}.glb';backup.parent.mkdir(parents=True,exist_ok=True)
 if not backup.exists():backup.write_bytes(raw)
 for image in g.get('images',[]):
  if image.get('name','').lower()!='normal' or 'bufferView' not in image:continue
  view=g['bufferViews'][image['bufferView']];start=view.get('byteOffset',0);end=(start+view['byteLength']+3)&~3
  source=Image.open(io.BytesIO(binary[start:start+view['byteLength']])).convert('RGB')
  if max(source.size)<=1024:continue
  source=source.resize((1024,1024),Image.Resampling.LANCZOS);vectors=np.asarray(source,dtype=np.float32)/127.5-1;vectors/=np.maximum(np.linalg.norm(vectors,axis=2,keepdims=True),.0001)
  data=io.BytesIO();Image.fromarray(np.clip((vectors+1)*127.5,0,255).astype('uint8')).save(data,format='WEBP',lossless=True,method=4);bytes_=data.getvalue();pad=(-len(bytes_))%4;delta=len(bytes_)+pad-(end-start)
  binary=binary[:start]+bytes_+b'\0'*pad+binary[end:];view['byteLength']=len(bytes_)
  for other in g['bufferViews']:
   if other is not view and other.get('buffer')==0 and other.get('byteOffset',0)>=end:other['byteOffset']+=delta
   ext=other.get('extensions',{}).get('EXT_meshopt_compression')
   if ext and ext.get('buffer')==0 and ext.get('byteOffset',0)>=end:ext['byteOffset']+=delta
 g['buffers'][0]['byteLength']=len(binary);js=json.dumps(g,separators=(',',':')).encode();js+=b' '*((-len(js))%4);result=struct.pack('<III',0x46546c67,2,28+len(js)+len(binary))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary;p.write_bytes(result)
 report.append({'slug':slug,'beforeBytes':len(raw),'afterBytes':len(result),'normalResolution':1024,'colorResolution':2048,'normalVectorsRenormalized':True})
manifestPath=ROOT/'public/assets/singapore/models/manifest.json';manifest=json.loads(manifestPath.read_text())
for row in report:
 p=ROOT/'public'/manifest[row['slug']]['url'].lstrip('/');manifest[row['slug']].update(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),normalResolution=1024)
manifestPath.write_text(json.dumps(manifest,indent=2));(ROOT/'reports/SINGAPORE_UNDERSTORY_NORMALS.json').write_text(json.dumps(report,indent=2));print(report)
