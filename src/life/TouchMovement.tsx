import {useCallback,useEffect,useRef,type PointerEvent} from 'react';
import {useLocale} from '../i18n';

export function joystickVector(x:number,y:number,radius=48){
  const length=Math.hypot(x,y);
  if(length<7)return {x:0,y:0};
  const scale=Math.min(1,length/radius)/length;
  return {x:x*scale,y:-y*scale};
}

export function TouchMovement({disabled,onMove}:{disabled:boolean;onMove:(x:number,y:number)=>void}){
  const {t}=useLocale();
  const drag=useRef<{id:number;x:number;y:number;radius:number}|null>(null);
  const thumb=useRef<HTMLSpanElement>(null);
  const latest=useRef(onMove);
  latest.current=onMove;
  const reset=useCallback(()=>{
    drag.current=null;
    if(thumb.current)thumb.current.style.transform='translate(0,0)';
    latest.current(0,0);
  },[]);
  useEffect(()=>{if(disabled)reset();},[disabled,reset]);
  useEffect(()=>{
    window.addEventListener('blur',reset);
    window.addEventListener('resize',reset);
    document.addEventListener('visibilitychange',reset);
    return ()=>{
      window.removeEventListener('blur',reset);
      window.removeEventListener('resize',reset);
      document.removeEventListener('visibilitychange',reset);
      reset();
    };
  },[reset]);
  const move=(e:PointerEvent<HTMLDivElement>)=>{
    const d=drag.current;
    if(!d||d.id!==e.pointerId||disabled)return;
    const v=joystickVector(e.clientX-d.x,e.clientY-d.y,d.radius);
    // Do not force layout or a React commit for each pointer sample.
    if(thumb.current)thumb.current.style.transform=`translate(${v.x*d.radius}px,${-v.y*d.radius}px)`;
    onMove(v.x,v.y);
  };
  const begin=(e:PointerEvent<HTMLDivElement>)=>{
    if(disabled||drag.current)return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const r=e.currentTarget.getBoundingClientRect();
    const radius=Math.max(12,(r.width-(thumb.current?.getBoundingClientRect().width??52))/2-4);
    drag.current={id:e.pointerId,x:r.left+r.width/2,y:r.top+r.height/2,radius};
    move(e);
  };
  const end=(e:PointerEvent<HTMLDivElement>)=>{if(drag.current?.id===e.pointerId)reset();};
  return <div className="life-touch-movement" role="group" aria-label={t('life.move')} data-disabled={disabled}>
    <div className="life-joystick" onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <span className="life-joystick-cross" aria-hidden="true">✦</span><span className="life-joystick-thumb" ref={thumb}/>
    </div><span>{t('life.move')}</span>
  </div>;
}
