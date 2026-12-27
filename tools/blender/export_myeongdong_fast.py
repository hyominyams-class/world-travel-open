"""Batch evaluated geometry without hundreds of scene-wide bpy.ops.join rebuilds.

Preserves object transforms, bevels, split normals and UV layers. The editable
source stays separate. Can resume export directly from the saved v3 .blend.
"""
import bpy,numpy as np
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'assets-src/blender/myeongdong-street-v3'

def batch_scene():
 deps=bpy.context.evaluated_depsgraph_get()
 source=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.data.materials]
 groups={}
 for o in source:
  zone=o.name[:5] if o.name.startswith('MD ') else 'street'
  groups.setdefault((zone,o.data.materials[0].name),[]).append(o)
 created=[]
 for idx,((zone,mat),obs) in enumerate(groups.items()):
  vertices=[];loops=[];starts=[];totals=[];smooth=[];normals=[];uvs={};nv=nl=0
  for o in obs:
   evaluated=o.evaluated_get(deps);m=evaluated.to_mesh(preserve_all_data_layers=True,depsgraph=deps)
   v=np.empty(len(m.vertices)*3,dtype=np.float32);m.vertices.foreach_get('co',v);v=v.reshape(-1,3)
   matrix=np.array(o.matrix_world,dtype=np.float32)
   vertices.append(v@matrix[:3,:3].T+matrix[:3,3])
   li=np.empty(len(m.loops),dtype=np.int32);m.loops.foreach_get('vertex_index',li);loops.append(li+nv)
   st=np.empty(len(m.polygons),dtype=np.int32);m.polygons.foreach_get('loop_start',st);starts.append(st+nl)
   ct=np.empty(len(m.polygons),dtype=np.int32);m.polygons.foreach_get('loop_total',ct);totals.append(ct)
   sm=np.empty(len(m.polygons),dtype=np.bool_);m.polygons.foreach_get('use_smooth',sm);smooth.append(sm)
   normal=np.empty(len(m.loops)*3,dtype=np.float32);m.corner_normals.foreach_get('vector',normal)
   normal=normal.reshape(-1,3)@np.linalg.inv(matrix[:3,:3])
   normal/=np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-8);normals.append(normal)
   existing=set(uvs)
   for layer in m.uv_layers:
    if layer.name not in uvs:uvs[layer.name]=[np.zeros(nl*2,dtype=np.float32)] if nl else []
    uv=np.empty(len(m.loops)*2,dtype=np.float32);layer.data.foreach_get('uv',uv);uvs[layer.name].append(uv)
    existing.discard(layer.name)
   for key in existing:uvs[key].append(np.zeros(len(m.loops)*2,dtype=np.float32))
   nv+=len(m.vertices);nl+=len(m.loops);evaluated.to_mesh_clear()
  data=bpy.data.meshes.new(zone+' '+mat)
  data.vertices.add(nv);data.loops.add(nl);data.polygons.add(sum(len(x) for x in starts))
  data.vertices.foreach_set('co',np.concatenate(vertices).ravel())
  data.loops.foreach_set('vertex_index',np.concatenate(loops))
  data.polygons.foreach_set('loop_start',np.concatenate(starts))
  data.polygons.foreach_set('loop_total',np.concatenate(totals))
  data.polygons.foreach_set('use_smooth',np.concatenate(smooth))
  for key,arrays in uvs.items():data.uv_layers.new(name=key).data.foreach_set('uv',np.concatenate(arrays))
  data.update()
  data.normals_split_custom_set(np.concatenate(normals))
  data.materials.append(bpy.data.materials[mat])
  obj=bpy.data.objects.new(data.name,data);bpy.context.collection.objects.link(obj);created.append(obj)
  if idx%50==0:print('BATCH',idx,len(groups),flush=True)
 bpy.data.batch_remove(ids=source)
 bpy.context.view_layer.update()
 return created

if __name__=='__main__':
 bpy.ops.wm.open_mainfile(filepath=str(SRC/'myeongdong-street.blend'))
 batch_scene()
 bpy.ops.export_scene.gltf(filepath=str(SRC/'uncompressed-fast.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False)
 print('FAST_EXPORT_READY',flush=True)
