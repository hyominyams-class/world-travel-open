"""Rebuild the licensed field recordings used for the squall and highland walk."""
import hashlib, json, subprocess
from pathlib import Path
root = Path(__file__).resolve().parents[2]
src = root/'output/wind-sources'
dst = root/'public/audio/field-air'
dst.mkdir(parents=True, exist_ok=True)
src.mkdir(parents=True, exist_ok=True)
records = []
for stem, name, author, sound, preview, title, start, length, low, high in [
 ('gust2','gust','crashoverride6',146932,1274078,'Wind Gust',.52,6.8,85,5600),
 ('fabric','awning','IENBA',701647,9616576,'Fabric Flapping',.12,5.4,145,7400),
 ('wave','flag','AlaskaRobotics',221090,1282865,'waving flag',.16,4.7,220,7800),
 ('woods','breath','lekinggo',535587,9799199,'20200620 Women out of breath, in woods.wav',.23,2.12,120,4600)]:
    page=f'https://freesound.org/people/{author}/sounds/{sound}/'
    clip=f'https://cdn.freesound.org/previews/{sound//1000}/{sound}_{preview}-hq.mp3'
    source=src/(stem+'.mp3')
    evidence=src/(stem+'.html')
    for path,url in [(evidence,page),(source,clip)]:
        if not path.exists():
            subprocess.run(['curl','--retry','2','-fsSL',url,'-o',str(path)],check=True)
    html=evidence.read_text()
    assert 'creativecommons.org/publicdomain/zero/1.0/' in html and clip in html
    target=dst/(name+'-v1.mp3')
    filters=f'highpass=f={low},lowpass=f={high},loudnorm=I=-20:TP=-3:LRA=7,afade=t=in:d=0.075,afade=t=out:st={length-.21}:d=0.20'
    subprocess.run(['ffmpeg','-loglevel','error','-y','-ss',str(start),'-t',str(length),'-i',str(source),
        '-af',filters,'-ac','1','-ar','44100','-b:a','96k','-map_metadata','-1',str(target)],check=True)
    sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
    records.append(dict(id=name,author=author,title=title,url=page,source=clip,license='CC0-1.0',
        licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',checkedAt='2026-12-15',
        sourceSha256=sha(source),startSeconds=start,durationSeconds=length,filters=filters,
        runtime=target.relative_to(root).as_posix(),sha256=sha(target)))
(root/'data/sources/field-air-v1.json').write_text(json.dumps(records,indent=2)+'\n')
