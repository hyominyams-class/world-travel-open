import { useLandscapeBlocked } from '../game/GameViewport';
import {useCallback,useEffect,useRef,useState,type CSSProperties} from 'react';
import {Pause,Play,SkipForward,Volume2,VolumeX} from 'lucide-react';
import {useLocale} from '../i18n';
import type {SensoryLevel} from './comfort';
import type {CountryId} from './countries';
import {arrivalMedia} from './arrivalMedia';
import './cinematic.css';

interface Props {
 countryId:CountryId;runId:string;
 phase:'idle'|'playing'|'leaving'|'revealing';origin:[number,number];sensory:SensoryLevel;muted:boolean;
 onMutedChange(value:boolean):void;onFinish(countryId:CountryId,runId:string):void;
}
type Playback='loading'|'playing'|'paused'|'blocked'|'error';
/** Only the selected journey loads a film. Locale changes retain its video element. */
export function TravelCinematic({countryId,runId,phase,origin,sensory,muted,onMutedChange,onFinish}:Props){
 const landscapeBlocked=useLandscapeBlocked(),landscapeRef=useRef(landscapeBlocked);landscapeRef.current=landscapeBlocked;
 const {t}=useLocale(),video=useRef<HTMLVideoElement>(null),dialog=useRef<HTMLElement>(null);
 const [mobile]=useState(()=>matchMedia('(max-width:800px)').matches);
 const media=arrivalMedia[countryId]??{hd:'',mobile:'',poster:'/assets/travel/egypt-book.webp',durationSeconds:0,title:'travel.country.eg' as const},src=mobile?media.mobile:media.hd;
 const [playback,setPlayback]=useState<Playback>('loading'),[seconds,setSeconds]=useState(0);
 const phaseRef=useRef(phase),finishRef=useRef(onFinish),done=useRef(false),generation=useRef(0),resumeHidden=useRef(false),userPaused=useRef(false);
 const finishContext=useRef({countryId,runId});
 phaseRef.current=phase;finishRef.current=onFinish;
 const [reduceMotion]=useState(()=>matchMedia('(prefers-reduced-motion:reduce)').matches);
 const mutedRef=useRef(muted),changeMuted=useRef(onMutedChange);mutedRef.current=muted;changeMuted.current=onMutedChange;
 const finish=useCallback(()=>{if(done.current||phaseRef.current!=='playing')return;done.current=true;generation.current++;video.current?.pause();finishRef.current(finishContext.current.countryId,finishContext.current.runId);},[]);
 useEffect(()=>{if(phase==='playing'&&!src){finishContext.current={countryId,runId};done.current=false;finish();}},[phase,src,countryId,runId,finish]);
 const play=useCallback(async()=>{
  const el=video.current;if(!el||phaseRef.current!=='playing'||done.current||landscapeRef.current||document.hidden)return;
  const epoch=++generation.current;userPaused.current=false;setPlayback('loading');
  const current=()=>epoch===generation.current&&phaseRef.current==='playing'&&!done.current;
  el.muted=mutedRef.current;
  try{await el.play();if(!current())return;setPlayback('playing');}
  catch(error){
   if(!current())return;
   if((error as DOMException).name==='AbortError')return;
   if((error as DOMException).name==='NotAllowedError'&&!el.muted){
    el.muted=true;
    try{await el.play();if(current()){changeMuted.current(true);setPlayback('playing');}return;}catch{/* Offer a user-gesture play button. */}
   }
   if(current())setPlayback(el.error?'error':'blocked');
  }
 },[]);
 useEffect(()=>{
  const el=video.current;if(!el)return;
  generation.current++;
  if(phase==='playing'){
   finishContext.current={countryId,runId};
   done.current=false;userPaused.current=false;resumeHidden.current=false;setSeconds(0);el.currentTime=0;
   dialog.current?.focus({preventScroll:true});
   if(document.hidden||landscapeRef.current){resumeHidden.current=true;setPlayback('paused');}else void play();
  }else{el.pause();if(phase==='idle')done.current=false;}
  return()=>{generation.current++;el.pause();};
 },[phase,play,countryId,runId,src]);
 useEffect(()=>{if(video.current)video.current.muted=muted;},[muted]);
 // A stalled stream must not trap the user; skip is available from the first frame.
 useEffect(()=>{
  if(phase!=='playing'||playback!=='loading')return;
  const timer=setTimeout(()=>{video.current?.pause();generation.current++;setPlayback('error');},10000);
  return()=>clearTimeout(timer);
 },[phase,playback]);
 const pause=useCallback(()=>{userPaused.current=true;generation.current++;video.current?.pause();setPlayback('paused');},[]);
 useEffect(()=>{
  const visibility=()=>{
   if(phaseRef.current!=='playing'||done.current)return;
   if(document.hidden||landscapeRef.current){resumeHidden.current=!userPaused.current;generation.current++;video.current?.pause();setPlayback('paused');}
   else if(resumeHidden.current){resumeHidden.current=false;void play();}
  };
  document.addEventListener('visibilitychange',visibility);return()=>document.removeEventListener('visibilitychange',visibility);
 },[play]);
 useEffect(()=>{
  if(phase!=='playing'||done.current)return;
  if(landscapeBlocked){resumeHidden.current=!userPaused.current;generation.current++;video.current?.pause();setPlayback('paused');}
  else if(resumeHidden.current&&!document.hidden){resumeHidden.current=false;void play();}
 },[landscapeBlocked,phase,play]);
 const active=phase!=='idle',playing=playback==='playing';
 const style={'--portal-x':`${Math.max(0,Math.min(1,origin[0]))*100}%`,'--portal-y':`${Math.max(0,Math.min(1,origin[1]))*100}%`} as CSSProperties;
 return <section ref={dialog} className={`travel-cinematic ${active?'is-active':''} ${phase==='leaving'?'is-leaving':phase==='revealing'?'is-revealing':''} ${sensory!=='full'||reduceMotion?'is-reduced':''}`} style={style}
  role={active?'dialog':undefined} aria-modal={active?true:undefined} aria-label={t(media.title)} aria-hidden={!active} inert={!active} tabIndex={-1}
  onKeyDown={e=>{
   if(!active)return;
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(phase==='playing'){if(playing)pause();else void play();}}
   if(e.key==='Tab'){
    const items=dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),[href],select');if(!items?.length)return;
    const first=items[0],last=items[items.length-1];
    if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
   }
  }}>
  <div className="travel-cinematic-screen">
   <video ref={video} src={active?src||undefined:undefined} poster={active?media.poster:undefined} preload={active?'auto':'none'} playsInline muted={muted}
    onTimeUpdate={()=>setSeconds(video.current?.currentTime??0)} onEnded={finish}
    onPlaying={()=>{if(phaseRef.current==='playing'&&!done.current)setPlayback('playing');}}
    onWaiting={()=>{if(phaseRef.current==='playing'&&!userPaused.current&&!done.current)setPlayback('loading');}}
    onError={()=>{if(phaseRef.current==='playing')setPlayback('error');}}/>
  </div>
  {active&&<>
   <div className="travel-cinematic-portal" aria-hidden="true"><i className="portal-ring"/>{Array.from({length:28},(_,i)=><i className="portal-spark" key={i} style={{'--angle':`${i*137.5}deg`,'--reach':`${100+(i%7)*40}px`,'--delay':`${(i%4)*.035}s`} as CSSProperties}/>)}</div>
   <div className="travel-cinematic-top"><button onClick={()=>onMutedChange(!muted)} aria-label={t(muted?'life.sound.off':'life.sound.on')}>{muted?<VolumeX size={19}/>:<Volume2 size={19}/>}</button></div>
   {phase!=='revealing'&&(phase==='leaving'||playback==='loading'||playback==='error'||playback==='blocked')&&<div className="travel-cinematic-status" role="status">
    <p>{t(phase==='leaving'||playback==='loading'?'travel.cinematic.preparing':playback==='error'?'travel.cinematic.failed':'travel.cinematic.play')}</p>
    {phase==='playing'&&playback==='error'&&<button onClick={()=>{setPlayback('loading');video.current?.load();void play();}}>{t('travel.cinematic.retry')}</button>}
    {phase==='playing'&&playback==='blocked'&&<button onClick={()=>void play()}>{t('travel.cinematic.play')}</button>}
   </div>}
   {phase==='playing'&&<div className="travel-cinematic-controls">
    <button onClick={()=>playing?pause():void play()} aria-label={t(playing?'travel.cinematic.pause':'travel.cinematic.play')}>{playing?<Pause size={18}/>:<Play size={18}/>}</button>
    <div className="travel-cinematic-progress" aria-hidden="true"><i style={{width:`${Math.min(100,seconds/media.durationSeconds*100)}%`}}/></div>
    <button onClick={finish}><span>{t(playback==='error'?'travel.cinematic.continue':'travel.cinematic.skip')}</span><SkipForward size={17}/></button>
   </div>}
  </>}
 </section>;
}
