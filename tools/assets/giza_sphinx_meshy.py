"""One user-authorized 30-credit Sphinx candidate; ambiguous submissions never retry.
Uses the separately authorized additional 120-credit landmark budget, original result and generated reference.
"""
import argparse,base64,importlib.util,json,time,hashlib,fcntl
from pathlib import Path
from urllib.request import urlopen
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/meshy/giza-sphinx-v1';OUT.mkdir(parents=True,exist_ok=True)
def module(name,file):
 spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(file));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
transport=module('khufu_transport','meshy_props.py');egypt=module('khufu_budget','egypt_meshy.py')
PARAMS={'ai_model':'meshy-7.1','model_type':'standard','geometry_resolution':'standard','should_texture':True,'texture_resolution':'4k','enable_pbr':True,'should_remesh':True,'topology':'triangle','target_polycount':60000,'save_pre_remeshed_model':True,'image_enhancement':False,'target_formats':['glb'],'multi_view_thumbnails':True,'texture_prompt':'Present-day Great Sphinx of Giza carved in pale sandy beige limestone. Severely weathered human pharaoh face, missing nose and beard, nemes headdress; elongated reclining lion body and two long straight forepaws. Erosion layers on original bedrock and smaller restoration blocks on paws. Matte rough stone, no gold, paint, text, walls, landscape or pyramids. Neutral albedo without baked sunlight or shadows. Preserve complete distinctive Sphinx anatomy and geometry from the reference.'}
def read(file):return json.loads(file.read_text())if file.exists()else None
def write(file,value):
 tmp=file.with_suffix('.part');tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n');tmp.replace(file)
def main():
 parser=argparse.ArgumentParser();parser.add_argument('mode',choices=['submit','status','download']);args=parser.parse_args();task=OUT/'task.json';record=read(task)
 if args.mode=='submit':
  with (ROOT/'assets-src/meshy/egypt-budget.lock').open('a+')as lock:
   fcntl.flock(lock,fcntl.LOCK_EX)
   if task.exists():print(json.dumps({'status':'already-recorded','task':read(task)}));return
   if sum((read(p)or{}).get('reservedCredits',30)for p in (ROOT/'assets-src/meshy').glob('giza-sphinx-*/task.json'))+30>120:raise RuntimeError('Additional landmark cap would be exceeded')
   reference=OUT/'reference.png'
   if not reference.exists():raise RuntimeError('Reference not ready')
   write(OUT/'request.json',{**PARAMS,'image_file':str(reference.relative_to(ROOT)),'referenceSha256':hashlib.sha256(reference.read_bytes()).hexdigest(),'authorizedCredits':30})
   write(OUT/'balance-before.json',transport.api('balance'))
   with task.open('x')as file:json.dump({'status':'SUBMITTING','reservedCredits':30,'startedAt':time.time()},file)
   try:
    reply=transport.api('image-to-3d',{**PARAMS,'image_url':'data:image/png;base64,'+base64.b64encode(reference.read_bytes()).decode()});write(task,reply);print(json.dumps({'task':reply.get('result'),'reservedCredits':30,'additionalBudget':{'limit':120,'reserved':30}}))
   except Exception as error:
    print(json.dumps({'status':'reconcile-before-resubmit','error':str(error)}));raise SystemExit(2)
  return
 if not record or not record.get('result'):raise RuntimeError('No resolved task; reconcile the original request, never duplicate')
 result=transport.api('image-to-3d/'+record['result']);write(OUT/'result.json',result)
 print(json.dumps({key:result.get(key)for key in ['id','status','progress','consumed_credits','task_error']}),flush=True)
 if args.mode=='download'and result.get('status')=='SUCCEEDED':
  urls={'model.glb':result.get('model_urls',{}).get('glb'),'preview.png':result.get('thumbnail_url'),'model-before-remesh.glb':result.get('model_urls',{}).get('pre_remeshed_glb')}
  urls.update({'preview-'+name+'.png':url for name,url in result.get('thumbnail_urls',{}).items()})
  for name,url in urls.items():
   if not url or(OUT/name).exists():continue
   with urlopen(url,timeout=120)as response:data=response.read()
   tmp=(OUT/name).with_suffix('.part');tmp.write_bytes(data);tmp.replace(OUT/name);print(json.dumps({'downloaded':name,'bytes':len(data)}),flush=True)
  write(OUT/'balance-after.json',transport.api('balance'))
if __name__=='__main__':main()
