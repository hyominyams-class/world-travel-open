"""Submit once, then poll/download the authorized character. Never stores API keys."""
import base64,json,os,re,sys,urllib.request,urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets-src/characters/korean-woman-30s-v1'
source=Path(os.environ.get('MESHY_ENV_FILE','.env'))
key=os.environ.get('MESHY_API_KEY')
if not key:
 m=re.search(r'^\s*(?:export\s+)?MESHY_API_KEY\s*=\s*(.+)$',source.read_text(),re.M)
 key=m[1].strip().strip('\"\'')
def api(path,body=None):
 req=urllib.request.Request('https://api.meshy.ai/openapi/v1/'+path,data=json.dumps(body).encode() if body is not None else None,headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'})
 try:
  with urllib.request.urlopen(req,timeout=90) as r:return json.load(r)
 except urllib.error.HTTPError as e:
  print('Meshy HTTP error:',e.code);sys.exit(2)
state=OUT/'meshy-task.json'
if sys.argv[1]=='submit':
 if state.exists():raise SystemExit('Task already recorded; use status.')
 params={'ai_model':'meshy-7','model_type':'standard','should_texture':True,'enable_pbr':True,'texture_resolution':'2k','should_remesh':True,'topology':'quad','target_polycount':30000,'save_pre_remeshed_model':True,'pose_mode':'a-pose','image_enhancement':False,'target_formats':['glb','fbx'],'multi_view_thumbnails':True}
 (OUT/'meshy-request.json').write_text(json.dumps({'endpoint':'https://api.meshy.ai/openapi/v1/image-to-3d','image_file':'reference-front.png',**params},indent=2))
 # Marker prevents accidental repeat charge after ambiguous network failure.
 state.write_text(json.dumps({'status':'SUBMITTING'}))
 params['image_url']='data:image/png;base64,'+base64.b64encode((OUT/'reference-front.png').read_bytes()).decode()
 r=api('image-to-3d',params)
 state.write_text(json.dumps(r,indent=2));print(json.dumps(r))
else:
 task=json.loads(state.read_text()).get('result')
 if not task:raise SystemExit('Submission needs manual reconciliation; do not resubmit.')
 r=api('image-to-3d/'+task)
 (OUT/'meshy-result.json').write_text(json.dumps(r,indent=2))
 print(json.dumps({k:r.get(k) for k in ['id','status','progress','consumed_credits','task_error']}))
 if r.get('status')=='SUCCEEDED' and sys.argv[1]=='download':
  files={}
  for fmt,url in r.get('model_urls',{}).items():
   if url:files['model-original.glb' if fmt=='pre_remeshed_glb' else 'model.'+fmt]=url
  if r.get('thumbnail_url'):files['preview.png']=r['thumbnail_url']
  for view,url in r.get('thumbnail_urls',{}).items():
   if url:files['preview-'+view+'.png']=url
  for i,t in enumerate(r.get('texture_urls',[])):
   for kind,url in t.items():
    if url:files[f'texture-{i}-{kind}.png']=url
  for name,url in files.items():
   dest=OUT/name
   if not dest.exists():
    with urllib.request.urlopen(url,timeout=90) as response:dest.write_bytes(response.read())
   print(name,dest.stat().st_size)
