"""Authored hooked handle and dark shaft from the generated gameplay visual target."""
import bpy,math
for name in ['Umbrella curved handle']:
 ob=bpy.data.objects.get(name)
 if ob:bpy.data.objects.remove(ob,do_unlink=True)
def material(name,color,rough,metal=0):
 m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.use_nodes=True;bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal;return m
handle=material('UmbrellaHandle',(.018,.022,.018),.38)
shaft=material('UmbrellaShaft',(.045,.051,.046),.30,.75)
for name,mat in [('Contoured umbrella grip',handle),('Umbrella shaft',shaft)]:
 ob=bpy.data.objects.get(name)
 if ob:ob.data.materials.clear();ob.data.materials.append(mat)
data=bpy.data.curves.new('Hooked umbrella handle','CURVE');data.dimensions='3D';data.bevel_depth=.013;data.bevel_resolution=4;data.use_fill_caps=True
sp=data.splines.new('BEZIER');points=[(0,0,.018),(0,0,-.024),(-.023,0,-.056),(-.050,0,-.047),(-.053,0,-.008)];sp.bezier_points.add(len(points)-1)
for bp,co in zip(sp.bezier_points,points):bp.co=co;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
ob=bpy.data.objects.new('Umbrella curved handle',data);bpy.context.scene.collection.objects.link(ob);ob.parent=bpy.data.objects['HeldUmbrella'];ob.data.materials.append(handle)
bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob;bpy.ops.object.convert(target='MESH');ob.select_set(False)
