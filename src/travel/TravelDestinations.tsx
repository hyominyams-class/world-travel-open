import {Collection} from './culture/Notebook';
import {countryProgressSummary,passportStampKeys,worldSummary} from './worldComparison';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,ArrowRight} from 'lucide-react';
import {useLocale} from '../i18n';
import {countryPlayable,type CountryId} from './countries';
import type {TravelState} from './state';
import './destinations.css';

import {destinationCards} from './destinationContent';

export function TravelDestinations({state,onSelect,onExplore,onBack,notice}:{state:TravelState;onExplore?:(country:CountryId)=>void;onSelect(country:CountryId,newJourney?:boolean):void;onBack():void;notice?:ReactNode}){
 const [explore,setExplore]=useState(false);
 const {t,locale}=useLocale(),number=new Intl.NumberFormat(locale),collection=worldSummary(state),heading=useRef<HTMLHeadingElement>(null),root=useRef<HTMLElement>(null),confirm=useRef<HTMLButtonElement>(null),restartTrigger=useRef<HTMLButtonElement>(null),[restart,setRestart]=useState<CountryId|null>(null);
 useEffect(()=>{const previous=document.activeElement;heading.current?.focus({preventScroll:true});return()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};},[]);
 useEffect(()=>{if(restart)confirm.current?.focus({preventScroll:true});else restartTrigger.current?.focus({preventScroll:true});},[restart]);
 const onKeyDown=(event:React.KeyboardEvent)=>{
  if(event.key==='Escape'){event.preventDefault();if(restart)setRestart(null);else onBack();return;}
  if(event.key!=='Tab')return;
  const focusable=root.current?.querySelectorAll<HTMLButtonElement>(restart?'.travel-destination-confirm button':'button:not(:disabled)');
  if(!focusable?.length)return;
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&(document.activeElement===first||document.activeElement===heading.current)){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 };
 return <section ref={root} className="travel-destinations" role="dialog" aria-modal="true" aria-labelledby="travel-destination-title" onKeyDown={onKeyDown}>
  <header className="travel-destinations-header" inert={!!restart}><span>WORLD TRAVEL LIBRARY</span></header>
  <div className="travel-destinations-content" inert={!!restart}>
   <div className="travel-destinations-intro"><h1 ref={heading} tabIndex={-1} id="travel-destination-title">{t('travel.destination.title')}</h1><p>{t(explore?'travel.culture.subtitle':'travel.destination.subtitle')}</p></div>
   {onExplore&&<div className="culture-modes"><button aria-pressed={!explore} onClick={()=>setExplore(false)}>{t('travel.culture.journey')}</button>
    <button aria-pressed={explore} onClick={()=>setExplore(true)}>{t('travel.culture.explore')}</button></div>}
   {explore?<Collection notes={state.notes}/>:<p className="travel-passport-collection">{t('travel.passport.collection',{complete:number.format(collection.completedCountries),master:number.format(collection.masterCountries)})}</p>}
   {notice}
   <div className="travel-destinations-grid">{destinationCards.map(card=>{
    const available=countryPlayable(card.id),progress=state[card.id],summary=countryProgressSummary(state,card.id);
    const earned=available&&(summary.stamp==='complete'||summary.stamp==='master');
    const action=explore?'travel.culture.explore':progress?.complete?'travel.destination.revisit':progress&&progress.index>0?'travel.destination.resume':'travel.destination.start';
    return <div key={card.id} className="travel-destination-tile"><button type="button" className={'travel-destination-card'+(available?' is-available':' is-preview')} disabled={!available} onClick={()=>explore&&onExplore?onExplore(card.id):onSelect(card.id)} aria-label={[t(card.name),earned&&t(passportStampKeys[summary.stamp]),t(available?action:'travel.destination.maintenance')].filter(Boolean).join(' · ')}>
     <img src={card.image} alt="" decoding="async"/>
     {!available&&<span className="travel-destination-maintenance">{t('travel.destination.maintenance')}</span>}
     {earned&&<span className="travel-destination-status" data-stamp={summary.stamp}>{t(passportStampKeys[summary.stamp])}</span>}
     <span className="travel-destination-art">{t('travel.destination.art')}</span>
     <span className="travel-destination-copy"><strong>{t(card.name)}</strong><span>{t(explore?`travel.culture.question.${card.id}`:card.summary)}</span>{summary.visited&&<span className="travel-destination-progress">{t('travel.passport.progress',{clues:number.format(summary.discoveries),clueTotal:number.format(summary.discoveryTotal),quizzes:number.format(summary.quizzes),quizTotal:number.format(summary.quizTotal)})}</span>}<span className="travel-destination-action">{t(available?action:'travel.destination.maintenance')}<ArrowRight size={18}/></span></span>
    </button>{!explore&&available&&progress&&(progress.index>0||progress.complete)&&<button type="button" className="travel-destination-new" onClick={event=>{restartTrigger.current=event.currentTarget;setRestart(card.id as CountryId);}}>{t('travel.destination.newJourney')}</button>}</div>;
   })}</div>
   <button type="button" className="travel-destination-back" onClick={onBack}><ArrowLeft size={17}/>{t('travel.destination.back')}</button>
  </div>
  {restart&&<div className="travel-destination-confirm" role="alertdialog" aria-modal="true" aria-label={t('travel.destination.newJourney')}><p>{t('travel.destination.newConfirm')}</p><div><button ref={confirm} className="travel-primary" onClick={()=>onSelect(restart,true)}>{t('travel.destination.newJourney')}</button><button onClick={()=>setRestart(null)}>{t('travel.cancel')}</button></div></div>}
 </section>;
}
