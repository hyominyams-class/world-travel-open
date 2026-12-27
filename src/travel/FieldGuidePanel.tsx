import {foodJourneyEnabled} from './foodJourney/availability';
import {FoodComparison} from './foodJourney/FoodComparison';
import {OpenAtlas,type AtlasProps} from './culture/OpenAtlas';
import {menu,servingFor,type FoodJournal,type Serving} from './foodJourney/catalog';
import {stops,type StopId} from './culture/stops';
import {ArrowLeft,MapPin,Navigation,Maximize2,RefreshCw,X} from 'lucide-react';
import {useState,useEffect,useRef,useLayoutEffect} from 'react';
import {useLocale} from '../i18n';
import type {CountryId} from './countries';
import type {Place} from '../life/state';
import {foods,placePhotos,type FoodId} from './fieldGuide';
import './field-guide.css';
export function FoodPhoto({id,compact=false,badge}:{id:FoodId;compact?:boolean;badge?:React.ReactNode}){
 const {t}=useLocale(),entry=foods[id];
 return <figure className={'travel-food-photo'+(compact?' is-compact':'')}>
  <img loading={compact?'eager':'lazy'} src={entry.image} alt={t(entry.name)} width="1152" height="768" decoding="async"/>
  <figcaption><strong>{t(entry.name)}{badge}</strong>{!compact&&<><p>{t(entry.detail)}</p><small>{t('travel.field.illustration')}</small></>}</figcaption>
 </figure>;
}
export function PlacePhoto({entry,compact=false}:{entry:typeof placePhotos[number];compact?:boolean}){
 const {t,locale}=useLocale();
 const dated=/^\d{4}-\d{2}-\d{2}/.test(entry.date),date=dated?new Intl.DateTimeFormat(locale,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(entry.date.slice(0,10)+'T12:00:00Z')):entry.date;
 const source=entry.sourcePage.includes('commons.wikimedia.org')?entry.sourcePage+(entry.sourcePage.includes('?')?'&':'?')+'uselang='+locale:entry.sourcePage;
 return <figure className={'travel-place-photo'+(compact?' is-compact':'')} lang={locale}>
  <img loading={compact?'eager':'lazy'} src={entry.url} alt={t(entry.name)} decoding="async"/>
  <figcaption><strong>{t(entry.name)}</strong><p>{t(entry.detail)}</p><small className="travel-photo-credit"><span>{entry.creator}</span><a href={source} target="_blank" rel="noreferrer">{t('travel.field.source')}</a><a href={entry.licenseUrl} target="_blank" rel="noreferrer">{entry.license}</a>{!compact&&<span>{date}</span>}<span>{t('travel.field.resized')}</span></small></figcaption>
 </figure>;
}
/** Keep the thumbnail in the space above the ticket. The full image, description
 * and credits open without advancing the conversation or leaving the scene. */
export function GuideReference({media}:{media:{food?:FoodId;photo?:typeof placePhotos[number]}}){
 const {t}=useLocale();
 const dialog=useRef<HTMLDialogElement>(null);
 const [failed,setFailed]=useState(false);
 const [expanded,setExpanded]=useState(false);
 useLayoutEffect(()=>{if(expanded)dialog.current?.showModal();},[expanded]);
 const entry=media.food?foods[media.food]:media.photo;
 if(!entry)return null;
 const name=t(entry.name);
 const src='image' in entry?entry.image:entry.url;
 return <aside className="guide-reference">
  <button type="button" className="guide-reference-open" aria-label={failed?t('travel.reference.retry'):t('travel.reference.open',{name})}
   aria-haspopup={failed?undefined:'dialog'} onClick={()=>{
    if(failed){setFailed(false);return;}
    setExpanded(true);
   }}>
   {failed?<RefreshCw aria-hidden="true"/>:<>
    <img src={src} alt={name} onError={()=>setFailed(true)}/>
    <span className="guide-reference-expand"><Maximize2 size={16} aria-hidden="true"/></span>
   </>}
  </button>
  <div className="guide-reference-caption">
   <strong>{name}</strong>
   {media.photo?<small>{media.photo.creator} · <a href={media.photo.sourcePage} target="_blank" rel="noreferrer">{t('travel.field.source')}</a> · <a href={media.photo.licenseUrl} target="_blank" rel="noreferrer">{media.photo.license}</a></small>:<small>{t('travel.field.illustration')}</small>}
  </div>
  {expanded&&<dialog className="guide-reference-view" ref={dialog} aria-label={name} onClose={()=>setExpanded(false)}
    onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
   <button type="button" aria-label={t('travel.close')} onClick={()=>dialog.current?.close()}><X size={23}/></button>
   {media.food?<FoodPhoto id={media.food}/>:media.photo&&<PlacePhoto entry={media.photo}/>}
  </dialog>}
 </aside>;
}

interface GuideProps extends AtlasProps {
 selected?:FoodId;setSelected:(food?:FoodId)=>void;
 journal?:FoodJournal;initialFood?:FoodId;stall?:StopId;onOrder?:(item:Serving)=>void;onRoute?:(item:Serving)=>void;
}
export function FieldGuide({country,place,selected,setSelected,journal,initialFood,stall,onOrder,onRoute,...atlas}:GuideProps){
 const tabs=['places','food','culture'] as const;
 const {t,locale}=useLocale(),[tab,setTab]=useState<typeof tabs[number]>(initialFood?'food':'places');
 const [filter,setFilter]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 const returnTo=useRef<{id:FoodId;top:number;width:number}|undefined>(undefined);
 const playable=foodJourneyEnabled?menu.filter(m=>foods[m.food].country===country):[];
 const number=new Intl.NumberFormat(locale);
 const complete=playable.every(m=>journal?.tasted.includes(m.food));
 const active=selected&&servingFor(selected);
 // The child mounts before the native dialog is shown. Focus after showModal().
 useEffect(()=>{
  if(!initialFood)return;
  const frame=requestAnimationFrame(()=>{
   const button=root.current?.querySelector<HTMLButtonElement>('#taste-'+initialFood);
   button?.focus({preventScroll:true});
   button?.closest('figure')?.scrollIntoView({block:'nearest'});
  });
  return ()=>cancelAnimationFrame(frame);
 },[initialFood]);
 useLayoutEffect(()=>{
  const body=root.current?.closest<HTMLElement>('.travel-dialog-body');
  if(!body)return;
  if(selected){
   body.scrollTop=0;
   root.current?.querySelector<HTMLButtonElement>('.food-return')?.focus({preventScroll:true});
  }else if(returnTo.current){
   const {id,top,width}=returnTo.current;
   const button=root.current?.querySelector<HTMLButtonElement>('#taste-'+id);
   body.scrollTop=top;
   button?.focus({preventScroll:true});
   if(body.clientWidth!==width)button?.scrollIntoView({block:'center'});
   returnTo.current=undefined;
  }
 },[selected]);
 const chooseTab=(id:typeof tabs[number])=>{
  returnTo.current=undefined;
  setSelected(undefined);
  setTab(id);
 };
 const openFood=(id:FoodId)=>{
  const body=root.current?.closest<HTMLElement>('.travel-dialog-body');
  if(body)returnTo.current={id,top:body.scrollTop,width:body.clientWidth};
  setSelected(id);
 };
 const cards=<>
  {active&&<article className="food-visit">
   <button type="button" className="food-return" onClick={()=>setSelected(undefined)}><ArrowLeft size={17}/>{t('travel.field.food')}</button>
   <div className="food-visit-content">
    <FoodPhoto id={active.food}/>
    <div className="food-location">
     <span><MapPin size={17}/>{t(`life.place.${stops[active.stop].place}`)}</span>
     <h3>{t(stops[active.stop].title)}</h3>
     {stall===active.stop&&onOrder?<button className="travel-primary" onClick={()=>onOrder(active)}>{t('food.menu')}</button>
      :atlas.go?<button className="travel-primary" onClick={()=>onRoute?onRoute(active):atlas.go?.(active.stop)}><Navigation size={17}/>{t('food.route')}</button>:<p>{t('food.explore')}</p>}
    </div>
   </div>
  </article>}
  <div hidden={!!active}>
  {playable.length>0&&<div className="food-count">{t('food.progress',{count:number.format(playable.filter(m=>journal?.tasted.includes(m.food)).length),total:number.format(playable.length)})}
    {!complete&&<button aria-pressed={filter} onClick={()=>setFilter(v=>!v)}>{t(filter?'food.all':'food.filter')}</button>}</div>}
  {foodJourneyEnabled&&<FoodComparison key={country} country={country} journal={journal} complete={complete}/>}
  <div className="travel-field-grid">{Object.values(foods).filter(f=>f.country===country&&(!filter||complete||!journal?.tasted.includes(f.id))).map(f=>{
   const tasted=journal?.tasted.includes(f.id);
   return <FoodPhoto key={f.id} id={f.id} badge={foodJourneyEnabled&&servingFor(f.id)&&<button aria-label={t(f.name)+' · '+t(tasted?'food.tasted':journal?.found.includes(f.id)?'food.found':'food.visit')} id={'taste-'+f.id} className="food-badge" data-tasted={tasted} onClick={()=>openFood(f.id)}>
    {t(tasted?'food.tasted':journal?.found.includes(f.id)?'food.found':'food.visit')}</button>}/>;
  })}</div></div></>;
 const photos=placePhotos.filter(p=>p.country===country).sort((a,b)=>Number(b.place===place)-Number(a.place===place));
 return <div className="travel-field-guide" ref={root}>
  <div className="travel-field-tabs" role="tablist" aria-label={t('travel.field.title')}>{tabs.map((id,index)=><button key={id} id={'field-tab-'+id} type="button" role="tab" aria-selected={tab===id} aria-controls={'field-'+id} onKeyDown={event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?'places':event.key==='End'?'culture':tabs[(index+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length];chooseTab(next);document.getElementById('field-tab-'+next)?.focus();}}} onClick={()=>chooseTab(id)}>{t(id==='culture'?'travel.culture.tab':`travel.field.${id}`)}</button>)}</div>
  <section role="tabpanel" id={'field-'+tab} aria-labelledby={'field-tab-'+tab}>
   {tab==='culture'?<OpenAtlas country={country} place={place} {...atlas}/>:tab==='places'?<><p>{t('travel.field.historical')}</p><div className="travel-field-grid">{photos.map(entry=><PlacePhoto key={entry.id} entry={entry}/>)}</div></>:<>{cards}{!active&&country==='kr'&&<p>{t('travel.lesson.eoljuga')}</p>}</>}
  </section>
 </div>;
}
