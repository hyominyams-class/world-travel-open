import {WindowSeal} from './WindowSeal';
import {useWindowExit} from './useWindowExit';
import {albumWeather} from './albumWeather';
import {Collection,Notebook} from './culture/Notebook';
import {countryMilestones,countryComparisonProfiles,countryProgressSummary,passportStampKeys,worldSummary} from './worldComparison';
import {FieldJourneyRecords} from './FieldJourneyRecords';
import type {QuizId} from './activities';
import type {TravelAction} from './state';
import {useSecondaryTouchActivation} from './secondaryTouch';
import {restoreHudFocus} from './hudFocus';
import {enterGameFullscreen} from '../game/fullscreen';
import { activeProgress } from './state';
import { useEffect, useId, useRef, useState } from 'react';
import { BookOpen, ArrowRight, X, Check } from 'lucide-react';
import { LanguageSwitcher, useLocale } from '../i18n';
import { loadTravel, currentStep, reduceTravel,saveTravel,hasResumableTravel,type TravelState } from './state';
import {readPhoto,retryPhoto} from './photoMemory';
import {countryActivityIds,activityKey,isPhotoMission} from './activities';
import { stepKey } from './story';
import {loadGraphicsQuality,saveGraphicsQuality,type GraphicsQuality} from '../life/graphicsQuality';
import {GraphicsQualityHint,GraphicsQualityOptions} from '../life/GraphicsQualityControl';
import {countryDefinitions,countryOrder,countryPlayable,type CountryId} from './countries';
import {destinationCards} from './destinationContent';
import './travel.css';
export function travelStorage():Storage|null {try{return window.localStorage;}catch{return null;}}
export function Dialog({title,onClose,children,className,layout,footer,notice,kind,onEscape,onClosing}:{
 title:string;onClose():void;children:React.ReactNode;className?:string;layout?:'game'|'settings';
 footer?:React.ReactNode|((dismiss:()=>void)=>React.ReactNode);notice?:React.ReactNode;kind?:string;onEscape?:()=>void;onClosing?:()=>void;
}){
 const {t}=useLocale();
 const ref=useRef<HTMLDialogElement>(null);
 const animateClose=useWindowExit(ref,onClose);
 const dismiss=()=>{onClosing?.();animateClose();};
 const closeTouch=useSecondaryTouchActivation(layout?dismiss:onClose);
 useEffect(()=>{
  const previous=document.activeElement,dialog=ref.current;
  dialog?.showModal();
  return ()=>{
   dialog?.close();
   queueMicrotask(()=>{
    if(document.querySelector('.travel-game dialog[open]'))return;
    if(layout)restoreHudFocus(previous);
    else if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
   });
  };
 },[]);
 return <dialog ref={ref} aria-label={title} data-window={kind}
  className={'travel-dialog'+(className?' '+className:'')+(layout?' travel-game-dialog':'')+(layout==='settings'?' travel-settings-dialog':'')}
  onCancel={e=>{e.preventDefault();e.stopPropagation();if(onEscape)onEscape();else if(layout)dismiss();else onClose();}}>
  <header>
   <h2>{layout?<><WindowSeal kind={kind}/><span>{title}</span></>:title}</h2>
   <button type="button" className="travel-icon" {...closeTouch} aria-label={t('travel.close')}><X size={21} aria-hidden="true"/></button>
  </header>
  {notice}
  {layout?<><div className="travel-dialog-body">{children}</div>{footer&&<footer className="travel-dialog-footer">{typeof footer==='function'?footer(dismiss):footer}</footer>}</>:children}
 </dialog>;
}
export function Credits(){const {t}=useLocale();return <div className="travel-credit-copy"><p>{t('travel.credits.copy')}</p><p>{t('travel.credits.original')}</p><a href="/audio/cc-weather-v1/ATTRIBUTION.md" target="_blank" rel="noreferrer">{t('travel.credits.audio')}</a><p>{t('travel.credits.music')}</p><p>{t('travel.credits.cinematics')}</p><p>{t('travel.sg.credits')}</p><a href="/assets/singapore/ATTRIBUTION.md" target="_blank" rel="noreferrer">{t('travel.field.credits')}</a><p>{t('travel.eg.credits')}</p><a href="/assets/egypt/ATTRIBUTION.md" target="_blank" rel="noreferrer">{t('travel.field.credits')} · {t('travel.country.eg')}</a><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap · ODbL</a></div>;}
export function Album({state,onPhotoPersisted,showCount=true}:{state:TravelState;showCount?:boolean;onPhotoPersisted?(id:string):void}){
 const {t,locale}=useLocale();const [photos,setPhotos]=useState<{id:string;url?:string;session:boolean}[]>([]);
 useEffect(()=>{let disposed=false;const urls:string[]=[];void Promise.all(activeProgress(state).photos.map(async p=>{const blob=await readPhoto(p.id);const url=blob?URL.createObjectURL(blob):undefined;if(url)urls.push(url);return {id:p.id,url,session:p.storage==='session'};})).then(values=>{if(disposed)urls.forEach(URL.revokeObjectURL);else setPhotos(values);});return()=>{disposed=true;urls.forEach(URL.revokeObjectURL);};},[activeProgress(state).photos]);
 const retry=async(id:string)=>{if(await retryPhoto(id)){if(onPhotoPersisted)onPhotoPersisted(id);else saveTravel(reduceTravel(state,{type:'photoPersisted',id}),travelStorage());setPhotos(list=>list.map(p=>p.id===id?{...p,session:false}:p));}};
 return <>{showCount&&<p>{state.history.length?t('travel.recordCount',{count:new Intl.NumberFormat(locale).format(state.history.length)}):t(activeProgress(state).index?'travel.recordInProgress':'travel.emptyRecords')}</p>}
 {activeProgress(state).index>0&&!activeProgress(state).complete&&<p>{t('travel.progress',{objective:t(stepKey(currentStep({...state,mode:'country'}).id))})}</p>}
 <ul className="travel-memories">{countryMilestones[state.activeCountry].filter(id=>activeProgress(state).completed.includes(id)).map(id=><li key={id}><Check size={16}/>{t(`travel.memory.${id}` as Parameters<typeof t>[0])}</li>)}
 {countryActivityIds(state.activeCountry).filter(id=>activeProgress(state).activities[id].status!=='pending'&&activeProgress(state).activities[id].status!=='legacy').map(id=><li key={id}><Check size={16}/>{t(activityKey(id))}{isPhotoMission(id)&&activeProgress(state).activities[id].status==='observed'&&<> · {t('travel.photo.observed')}</>}</li>)}</ul>
 <div className="travel-album">{photos.map(p=>{const shot=albumWeather(activeProgress(state).photos.find(s=>s.id===p.id)?.weatherSnapshot,locale);return <figure key={p.id}>{p.url?<img src={p.url} alt={t('travel.records')}/>:<p>{t('travel.photo.unavailable')}</p>}{p.session&&<figcaption>{t('travel.photo.memoryOnly')}<button onClick={()=>void retry(p.id)}>{t('travel.photo.retrySave')}</button></figcaption>}{shot&&<figcaption>{shot.text} <small>{t(shot.source)}</small></figcaption>}</figure>;})}</div>{!photos.length&&<p>{t('travel.noPhotos')}</p>}</>;
}
export function CountryOverview({onEnter}:{onEnter():void}){
 const {t}=useLocale();
 return <><p>{t('travel.destination.bookHint')}</p><div className="travel-country-overview">{destinationCards.map(card=><article key={card.id}>
  <img src={card.image} alt="" decoding="async"/>
  {!countryPlayable(card.id)&&<span className="travel-country-maintenance">{t('travel.destination.maintenance')}</span>}
  <div><h3>{t(card.name)}</h3><p>{t(card.summary)}</p><small>{t('travel.destination.art')}</small></div>
 </article>)}</div><button className="travel-primary travel-country-enter" onClick={onEnter}>{t('travel.destination.enterLibrary')}<ArrowRight size={18}/></button></>;
}
function CountryComparison({state}:{state:TravelState}){
 const {t,locale}=useLocale(),number=new Intl.NumberFormat(locale);
 return <div className="travel-comparison-grid">{destinationCards.map(card=>{
  const summary=countryProgressSummary(state,card.id),profile=countryComparisonProfiles[card.id];
  return <article key={card.id} className="travel-comparison-card" data-stamp={summary.stamp}>
   <header><h3>{t(card.name)}</h3>{summary.visited&&<span className="travel-passport-stamp" data-stamp={summary.stamp}>{t(passportStampKeys[summary.stamp])}</span>}</header>
   {summary.visited?<><dl>{(['climate','food','life'] as const).map(row=><div key={row}><dt>{t(`travel.compare.${row}`)}</dt><dd>{t(profile[row])}</dd></div>)}</dl>
    <footer><span>{t('travel.passport.progress',{clues:number.format(summary.discoveries),clueTotal:number.format(summary.discoveryTotal),quizzes:number.format(summary.quizzes),quizTotal:number.format(summary.quizTotal)})}</span><span>{t('travel.compare.photos',{count:number.format(summary.photos)})}</span></footer>
   </>:<div className="travel-comparison-teaser"><strong>{t('travel.compare.locked')}</strong><p>{t(card.summary)}</p><p>{t('travel.compare.bookHint')}</p></div>}
  </article>;
 })}</div>;
}
export function CountryRecords({state,onChange,onAction,initialQuiz,initialTab,foodRecord}:{foodRecord?:(country:CountryId|'compare')=>React.ReactNode;state:TravelState;onChange?(state:TravelState):void;onAction?(action:TravelAction):void;initialQuiz?:QuizId;initialTab?:CountryId|'compare'}){
 const {t,locale}=useLocale();const [country,setCountry]=useState<CountryId|'compare'>(initialTab??state.activeCountry);
 const ids=[...countryOrder,'compare'] as const,summary=worldSummary(state),number=new Intl.NumberFormat(locale);
 return <><p>{state.history.length?t('travel.recordCount',{count:new Intl.NumberFormat(locale).format(state.history.length)}):t(state.notes?.visited.length||countryOrder.some(id=>state[id].index>0)?'travel.recordInProgress':'travel.emptyRecords')}</p>
  <p className="travel-world-summary">{t('travel.compare.worldSummary',{done:number.format(summary.completedCountries),clues:number.format(summary.totalDiscoveries),quizzes:number.format(summary.totalQuizzes)})}</p>
  {state.notes?.visited.length?<Collection notes={state.notes}/>:null}
  <div className="travel-record-tabs" role="tablist" aria-label={t('travel.records.country')}>{ids.map((id,index)=><button key={id} id={`travel-record-tab-${id}`} role="tab" aria-selected={country===id} aria-controls="travel-record-panel" tabIndex={country===id?0:-1} onClick={()=>setCountry(id)} onKeyDown={event=>{
   const next=event.key==='ArrowRight'?ids[(index+1)%ids.length]:event.key==='ArrowLeft'?ids[(index+ids.length-1)%ids.length]:event.key==='Home'?ids[0]:event.key==='End'?ids[ids.length-1]:null;
   if(next){event.preventDefault();setCountry(next);document.getElementById(`travel-record-tab-${next}`)?.focus();}
  }}>{t(id==='compare'?'travel.compare.tab':countryDefinitions[id].name)}</button>)}</div>
  <div id="travel-record-panel" role="tabpanel" aria-labelledby={`travel-record-tab-${country}`}>
   {foodRecord?.(country)}
   {country==='compare'?<CountryComparison state={state}/>:<>
   {(country==='rw'||country==='ru')&&state[country].complete&&<p className="travel-country-summary">{t(country==='rw'?'travel.rw.record.summary':'travel.ru.record.summary')}</p>}
   <Notebook key={'book-'+country} country={country} state={state} allowTravel={!!onAction} send={action=>{
    if(onAction){onAction(action);return;}
    const saved=reduceTravel(loadTravel(travelStorage()),action);
    saveTravel(saved,travelStorage());onChange?.(saved);
   }}/>
   <FieldJourneyRecords key={`field-${country}`} state={{...state,activeCountry:country}} initialQuiz={country===state.activeCountry?initialQuiz:undefined}
    onRevisit={onAction?(countryId,mission)=>onAction({type:'fieldRevisit',countryId,mission}):undefined}
    onAnswer={(countryId,id,answer)=>{
     const action={type:'fieldQuiz',countryId,id,answer} as const;
     if(onAction){onAction(action);return;}
     const saved=reduceTravel(loadTravel(travelStorage()),action);
     saveTravel(saved,travelStorage());onChange?.(saved);
    }}/>
   <Album key={`album-${country}`} state={{...state,activeCountry:country}} showCount={false} onPhotoPersisted={id=>{
    const action={type:'photoPersisted',countryId:country,id} as const;
    if(onAction){onAction(action);return;}
    const saved=reduceTravel(loadTravel(travelStorage()),action);
    saveTravel(saved,travelStorage());onChange?.(saved);
   }}/></>}</div>
 </>;
}
export function TravelTitle({navigate}:{navigate(path:string):void}){
 const {t}=useLocale();const [panel,setPanel]=useState<'countries'|'records'|'settings'|'credits'|null>(null);const [state,setState]=useState(()=>loadTravel(travelStorage()));
 const [quality,setQuality]=useState<GraphicsQuality>(()=>loadGraphicsQuality(travelStorage())),qualityHint=useId();const [video,setVideo]=useState(false);const [movie,setMovie]=useState<{hd:string;mobile:string}|null>(null);
 const [activeMenu,setActiveMenu]=useState(0);
 const titleRef=useRef<HTMLElement>(null);const menuRef=useRef<HTMLElement>(null);const titleVideo=useRef<HTMLVideoElement>(null);
 useEffect(()=>{
  const sync=()=>{const el=titleVideo.current;if(!el)return;if(panel||document.hidden)el.pause();else void el.play().catch(()=>{});};
  sync();document.addEventListener('visibilitychange',sync);return()=>document.removeEventListener('visibilitychange',sync);
 },[panel,movie,quality]);
 useEffect(()=>{
  const title=titleRef.current,menu=menuRef.current;
  if(!title||!menu||panel)return;
  const buttons=Array.from(menu.querySelectorAll<HTMLButtonElement>('button'));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),finePointer=matchMedia('(hover: hover) and (pointer: fine)');
  let frame=0,pointer={x:0,y:0};
  const reset=()=>{cancelAnimationFrame(frame);frame=0;buttons.forEach(button=>button.style.removeProperty('--menu-near'));};
  const move=(event:PointerEvent)=>{
   if(event.pointerType!=='mouse'||reduced.matches||!finePointer.matches){reset();return;}
   pointer={x:event.clientX,y:event.clientY};
   if(frame)return;
   frame=requestAnimationFrame(()=>{
    frame=0;
    // Read layout once before writes; avoid a layout flush for each menu item.
    const rects=buttons.map(button=>button.getBoundingClientRect());
    buttons.forEach((button,index)=>{
     if(button.disabled){button.style.removeProperty('--menu-near');return;}
     const rect=rects[index];
     const dx=Math.max(rect.left-pointer.x,0,pointer.x-rect.right),dy=Math.max(rect.top-pointer.y,0,pointer.y-rect.bottom);
     const near=Math.max(0,1-Math.hypot(dx,dy)/90)**2;
     button.style.setProperty('--menu-near',near.toFixed(3));
    });
   });
  };
  title.addEventListener('pointermove',move);title.addEventListener('pointerleave',reset);
  window.addEventListener('blur',reset);reduced.addEventListener('change',reset);finePointer.addEventListener('change',reset);
  return()=>{reset();title.removeEventListener('pointermove',move);title.removeEventListener('pointerleave',reset);window.removeEventListener('blur',reset);reduced.removeEventListener('change',reset);finePointer.removeEventListener('change',reset);};
 },[panel]);
 useEffect(()=>{const abort=new AbortController();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)void fetch('/assets/travel/media.json',{signal:abort.signal}).then(r=>r.ok?r.json():null).then(setMovie).catch(()=>{});return()=>abort.abort();},[]);
 const enterLibrary=()=>{void enterGameFullscreen();saveTravel(reduceTravel(state,{type:'hub'}),travelStorage());navigate('/play');};
 const canResume=hasResumableTravel(state);
 const resume=()=>{void enterGameFullscreen();navigate('/play');};
 return <main ref={titleRef} className="travel-title">
  <div className="travel-title-art"><img src="/assets/travel/library-title.webp" alt=""/>{movie&&<video ref={titleVideo} autoPlay={!panel} muted loop playsInline poster="/assets/travel/library-title.webp" className={video?'is-playing':''} onCanPlay={()=>setVideo(true)} onError={()=>setVideo(false)} src={innerWidth<800||quality!=='high'?movie.mobile:movie.hd}/>}</div>
  <section className="travel-title-content" aria-labelledby="travel-title-heading">
   <div className="travel-title-book" aria-hidden="true"><BookOpen size={48} strokeWidth={1.4}/></div>
   <h1 id="travel-title-heading" lang="en"><span>{t('travel.title')}</span></h1>
   <nav ref={menuRef} className="travel-title-menu" aria-label={t('travel.title.menu')} onKeyDown={event=>{
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
    event.preventDefault();buttons[next]?.focus();
   }}>
    <button className="travel-title-start" data-highlighted={activeMenu===0} onPointerEnter={()=>setActiveMenu(0)} onFocus={()=>setActiveMenu(0)} onClick={enterLibrary}>{t('travel.title.start')}</button>
    <button data-highlighted={activeMenu===1} onPointerEnter={()=>{if(canResume)setActiveMenu(1);}} onFocus={()=>setActiveMenu(1)} onClick={resume} disabled={!canResume}>{t('travel.title.resume')}</button>
    <button data-highlighted={activeMenu===2} onPointerEnter={()=>setActiveMenu(2)} onFocus={()=>setActiveMenu(2)} onClick={()=>setPanel('settings')}>{t('travel.title.settings')}</button>
    <button data-highlighted={activeMenu===3} onPointerEnter={()=>setActiveMenu(3)} onFocus={()=>setActiveMenu(3)} onClick={()=>setPanel('records')}>{t('travel.records')}</button>
   </nav>
  </section>
  <footer className="travel-title-links"><button onClick={()=>setPanel('countries')}>{t('travel.country.choose')}</button><button onClick={()=>setPanel('credits')}>{t('travel.title.credits')}</button></footer>
  {panel&&<Dialog title={t(panel==='countries'?'travel.country.choose':`travel.${panel}`)} className={panel==='countries'?'travel-country-overview-dialog':undefined} onClose={()=>setPanel(null)}>
   {panel==='countries'?<CountryOverview onEnter={enterLibrary}/>:panel==='records'?<CountryRecords state={state} onChange={setState}/>:panel==='credits'?<Credits/>:<>
    <div className="travel-dialog-language"><LanguageSwitcher/></div>
    <label className="travel-title-quality">{t('graphics.quality')}<select value={quality} aria-describedby={qualityHint} onChange={e=>{const next=e.target.value as GraphicsQuality;setQuality(next);saveGraphicsQuality(travelStorage(),next);}}><GraphicsQualityOptions/></select><GraphicsQualityHint value={quality} id={qualityHint}/></label>
    <p>{t('travel.controls')}</p><a href="/scenarios">{t('game.legacy')}</a>
   </>}
  </Dialog>}
 </main>;
}
