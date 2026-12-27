"""Package a v7/v8 Blender export; preserve tangent space only where normal maps use it."""
import json,struct,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
version='windows-media-v9'if '--windows-media-v9'in sys.argv else'signatures-v8'if '--signatures-v8'in sys.argv else'architecture-v7'
SRC=ROOT/'assets-src/blender/gangnam'/version
OUT=ROOT/'public/assets/life'/('gangnam-'+version)
CLI=['npx','--yes','--package=@gltf-transform/cli@4.5.0','gltf-transform']
def run(*args):subprocess.run(CLI+list(map(str,args)),cwd=ROOT,check=True)
run('webp',SRC/'uncompressed.glb',SRC/'webp.glb','--quality','92')
run('tangents',SRC/'webp.glb',SRC/'tangents.glb')
b=(SRC/'tangents.glb').read_bytes();length=struct.unpack_from('<I',b,12)[0];doc=json.loads(b[20:20+length]);removed=0
for mesh in doc['meshes']:
 for primitive in mesh['primitives']:
  if 'normalTexture' not in doc['materials'][primitive['material']]:
   removed+=int(primitive['attributes'].pop('TANGENT',None)is not None)
j=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*((-len(j))%4);tail=b[20+length:];new=struct.pack('<4sII',b'glTF',2,20+len(j)+len(tail))+struct.pack('<II',len(j),0x4e4f534a)+j+tail
(SRC/'mapped-tangents.glb').write_bytes(new)
run('meshopt',SRC/'mapped-tangents.glb',OUT/'gangnam.glb','--quantize-position','16','--quantize-normal','12','--quantize-texcoord','16')
print('Removed unused tangent attributes:',removed)
