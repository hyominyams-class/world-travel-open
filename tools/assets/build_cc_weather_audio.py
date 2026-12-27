"""Build the selected, license-verified weather/footstep set from preserved sources."""
from pathlib import Path
import subprocess,json,hashlib
root=Path(__file__).resolve().parents[2];src=root/'assets-src/audio/cc-weather-v1';out=root/'public/audio/cc-weather-v1';out.mkdir(parents=True,exist_ok=True)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
rows=[]
def render(name,p,source,loop=False,filters=''):
 dest=out/(name+'.mp3')
 base='highpass=f=45,'+(filters+',' if filters else '')+('loudnorm=I=-25:TP=-3:LRA=8' if loop else 'loudnorm=I=-22:TP=-3:LRA=6')
 args=['ffmpeg','-hide_banner','-loglevel','error','-i',str(p)]
 if loop:
  # Equal-power overlap of the tail into the head; produces a seamless 11-second bed.
  args+=['-filter_complex',f'[0:a]atrim=0:12,asetpts=PTS-STARTPTS,{base},asplit=2[a][b];[a]atrim=1:12,asetpts=PTS-STARTPTS[main];[b]atrim=0:1,asetpts=PTS-STARTPTS[head];[main][head]acrossfade=d=1:c1=tri:c2=tri[v]','-map','[v]']
 else:args+=['-af',base+',afade=t=in:d=0.003,areverse,afade=t=in:d=0.012,areverse']
 args+=['-ar','44100','-ac','1' if not loop else '2','-codec:a','libmp3lame','-b:a','96k' if not loop else '128k','-y',str(dest)]
 subprocess.run(args,check=True)
 info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration,size','-of','json',str(dest)]))['format']
 rows.append(dict(id=name,sourceId=source,original=str(p.relative_to(root)),originalSha256=sha(p),runtime=str(dest.relative_to(root)),runtimeSha256=sha(dest),loop=loop,durationSeconds=float(info['duration']),bytes=int(info['size']),processing=base+('; 1-second cyclic overlap' if loop else '; 3ms/12ms edge fades')))
for i,p in enumerate(sorted((src/'snow').rglob('*gravel_and_ice_*.flac'))[:6]):render('snow-'+str(i+1),p,'snow')
for kind in ['stone','wood','mud','gravel','leaves']:
 for i,p in enumerate(sorted((src/'steps').glob(kind+'*.ogg'))):render(kind+'-'+str(i+1),p,'steps')
render('rain',src/'rain/1.ogg','rain',True)
render('wind',src/'wind-natural.wav','wind-natural',True)
render('storm-wind',src/'wind.ogg','wind',True,'lowpass=f=5000')
sources=[
 dict(id='snow',title='42 Snow and Gravel Footsteps',author='Corsica_S; editing and CC0 release by Iwan Gabovitch (qubodup)',license='CC0-1.0',url='https://opengameart.org/content/42-snow-and-gravel-footsteps',licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',evidence='snow.html',archive='snow.7z'),
 dict(id='steps',title='Different steps on wood, stone, leaves, gravel and mud',author='TinyWorlds',license='CC0-1.0',url='https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud',licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',evidence='steps2.html',archive='steps.zip'),
 dict(id='rain',title='Rain (loopable)',author='Ylmir',license='CC0-1.0',url='https://opengameart.org/content/rain-loopable',licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',evidence='rain.html',archive='rain.zip'),
 dict(id='wind-natural',title='Mild Wind Background Noise',author='Bashar3A',license='CC0-1.0',url='https://opengameart.org/content/mild-wind-background-noise',licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',evidence='wind-natural.html',archive='wind-natural.wav'),
 dict(id='wind',title='Wind Loop / Wind, Synthesized, A.wav',author='Jonathan Shaw (InspectorJ); loop edit by AntumDeluge',license='CC-BY-3.0',url='https://opengameart.org/content/wind-loop',originalUrl='https://freesound.org/people/InspectorJ/sounds/376415/',licenseUrl='https://creativecommons.org/licenses/by/3.0/',evidence='wind.html',archive='wind.ogg',originalLicense='CC-BY-4.0',originalLicenseUrl='https://creativecommons.org/licenses/by/4.0/',note='Synthesized wind, not a field recording; OGA loop labels CC BY 3.0, current Freesound original labels CC BY 4.0. Both are credited. Filtered, normalized and looped for this game.')]
for s in sources:s['archiveSha256']=sha(src/s['archive']);s['evidence']='data/sources/cc-weather-v1/'+s['evidence'];s['checkedAt']='2026-12-06'
ledger=dict(version=1,sources=sources,assets=rows,rejected=[dict(url='https://opengameart.org/content/thunder-rain-and-wind',reason='GPL-only, outside requested licenses'),dict(url='https://opengameart.org/content/foot-walking-step-sounds-on-stone-water-snow-wood-and-dirt',reason='GPL-only, outside requested licenses')])
(root/'data/sources/cc-weather-audio-v1.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n')
credits='# Sound credits / 효과음 출처 / Créditos de sonido\n\n'
for s in sources:
 credits+=f"- **{s['title']}** — {s['author']}. [{s['license']}]({s['licenseUrl']}). [Source]({s['url']}). "
 if s.get('originalUrl'):credits+=f"[Original]({s['originalUrl']}) — [original license {s['originalLicense']}]({s['originalLicenseUrl']}). "
 credits+='Changes: trimming, normalization, resampling, MP3 encoding; loop crossfade where applicable.\n'
credits+='\nCC BY wind source is synthesized. No endorsement by the creators is implied. Original notices and hashes are preserved in data/sources/cc-weather-audio-v1.json.\n'
credits+='\n가공: 구간 추출·음량 정규화·샘플레이트 변경·MP3 변환·루프 연결부 편집. CC BY 바람은 합성 음원입니다.\n\nCambios: selección de fragmentos, normalización, remuestreo, MP3 y fundidos en los bucles. El viento CC BY es sintetizado.\n'
(out/'ATTRIBUTION.md').write_text(credits)
print(len(rows),'files',sum(r['bytes'] for r in rows),'bytes')
