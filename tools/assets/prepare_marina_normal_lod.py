"""Marina surface normal LOD: 512px for non-hero plaster/bark, full colour unchanged.
The sculpture retains its own 2K normal. Other zones keep their 1K surface normals.
Run after optimize_singapore_places.py and Meshopt, then validate_singapore.mjs.
"""
from pathlib import Path
from PIL import Image
import numpy as np,json,struct,io,hashlib
ROOT=Path(__file__).resolve().parents[2];path=ROOT/'public/assets/singapore/marina.glb';raw=path.read_bytes();n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n]);binary=raw[28+n:]
sourceFolders={'Plaster004_1K-JPG_NormalGL':'cafe-v2/light-plaster','Bark012_1K-JPG_NormalGL':'scenery-kit-v1'};report=[]
for item in doc['images']:
 name=item.get('name');folder=sourceFolders.get(name)
 if not folder:continue
 source=ROOT/'assets-src/textures/cc0'/folder/(name+'.jpg');image=Image.open(source).convert('RGB').resize((512,512),Image.Resampling.LANCZOS)
 vectors=np.asarray(image,dtype=np.float32)/127.5-1;vectors/=np.maximum(np.linalg.norm(vectors,axis=2,keepdims=True),.0001);pixels=np.clip(np.rint((vectors+1)*127.5),0,255).astype('uint8')
 output=io.BytesIO();Image.fromarray(pixels).save(output,'WEBP',lossless=True,method=6);blob=output.getvalue();filename=name+'-marina-512.webp';(path.parent/'textures'/filename).write_bytes(blob)
 previous=item['uri'];item['uri']='textures/'+filename;report.append({'image':name,'source':str(source.relative_to(ROOT)),'previousTexture':previous,'runtimeTexture':item['uri'],'resolution':512,'bytes':len(blob),'renormalized':True,'scope':'Marina generic plaster/bark only; hero Merlion and other zones unchanged'})
js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4);out=struct.pack('<III',0x46546c67,2,28+len(js)+len(binary))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary
candidate=path.with_suffix('.candidate');candidate.write_bytes(out);candidate.replace(path)
(ROOT/'reports/SINGAPORE_MARINA_NORMAL_LOD.json').write_text(json.dumps(report,indent=2)+'\n');print(report)
