"""One paid image-to-3D submission per authorized prop; resumable without retries."""
import base64, concurrent.futures, json, os, re, sys, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets-src/meshy/korea-props-v1'

def api(path, body=None):
    key = os.environ.get('MESHY_API_KEY')
    if not key:
        source = Path(os.environ.get('MESHY_ENV_FILE', '.env'))
        match = re.search(r'^\s*(?:export\s+)?MESHY_API_KEY\s*=\s*(.+)$', source.read_text(), re.M)
        if not match:
            raise RuntimeError('Meshy key unavailable')
        key = match[1].strip().strip('\"\'')
    req = urllib.request.Request('https://api.meshy.ai/openapi/v1/' + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise RuntimeError('Meshy HTTP ' + str(e.code)) from None

def process(item, mode):
    dest = OUT / item['slug']; dest.mkdir(exist_ok=True)
    task_file = dest / 'task.json'
    if mode == 'submit':
        if task_file.exists():
            return {'id': item['id'], 'status': 'already-recorded'}
        image = dest / 'reference.png'
        if not image.exists():
            return {'id': item['id'], 'status': 'missing-image'}
        params = dict(ai_model='meshy-7', model_type='standard', should_texture=True,
            enable_pbr=True, texture_resolution='2k', should_remesh=True,
            topology='triangle', target_polycount=12000 if 'hero-' in item['slug'] else 6000,
            image_enhancement=False, save_pre_remeshed_model=True, target_formats=['glb'],
            multi_view_thumbnails=True)
        (dest / 'request.json').write_text(json.dumps({**params, 'image_file': 'reference.png'}, indent=2))
        # Atomic exclusive marker BEFORE the paid request. Ambiguous failure requires reconciliation.
        with task_file.open('x') as f:
            json.dump({'status': 'SUBMITTING'}, f)
        params['image_url'] = 'data:image/png;base64,' + base64.b64encode(image.read_bytes()).decode()
        result = api('image-to-3d', params)
        task_file.write_text(json.dumps(result, indent=2))
        return {'id': item['id'], 'task': result.get('result')}
    if not task_file.exists():
        return {'id': item['id'], 'status': 'not-submitted'}
    task = json.loads(task_file.read_text()).get('result')
    if not task:
        return {'id': item['id'], 'status': 'reconcile-before-resubmit'}
    result = api('image-to-3d/' + task)
    (dest / 'result.json').write_text(json.dumps(result, indent=2))
    report = {'id': item['id'], **{k: result.get(k) for k in ['status', 'progress', 'consumed_credits']}}
    if mode == 'download' and result.get('status') == 'SUCCEEDED':
        urls = {'model.glb': result.get('model_urls', {}).get('glb'),
                'preview.png': result.get('thumbnail_url')}
        for view, url in result.get('thumbnail_urls', {}).items():
            urls['preview-' + view + '.png'] = url
        for name, url in urls.items():
            if url and not (dest / name).exists():
                with urllib.request.urlopen(url, timeout=120) as response:
                    data = response.read()
                (dest / (name + '.part')).write_bytes(data)
                (dest / (name + '.part')).replace(dest / name)
    return report

if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'balance':
        print(json.dumps(api('balance')))
        sys.exit()
    assert mode in ('submit', 'status', 'download')
    items = json.loads((OUT / 'manifest.json').read_text())['items']
    if len(sys.argv) > 2:
        items = [p for p in items if p['slug'] in sys.argv[2:]]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(process, item, mode): item for item in items}
        for future in concurrent.futures.as_completed(futures):
            try:
                print(json.dumps(future.result()), flush=True)
            except Exception as error:
                print(json.dumps({'id': futures[future]['id'], 'error': str(error)}), flush=True)
