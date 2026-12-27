"""Seven approved Singapore candidates, at most one paid request per recorded item.
Submission uncertainty never causes a duplicate request. No automatic regeneration.
"""
import base64, hashlib, importlib.util, json, sys
from pathlib import Path
from urllib.request import urlopen
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets-src/meshy/singapore-v1';OUT.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('existing_meshy',Path(__file__).with_name('meshy_props.py'));api_module=importlib.util.module_from_spec(spec);spec.loader.exec_module(api_module)
ITEMS={
 'merlion':('merlion-studio-v2',20000,8.6),
 'rain-tree':('rain-tree-samanea-saman-studio-v1',16000,12),
 'buttress-tree':('lowland-rainforest-buttress-tree-studio-v1',18000,18),
 'palm':('tropical-palm-studio-v1',12000,10),
 'broadleaf-shrub':('tropical-broadleaf-understory-shrub-studio-v1',9000,1.5),
 'fern':('tropical-fern-clump-studio-v1',9000,1.2),
 'curry-puff':('singapore-curry-puff-studio-v1',6000,.16),
}
PARAMS={'ai_model':'meshy-7.1','model_type':'standard','geometry_resolution':'standard','should_texture':True,'texture_resolution':'2k','enable_pbr':True,'should_remesh':True,'topology':'triangle','save_pre_remeshed_model':True,'image_enhancement':False,'target_formats':['glb']}
def main():
 mode=sys.argv[1]
 if mode=='balance':print(json.dumps(api_module.api('balance')));return
 manifest={'model':PARAMS,'approvedCount':7,'estimatedCreditsPerItem':30,'estimatedTotalCredits':210,'items':[]}
 for slug,(ref,count,height) in ITEMS.items():
  image=ROOT/f'assets-src/references/singapore/generated/{ref}.png';dest=OUT/slug;dest.mkdir(exist_ok=True)
  item={'slug':slug,'reference':str(image.relative_to(ROOT)),'referenceSha256':hashlib.sha256(image.read_bytes()).hexdigest(),'targetPolycount':count,'heightM':height};manifest['items'].append(item)
  record=dest/'task.json'
  if mode=='prepare':continue
  if mode=='submit':
   if record.exists():print(slug,'record exists; no new request',flush=True);continue
   (dest/'request.json').write_text(json.dumps({**PARAMS,'target_polycount':count,'image_file':item['reference']},indent=2))
   with record.open('x') as f:json.dump({'status':'SUBMITTING'},f)
   result=api_module.api('image-to-3d',{**PARAMS,'target_polycount':count,'image_url':'data:image/png;base64,'+base64.b64encode(image.read_bytes()).decode()});record.write_text(json.dumps(result));print(slug,result.get('result'),flush=True)
  elif mode in ('status','download'):
   if not record.exists():print(slug,'not-submitted');continue
   task=json.loads(record.read_text()).get('result')
   if not task:print(slug,'reconcile-before-resubmit');continue
   result=api_module.api('image-to-3d/'+task);(dest/'result.json').write_text(json.dumps(result,indent=2));print(slug,result.get('status'),result.get('progress'),result.get('consumed_credits'),flush=True)
   if mode=='download' and result.get('status')=='SUCCEEDED':
    for name,url in [('model.glb',result.get('model_urls',{}).get('glb')),('preview.png',result.get('thumbnail_url'))]:
     if url and not (dest/name).exists():
      with urlopen(url,timeout=120) as r:body=r.read()
      (dest/(name+'.part')).write_bytes(body);(dest/(name+'.part')).replace(dest/name)
 (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
if __name__=='__main__':main()
