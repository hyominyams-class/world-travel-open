"""Replace only lawn/grass in the saved city, preserving all other model geometry/materials.

Uses the Higgsfield-generated turf image as base color and standard glTF vertex colors.
Run with Blender --background --python-exit-code 1 --python this-file.py [-- --preview].
"""
import bpy, json, math, random, hashlib, sys, os
from pathlib import Path
from mathutils import Vector
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/cityhall';SRC=ROOT/'assets-src/blender/cityhall'
BASE=SRC/'seoul_plaza.blend'
TEX=ROOT/'assets-src/textures/higgsfield/seoul-turf-basecolor-v1.png'
DATA=json.loads((ROOT/'data/processed/geo/cityhall/grass-surface.json').read_text())
R=random.Random(20260909)
bpy.ops.wm.open_mainfile(filepath=str(BASE))
scene=bpy.context.scene

def old_grass(ob):return '10_SeoulLawn' in ob.name or '10_LawnBlades' in ob.name or ob.name.startswith('GRASS_')
def fingerprint():
    result={}
    for ob in scene.objects:
        if ob.type!='MESH' or old_grass(ob):continue
        h=hashlib.sha256();h.update(ob.name.encode())
        co=np.empty(len(ob.data.vertices)*3,dtype=np.float32);ob.data.vertices.foreach_get('co',co);h.update(co.tobytes())
        indices=np.empty(len(ob.data.loops),dtype=np.int32);ob.data.loops.foreach_get('vertex_index',indices);h.update(indices.tobytes())
        h.update(np.array(ob.matrix_world,dtype=np.float64).tobytes())
        for uv in ob.data.uv_layers:
            a=np.empty(len(uv.data)*2,dtype=np.float32);uv.data.foreach_get('uv',a);h.update(a.tobytes())
        for mat in ob.data.materials:
            h.update(mat.name.encode());h.update(np.array(mat.diffuse_color).tobytes())
            if mat.use_nodes:
                for node in mat.node_tree.nodes:
                    h.update(node.bl_idname.encode())
                    if node.type=='BSDF_PRINCIPLED':
                        for name in ['Base Color','Metallic','Roughness']:
                            h.update(str(node.inputs[name].default_value[:]) .encode() if name=='Base Color' else str(node.inputs[name].default_value).encode())
                    if node.type=='TEX_IMAGE' and node.image:
                        h.update(node.image.name.encode())
                        if node.image.packed_file:h.update(hashlib.sha256(node.image.packed_file.data).digest())
        result[ob.name]=h.hexdigest()
    return result

protected_before=fingerprint()
old_grass_objects=[ob for ob in list(scene.objects) if old_grass(ob)]
removed=[ob.name for ob in old_grass_objects]
for ob in old_grass_objects:bpy.data.objects.remove(ob,do_unlink=True)
for mesh in list(bpy.data.meshes):
    if mesh.name.startswith('GRASS_') and mesh.users==0:bpy.data.meshes.remove(mesh)
for mat in list(bpy.data.materials):
    if mat.name.startswith('Grass_') and mat.users==0:bpy.data.materials.remove(mat)
for img in list(bpy.data.images):
    if img.name.startswith('Higgsfield_turf') and img.users==0:bpy.data.images.remove(img)
collection=bpy.data.collections.get('11_GRASS_DETAIL')
if not collection:
    collection=bpy.data.collections.new('11_GRASS_DETAIL');scene.collection.children.link(collection)
image=bpy.data.images.load(str(TEX),check_existing=False);image.name='Higgsfield_turf_basecolor'
image.colorspace_settings.name='sRGB'
_force_decode=image.pixels[0]
image.pack()
# Web export conversion through Blender: no recoloring/resizing of the source PNG.
web_image=OUT/'seoul-turf-basecolor.jpg'
image.filepath_raw=str(web_image);image.file_format='JPEG';image.save()

def material(name,texture=False):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.use_backface_culling=False
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.96;bs.inputs['Metallic'].default_value=0
    attr=m.node_tree.nodes.new('ShaderNodeVertexColor');attr.layer_name='GrassTint'
    if texture:
        tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.extension='REPEAT';tex.interpolation='Linear'
        mix=m.node_tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
        m.node_tree.links.new(tex.outputs['Color'],mix.inputs[1]);m.node_tree.links.new(attr.outputs['Color'],mix.inputs[2]);m.node_tree.links.new(mix.outputs[0],bs.inputs['Base Color'])
    else:m.node_tree.links.new(attr.outputs['Color'],bs.inputs['Base Color'])
    return m
ground_material=material('Grass_Higgsfield_Turf',True)
blade_material=material('Grass_ShortBlades',False)

def height(x,y):return .172+.004*math.sin(x*1.1+y*.67)+.004*math.sin(x*.21-y*.34)
def broad_color(x,y):
    a=math.sin(x*.16+y*.09);b=math.sin(x*.43-y*.21);c=math.sin(x*.07-y*.2)
    brightness=.91+.037*a+.023*b
    return (brightness*(.97+.014*c),min(1,brightness*(1.0+.025*c)),brightness*(.92-.025*c),1)

def create(name,verts,faces,colors,mat,uvs=None):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.materials.append(mat);mesh.update()
    color=mesh.color_attributes.new(name='GrassTint',type='BYTE_COLOR',domain='POINT')
    color.data.foreach_set('color',np.asarray(colors,dtype=np.float32).ravel());mesh.color_attributes.active_color=color
    if uvs:
        uv=mesh.uv_layers.new(name='UVMap')
        for i,loop in enumerate(mesh.loops):uv.data[i].uv=uvs[loop.vertex_index]
    for p in mesh.polygons:p.use_smooth=True
    ob=bpy.data.objects.new(name,mesh);collection.objects.link(ob)
    return ob

verts=[];faces=[];uvs=[];colors=[];lookup={}
for tri in DATA['triangles']:
    face=[]
    for x,y in tri:
        key=(round(x,5),round(y,5))
        if key not in lookup:
            lookup[key]=len(verts);verts.append((x,y,height(x,y)));colors.append(broad_color(x,y))
            uvs.append((x/.60+.14*math.sin(y*.21),y/.60+.14*math.sin(x*.17)))
        face.append(lookup[key])
    a,b,c=[verts[i] for i in face]
    if (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0:face.reverse()
    faces.append(tuple(face))
ground=create('GRASS_TURF_SURFACE',verts,faces,colors,ground_material,uvs)
ground['texture_provider']='Higgsfield'

ring=DATA['ring']
def inside(x,y):
    hit=False;j=len(ring)-1
    for i in range(len(ring)):
        a,b=ring[i],ring[j]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
        j=i
    return hit
def edge_distance(x,y):
    best=1e9
    for i in range(len(ring)-1):
        a,b=ring[i],ring[i+1];dx=b[0]-a[0];dy=b[1]-a[1];l=dx*dx+dy*dy
        t=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/l)) if l else 0
        best=min(best,math.hypot(x-a[0]-t*dx,y-a[1]-t*dy))
    return best

chunks={};blade_count=0;tuft_count=0;chunk_size=6
xmin,ymin,xmax,ymax=DATA['bounds']
# Jittered sampling plus different density near the boundary avoids a regular spike grid.
spacing=.245;y=ymin
while y<ymax:
    x=xmin
    while x<xmax:
        px=x+R.random()*spacing;py=y+R.random()*spacing
        if inside(px,py):
            d=edge_distance(px,py);probability=.90 if d<4 else .40
            if R.random()<probability:
                key=(math.floor(px/chunk_size),math.floor(py/chunk_size))
                vs,fs,cs=chunks.setdefault(key,[[],[],[]]);tuft_count+=1
                patch=.88+.10*math.sin(px*.31+py*.13)
                for _ in range(3 if d<4 else 2):
                    angle=R.random()*math.tau;h=R.uniform(.023,.047)*(1 if d<5 else .85);width=R.uniform(.0015,.0035)
                    bx=px+R.uniform(-.06,.06);by=py+R.uniform(-.06,.06)
                    if not inside(bx,by):continue
                    z=height(bx,by);side=Vector((-math.sin(angle)*width,math.cos(angle)*width,0));bend=Vector((math.cos(angle)*h*.48,math.sin(angle)*h*.48,0))
                    base=Vector((bx,by,z));mid=base+Vector((0,0,h*.60))+bend*.22;tip=base+Vector((0,0,h))+bend
                    start=len(vs);vs.extend([tuple(base-side),tuple(base+side),tuple(mid-side*.60),tuple(mid+side*.60),tuple(tip)])
                    fs.extend([(start,start+1,start+3),(start,start+3,start+2),(start+2,start+3,start+4)])
                    shade=R.uniform(.82,1.12)*patch
                    # Colors are linear RGB, with darker roots and varied, restrained olive tips.
                    straw=R.random()<.055
                    root=(.115,.16,.045,1)
                    midcolor=(.15*shade,.22*shade,.050*shade,1) if not straw else (.20*shade,.19*shade,.075*shade,1)
                    tipcolor=(.20*shade,.29*shade,.070*shade,1) if not straw else (.28*shade,.25*shade,.10*shade,1)
                    cs.extend([root,root,midcolor,midcolor,tipcolor]);blade_count+=1
        x+=spacing
    y+=spacing
for (cx,cy),(vs,fs,cs) in chunks.items():
    ob=create(f'GRASS_TUFT_{cx:+03}_{cy:+03}',vs,fs,cs,blade_material)
    ob['detail_radius_m']=40;ob['chunk_size_m']=chunk_size

protected_after=fingerprint()
if protected_before!=protected_after:raise RuntimeError('A non-grass mesh/material changed; refusing to save')
scene['grass_revision']='Higgsfield turf v2, short blades, local color variation'
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'seoul_plaza.blend'))
temp=OUT/'cityhall-grass-stage.glb'
from io_scene_gltf2.io.exp import meshopt
previous_bits=meshopt.EXP_FILTER_BITS
try:
    meshopt.EXP_FILTER_BITS=20
    bpy.ops.export_scene.gltf(filepath=str(temp),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_gpu_instances=True,export_vertex_color='MATERIAL',export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=previous_bits
os.replace(temp,OUT/'cityhall.glb')
meta=json.loads((OUT/'cityhall.json').read_text());meta['glb']='/assets/cityhall/cityhall.glb?grass=2&precision=20'
meta['grass']={'revision':2,'source':'Higgsfield nano_banana_2','detailRadiusM':40,'bladeCount':blade_count,'chunks':len(chunks),'textureTileM':.60}
meta['viewpoints']=[p for p in meta['viewpoints'] if p['id']!='lawn']+[{'id':'lawn','label':'잔디 가까이','position':[40,1.87,100],'target':[28,.23,90]}]
(OUT/'cityhall.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
report={'sourceModel':'nano_banana_2','sourcePNG':str(TEX.relative_to(ROOT)),'sourceSha256':hashlib.sha256(TEX.read_bytes()).hexdigest(),'webTextureBytes':web_image.stat().st_size,'grassAreaM2':DATA['areaM2'],'tuftCount':tuft_count,'bladeCount':blade_count,'grassChunkCount':len(chunks),'detailRadiusM':40,'groundTriangles':len(faces),'bladeTriangles':blade_count*3,'removedGrassObjects':removed,'unchangedNonGrassObjects':len(protected_before),'nonGrassFingerprintsEqual':True,'protectedFingerprint':hashlib.sha256(json.dumps(protected_before,sort_keys=True).encode()).hexdigest(),'glbBytes':(OUT/'cityhall.glb').stat().st_size,'glbSha256':hashlib.sha256((OUT/'cityhall.glb').read_bytes()).hexdigest(),'normalMap':'not used; normals from authored 3D blades and gently varied ground mesh','changes':'grass only; original buildings, pavement, trees, lighting and camera kept'}
(ROOT/'reports/GRASS_UPGRADE.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
args=sys.argv[sys.argv.index('--')+1:] if '--'in sys.argv else []
if '--preview' in args:
    scene.render.resolution_x=1200;scene.render.resolution_y=750;scene.cycles.samples=20
    scene.render.filepath=str(ROOT/'reports/grass-v1/after-overview-preview.jpg');bpy.ops.render.render(write_still=True)
print('GRASS_RESULT '+json.dumps(report))
