import { memo, type MutableRefObject } from 'react';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Footprints } from 'lucide-react';
import { useLocale } from '../i18n';
import { useSecondaryTouchActivation } from '../travel/secondaryTouch';
import { TouchMovement } from './TouchMovement';

/** Input targets owned by the scene; one object for the scene's lifetime. */
export interface MoveInput{
 pad:MutableRefObject<Set<string>>;
 clear:MutableRefObject<(()=>void)|null>;
 move(x:number,y:number):void;
 /** The scene ignores movement now (action running, paused or cinematic). */
 blocked():boolean;
 toggleRun():void;
}
interface Props{disabled:boolean;runLocked:boolean;showRun:boolean;travel:boolean;running:boolean;input:MoveInput}

const directions=[['w',ArrowUp,'life.forward'],['a',ArrowLeft,'life.left'],['s',ArrowDown,'life.back'],['d',ArrowRight,'life.right']] as const;

/** Touch run button, joystick and direction pad over the scene canvas. */
function MoveControls({disabled,runLocked,showRun,travel,running,input}:Props){
 const {t}=useLocale();
 const runTouch=useSecondaryTouchActivation(input.toggleRun);
 const runLabel=t(runLocked?'travel.stamina.runLocked':running?'life.run.off':'life.run.on');
 return <>
  {showRun&&<button type="button" className="life-touch-run" disabled={disabled||runLocked} aria-label={runLabel} aria-pressed={running} {...runTouch}>{travel&&<Footprints className="life-run-icon" aria-hidden="true"/>}<span className="life-run-label">{runLabel}</span></button>}
  <TouchMovement disabled={disabled} onMove={input.move}/>
  <div className="life-pad" aria-label={t('life.move')}>
   {directions.map(([key,Icon,label])=><button key={key} type="button" data-direction={key} disabled={disabled} aria-label={t(label)} onPointerDown={e=>{if(input.blocked())return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);input.pad.current.add(key);}} onPointerUp={()=>input.pad.current.delete(key)} onPointerCancel={()=>input.clear.current?.()} onLostPointerCapture={()=>input.pad.current.delete(key)} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();input.pad.current.add(key);}}} onKeyUp={()=>input.pad.current.delete(key)}><Icon size={18}/></button>)}
   {showRun&&<button type="button" className="life-run-toggle" aria-pressed={running} disabled={disabled||runLocked} onClick={input.toggleRun}>{runLabel}</button>}
  </div>
 </>;
}

export const LifeMoveControlsPlain=MoveControls;
/** 3-12 (`hudLean`): the scene re-renders with every HUD update while walking; the controls
 * (icons, joystick, four pad buttons) only when one of their own props changes. */
export const LifeMoveControls=memo(MoveControls);
