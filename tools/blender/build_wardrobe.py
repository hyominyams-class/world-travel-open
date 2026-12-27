"""blender -b -P tools/blender/build_wardrobe.py. Front is -Y, units are atlas panel heights."""
import bpy, math
from mathutils import Vector
from pathlib import Path
root=Path(__file__).resolve().parents[2]
out=root/'public/assets/travel/wardrobe'
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name,color):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=m.diffuse_color
    bs.inputs['Roughness'].default_value=.85
    return m

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=92,export_animations=False,export_cameras=False)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

def mesh(name,v,f,m,uv=None):
    data=bpy.data.meshes.new(name)
    data.from_pydata(v,[],f)
    data.materials.append(m)
    if uv:
        layer=data.uv_layers.new()
        for loop in data.loops:layer.data[loop.index].uv=uv[loop.vertex_index]
    for p in data.polygons:p.use_smooth=True
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    return obj

# Profiles are measured in the 627px concept quadrants, from collar to waist.
atlas=bpy.data.images.load(str(root/'data/sources/wardrobe-v1/atlas.png'))
fabric=material('Travel fabric',(.5,.5,.5))
nodes=fabric.node_tree.nodes
tex=nodes.new('ShaderNodeTexImage')
tex.image=atlas
fabric.node_tree.links.new(tex.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
profiles=[
 ('coat',[(15,57),(37,65),(70,65),(88,113),(115,132),(160,122),(243,105),(302,99),(405,125),(535,148),(592,149),(608,116)],[(105,115,16),(144,131,27),(220,151,39),(312,174,36),(437,202,35),(518,218,31),(537,218,22)]),
 ('parka',[(6,58),(28,93),(71,112),(95,105),(123,141),(179,127),(291,107),(363,125),(465,148),(584,157),(602,147)],[(124,130,13),(164,140,25),(275,165,41),(367,189,36),(473,207,39),(535,221,30)]),
 ('linen',[(21,45),(52,68),(78,129),(118,139),(223,107),(305,111),(416,134),(536,147),(574,114),(601,54)],[(89,122,12),(138,138,26),(277,168,37),(408,198,40),(484,209,34),(551,220,24)]),
 ('shell',[(11,40),(42,99),(88,111),(112,132),(172,125),(288,104),(398,122),(521,149),(580,149),(593,99)],[(121,124,14),(158,137,25),(258,162,36),(386,191,38),(504,211,35),(575,219,29)])]
for index,(name,body,arm) in enumerate(profiles):
    for side in [0,1,-1]:
        rows=arm if side else [(z,0,w) for z,w in body]
        n=36 if not side else 24
        v=[];f=[];uv=[]
        for a,b in zip(rows,rows[1:]):
            steps=math.ceil((b[0]-a[0])/7)
            for j in range(steps):
                z,x,r=[lo+(hi-lo)*j/steps for lo,hi in zip(a,b)]
                puff=math.sin(z*.11)**2 if not index else math.sin(z*.061)**2*.45
                for k in range(n):
                    angle=k*math.tau/n
                    u=math.sin(angle)
                    depth=math.cos(angle)
                    radius=r*(1-.035*puff)
                    px=313+side*x+u*radius
                    y=-depth*(radius*.99 if side else min(radius*.83,74))*(1+.11*puff+.018*math.sin(z*.16+u*3))
                    # Tuck the inside seam of the sleeve into the shoulder.
                    if side:y+=5
                    top=rows[0][0]
                    drop=(max(0,depth)**2)*max(0,1-(z-top)/78)*(30 if not side else 0)
                    v.append(((px-313-side*max(0,14-abs(z-200)*.07))/627,y/627,(313-z-drop)/627))
                    uv.append((((px-u*5 if side else px)+627*(index%2))/1254,1-(z+drop+627*(index//2))/1254))
        for i in range(0,len(v)-n,n):
            for j in range(n):
                k=(j+1)%n
                f.append((i+j,i+n+j,i+n+k,i+k))
        # Inset the collar and cuff linings.
        for start in [0,len(v)-n]:
            offset=len(v)
            cx=sum(v[start+j][0] for j in range(n))/n
            for j in range(n):
                x,y,z=v[start+j]
                v.append((cx+(x-cx)*.82,y*.82,z+(.055 if start else -.055)))
                uv.append(uv[start+j])
            for j in range(n):
                k=(j+1)%n
                face=(start+j,start+k,offset+k,offset+j)
                f.append(face[::-1] if start else face)
        mesh(name+['Body','Right','Left'][side],v,f,fabric,uv)
export('layers-v1')

# CC0 MakeHuman hand, converted to a wrist-relative grip. Keep the thumb mobile
# relative to the fingers by curving the phalanges progressively towards the palm.
bpy.ops.import_scene.gltf(filepath=str(root/'public/assets/travel/hands/open-hand-r-v1.glb'))
hand=bpy.data.objects['Anatomical hand R']
data=hand.data.copy()
for p in data.vertices:
    x,y,z=hand.matrix_world@p.co-Vector((.22,.58,-.245))
    bend=max(0,y-.096)
    p.co=(-z,-x+3.7*bend*bend,y-1.6*bend*bend)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
data.materials.clear()
data.materials.append(material('Skin',(.78,.405,.234)))
obj=bpy.data.objects.new('Palm',data)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
d=obj.modifiers.new('Hand LOD','DECIMATE')
d.ratio=.38
bpy.ops.object.modifier_apply(modifier=d.name)
for label,top,bottom,r1,r2,m in [('Wrist',.027,-.11,.032,.046,material('Arm',(.78,.405,.234))),('Rib',-.006,-.044,.045,.052,material('Trim',(.16,.24,.25)))]:
    bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=r2,radius2=r1,depth=top-bottom,location=(0,0,(top+bottom)/2))
    ob=bpy.context.object
    ob.name=label
    ob.data.materials.append(m)
    for p in ob.data.polygons:p.use_smooth=True
    mod=ob.modifiers.new('Round seam','BEVEL')
    mod.width=.004
    mod.segments=3
# Quilted forearms with gathered fabric just above the knit cuff.
v=[];f=[];n=40
for i in range(76):
    length=.028+(.007*i if i<=60 else .42+(i-60)*.058)
    for j in range(n):
        angle=j*math.tau/n
        seam=math.sin(length*49+.47*math.sin(3*angle+length*29))**2
        radius=.046+.046*(1-math.exp(-length*4))+.007*seam
        radius+=.002*math.sin(angle*8+length*30)
        v.append((math.sin(angle)*radius,-math.cos(angle)*radius,-length))
        if i:
            a=(i-1)*n+j;b=(i-1)*n+(j+1)%n
            f.append((a,a+n,b+n,b))
mesh('Cuff',v,f,material('Cuff',(.04,.09,.11)))
# Fingered glove shell, inset wrist band, padded fingertips.
glove=obj.copy()
glove.data=obj.data.copy()
bpy.context.collection.objects.link(glove)
glove.name='Knit'
for vert in glove.data.vertices:vert.co+=vert.normal*.0026
glove.data.materials.clear()
glove.data.materials.append(material('Wool',(.045,.08,.12)))
# Bend from the knuckles along an arc. Thumb opposes the fingertips.
for model in [obj,glove]:
    model.shape_key_add(name='Rest')
    curl=model.shape_key_add(name='Grip')
    for point in curl.data:
        x,y,z=point.co
        if x<-.044 and z<.135:
            point.co.x+=max(0,z-.04)*.30
            point.co.y+=max(0,z-.045)*.26
        elif z>.093:
            angle=(z-.093)*18
            point.co.y+=(1-math.cos(angle))*.041
            point.co.z=.093+math.sin(angle)*.052
export('grip-v1')
