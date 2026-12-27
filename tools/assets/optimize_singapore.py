"""WebP delivery candidate: exact geometry; lossless normals, quality-94 color/ORM."""
from pathlib import Path
from PIL import Image
import io,json,struct,hashlib
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/singapore';BACKUP=ROOT/'assets-src/runtime-originals/singapore-v4';BACKUP.mkdir(parents=True,exist_ok=True)
report=[]
for file in sorted((OUT/'models').glob('*.glb')):
 raw=file.read_bytes();backup=BACKUP/file.relative_to(OUT);backup.parent.mkdir(parents=True,exist_ok=True)
 if not backup.exists():backup.write_bytes(raw)
 else:raw=backup.read_bytes()
 jlen=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+jlen]);offset=20+jlen;blen=struct.unpack_from('<I',raw,offset)[0];binary=raw[offset+8:offset+8+blen]
 images={image['bufferView']:i for i,image in enumerate(doc.get('images',[])) if 'bufferView' in image}
 buffers=[];total=0
 for i,view in enumerate(doc['bufferViews']):
  old=binary[view.get('byteOffset',0):view.get('byteOffset',0)+view['byteLength']]
  if i in images:
   src=Image.open(io.BytesIO(old)).convert('RGBA');out=io.BytesIO();normal=doc['images'][images[i]].get('name','').lower()=='normal';src.save(out,format='WEBP',lossless=normal,quality=94,method=4);data=out.getvalue()
   if normal:assert Image.open(io.BytesIO(data)).convert('RGBA').tobytes()==src.tobytes()
   imageIndex=images[i];doc['images'][imageIndex]['mimeType']='image/webp'
   for texture in doc.get('textures',[]):
    if texture.get('source')==imageIndex:texture.pop('source');texture.setdefault('extensions',{})['EXT_texture_webp']={'source':imageIndex}
  else:data=old
  view['byteOffset']=total;view['byteLength']=len(data);pad=(-len(data))%4;buffers.extend([data,b'\0'*pad]);total+=len(data)+pad
 doc['buffers'][0]['byteLength']=total
 if images:
  for key in ['extensionsUsed','extensionsRequired']:doc[key]=list(dict.fromkeys(doc.get(key,[])+['EXT_texture_webp']))
 js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4);binout=b''.join(buffers);result=struct.pack('<III',0x46546c67,2,28+len(js)+len(binout))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binout),0x004e4942)+binout
 file.write_bytes(result);report.append({'path':str(file.relative_to(ROOT)),'beforeBytes':len(raw),'afterBytes':len(result),'geometryExact':True,'normalPixelsExact':True,'colorQuality':94});print(file.name,len(raw),len(result),flush=True)
manifestPath=OUT/'models/manifest.json'
if manifestPath.exists():
 manifest=json.loads(manifestPath.read_text())
 for d in manifest.values():
  f=ROOT/'public'/d['url'].lstrip('/');d['bytes']=f.stat().st_size;d['sha256']=hashlib.sha256(f.read_bytes()).hexdigest()
 manifestPath.write_text(json.dumps(manifest,indent=2))
(ROOT/'reports/SINGAPORE_TEXTURE_OPTIMIZATION.json').write_text(json.dumps(report,indent=2))
