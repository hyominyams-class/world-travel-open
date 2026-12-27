"""Two small user-authorized Giza props: 15 credits each, under Egypt's 240 cap."""
import argparse,base64,importlib.util,json,time,hashlib,fcntl
from pathlib import Path
from urllib.request import urlopen
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/meshy/giza-props-v1'
def module(name,file):
 spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(file));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
transport=module('prop_transport','meshy_props.py');egypt=module('prop_budget','egypt_meshy.py')
COUNTS={'rubble':3500,'basket':4000}
def read(p):return json.loads(p.read_text())if p.exists()else None
def write(p,data):
 p.parent.mkdir(parents=True,exist_ok=True);tmp=p.with_suffix('.part');tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n');tmp.replace(p)
def main():
 parser=argparse.ArgumentParser();parser.add_argument('mode',choices=['submit','status','download']);parser.add_argument('items',nargs='*',choices=list(COUNTS));args=parser.parse_args()
 for slug in args.items or COUNTS:
  dest=OUT/slug;dest.mkdir(parents=True,exist_ok=True);task=dest/'task.json';record=read(task)
  if args.mode=='submit':
   with(ROOT/'assets-src/meshy/egypt-budget.lock').open('a+')as lock:
    fcntl.flock(lock,fcntl.LOCK_EX)
    if task.exists():print(json.dumps({'slug':slug,'status':'already-recorded','task':read(task)}));continue
    if egypt.budget()['reserved']+15>240:raise RuntimeError('Egypt project cap would be exceeded')
    reference=dest/'reference.png'
    if not reference.exists():raise RuntimeError('Reference not ready: '+slug)
    params={'ai_model':'meshy-t2','model_type':'smart-topology','target_polycount':COUNTS[slug],'should_texture':True,'texture_resolution':'2k','enable_pbr':True,'target_formats':['glb'],'multi_view_thumbnails':True}
    write(dest/'request.json',{**params,'image_file':str(reference.relative_to(ROOT)),'referenceSha256':hashlib.sha256(reference.read_bytes()).hexdigest(),'authorizedCredits':15})
    with task.open('x')as file:json.dump({'status':'SUBMITTING','reservedCredits':15,'startedAt':time.time()},file)
    try:reply=transport.api('image-to-3d',{**params,'image_url':'data:image/png;base64,'+base64.b64encode(reference.read_bytes()).decode()});write(task,{**reply,'reservedCredits':15});print(json.dumps({'slug':slug,'task':reply.get('result'),'reservedCredits':15,'budget':egypt.budget()}),flush=True)
    except Exception as error:print(json.dumps({'slug':slug,'status':'reconcile-before-resubmit','error':str(error)}));raise SystemExit(2)
   continue
  if not record or not record.get('result'):raise RuntimeError('Unresolved task; reconcile original request without duplication')
  result=transport.api('image-to-3d/'+record['result']);write(dest/'result.json',result);print(json.dumps({'slug':slug,**{k:result.get(k)for k in ['status','progress','consumed_credits','task_error']}}),flush=True)
  if args.mode=='download'and result.get('status')=='SUCCEEDED':
   urls={'model.glb':result.get('model_urls',{}).get('glb'),'preview.png':result.get('thumbnail_url')};urls.update({'preview-'+k+'.png':v for k,v in result.get('thumbnail_urls',{}).items()})
   for name,url in urls.items():
    if not url or(dest/name).exists():continue
    with urlopen(url,timeout=120)as response:data=response.read()
    tmp=(dest/name).with_suffix('.part');tmp.write_bytes(data);tmp.replace(dest/name);print(json.dumps({'slug':slug,'downloaded':name,'bytes':len(data)}),flush=True)
if __name__=='__main__':main()
