"""Shared WebP images + MASK foliage on freshly exported Singapore place GLBs.
Run before lossless meshopt compression. Source Blender files retain full textures.
"""
from pathlib import Path
from PIL import Image
import json,struct,io,hashlib,sys
ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'public/assets/singapore';TEX=BASE/'textures';TEX.mkdir(exist_ok=True)
report=[]
for zone in sys.argv[1:] or ['marina','kampong','rainforest']:
 path=BASE/(zone+'.glb');raw=path.read_bytes();n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n]);binary=raw[28+n:]
 if not any('bufferView' in im for im in doc.get('images',[])):print('already external',zone);continue
 imageViews=set();normalImages=set()
 for m in doc['materials']:
  if 'normalTexture' in m:
   t=doc['textures'][m['normalTexture']['index']];normalImages.add(t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source')))
  if 'canopy' in m.get('name',''):m['alphaMode']='MASK';m['alphaCutoff']=.45;m['doubleSided']=True
 for i,im in enumerate(doc.get('images',[])):
  if 'bufferView' not in im:continue
  view=doc['bufferViews'][im['bufferView']];imageViews.add(im['bufferView']);data=binary[view.get('byteOffset',0):view.get('byteOffset',0)+view['byteLength']]
  picture=Image.open(io.BytesIO(data));output=io.BytesIO();picture.save(output,'WEBP',quality=90,lossless=i in normalImages,method=6);data=output.getvalue();name=hashlib.sha256(data).hexdigest()[:18]+'.webp';(TEX/name).write_bytes(data)
  im.pop('bufferView');im.pop('mimeType',None);im['uri']='textures/'+name
  for texture in doc['textures']:
   if texture.get('source')==i:texture.pop('source');texture.setdefault('extensions',{})['EXT_texture_webp']={'source':i}
 remap={};views=[];parts=[];offset=0
 for i,view in enumerate(doc['bufferViews']):
  if i in imageViews:continue
  ext=view.get('extensions',{}).get('EXT_meshopt_compression');loc=ext if ext else view
  data=binary[loc.get('byteOffset',0):loc.get('byteOffset',0)+loc['byteLength']];remap[i]=len(views);loc['byteOffset']=offset;views.append(view);parts.append(data+b'\0'*((-len(data))%4));offset+=len(parts[-1])
 doc['bufferViews']=views
 def rewrite(x):
  if isinstance(x,dict):
   for k,v in x.items():
    if k=='bufferView':x[k]=remap[v]
    else:rewrite(v)
  elif isinstance(x,list):
   for v in x:rewrite(v)
 rewrite(doc);doc['buffers'][0]={'byteLength':offset}
 for k in ['extensionsUsed','extensionsRequired']:doc[k]=list(dict.fromkeys(doc.get(k,[])+['EXT_texture_webp']))
 js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4);blob=b''.join(parts)
 path.write_bytes(struct.pack('<III',0x46546c67,2,28+len(js)+len(blob))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(blob),0x004e4942)+blob)
 report.append({'zone':zone,'before':len(raw),'afterGeometryBytes':path.stat().st_size,'sharedImageCount':len(imageViews),'alphaMode':'MASK','normalPixels':'lossless'})
(ROOT/'reports/SINGAPORE_DETAIL_OPTIMIZATION.json').write_text(json.dumps(report,indent=2)+'\n');print(report)
