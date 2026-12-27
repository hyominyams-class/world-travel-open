"""Preserve existing outlines; author inset civic glazing, one residential prototype and three shop displays."""
import bpy,bmesh,json,math,importlib.util,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'output/architecture-b4';SRC=ROOT/'assets-src/blender/architecture-quality-v1'
spec=importlib.util.spec_from_file_location('parts',Path(__file__).with_name('build_life_places.py'));p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
def init():
 p.init();p.material('ARCH civic metal',(.22,.28,.29),.28,.8)
 p.material('ARCH reveal',(.075,.095,.105),.9)
 p.material('ARCH residential render',(.59,.575,.53),.88)
 p.material('ARCH porcelain',(.59,.58,.53),.6)
 p.material('ARCH shop wood',(.31,.205,.12),.63)
 p.material('ARCH shop textile',(.26,.34,.29),.93)
 p.material('ARCH shop ceramic',(.64,.55,.40),.32)
 for state,value in [('off',0),('dim',.08),('bright',.24)]:
  m=p.material('ARCH room '+state,(.29,.30,.275),.9);bs=p.M['ARCH room '+state].node_tree.nodes.get('Principled BSDF');bs.inputs['Emission Color'].default_value=(1,.74,.46,1);bs.inputs['Emission Strength'].default_value=value
 p.material('ARCH civic glazing',(.15,.25,.28),.17,0)
 p.material('ARCH clear pane',(.52,.61,.62),.14,0);m=p.M['ARCH clear pane'];bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Alpha'].default_value=.24;m.diffuse_color=(*m.diffuse_color[:3],.24);m.surface_render_method='DITHERED'
def export(name,details):
 if '--only-shops' in sys.argv and name!='myeongdong-three-shops':return
 for ob in bpy.context.scene.objects:
  if ob.type=='CURVE':ob.data.resolution_u=1;ob.data.bevel_resolution=1
 for ob in list(bpy.context.scene.objects):
  if ob.type=='MESH' and ob.data.materials:
   uv=ob.data.uv_layers.active or ob.data.uv_layers.new(name='UVMap')
   for poly in ob.data.polygons:
    axes=(0,2) if abs(poly.normal.y)>.5 else (1,2) if abs(poly.normal.x)>.5 else (0,1)
    for loop in poly.loop_indices:
     q=ob.matrix_world@ob.data.vertices[ob.data.loops[loop].vertex_index].co;uv.data[loop].uv=(q[axes[0]],q[axes[1]])
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(name+'.blend')))
 groups={}
 for ob in list(bpy.context.scene.objects):
  if ob.type in ('MESH','CURVE') and ob.data.materials:groups.setdefault(ob.data.materials[0].name,[]).append(ob)
 for mat,obs in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in obs:o.select_set(True)
  bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.convert(target='MESH');bpy.ops.object.join();o=bpy.context.object;o.name=name+'__'+mat
  bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free()
 bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',export_yup=True,export_apply=True,export_tangents=False,export_animations=False,export_lights=False,export_cameras=False)
 (OUT/(name+'.json')).write_text(json.dumps(details,indent=2)+'\n')
init()
profile=[(20.8,.3),(20.5,5),(18.6,10),(15.4,15),(12.2,20),(10.4,25),(11.6,29),(16.5,33),(24,36.1),(34,38.4),(46,39),(58,36.5),(64,31)]
def point(i,j):
 x=-6+i*2.22;yy,zz=profile[j];edge=abs((x-47.28)/53.28);return Vector((5+(x-5)*.78,yy+edge**4*4,zz*(1-.035*edge**2)))
for i in range(48):
 for j in range(12):
  a,b,c,d=point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)
  normal=(b-a).cross(d-a).normalized()
  # Profile runs upward from the plaza: its outward surface normal faces south.
  if j<5 and normal.y>0:normal=-normal
  if j>=5 and normal.z<0:normal=-normal
  center=(a+b+c+d)/4
  corners=[center+(v-center)*.975-normal*.055 for v in (a,b,c,d)]
  p.mesh('Civic inset glass',corners,[(0,1,2,3)],'ARCH civic glazing')
  # A dark gasket follows the actual compound-curved panel edges, behind existing mullions.
  for v,w in zip(corners,corners[1:]+corners[:1]):p.tube('Civic gasket',[v-normal*.018,w-normal*.018],.018,'ARCH reveal')
  # Mid-panel transom subdivides the tall existing bays without changing the profile.
  e,f=(a+d)/2,(b+c)/2;p.tube('Civic transom',[e,f],.026,'ARCH civic metal')
export('civic-curve',{'panels':576,'depthM':.055,'sourceProfile':'tools/blender/build_cityhall.py:new_hall','outlineUnchanged':True,'notes':'Existing perimeter/frame geometry remains. Opaque dielectric glazing avoids overlapping transparency across the whole civic shell.'})
init()
x,y,w,depth,floors=-10,22,9,8,6;base=-5.6;front=18;h=floors*2.9;spacing=(w-.8)/3;ww=spacing*.7
p.box('Residential rear mass',(x,y+.4,base+h/2),(w,depth-.8,h),'ARCH residential render',.01)
# Actual openings in the front 0.8m of the existing volume.
left=x-w/2
for bay in range(3):
 cx=x-w/2+.4+spacing*(bay+.5);lo=cx-ww/2-.075;hi=cx+ww/2+.075
 p.box('Residential pier',((left+lo)/2,front+.4,base+h/2),(lo-left,.8,h),'ARCH residential render',.006);left=hi
 for level in range(floors):
  z=base+level*2.9;bottom=z+(.12 if bay==1 and level==0 else .64);top=z+2.46
  p.box('Residential lower spandrel',(cx,front+.4,(z+bottom)/2),(ww+.15,.8,bottom-z),'ARCH residential render',.006)
  p.box('Residential upper spandrel',(cx,front+.4,(top+z+2.9)/2),(ww+.15,.8,z+2.9-top),'ARCH residential render',.006)
  p.box('Residential inner room',(cx,front+.69,z+1.55),(ww+.14,.04,1.82),'ARCH room '+['off','dim','bright'][(bay+level//2)%3],.001)
  p.box('Residential glass',(cx,front-.091,z+(1.25 if bay==1 and level==0 else 1.55)),(ww,.018,2.22 if bay==1 and level==0 else 1.64),'ARCH clear pane',.001)
  if (bay+level)%3==1:p.box('Residential curtain',(cx+ww*.19,front+.36,z+1.6),(ww*.56,.035,1.6),'ARCH shop textile',.002)
p.box('Residential right pier',((left+x+w/2)/2,front+.4,base+h/2),(x+w/2-left,.8,h),'ARCH residential render',.006)
# Ground floor entry is fitted to an existing first-floor window opening, not a new gameplay portal.
for side in [-1,1]:
 p.box('Residential entrance jamb',(x+side*(ww/2+.035),front-.15,base+1.23),(.055,.15,2.22),'ARCH civic metal',.004)
 p.box('Residential entrance pull',(x+side*.17,front-.24,base+1.15),(.025,.055,.38),'ARCH civic metal',.003)
 lo=x-w/2 if side<0 else x+ww/2+.1;hi=x-ww/2-.1 if side<0 else x+w/2
 p.box('Residential plinth sides',((lo+hi)/2,front-.05,base+.7),(hi-lo,.16,1.4),'ARCH residential render',.006)
p.box('Residential entry threshold',(x,front-.15,base+.075),(ww+.2,.45,.15),'ARCH porcelain',.004)
p.box('Residential entrance canopy',(x,front-.65,base+2.63),(2.65,1.45,.10),'ARCH civic metal',.015)
export('residential-prototype',{'id':'authored-residence-0','bounds':[-14.5,-5.5,-26,-18],'windows':18,'base':base,'height':h,'preserved':'existing balconies, sills, roof, frames, courtyard, apartment room and gameplay entrances','scope':'first existing residential block; authored, not a surveyed building'})
init()
upper_windows=[]
shops=[(5,19.15,5.5,4.78,'ceramics'),(6,14.3,4.2,5.18,'coffee'),(7,9.1,6.2,4.78,'textiles')]
for idx,z,w,front,kind in shops:
 y=-z
 height={5:18,6:9,7:15}[idx];wallmat={5:'stone',6:'oak',7:'wall'}[idx]
 start=y-w/2;end=y+w/2;opening=w*.30
 p.box('Shop upper rear mass',(front+3.92,y,(height+3.25)/2),(6.2,w-.10,height-3.25),wallmat,.008)
 cursor=start+.05
 for bay,fraction in enumerate([.24,.70]):
  cy=start+w*fraction;lo=cy-opening/2;hi=cy+opening/2
  p.box('Shop upper pier',(front+.42,(cursor+lo)/2,(height+3.25)/2),(.8,lo-cursor,height-3.25),wallmat,.006);cursor=hi
  low=3.25
  for floor in range(1,int(height/3)):
   center=min(3+floor*2.8,height-.95);bottom=center-.825;top=center+.825
   assert top<height and bottom>low
   upper_windows.append({'shop':idx,'bay':bay,'floor':floor,'bottom':bottom,'top':top,'roof':height})
   p.box('Shop upper spandrel',(front+.42,cy,(low+bottom)/2),(.8,opening,bottom-low),wallmat,.006);low=top
   p.box('Shop upper inner room',(front+.70,cy,center),(.035,opening,1.65),'ARCH room '+['off','dim','bright'][(idx+floor+bay)%3],.001)
   p.box('Shop upper glazing',(front-.08,cy,center),(.018,w*.27,1.49),'ARCH clear pane',.001)
   for side in [-1,1]:
    p.box('Shop upper jamb',(front-.10,cy+side*(opening/2-((opening-w*.27)/2+.005)/2),center),(.15,(opening-w*.27)/2+.005,1.65),'ARCH civic metal',.004)
    p.box('Shop upper transom',(front-.10,cy,center+side*.7825),(.15,opening,.085),'ARCH civic metal',.004)
   p.box('Shop upper mullion',(front-.12,cy,center),(.12,.035,1.59),'ARCH civic metal',.003)
   if (idx+bay+floor)%3==1:p.box('Shop upper curtain',(front+.35,cy+opening*.18,center),(.025,opening*.5,1.56),'ARCH shop textile',.003)
  p.box('Shop upper cap',(front+.42,cy,(low+height)/2),(.8,opening,height-low),wallmat,.006)
 p.box('Shop upper end pier',(front+.42,(cursor+end-.05)/2,(height+3.25)/2),(.8,end-.05-cursor,height-3.25),wallmat,.006)
 # Existing back wall is 0.6m behind the front. Keep every new item inside that display bay.
 p.box('Shop display floor',(front+.27,y,.12),(.54,w-.5,.065),'ARCH porcelain',.006)
 for end in [-1,1]:p.box('Shop jamb',(front+.18,y+end*(w/2-.21),1.45),(.4,.075,2.72),'ARCH civic metal',.005)
 for zz in [.9,1.55]:p.box('Shop display ledge',(front+.28,y-w*.19,zz),(.43,w*.5,.045),'ARCH shop wood',.006)
 for k in range(5):
  yy=y-w*.38+k*w*.09
  if kind=='ceramics':p.lathe('Ceramic display',(front+.26,yy,.94),[(.07,0),(.115,.1),(.08,.26),(.042,.34)],'ARCH shop ceramic',20)
  elif kind=='coffee':
   p.box('Coffee bags',(front+.25,yy,.99),(.15,.18,.22),'ARCH shop wood',.009)
   p.cyl('Coffee tins',(front+.24,yy,1.69),.065,.24,'ARCH civic metal',20)
  else:
   for layer in range(3):p.box('Folded textile',(front+.25,yy,.97+layer*.045),(.29,.22,.04),'ARCH shop textile',.007)
 # Continuous attached lintel/sill and a visible drip edge close the shopfront construction.
 p.box('Shop lintel',(front-.08,y,2.98),(.34,w-.24,.09),'ARCH civic metal',.008)
 p.box('Shop drip edge',(front-.25,y,3.43),(.50,w-.12,.055),'ARCH civic metal',.006)
export('myeongdong-three-shops',{'shops':[{'id':'authored-east-shop-'+str(i),'z':z,'width':w,'display':kind} for i,z,w,front,kind in shops],'existingDoorsAndSignsPreserved':True,'displayDepthM':.54,'upperWindows':upper_windows,'actualUpperOpenings':True})
