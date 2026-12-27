import { useLocale } from '../i18n';
import { interactionLabel, questKeys, zoneKeys } from '../i18n/journey';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, ArrowRight, Camera, Check, Coffee, Compass, Droplets, Leaf, MapPin, Mountain, NotebookPen, Pause, Play, Snowflake, Sun, Volume2, VolumeX, Wind, X } from 'lucide-react';
import { JourneySession } from '../journey';
import type { JourneySnapshot, JourneyWorldMeta, JourneyZone, Season, SeasonProfile, WorldInteraction, EquipmentAction } from '../journey/contracts';
import { loadScenario } from '../data/weather';
import { listTrips } from '../core/SaveStore';
import { Soundscape } from '../journey/Soundscape';
import JourneyScene, { type JourneyControls, type JourneyPose, type SceneReadout } from './JourneyScene';
import './journey.css';
const seasons=[{id:'spring',label:'봄',icon:Leaf},{id:'summer',label:'여름',icon:Sun},{id:'autumn',label:'가을',icon:Wind},{id:'winter',label:'겨울',icon:Snowflake}] as const;
function Dialog({title,children,close}:{title:string;children:ReactNode;close():void}){
  const {t}=useLocale();
  const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{ref.current?.showModal();},[]);
  return <dialog ref={ref} className="journey-dialog" onCancel={e=>{e.preventDefault();close();}}><header><h2>{title}</h2><button autoFocus onClick={close} aria-label={t('common.close')}><X size={20}/></button></header>{children}</dialog>;
}
const empty:SceneReadout={nearby:[],distance:0,bearing:0,indoors:false,shade:0,position:[0,0,0],fps:0};
export default function JourneyPage(){
  const { locale, t } = useLocale();
  const [season,setSeason]=useState<Season>('summer'),[session,setSession]=useState<JourneySession|null>(null),[profile,setProfile]=useState<SeasonProfile|null>(null),[snapshot,setSnapshot]=useState<JourneySnapshot|null>(null);
  const [pose,setPose]=useState<JourneyPose>();
  const [zone,setZone]=useState<JourneyZone>('cityhall'),[spawn,setSpawn]=useState<string>(),[loadError,setLoadError]=useState(''),[revision,setRevision]=useState(0);
  const [meta,setMeta]=useState<JourneyWorldMeta|null>(null),[readout,setReadout]=useState<SceneReadout>(empty),[mode,setMode]=useState<'walk'|'orbit'>('walk');
  const [panel,setPanel]=useState<'journal'|WorldInteraction|null>(null),[resting,setResting]=useState(false),[paused,setPaused]=useState(false),[soundOn,setSoundOn]=useState(false),[photoMessage,setPhotoMessage]=useState(''),[photoBusy,setPhotoBusy]=useState(false);
  const [photos,setPhotos]=useState<{id:string;url:string;season:Season;date:string}[]>([]);
  const controls=useRef<JourneyControls|null>(null),zoneRef=useRef<JourneyZone|null>(null),sound=useRef<Soundscape|null>(null),lastPosition=useRef<number[]>([0,0,0]);
  useEffect(()=>{sound.current=new Soundscape();return()=>sound.current?.dispose();},[]);
  useEffect(()=>{
    let active=true;setLoadError('');setSession(null);setMeta(null);controls.current=null;setPanel(null);setReadout(empty);setResting(false);setPaused(false);setMode('walk');
    Promise.all([loadScenario(season),fetch('/data/seoul-season-profiles.json').then(r=>{if(!r.ok)throw Error('season');return r.json();})]).then(([scenario,data])=>{
      if(!active)return;const p=data.profiles.find((p:SeasonProfile)=>p.id===season);if(!p)throw Error('profile');
      const next=new JourneySession(scenario);if(zoneRef.current)next.setZone(zoneRef.current);const s=next.getSnapshot();zoneRef.current=s.zone;setZone(s.zone);setSpawn(undefined);setProfile(p);setSession(next);setSnapshot(s);
    }).catch(()=>{if(active)setLoadError('계절을 불러오지 못했어요. 다시 시도해 주세요.');});return()=>{active=false;};
  },[season,revision]);
  useEffect(()=>{if(!session)return;const id=window.setInterval(()=>setSnapshot(session.getSnapshot()),250);return()=>clearInterval(id);},[session]);
  useEffect(()=>{session?.setPaused('reading',panel!==null);return()=>session?.setPaused('reading',false);},[panel,session]);
  useEffect(()=>{
    if(panel!=='journal')return;let active=true;const urls:string[]=[];
    void listTrips().then(records=>{if(!active)return;setPhotos(records.filter(r=>r.photo).map(r=>{const url=URL.createObjectURL(r.photo!);urls.push(url);return {id:r.id,url,season:r.season,date:new Date(r.createdAt).toLocaleDateString(locale)};}));});
    return()=>{active=false;urls.forEach(u=>URL.revokeObjectURL(u));setPhotos([]);};
  },[panel,locale]);
  const travel=(next:JourneyZone,nextSpawn?:string)=>{
    if(!session)return;session.setPaused('transfer',true);session.setPaused('manual',false);setPose(undefined);session.setZone(next);zoneRef.current=next;setZone(next);setSpawn(nextSpawn);setMeta(null);controls.current=null;setReadout(empty);setPanel(null);setResting(false);setPaused(false);setMode('walk');setSnapshot(session.getSnapshot());sound.current?.cue();
  };
  const interact=(item:WorldInteraction)=>{
    if(!session||mode!=='walk')return;
    if(item.targetZone){travel(item.targetZone,item.targetSpawn);return;}
    if(item.action==='cafe-rest'||item.action==='pavilion-rest'){session.act(item.action);setResting(true);setSnapshot(session.getSnapshot());sound.current?.cue();return;}
    setPhotoMessage('');setPanel(item);
  };
  const updateReadout=(r:SceneReadout)=>{
    const previous=lastPosition.current;const moving=Math.hypot(previous[0]-r.position[0],previous[2]-r.position[2])>.03;lastPosition.current=r.position;
    if(moving)setResting(false);if(session)sound.current?.update(session.getSnapshot(),r.indoors,moving);setReadout(r);
  };
  const equip=(action:EquipmentAction)=>{session?.equip(action);if(session)setSnapshot(session.getSnapshot());sound.current?.cue();};
  const confirm=()=>{if(panel&&panel!=='journal'&&panel.action){session?.act(panel.action);if(session)setSnapshot(session.getSnapshot());}setPanel(null);sound.current?.cue();};
  const shoot=async()=>{
    if(!controls.current||!session||photoBusy)return;setPhotoBusy(true);session.setPaused('photo',true);
    try{const photo=await controls.current.capture();const result=await session.savePhoto(photo);setPhotoMessage(result.persistent?'사진을 탐험 수첩에 저장했어요.':`사진은 이번 창에서 볼 수 있어요. ${result.error??''}`);setSnapshot(session.getSnapshot());sound.current?.cue();}catch(e){setPhotoMessage(e instanceof Error?e.message:'사진을 찍지 못했어요.');}finally{session.setPaused('photo',false);setPhotoBusy(false);}
  };
  if(loadError)return <div className="loading-panel" role="alert">{loadError}<button onClick={()=>setRevision(v=>v+1)}>다시 시도</button></div>;
  if(!session||!snapshot||!profile)return <div className="loading-panel">서울의 계절을 불러오는 중…</div>;
  const sim=snapshot.simulation,w=sim.weather,c=sim.condition;
  const currentItem=readout.nearby.find(i=>i.id===readout.destination?.id)??readout.nearby.find(i=>!i.action||!snapshot.facts.includes(i.action))??readout.nearby[0];
  const progress=snapshot.steps.filter(s=>s.complete).length;
  const effect=c.cold>40?'cold':c.heat>45?'heat':c.fatigue>65?'fatigue':'';
  const sourceTime=new Date(w.sourceEpochSeconds*1000).toLocaleString(locale,{timeZone:'Asia/Seoul',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return <section className="journey-page">
    <div className="journey-heading"><div><p>SEOUL CLIMATE WALK</p><h1>{t('journey.title')}</h1></div><div className="journey-seasons" aria-label={t('season.choose')}>{seasons.map(s=><button key={s.id} aria-pressed={season===s.id} onClick={()=>{setPose(controls.current?.getPose());setSeason(s.id);}}><s.icon size={15}/>{t(`season.${s.id}`)}</button>)}</div></div>
    <div className="journey-layout"><div className={`journey-stage ${effect}`}>
      <JourneyScene key={`${season}-${zone}-${spawn??''}`} zone={zone} spawn={spawn} pose={pose} profile={profile} session={session} resting={resting} onReady={(m,api)=>{setMeta(m);controls.current=api;}} onReadout={updateReadout} onInteract={interact}/>
      <div className="journey-place"><MapPin size={15}/>{t(zoneKeys[zone])}<span>{readout.indoors?t('place.indoors'):readout.shade?t('place.shade'):t('place.outdoors')}</span></div>
      <div className="journey-stage-tools"><button onClick={()=>{const next=mode==='walk'?'orbit':'walk';controls.current?.setMode(next);setMode(next);}} disabled={!meta}>{mode==='walk'?t('journey.orbit'):t('journey.walk')}</button><button aria-label={soundOn?'소리 끄기':'소리 켜기'} aria-pressed={soundOn} onClick={()=>void sound.current?.toggle().then(setSoundOn).catch(()=>setPhotoMessage('이 브라우저에서 소리를 켜지 못했어요.'))}>{soundOn?<Volume2 size={18}/>:<VolumeX size={18}/>}</button></div>
      {mode==='walk'&&meta&&<div className="journey-wayfinding"><button className="journey-bearing" aria-label={t('journey.focus')} onClick={()=>controls.current?.focusDestination()}><ArrowUp size={23} style={{transform:`rotate(${readout.bearing}rad)`}}/></button><div><small>{t('journey.next', {distance: new Intl.NumberFormat(locale).format(Math.round(readout.distance))})}</small><strong>{readout.destination ? interactionLabel(locale, readout.destination) : t('journey.free')}</strong></div></div>}
      <div className="journey-action">{mode==='walk'&&currentItem&&meta?<button onClick={()=>interact(currentItem)}><span>E</span>{interactionLabel(locale, currentItem)}<ArrowRight size={17}/></button>:<small>{mode==='walk'?t('journey.controls'):t('journey.orbitControls')}</small>}</div>
      {resting&&<div className="journey-rest"><Coffee size={15}/>잠깐 쉬는 중<button onClick={()=>setResting(false)}>일어나기</button></div>}
      {paused&&<div className="journey-paused"><Pause size={28}/><strong>잠깐 쉬어 가요</strong><button onClick={()=>{setPaused(false);session.setPaused('manual',false);}}>{t('journey.resume')}</button></div>}
    </div>
    <aside className="journey-sidebar"><div className="journey-mission"><div className="journey-section-label"><Compass size={16}/>{t('journey.mission')}<span>{progress} / 6</span></div><h2>{t(snapshot.steps.find(step=>!step.complete) ? questKeys[snapshot.steps.find(step=>!step.complete)!.id as keyof typeof questKeys] : 'quest.complete')}</h2><ol>{snapshot.steps.map((s,i)=><li key={s.id} className={s.complete?'done':''}><span>{s.complete?<Check size={12}/>:i+1}</span>{t(questKeys[s.id as keyof typeof questKeys])}</li>)}</ol><button className="journey-link" onClick={()=>setPanel('journal')}><NotebookPen size={16}/>{t('journey.journal')}<ArrowRight size={15}/></button></div>
    <div className="journey-weather"><div className="journey-section-label"><Sun size={16}/>바깥 날씨<span>{w.precipitationMm>.015?'비':'비 없음'}</span></div><div className="journey-temperature">{w.temperatureC.toFixed(1)}<span>°C</span></div><dl><div><dt>바람</dt><dd>{w.windSpeedMps.toFixed(1)} m/s</dd></div><div><dt>습도</dt><dd>{Math.round(w.relativeHumidityPct)}%</dd></div><div><dt>시간당 강수</dt><dd>{w.precipitationMm.toFixed(2)} mm</dd></div><div><dt>햇빛</dt><dd>{Math.round(w.shortwaveWm2)} W/m²</dd></div></dl><small>{sourceTime} · 과거 기상 사례</small></div>
    <div className="journey-condition"><div className="journey-section-label"><Droplets size={16}/>몸 상태<span>{sim.status}</span></div>{[['수분',c.hydration],['피로',c.fatigue],['젖음',c.wetness]].map(([label,value])=><div className="journey-meter" key={label as string}><span>{label}</span><meter min="0" max="100" value={value as number}/><small>{Math.round(value as number)}</small></div>)}<div className="journey-kit"><button onClick={()=>equip('water')}>물 마시기 · {sim.equipment.water}</button><button aria-pressed={sim.equipment.umbrella} onClick={()=>equip('umbrella')}>우산 {sim.equipment.umbrella?'접기':'펴기'}</button></div><select aria-label="겉옷 선택" value={sim.equipment.clothing} onChange={e=>equip(e.target.value as EquipmentAction)}><option value="light">가벼운 옷</option><option value="warm">따뜻한 겉옷</option><option value="waterproof">방수 겉옷</option></select></div>
    </aside></div>
    <div className="journey-bottom"><div className="journey-region-nav" aria-label={t('journey.travel')}>{(['cityhall','myeongdong','namsan'] as const).map(z=><button key={z} aria-current={zone===z?'location':undefined} disabled={zone===z} onClick={()=>travel(z)}>{z==='namsan'?<Mountain size={15}/>:<MapPin size={15}/>} {t(zoneKeys[z])}</button>)}</div><button onClick={()=>{setPaused(!paused);session.setPaused('manual',!paused);}}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?t('journey.resume'):t('journey.pause')}</button></div>
    <div className="journey-notice" role="status">{snapshot.noticeMessage?t(snapshot.noticeMessage.key,snapshot.noticeMessage.params):snapshot.notice??t('journey.hint')}</div>
    <details className="journey-details"><summary>산책 지점과 자료</summary><div><span>지점으로 이동</span>{meta?.viewpoints.map(v=><button key={v.id} onClick={()=>{controls.current?.viewpoint(v.id);setMode('walk');}}>{v.label}</button>)}</div><p>거리와 지형은 탐험에 맞게 조정했어요. 카페는 가상의 공간이에요. 지리: OpenStreetMap 기여자 · 기상: Open-Meteo ERA5 과거 사례. 계절별 잎과 빛의 색은 장면 연출이며, 실내 기온 측정값은 없어요.</p></details>
    {panel==='journal'&&<Dialog title="나의 서울 탐험" close={()=>setPanel(null)}><p className="journey-dialog-lead">{snapshot.complete?t('journey.scenery.journalComplete'):'길에서 발견한 것들을 모아봐요.'}</p><ol className="journey-journal-list">{snapshot.journal.length?snapshot.journal.map(e=><li key={e.id}><time>{e.time}</time><div><strong>{e.id==='namsan-shade'?t('journey.memory.namsan'):e.id==='cafe-weather'?t('journey.memory.cafe'):e.label}</strong><p>{e.id==='namsan-shade'?t('journey.notice.namsan'):e.id==='cafe-weather'?t('journey.notice.cafe'):e.detail}</p></div></li>):<li>아직 기록이 없어요. 시청의 기상 전광판부터 찾아가요.</li>}</ol><div className="journey-photos">{photos.map(p=><figure key={p.id}><img src={p.url} alt={`${seasons.find(s=>s.id===p.season)?.label} 남산타워 탐험 사진`}/><figcaption>{seasons.find(s=>s.id===p.season)?.label} · {p.date}<a href={p.url} download={`seoul-${p.season}.jpg`}>사진 받기</a></figcaption></figure>)}</div></Dialog>}
    {panel&&panel!=='journal'&&<Dialog title={interactionLabel(locale, panel)} close={()=>setPanel(null)}>
      {panel.action==='weather-board'&&<><p className="journey-dialog-lead">명동을 지나 남산으로 가요. 바깥 날씨를 보고 챙길 물건을 골라봐요.</p><div className="journey-observation"><strong>{w.temperatureC.toFixed(1)} °C</strong><span>습도 {Math.round(w.relativeHumidityPct)}% · 바람 {w.windSpeedMps.toFixed(1)} m/s</span><span>시간당 강수 {w.precipitationMm.toFixed(2)} mm</span></div><p>{season==='winter'?'추운 날이에요. 따뜻한 겉옷을 챙기고, 젖었다면 카페에서 쉬어요.':'물병을 챙겨요. 비가 오면 우산을 쓰고 지붕 아래에서 쉴 수 있어요.'}</p></>}
      {panel.action==='myeongdong-sign'&&<><p className="journey-dialog-lead">명동의 한글 간판을 따라 걸어요.</p><p>길 오른쪽의 산책 카페에서 잠깐 쉬어 가요. 거리 끝의 남산 표지는 숲길 입구로 이어져요.</p><div className="journey-route-note">서울광장 → 명동 → 산책 카페 → 남산</div></>}
      {panel.action==='cafe-weather'&&<><p className="journey-dialog-lead">{t('journey.scenery.cafe')}</p><p>{t(w.precipitationMm>.015?'journey.scenery.windowRain':'journey.scenery.windowDry')}</p><p>{t('journey.scenery.seasons')}</p></>}
      {panel.action==='namsan-shade'&&<><p className="journey-dialog-lead">{t('journey.scenery.forest')}</p><p>{t(season==='winter'?'journey.scenery.winter':season==='autumn'?'journey.scenery.autumn':'journey.scenery.green')}</p></>}
      {panel.action==='tower-visit'&&<><p className="journey-dialog-lead">남산타워에 도착했어요!</p><p>팔각정에서 잠깐 쉬고, 전망대를 올려다보며 사진을 남겨요. 계절마다 달라지는 서울의 색을 수첩에 모을 수 있어요.</p></>}
      {panel.action==='tower-photo'?<><p className="journey-dialog-lead">화면 속 남산타워를 사진으로 남겨요.</p><div className="journey-photo-actions"><button onClick={()=>{controls.current?.aimTower();setPhotoMessage('타워 전망대를 바라보고 있어요.');}}>타워 바라보기</button><button disabled={photoBusy||!snapshot.facts.includes('tower-visit')} onClick={()=>void shoot()}><Camera size={17}/>{photoBusy?'사진 저장 중…':'사진 찍기'}</button></div><p role="status">{photoMessage||(!snapshot.facts.includes('tower-visit')?'먼저 타워 광장을 둘러봐요.':'사진에는 지금 보고 있는 3D 풍경이 담겨요.')}</p></>:<button className="journey-confirm" onClick={confirm}>{t('journey.scenery.continue')} <Check size={17}/></button>}
    </Dialog>}
  </section>;
}
