import {Check} from 'lucide-react';
import {Evidence} from './Evidence';
import {fieldPairs} from './routes';
import {useRef,useState,useEffect} from 'react';
import {ArrowLeft,ArrowUpRight,ChevronRight,BookOpen,MapPin} from 'lucide-react';
import {useLocale,type Locale, type MessageKey} from '../../i18n';
import {registerCultureNotes} from '../../i18n/catalog';
import {type StopId,stops,localStops} from './stops';
import {cultureNotes,topics,stopTopics} from './atlas.generated';
import sources from '../../../data/culture/sources.json';
import {foods,placePhotos} from '../fieldGuide';
import {PlacePhoto} from '../FieldGuidePanel';
import {Diagram} from './Diagram';
import type {AtlasProps} from './OpenAtlas';
import './atlas.css';

registerCultureNotes(cultureNotes);
type TopicId=keyof typeof topics;
function parameters(id:TopicId,locale:Locale){
 const number=new Intl.NumberFormat(locale);
 return {height:number.format(1850),temp:number.format(id==='ru_normal'?10:0),
  date:new Intl.DateTimeFormat(locale,{month:'long',day:'numeric',timeZone:'Africa/Kigali'}).format(Date.UTC(2024,3,7,10))};
}
export default function Atlas({country,place,initial,visited,near,record,go,notes,answer,onReadBack}:AtlasProps){
 const {t,locale}=useLocale();
 const [selected,setSelected]=useState<StopId|'memory'|undefined>(initial);
 const heading=useRef<HTMLHeadingElement>(null);
 const last=useRef<typeof selected>(undefined);
 useEffect(()=>{
  if(!heading.current)return;
  if(selected){
   heading.current.focus({preventScroll:true});
   if(onReadBack)heading.current.scrollIntoView({block:'start'});
   else heading.current.closest('.travel-dialog-body')?.scrollTo(0,0);
  }else if(last.current){
   const previous=heading.current.parentElement?.querySelector<HTMLButtonElement>('[data-stop="'+last.current+'"]');
   previous?.focus({preventScroll:true});
   previous?.scrollIntoView({block:'nearest'});
  }
  last.current=selected;
 },[selected]);
 const list=localStops(country);
 const places=[...new Set(list.map(id=>stops[id].place))].sort((a,b)=>Number(b===place)-Number(a===place));
 if(!selected)return <section className="atlas">
  <h3 ref={heading} tabIndex={-1}>{t('travel.culture.country')}</h3>
  {places.map(p=><div className="atlas-group" key={p}>
   <h4><MapPin size={16} aria-hidden="true"/>{t(`life.place.${p}`)}</h4>
   {list.filter(id=>stops[id].place===p).map(id=><button key={id} data-stop={id} onClick={()=>setSelected(id)}>
    <span>{visited?.includes(id)&&<Check size={16} aria-label={t('travel.culture.noted')}/>} {t(stops[id].title)}</span><ChevronRight size={17} aria-hidden="true"/>
   </button>)}
  </div>)}
  {country==='rw'&&<div className="atlas-group"><button data-stop="memory" onClick={()=>setSelected('memory')}><BookOpen size={18}/>{t('travel.culture.memory')}</button></div>}
 </section>;
 const stop=selected==='memory'?undefined:stops[selected];
 const page=selected==='memory'?undefined:stopTopics[selected];
 const ids:readonly TopicId[]=page?[...page.onsite,...page.context]:['rw_memory'];
 const photo=placePhotos.find(p=>p.id===page?.visual);
 const dishes=ids.flatMap(id=>{const item=topics[id].food;return item?[item]:[];});
 return <article className="atlas">
  <div className="atlas-heading">
  <div><h3 tabIndex={-1} ref={heading}>{t(stop?.title??'travel.culture.memory')}</h3>
  {stop?<p className="atlas-place">{t(`life.place.${stop.place}`)}</p>:<p>{t('travel.culture.optional')}</p>}
  </div>
  <button className="atlas-back" onClick={onReadBack??(()=>setSelected(undefined))}><ArrowLeft size={16}/>{t(onReadBack?'travel.evidence.read':'travel.culture.stories')}</button>
  </div>
  <div className={page&&page.visual!=='food'?'atlas-spread':''}>
   {photo?<PlacePhoto entry={photo}/>:page&&page.visual!=='food'?<Diagram kind={page.visual}/>:null}
   <div className={dishes.length>1&&page?.visual==='food'?'atlas-foods':dishes.length?'atlas-mixed':''}>
    {ids.map((key,i)=>{
     const item=topics[key],source=sources[item.source],dish=item.food&&foods[item.food];
     return <section className="atlas-note" key={key} data-topic={key}>
      <div className="atlas-category">{t(`travel.culture.${item.category}` as MessageKey)}{page&&<> · {t(i<page.onsite.length?'travel.culture.here':'travel.culture.away')}</>}</div>
      {dish&&<figure>
       <img src={dish.image} loading="lazy" alt={t(dish.name)} width={720} height={480}/>
       <figcaption><strong>{t(dish.name)}</strong><small>{t('travel.field.illustration')}</small></figcaption>
      </figure>}
      <p>{t(item.message,parameters(key,locale))}</p>
      <a href={source.url} target="_blank" rel="noreferrer">{t('travel.culture.source')} · {source.publisher}<ArrowUpRight size={14} aria-hidden="true"/></a>
     </section>;
    })}
   </div>
  </div>
  {stop&&(go||near?.(stop.id))&&<div className="atlas-collect">
   {visited?.includes(stop.id)&&<strong role="status">{t('travel.culture.noted')}</strong>}
   {near?.(stop.id)?!visited?.includes(stop.id)&&record&&<button type="button" className="travel-primary" data-record={stop.id} onClick={()=>record(stop.id)}>
    {t('travel.culture.record')}</button>:go&&<button className="travel-primary" type="button" onClick={()=>go(stop.id)}>{t('travel.culture.go')}</button>}
  </div>}
  {stop&&visited?.includes(stop.id)&&fieldPairs[country].some(id=>id===stop.id)&&answer&&
   <Evidence country={country} notes={notes} answer={answer} go={go}/>}
 </article>;
}
