import {useEffect,useId,useRef} from 'react';
import {useLocale,type Locale} from './index';
import './first-language-dialog.css';

/** Native modality keeps the first choice above the scene and traps keyboard focus. */
export function FirstLanguageDialog({onSelect}:{onSelect?():void}){
 const {t,locale,setLocale}=useLocale(),dialog=useRef<HTMLDialogElement>(null),title=useId(),description=useId();
 useEffect(()=>{
  const element=dialog.current,previous=document.activeElement;
  element?.showModal();
  element?.querySelector<HTMLButtonElement>(`button[lang="${locale}"]`)?.focus();
  return()=>{element?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 return <dialog ref={dialog} className="first-language-dialog" aria-labelledby={title} aria-describedby={description} onCancel={event=>event.preventDefault()} onKeyDown={event=>event.stopPropagation()}>
  <h2 id={title}>{t('language.first.title')}</h2>
  <p id={description}>{t('language.first.description')}</p>
  <div className="language-switcher" role="group" aria-labelledby={title}>{([['ko','한국어','🇰🇷'],['en','English','🇬🇧'],['es','Español','🇪🇸']] as const).map(([id,label,flag])=><button key={id} type="button" lang={id} onClick={()=>{setLocale(id as Locale);onSelect?.();}}><span className="first-language-flag" aria-hidden="true">{flag}</span><span>{label}</span></button>)}</div>
 </dialog>;
}
