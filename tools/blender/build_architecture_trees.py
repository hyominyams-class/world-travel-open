"""Texture-backed foliage on the existing deterministic tree skeletons.
Original v1 public assets are never overwritten.
"""
import bpy,importlib.util,json,hashlib,math,struct
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'output/architecture-quality-v1/candidates/trees';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/architecture-quality-v1/trees';SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('kit',Path(__file__).with_name('build_scenery_kit.py'));kit=importlib.util.module_from_spec(spec);spec.loader.exec_module(kit);kit.OUT=OUT
atlas=ROOT/'assets-src/textures/generated/architecture-quality-v1/leaf-atlas-v1.png'
uvs=[];original_mesh=kit.mesh

def leaf(vs,fs,cs,origin,direction,length,width,tint,fan=False):
    origin=Vector(origin);d=Vector(direction).normalized();ref=Vector((0,0,1)) if abs(d.z)<.85 else Vector((0,1,0));side=d.cross(ref).normalized();normal=side.cross(d).normalized();base=len(vs)
    # Keep the original roots/directions. A hinged card gives curvature while
    # the alpha texture supplies the fine outline and venation.
    card_width=width*(1.70 if fan else .94);card_length=length*1.01
    variant=int((tint[0]*101+tint[1]*173+tint[2]*211)*100)%2
    rects=[(21,24,620,580),(647,34,1241,577),(137,594,514,1238),(751,597,1137,1238)]
    x0,y0,x1,y1=rects[variant if fan else variant+2];u0=x0/1254;u1=x1/1254;v0=1-y1/1254;v1=1-y0/1254
    brightness=.76+min(.21,tint[1]*.50)
    for row,t in enumerate([0,.5,1]):
        center=origin+d*card_length*(t-.005)+normal*length*(.055*math.sin(t*math.pi)-.035*t)
        for side_sign in [-1,1]:
            vs.append(center+side*card_width*.5*side_sign);cs.append((brightness,brightness,brightness,1))
            uvs.append((u0 if side_sign<0 else u1,v0+t*(v1-v0)))
    fs.extend([(base,base+1,base+3,base+2),(base+2,base+3,base+5,base+4)])

def mesh(name,verts,faces,mat,smooth=False,uvs_input=None,colors=None,**kwargs):
    actual=uvs if mat=='Leaf' else kwargs.get('uvs',uvs_input)
    return original_mesh(name,verts,faces,mat,smooth,actual,colors)
kit.leaf_shape=leaf;kit.mesh=mesh
records=[]
for asset,fan in [('fan-leaf-tree',True),('multi-stem-tree',False)]:
    kit.initialize(asset);uvs.clear()
    m=kit.M['Leaf'];m.name='Leaf atlas';m.diffuse_color=(1,1,1,1);m.use_backface_culling=False;m.surface_render_method='DITHERED'
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(1,1,1,1);tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(atlas),check_existing=True)
    for link in list(bs.inputs['Base Color'].links):m.node_tree.links.remove(link)
    m.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color']);m.node_tree.links.new(tex.outputs['Alpha'],bs.inputs['Alpha']);bs.inputs['Roughness'].default_value=.78
    kit.tree(fan);bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(asset+'.blend')))
    triangles,batches=kit.export_asset(asset)
    path=OUT/(asset+'.glb');data=path.read_bytes();length=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+length])
    for material in doc['materials']:
        if material['name']=='Leaf atlas':material.update(alphaMode='MASK',alphaCutoff=.38,doubleSided=True)
    encoded=json.dumps(doc,separators=(',',':')).encode();encoded+=b' '*(-len(encoded)%4);remaining=data[20+length:]
    path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(encoded)+len(remaining)-8)+struct.pack('<I4s',len(encoded),b'JSON')+encoded+remaining)
    # The original BIN chunk is retained; recompute the GLB container length.
    blob=bytearray(path.read_bytes());struct.pack_into('<I',blob,8,len(blob));path.write_bytes(blob)
    records.append({'id':asset,'triangles':triangles,'drawBatches':batches,'bytes':len(blob),'sha256':hashlib.sha256(blob).hexdigest(),'source':str((SRC/(asset+'.blend')).relative_to(ROOT)),'atlas':str(atlas.relative_to(ROOT))})
    print('TREE_READY',asset,triangles,len(blob),flush=True)
(OUT/'manifest.json').write_text(json.dumps({'assets':records,'source':'Original deterministic v1 branching, new built-in Imagegen alpha atlas; alpha-tested hinged leaves.'},indent=2)+'\n')
