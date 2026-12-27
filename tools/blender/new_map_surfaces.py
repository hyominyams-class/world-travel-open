"""Repeatable, authored PBR surface maps and world-scale UVs (not photographic assets)."""
import bpy,math
import numpy as np
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
CACHE={}

def fields(size=512):
 rng=np.random.default_rng(20261025);noise=np.zeros((size,size),dtype=np.float32)
 for resolution,amount in [(8,.42),(16,.23),(32,.17),(64,.10),(256,.06),(512,.02)]:
  low=rng.random((resolution,resolution),dtype=np.float32);a=np.repeat(np.repeat(low,size//resolution,0),size//resolution,1)
  for _ in range(max(1,size//resolution//3)):a=(a+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/5
  noise+=a*amount
 return noise,rng.random((size,size),dtype=np.float32)
NOISE,FINE=fields()

def texture(kind,color):
 key=(kind,tuple(round(c,3) for c in color))
 if key in CACHE:return CACHE[key]
 size=512;y,x=np.mgrid[:size,:size];v=(NOISE-.5)*.48+(FINE-.5)*.10
 relief=NOISE*.04+(FINE-.5)*.009
 if kind=='snow':v=(NOISE-.5)*.20+(FINE-.5)*.025;relief=NOISE*.06+FINE*.012
 elif kind=='soil':v+=(np.sin(x*.7+y*.12)*np.sin(y*.38))*.035;relief=NOISE*.10+FINE*.023
 elif kind=='grass':v+=(FINE>.85)*.12;relief=NOISE*.055+FINE*.03
 elif kind=='plaster':v=(NOISE-.5)*.13+(FINE-.5)*.09;relief=NOISE*.012+FINE*.003
 elif kind=='wood':v+=np.sin(x*.10+NOISE*18)*.06;relief+=np.sin(x*.10+NOISE*18)*.018
 elif kind=='metal':v=(NOISE-.5)*.10;relief=np.cos(x*math.tau/32)*.035+NOISE*.007
 elif kind=='stone':v=(NOISE-.5)*.35+(FINE-.5)*.12;relief=NOISE*.12+FINE*.025
 elif kind=='brick':
  row=(y//64);joint=(y%64<5)|((x+(row%2)*64)%128<5);v=(NOISE-.5)*.18;v[joint]=-.19;relief=NOISE*.012;relief[joint]-=.02
 rgb=np.clip(np.asarray(color)[None,None,:]*(1+v[:,:,None]),0,1).astype(np.float32)
 gx=(np.roll(relief,-1,1)-np.roll(relief,1,1))*12;gy=(np.roll(relief,-1,0)-np.roll(relief,1,0))*12
 normal=np.dstack((-gx,-gy,np.ones_like(gx)));normal/=np.linalg.norm(normal,axis=2)[:,:,None];normal=normal*.5+.5
 slug=kind+'-'+''.join(f'{round(c*255):02x}' for c in color)
 folder=ROOT/'assets-src/textures/new-maps-v1';folder.mkdir(parents=True,exist_ok=True);images=[]
 for channel,data in [('base',rgb),('normal',normal)]:
  image=bpy.data.images.new('New map '+slug+' '+channel,width=size,height=size);pixels=np.dstack((data,np.ones((size,size)))).astype(np.float32);image.pixels.foreach_set(pixels.ravel());image.filepath_raw=str(folder/(slug+'-'+channel+'.png'));image.file_format='PNG';image.save();image.pack();images.append(image)
 CACHE[key]=images;return images

def apply_surface(material,kind,color,tile_m=2):
 images=texture(kind,color);p=material.node_tree.nodes['Principled BSDF'];material['tile_m']=tile_m
 for channel,image in zip(['base','normal'],images):
  tex=material.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.extension='REPEAT'
  if channel=='base':material.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
  else:
   image.colorspace_settings.name='Non-Color';normal=material.node_tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.65;material.node_tree.links.new(tex.outputs['Color'],normal.inputs['Color']);material.node_tree.links.new(normal.outputs['Normal'],p.inputs['Normal'])

def world_uv(object):
 if object.type!='MESH' or not object.data.materials:return
 uv=object.data.uv_layers.get('UVMap') or object.data.uv_layers.new(name='UVMap')
 matrix=object.matrix_world.copy();points=[matrix@v.co for v in object.data.vertices];values=[0.0]*(len(object.data.loops)*2)
 for poly in object.data.polygons:
  material=object.data.materials[min(poly.material_index,len(object.data.materials)-1)];scale=material.get('tile_m',2)
  axis=max(range(3),key=lambda i:abs(poly.normal[i]));axes=[i for i in range(3) if i!=axis]
  for index in poly.loop_indices:
   point=points[object.data.loops[index].vertex_index];values[index*2]=point[axes[0]]/scale;values[index*2+1]=point[axes[1]]/scale
 uv.data.foreach_set('uv',values)
