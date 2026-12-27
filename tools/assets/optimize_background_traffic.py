"""Compress the normalized Blender exports without another geometry reduction."""
from pathlib import Path
import subprocess,json,struct,math
ROOT=Path(__file__).resolve().parents[2]
D=ROOT/'public/assets/life/traffic-meshy-v1';S=ROOT/'assets-src/blender/traffic-meshy-v1'
rows=json.loads((D/'manifest.json').read_text())
for r in rows:
 ident=r['id'];src=S/(ident+'-uncompressed.glb')
 # Blender may emit zero tangents at degenerate UVs; choose a unit perpendicular.
 data=bytearray((D/(ident+'.glb')).read_bytes());jl=struct.unpack_from('<I',data,12)[0];g=json.loads(data[20:20+jl]);base=28+jl
 def position(a,i):
  view=g['bufferViews'][a['bufferView']]
  return base+view.get('byteOffset',0)+a.get('byteOffset',0)+i*view.get('byteStride',16 if a['type']=='VEC4' else 12)
 for mesh in g['meshes']:
  for prim in mesh['primitives']:
   if 'TANGENT' not in prim['attributes']:continue
   tangent=g['accessors'][prim['attributes']['TANGENT']];normal=g['accessors'][prim['attributes']['NORMAL']]
   assert tangent['componentType']==5126
   for i in range(tangent['count']):
    pos=position(tangent,i);x,y,z,w=struct.unpack_from('<4f',data,pos);length=math.sqrt(x*x+y*y+z*z)
    if length<1e-8:
     nx,ny,nz=struct.unpack_from('<3f',data,position(normal,i));x,y,z=(ny,-nx,0) if abs(nz)<.9 else (0,nz,-ny);length=math.sqrt(x*x+y*y+z*z)
    struct.pack_into('<4f',data,pos,x/length,y/length,z/length,1 if w>=0 else -1)
 src.write_bytes(data)
 subprocess.run(['npx','--yes','--package=@gltf-transform/cli@4.5.0','gltf-transform','optimize',str(src),str(D/(ident+'.glb')),'--compress','meshopt','--flatten','false','--join','false','--instance','false','--palette','false','--prune','false','--simplify','false','--texture-compress','webp','--texture-size','1024'],check=True)
 r['bytes']=(D/(ident+'.glb')).stat().st_size
(D/'manifest.json').write_text(json.dumps(rows,indent=2)+'\n')
