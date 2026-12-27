"""Authorized Egyptian candidates, capped at 240 credits; never resubmit an ambiguous task."""
import argparse,base64,hashlib,importlib.util,json,os,time
from pathlib import Path
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets-src/meshy/egypt-v1'
ITEMS={'camel':(24000,2.6),'date-palm':(16000,10.0),'olive-tree':(12000,4.5),'dates':(5000,.15),'ful':(8000,.22),'baladi':(5000,.18)}
PARAMS={'ai_model':'meshy-7.1','model_type':'standard','geometry_resolution':'standard','should_texture':True,'texture_resolution':'2k','enable_pbr':True,'should_remesh':True,'topology':'triangle','save_pre_remeshed_model':True,'image_enhancement':False,'target_formats':['glb'],'multi_view_thumbnails':True}
spec=importlib.util.spec_from_file_location('meshy_transport',Path(__file__).with_name('meshy_props.py'))
transport=importlib.util.module_from_spec(spec);spec.loader.exec_module(transport)

def read(path):return json.loads(path.read_text())if path.exists()else None
def write(path,value):
 path.parent.mkdir(parents=True,exist_ok=True)
 tmp=path.with_suffix(path.suffix+'.part');tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n');tmp.replace(path)
def requests():return list(OUT.glob('*/task.json'))+list((ROOT/'assets-src/meshy/giza-khufu-v1').glob('task.json'))+list((ROOT/'assets-src/meshy/giza-props-v1').glob('*/task.json'))
def budget():
 reserved=0;consumed=0
 for task in requests():
  result=read(task.with_name('result.json'))or{}
  consumed+=result.get('consumed_credits',0)or 0
  record=read(task)or{};reserved+=max(record.get('reservedCredits',30),result.get('consumed_credits',0)or 0)
 return {'limit':240,'reserved':reserved,'consumed':consumed,'requests':len(requests())}

def main():
 parser=argparse.ArgumentParser();parser.add_argument('mode',choices=['prepare','balance','submit','status','download','budget']);parser.add_argument('items',nargs='*');args=parser.parse_args()
 OUT.mkdir(parents=True,exist_ok=True)
 if args.mode=='balance':print(json.dumps(transport.api('balance')));return
 if args.mode=='budget':print(json.dumps(budget()));return
 selected=args.items or list(ITEMS)
 manifest={'version':1,'country':'eg','authorizedCredits':240,'baselineCredits':180,'model':PARAMS,'items':[]}
 for slug in selected:
  base=slug.split('-retry')[0]
  if base not in ITEMS:raise ValueError('Unknown authorized candidate: '+slug)
  faces,height=ITEMS[base];dest=OUT/slug;dest.mkdir(parents=True,exist_ok=True)
  ref=dest/'reference.png'
  if not ref.exists():
   source=ROOT/f'assets-src/references/egypt/models/{base}-studio-v1.png'
   if source.exists():ref.write_bytes(source.read_bytes())
  item={'id':'eg_'+base.replace('-','_'),'slug':slug,'reference':str(ref.relative_to(ROOT)),'targetPolycount':faces,'heightM':height,'referenceSha256':hashlib.sha256(ref.read_bytes()).hexdigest()if ref.exists()else None}
  manifest['items'].append(item);task=dest/'task.json'
  if args.mode=='prepare':continue
  if args.mode=='submit':
   if task.exists():print(json.dumps({'slug':slug,'status':'already-recorded','task':read(task)}),flush=True);continue
   if not ref.exists():print(json.dumps({'slug':slug,'status':'missing-reference'}),flush=True);continue
   if budget()['reserved']+30>240:raise RuntimeError('Authorized 240-credit cap reached')
   if '-retry'in slug and not (OUT/base/'task.json').exists():raise RuntimeError('Retry requires original task record')
   payload={**PARAMS,'target_polycount':faces}
   write(dest/'request.json',{**payload,'image_file':item['reference'],'referenceSha256':item['referenceSha256']})
   with task.open('x')as f:json.dump({'status':'SUBMITTING','reservedCredits':30,'startedAt':time.time()},f)
   try:
    result=transport.api('image-to-3d',{**payload,'image_url':'data:image/png;base64,'+base64.b64encode(ref.read_bytes()).decode()})
    write(task,result);print(json.dumps({'slug':slug,'task':result.get('result')}),flush=True)
   except Exception as e:print(json.dumps({'slug':slug,'status':'reconcile-before-resubmit','error':str(e)}),flush=True)
  elif args.mode in ('status','download'):
   record=read(task)
   if not record:print(json.dumps({'slug':slug,'status':'not-submitted'}),flush=True);continue
   task_id=record.get('result')
   if not task_id:print(json.dumps({'slug':slug,'status':'reconcile-before-resubmit'}),flush=True);continue
   result=transport.api('image-to-3d/'+task_id);write(dest/'result.json',result)
   print(json.dumps({'slug':slug,**{k:result.get(k)for k in ['status','progress','consumed_credits']}}),flush=True)
   if args.mode=='download'and result.get('status')=='SUCCEEDED':
    urls={'model.glb':result.get('model_urls',{}).get('glb'),'preview.png':result.get('thumbnail_url')}
    urls.update({'preview-'+view+'.png':url for view,url in result.get('thumbnail_urls',{}).items()})
    for name,url in urls.items():
     path=dest/name
     if url and not path.exists():
      with urlopen(url,timeout=120)as r:data=r.read()
      tmp=path.with_suffix(path.suffix+'.part');tmp.write_bytes(data);tmp.replace(path)
 existing=read(OUT/'manifest.json')or manifest
 by_slug={item['slug']:item for item in existing.get('items',[])};by_slug.update({item['slug']:item for item in manifest['items']})
 manifest['items']=list(by_slug.values());manifest['budget']=budget();write(OUT/'manifest.json',manifest)
if __name__=='__main__':main()
