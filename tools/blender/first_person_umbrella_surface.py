"""Slim cloth pleats and underside seams, sharing the canopy's exact folding transform."""
import bpy,math
from mathutils import Vector

def folded_point(co):
 x,y,z=co;r=math.hypot(x,y);t=min(1,r/.65);a=math.atan2(y,x)
 opening=min(1,t/.10);opening=opening*opening*(3-2*opening)
 radius=(.016+.002*math.sin(t*math.pi*4))*(.82+.18*math.cos(a*16+t*.5))*opening
 panel=(a%(math.tau/8))/(math.tau/8)
 surface=.105*(1-t*t)-.045*math.sin(panel*math.pi)*t**3
 thickness=z-surface
 # Preserve the shell's thickness radially when vertical. Collapsing front/back
 # offsets along the fold's length creates coincident faces and dark slits.
 radius=max(0,radius+thickness*opening)
 return Vector((x/r*radius if r>1e-7 else 0,y/r*radius if r>1e-7 else 0,.105-t*.54-.008*math.sin(panel*math.pi)*t**3))

def set_fold(ob):
 if not ob.data.shape_keys:ob.shape_key_add(name='Basis')
 fold=ob.data.shape_keys.key_blocks.get('Folded') or ob.shape_key_add(name='Folded')
 for i,v in enumerate(ob.data.vertices):fold.data[i].co=folded_point(v.co)

for ob in list(bpy.data.objects):
 if ob.name.startswith('Umbrella stitch'):bpy.data.objects.remove(ob,do_unlink=True)
 elif ob.type=='MESH' and ob.name.startswith(('Umbrella cloth panel','Umbrella rib')):set_fold(ob)
mat=bpy.data.materials.get('UmbrellaStitch') or bpy.data.materials.new('UmbrellaStitch');mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.07,.09,.06,1);bs.inputs['Roughness'].default_value=.92

def strip(name,vertices,faces):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],faces);mesh.update();ob=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(ob);ob.parent=bpy.data.objects['UmbrellaCanopy'];mesh.materials.append(mat)
 for p in mesh.polygons:p.use_smooth=True
 layer=mesh.uv_layers.new(name='FabricUV')
 for loop in mesh.loops:
  v=mesh.vertices[loop.vertex_index].co;layer.data[loop.index].uv=(v.x*10,v.y*10)
 set_fold(ob)
for panel in range(8):
 a=panel*math.tau/8;vertices=[]
 for i in range(14):
  r=.02+i/13*.63
  for offset in [-.0007,.0007]:
   vertices.append((math.cos(a)*r-math.sin(a)*offset,math.sin(a)*r+math.cos(a)*offset,.105*(1-(r/.65)**2)-.0011))
 strip('Umbrella stitch radial '+str(panel),vertices,[(i*2,i*2+1,i*2+3,i*2+2) for i in range(13)])
vertices=[];segments=192
for i in range(segments):
 a=i*math.tau/segments
 for r in [.646,.65]:vertices.append((math.cos(a)*r,math.sin(a)*r,.105*(1-(r/.65)**2)-.045*math.sin((a%(math.tau/8))/(math.tau/8)*math.pi)*(r/.65)**3-.0011))
strip('Umbrella stitch hem',vertices,[(i*2,i*2+1,((i+1)%segments)*2+1,((i+1)%segments)*2) for i in range(segments)])
print('UMBRELLA_PLEATS_AND_SEAMS_READY',flush=True)
