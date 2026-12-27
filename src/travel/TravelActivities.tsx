import {restoreHudFocus} from './hudFocus';
import {useEffect,useRef} from 'react';
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Camera,Check,Focus,RotateCcw,X} from 'lucide-react';
import {useLocale,type MessageKey} from '../i18n';
import {activityKey,type PhotoMissionId} from './activities';
import type {PhotoFrame} from './photo';
import {useSecondaryTouchActivation} from './secondaryTouch';

export function TravelPhotoHud({mission,frame,draft,saving,error,onCapture,onAlign,onClose,onContinue,onRetake,onObserve,onRetry}:{
 mission:PhotoMissionId|null;frame:PhotoFrame;draft?:{url:string;storage:'pending'|'saved'|'session'};saving:boolean;error:boolean;
 onCapture():void;onAlign():void;onClose():void;onContinue():void;onRetake():void;onObserve?():void;onRetry():void;
}){
 const {t}=useLocale();
 const closeButton=useRef<HTMLButtonElement>(null);
 const captureTouch=useSecondaryTouchActivation(onCapture);
 const alignTouch=useSecondaryTouchActivation(onAlign);
 const keepTouch=useSecondaryTouchActivation(onContinue);
 const retakeTouch=useSecondaryTouchActivation(onRetake);
 useEffect(()=>{const previous=document.activeElement;closeButton.current?.focus({preventScroll:true});return()=>queueMicrotask(()=>restoreHudFocus(previous));},[]);
 const Direction=frame.reason==='turnLeft'?ArrowLeft:frame.reason==='turnRight'?ArrowRight:frame.reason==='lookUp'?ArrowUp:ArrowDown;
 const reason=error?'travel.photoFailed':`travel.photo.${frame.reason}` as MessageKey;
 const title=t(draft?'travel.photo.review':mission?activityKey(mission):'travel.photo.free');
 return <section className={'travel-photo-mode'+(draft?' is-preview':'')} aria-label={t('travel.photo')}>
  <header><div><h1>{title}</h1></div><button ref={closeButton} className="travel-photo-close" onClick={onClose} aria-label={t('travel.close')} disabled={saving}><X aria-hidden="true"/></button></header>
  {mission==='rain_window'&&!draft&&<figure className="travel-photo-reference"><img src="/assets/travel/photo-references/cafe-window-v1.webp" alt={t('travel.photo.cafeReference.alt')} width="960" height="720"/><figcaption><strong>{t('travel.photo.cafeReference.title')}</strong><small>{t('travel.photo.cafeReference.credit')}</small></figcaption></figure>}
  {draft?<div className="travel-photo-preview"><img src={draft.url} alt={title}/></div>:<>
   {frame.rect&&<div className={'travel-subject-frame'+(frame.ready?' is-ready':'')} aria-hidden="true" style={{left:frame.rect.x*100+'%',top:frame.rect.y*100+'%',width:frame.rect.width*100+'%',height:frame.rect.height*100+'%'}}><i/><i/><i/><i/></div>}
   {frame.direction&&<div className={'travel-photo-direction '+frame.reason} aria-hidden="true"><Direction size={36}/></div>}
  </>}
  <footer>
   {draft&&<div className={'travel-photo-save-row travel-photo-save-state is-'+draft.storage}>
    <span role="status">{t(error?'travel.photoFailed':draft.storage==='pending'?'travel.photo.saving':draft.storage==='saved'?'travel.photo.deviceSaved':'travel.photo.memoryOnly')}</span>
    {draft.storage==='session'&&<button onClick={onRetry} disabled={saving}>{t('travel.photo.retrySave')}</button>}
   </div>}
   {!draft&&(mission||!frame.ready||error)&&<div className={'travel-photo-status'+(frame.ready&&!error?' is-ready':'')} role="status">{frame.ready&&!error?<Check size={18} aria-hidden="true"/>:<Focus size={18} aria-hidden="true"/>}<span>{t(reason)}</span></div>}
   <div className="travel-photo-buttons">{draft?<><button className="travel-primary" {...keepTouch} disabled={saving||draft.storage==='pending'}><Check size={20} aria-hidden="true"/>{t('travel.photo.keep')}</button><button {...retakeTouch} disabled={saving||draft.storage==='pending'}><RotateCcw size={18} aria-hidden="true"/>{t('travel.photo.retake')}</button></>:<><button className="travel-shutter" {...captureTouch} disabled={!frame.ready||saving}><Camera size={20} aria-hidden="true"/>{t('travel.photo.shutter')}</button>{mission&&<button {...alignTouch} disabled={saving}><Focus size={18} aria-hidden="true"/>{t('travel.photo.assist')}</button>}</>}</div>
   {mission&&!draft&&onObserve&&<button className="travel-photo-observe" onClick={onObserve} disabled={saving}>{t('travel.photo.observeInstead')}</button>}
  </footer>
 </section>;
}
