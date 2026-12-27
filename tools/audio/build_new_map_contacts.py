"""Small project-authored nonverbal contacts; no speech, external samples or API calls."""
from pathlib import Path
import math,random,wave,struct,json,hashlib
ROOT=Path(__file__).resolve().parents[2];folder=ROOT/'public/audio/new-maps';folder.mkdir(parents=True,exist_ok=True)
rate=24000;rows=[]
for name,duration,strength in [('tray-pick',.22,.75),('tray-place',.32,1),('warm-cup-pick',.18,.5)]:
 rng=random.Random(name);values=[];low=0
 for i in range(int(rate*duration)):
  t=i/rate;low=low*.78+(rng.random()*2-1)*.22
  if name.startswith('tray'):
   value=(math.sin(t*math.tau*245)*.65+math.sin(t*math.tau*530)*.22+low*.20)*math.exp(-t*38)
   if t>.035:value+=math.sin((t-.035)*math.tau*1800)*math.exp(-(t-.035)*65)*.12
  else:value=(math.sin(t*math.tau*1350)*.45+math.sin(t*math.tau*2170)*.18+low*.08)*math.exp(-t*48)
  values.append(value*strength*min(1,t/.003))
 peak=max(map(abs,values));values=[v*.22/peak for v in values]
 path=folder/(name+'-v1.wav')
 with wave.open(str(path),'wb') as output:
  output.setnchannels(1);output.setsampwidth(2);output.setframerate(rate);output.writeframes(b''.join(struct.pack('<h',round(v*32767)) for v in values))
 rms=math.sqrt(sum(v*v for v in values)/len(values))
 rows.append({'id':name,'url':'/'+str(path.relative_to(ROOT/'public')),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'sampleRate':rate,'channels':1,'durationSeconds':duration,'peakDbFS':20*math.log10(.22),'rmsDbFS':20*math.log10(rms),'source':'Project-authored deterministic resonant impacts and filtered noise; no external samples or voices','builder':'tools/audio/build_new_map_contacts.py','version':1})
(ROOT/'data/sources/new-map-audio-v1.json').write_text(json.dumps({'effects':rows,'loop':False,'language':'nonverbal','externalMediaCredits':0},indent=2)+'\n')
print([(r['id'],round(r['peakDbFS'],1),round(r['rmsDbFS'],1)) for r in rows])
