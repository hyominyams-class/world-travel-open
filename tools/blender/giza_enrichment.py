"""Place shared visitor props without adding missions or changing saved anchors."""
import bpy,json,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
def enrich(meta):
 manifest=ROOT/'public/assets/egypt/props-v1/manifest.json'
 if not manifest.exists():return meta
 data=json.loads(manifest.read_text());meta['gizaPropAssets']=data['assets'];placements=[];colliders=meta['colliders'];bounds=meta['walkBounds']
 routes=[[[-20,110],[-20,88],[22,71],[38,44],[-62,20],[-145,-40],[-10,-53],[-20,-61]],[[38,44],[95,64],[142,75]]]
 routes += [p.get('route')or[p['at'],p['at']]for p in meta['egyptResidents']]
 def distance(p,a,b):
  dx=b[0]-a[0];dz=b[1]-a[1];t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/max(.01,dx*dx+dz*dz)));return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)
 def clear(x,z,w,d,margin=0):return not any(abs(x-c['x'])<(w+c['width'])/2+margin and abs(z-c['z'])<(d+c['depth'])/2+margin for c in colliders)
 points=[(-36,111),(19,91),(-10,75),(39,93),(-12,37),(10,25),(-43,5),(-96,13),(-124,-42),(-164,-57),(43,-8),(108,17),(-198,16),(-188,-55),(-203,87),(126,30),(91,117),(-53,104)]
 for i,(x,z)in enumerate(points):
  scale=.85+(i%4)*.16;yaw=i*1.71;w=(abs(math.cos(yaw))*2.4+abs(math.sin(yaw))*1.7)*scale;d=(abs(math.sin(yaw))*2.4+abs(math.cos(yaw))*1.7)*scale
  if not clear(x,z,w,d,1):continue
  if any(distance((x,z),a,b)<math.hypot(w,d)/2+3 for route in routes for a,b in zip(route,route[1:])):continue
  placements.append({'id':f'eg_rubble_{i}','kind':'rubble','at':[x,0,z],'yaw':yaw,'scale':scale});colliders.append({'x':x,'z':z,'width':w,'depth':d})
 # One equipment basket on the existing counter, rather than cultural-looking
 # filler scattered beside the path. Its collider is the counter itself.
 placements.append({'id':'eg_prepare_basket','kind':'basket','at':[31.1,.9,59],'yaw':.35,'scale':.85})
 placements.append({'id':'eg_shade_canopy','kind':'canopy','at':[20.5,0,68.5],'yaw':0,'scale':1})
 # Existing post colliders stay; the new canopy replaces the visible roof/supports.
 for obj in list(bpy.context.scene.objects):
  if any(obj.name.startswith(prefix)for prefix in ['EG striped shop awning','EG shade post','EG shade cross beam','EG canopy rope binding']):bpy.data.objects.remove(obj,do_unlink=True)
 meta['gizaProps']=placements;meta['pyramidLods']={'match':'EG Pyramid Khufu Meshy','levels':[{'distance':320,'url':'/assets/egypt/landmarks/khufu-meshy-lod1.glb'},{'distance':550,'url':'/assets/egypt/landmarks/khufu-meshy-lod2.glb'}]};meta['gizaEnrichment']={'version':2,'sourceLedger':'data/sources/giza-enrichment-v1.json','sharedGeometryAndTextures':True,'noNewMandatoryActivities':True,'visitorSupplies':'Bottled water at preparation/rest counters; no scattered water jars'};return meta
