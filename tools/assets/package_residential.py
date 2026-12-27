import subprocess,json,struct
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/blender/residential-v1';OUT=ROOT/'public/assets/life/residential-v1'
CLI=['npx','--yes','--package=@gltf-transform/cli@4.5.0','gltf-transform']
def run(*a):subprocess.run(CLI+list(map(str,a)),cwd=ROOT,check=True)
for name in ['gangnam-context','apartment-context','way-491095925','way-561457401','way-557469340','authored-residence-0']:
 run('webp',SRC/(name+'.glb'),SRC/(name+'-webp.glb'),'--quality','92')
 run('tangents',SRC/(name+'-webp.glb'),SRC/(name+'-tangent.glb'))
 b=(SRC/(name+'-tangent.glb')).read_bytes();l=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+l]);
 for m in g['meshes']:
  for p in m['primitives']:
   if 'normalTexture'not in g['materials'][p['material']]:p['attributes'].pop('TANGENT',None)
 j=json.dumps(g,separators=(',',':')).encode();j+=b' '*((-len(j))%4);tail=b[20+l:];(SRC/(name+'-mapped.glb')).write_bytes(struct.pack('<4sII',b'glTF',2,20+len(j)+len(tail))+struct.pack('<II',len(j),0x4e4f534a)+j+tail)
 run('meshopt',SRC/(name+'-mapped.glb'),OUT/(name+'.glb'),'--quantize-position','16','--quantize-normal','12','--quantize-texcoord','16')
 print('PACKAGED',name,flush=True)
