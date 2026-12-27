import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {useLocale} from '../i18n';
import {wearSeconds,dressingFrame,garmentLabels,garments,type Outfit,type Garment} from './wardrobe';
import './dressing.css';

interface Props {
 id:Garment;
 progress?:number;
 equipped?:Garment;
 outfit?:Outfit;
 change?:(id:Garment)=>void;
 confirm?:()=>void;
 cancel:()=>void;
 finish:(id?:Garment)=>void;
 sound:(cue:string)=>void;
}

export function DressingPreview({id,progress,equipped,outfit,change,confirm,cancel,finish,sound}:Props){
 const {t}=useLocale();
 const canvas=useRef<HTMLCanvasElement>(null);
 const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
 const [attempt,setAttempt]=useState(0);
 const [manual,setManual]=useState<number>();
 const playing=progress!==undefined||manual!==undefined;
 const frame={...dressingFrame(id,progress??manual??0)!,outfit};
 const current=useRef(frame);current.current=frame;
 const done=useRef(finish);done.current=finish;

 useEffect(()=>{
  let dead=false,dispose:(()=>void)|undefined;
  const fail=()=>{if(!dead)setStatus('error');};
  import('./wardrobeScene').then(({createWardrobe})=>{
   if(!dead)dispose=createWardrobe(canvas.current!,()=>current.current,()=>setStatus('ready'),fail);
  }).catch(fail);
  return ()=>{dead=true;dispose?.();};
 },[attempt]);
 const running=manual!==undefined;
 useEffect(()=>{
  if(!running)return;
  let last=performance.now(),elapsed=0,raf=0;

  const tick=(now:number)=>{
   if(!document.hidden)elapsed+=Math.min(.08,(now-last)/1000);
   last=now;
   if(elapsed>=wearSeconds){done.current(id);return;}
   setManual(elapsed/wearSeconds);raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);
  return ()=>cancelAnimationFrame(raf);
 },[running,id]);
 const wear=()=>{
  if(equipped===id){finish();return;}
  sound('fabric_swipe');
  if(confirm)confirm();else setManual(0);
 };
 const shift=(d:number)=>change?.(garments[(garments.indexOf(id)+d+garments.length)%garments.length]);
 const title=t(garmentLabels[id]);
 const controls=!playing;
 return <div className={'wardrobe-stage'+(controls?' is-selecting':'')} role={controls?'dialog':undefined} aria-label={controls?title:undefined}
  onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();cancel();}}}>
  <canvas aria-hidden="true" ref={canvas}/>
  {controls&&<div className="wardrobe-controls">
   <div className="wardrobe-choice">
    {change&&<button aria-label={t('dress.previous')} onClick={()=>shift(-1)}><ChevronLeft/></button>}
    <strong aria-live="polite">{title}{equipped===id?' · '+t('dress.on'):''}</strong>
    {change&&<button aria-label={t('dress.next')} onClick={()=>shift(1)}><ChevronRight/></button>}
   </div>
   {status==='error'&&<button onClick={()=>{setStatus('loading');setAttempt(n=>n+1);}}>{t('dress.retry')}</button>}
   <div>
    <button autoFocus onClick={cancel}>{t('travel.cancel')}</button>
    <button className="wardrobe-wear" disabled={status!=='ready'} onClick={wear}>{t(status==='loading'?'dress.loading':equipped===id?'dress.remove':'dress.wear')}</button>
   </div>
  </div>}
 </div>;
}
