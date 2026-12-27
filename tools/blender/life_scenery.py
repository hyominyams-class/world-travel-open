"""Original, fictional residential surroundings and a return-stop shelter, in metres.
Uses the existing life-place modelling helpers; no external photograph is exported.
"""
import math

def materials(p):
 for name,color,rough,metal in [
  ('ResidencePlaster',(.62,.60,.54),.9,0),('ResidenceWarm',(.46,.44,.39),.85,0),
  ('ResidenceStone',(.29,.31,.29),.83,0),('ResidenceFrame',(.19,.23,.23),.35,.55),
  ('ResidenceWindows',(.19,.27,.30),.22,.18),('ResidenceRecess',(.062,.082,.09),.88,0),
  ('ShelterFrame',(.12,.17,.17),.45,.65),('ShelterRoof',(.24,.30,.28),.62,.3),
  ('ShelterWood',(.34,.23,.13),.72,0),('ShelterBase',(.38,.40,.37),.87,0),
  ('ShelterGlass',(.69,.81,.81),.13,0),('CourtyardLeaf',(.15,.22,.12),.96,0),
  ('CourtyardBark',(.22,.19,.14),.95,0),('CourtyardPaving',(.45,.46,.42),.91,0),
 ]:p.material(name,color,rough,metal)
 glass=p.M['ShelterGlass'];bs=glass.node_tree.nodes.get('Principled BSDF');bs.inputs['Alpha'].default_value=.18;glass.surface_render_method='DITHERED';glass.diffuse_color=(.69,.81,.81,.18)
 windows=p.M['ResidenceWindows'].node_tree.nodes.get('Principled BSDF');windows.inputs['Emission Color'].default_value=(.12,.09,.055,1);windows.inputs['Emission Strength'].default_value=.18

def apartment_exterior(p):
 base=-5.6
 # Foreground courtyard anchors the height of the home before the taller background blocks.
 p.box('Scenery courtyard',(0,28,base-.15),(85,65,.3),'CourtyardPaving',.03)
 for x in [-7.5,7.5]:
  p.box('Scenery planter',(x,9,base+.32),(1.3,7,.64),'ResidenceStone',.03)
  for y in [7,9,11]:
   p.cyl('Scenery tree trunk',(x,y,base+1.6),.10,2.6,'CourtyardBark',12)
   for dx,dy,dz,r in [(-.45,0,2.9,.8),(.35,.1,3.3,1.0),(0,-.25,3.9,.82)]:
    p.sphere('Scenery tree crown',(x+dx,y+dy,base+dz),(r,r*.82,r*.7),'CourtyardLeaf')
 # Recessed windows, balcony slabs, parapets and service cores make each facade read at eye level.
 for block,(x,y,w,depth,floors) in enumerate([(-10,22,9,8,6),(8.5,29,12,9,9),(-2,52,16,11,12),(24,57,12,10,14),(-29,62,13,10,11)]):
  h=floors*2.9;material='ResidencePlaster' if block%2==0 else 'ResidenceWarm'
  p.box('Scenery residential volume',(x,y,base+h/2),(w,depth,h),material,.025)
  front=y-depth/2
  p.box('Scenery stone plinth',(x,front-.05,base+.7),(w+.10,.16,1.4),'ResidenceStone',.015)
  bays=max(2,round(w/2.9));spacing=(w-.8)/bays
  for level in range(floors):
   z=base+level*2.9
   p.box('Scenery floor joint',(x,front-.02,z+.14),(w,.06,.055),'ResidenceStone',.005)
   for bay in range(bays):
    cx=x-w/2+.4+spacing*(bay+.5);ww=spacing*.70
    p.box('Scenery window shadow',(cx,front-.032,z+1.55),(ww+.15,.09,1.82),'ResidenceRecess',.008)
    p.box('Scenery window glazing',(cx,front-.091,z+1.55),(ww,.018,1.64),'ResidenceWindows',.004)
    for dx in [-ww/2,0,ww/2]:p.box('Scenery recessed window mullion',(cx+dx,front-.15,z+1.55),(.055,.15,1.74),'ResidenceFrame',.005)
    for zz in [z+.7,z+2.4]:p.box('Scenery window transom',(cx,front-.15,zz),(ww+.075,.15,.055),'ResidenceFrame',.005)
    p.box('Scenery projecting sill',(cx,front-.21,z+.66),(ww+.22,.40,.085),'ResidencePlaster',.008)
    if bay%2==0 and level<7:
     p.box('Scenery balcony slab',(cx,front-.48,z+.29),(ww+.45,.98,.12),material,.012)
     p.box('Scenery balcony top rail',(cx,front-.90,z+1.17),(ww+.42,.045,.045),'ResidenceFrame',.006)
     for j in range(7):p.box('Scenery balcony picket',(cx-ww/2+j*ww/6,front-.90,z+.76),(.025,.035,.76),'ResidenceFrame',.003)
  for yy in [y-depth/2,y+depth/2]:p.box('Scenery roof parapet',(x,yy,base+h+.27),(w+.2,.18,.54),material,.016)
  for xx in [x-w/2,x+w/2]:p.box('Scenery roof parapet',(xx,y,base+h+.27),(.18,depth,.54),material,.016)
  p.box('Scenery rooftop stairwell',(x+w*.17,y+.8,base+h+1.15),(2.5,3,2.3),'ResidenceStone',.025)
  p.box('Scenery rooftop vent',(x-w*.22,y,base+h+.35),(1.1,1.1,.7),'ResidenceFrame',.025)
  p.cyl('Scenery rain downpipe',(x-w/2+.18,front-.14,base+h/2),.052,h,'ResidenceFrame',12)

def return_shelter(p):
 rx=36.2;ry=-82.4;ground=.22
 p.box('Return shelter paving',(rx+1.7,ry,ground-.045),(3.25,4.1,.09),'ShelterBase',.015)
 # Open front faces the return approach; the thin rear and side glass do not block the entrance.
 for yy in [ry-1.57,ry+1.57]:
  for xx in [rx+.65,rx+2.95]:
   p.box('Return shelter column',(xx,yy,ground+1.20),(.075,.075,2.4),'ShelterFrame',.008)
   p.box('Return shelter base plate',(xx,yy,ground+.014),(.21,.21,.028),'ShelterFrame',.006)
   for dx in [-.065,.065]:
    for dy in [-.065,.065]:p.cyl('Return shelter anchor',(xx+dx,yy+dy,ground+.035),.014,.022,'ShelterFrame',8)
 p.box('Return shelter roof',(rx+1.8,ry,ground+2.47),(2.95,3.6,.105),'ShelterRoof',.025)
 for yy in [ry-1.50,ry,ry+1.50]:p.box('Return shelter roof bearer',(rx+1.8,yy,ground+2.39),(2.5,.055,.09),'ShelterFrame',.008)
 p.box('Return shelter fascia',(rx+.33,ry,ground+2.51),(.065,3.62,.20),'ShelterFrame',.009)
 p.box('Return shelter rear glass',(rx+2.94,ry,ground+1.30),(.012,3.0,1.92),'ShelterGlass',0)
 p.box('Return shelter side glass',(rx+1.95,ry-1.565,ground+1.30),(1.9,.012,1.92),'ShelterGlass',0)
 for zz in [ground+.39,ground+2.26]:
  p.box('Return shelter glass channel',(rx+2.94,ry,zz),(.05,3.1,.045),'ShelterFrame',.004)
 for yy in [ry-.76,ry+.76]:p.box('Return shelter glass mullion',(rx+2.91,yy,ground+1.33),(.05,.04,1.91),'ShelterFrame',.004)
 # A slim visual stripe signals transparent glass without fabricated transit instructions.
 p.box('Return shelter glass band',(rx+2.925,ry,ground+1.15),(.008,3.0,.035),'ResidencePlaster',0)
 for i in range(5):
  p.box('Return shelter seat slat',(rx+2.01+i*.10,ry,ground+.46),(.085,2.45,.046),'ShelterWood',.007)
 for i in range(4):
  ob=p.box('Return shelter back slat',(rx+2.53+i*.012,ry,ground+.64+i*.10),(.045,2.45,.084),'ShelterWood',.007);ob.rotation_euler.y=-.12
 for yy in [ry-1.02,ry+1.02]:
  p.box('Return shelter bench foot',(rx+2.25,yy,ground+.21),(.08,.07,.42),'ShelterFrame',.008)
  p.box('Return shelter bench crossbar',(rx+2.26,yy,ground+.40),(.55,.055,.055),'ShelterFrame',.005)
  p.tube('Return shelter armrest',[(rx+1.98,yy,ground+.48),(rx+1.98,yy,ground+.68),(rx+2.43,yy,ground+.68),(rx+2.50,yy,ground+.56)],.020,'ShelterFrame')
 p.tube('Return shelter drain',[(rx+3.0,ry+1.57,ground+2.5),(rx+3.08,ry+1.57,ground+2.28),(rx+3.08,ry+1.57,ground+.14),(rx+3.22,ry+1.57,ground+.06)],.034,'ShelterFrame')
 # Runtime localizes the existing return label on this panel.
 p.box('Return shelter sign backing',(39.20,ry,2.0),(.09,2.08,.46),'ShelterFrame',.015)
