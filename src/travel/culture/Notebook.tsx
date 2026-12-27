import {useEffect,useRef,useState} from 'react';
import {useLocale} from '../../i18n';
import type {TravelState,TravelAction} from '../state';
import {countryOrder,type CountryId} from '../countries';
import {type StopId,localStops,stops} from './stops';
import {Evidence,Stamp} from './Evidence';
import {earnedStamp} from './routes';
import {OpenAtlas} from './OpenAtlas';
import type {FieldNotes} from './explore';

export function Collection({notes}:{notes?:FieldNotes}){
 const {locale,t}=useLocale(),format=new Intl.NumberFormat(locale);
 const stamps=countryOrder.filter(c=>earnedStamp(c,notes?.answers));
 return <div className="atlas-book">
  <p>{t('travel.evidence.collection',{notes:format.format(notes?.visited.length??0),stamps:format.format(stamps.length)})}</p>
  {stamps.map(c=><Stamp key={c} country={c}/>)}
 </div>;
}
export function Notebook({country,state,send,allowTravel}:{country:CountryId;state:TravelState;send:(a:TravelAction)=>void;allowTravel:boolean}){
 const {t,locale}=useLocale(),format=new Intl.NumberFormat(locale);
 const [reading,setReading]=useState<StopId>();
 const returnTo=useRef<StopId|undefined>(undefined);
 useEffect(()=>{
  if(!reading&&returnTo.current){
   document.querySelector<HTMLButtonElement>('[data-read="'+returnTo.current+'"]')?.focus();
   returnTo.current=undefined;
  }
 },[reading]);
 const visited=(state.notes?.visited??[]).filter(id=>stops[id].country===country);
 const answer=(c:CountryId,choice:Extract<TravelAction,{type:'evidence'}>['answer'])=>send({type:'evidence',country:c,answer:choice});
 const go=allowTravel&&state.mode==='free'&&country===state.activeCountry?(id:StopId)=>send({type:'explore',id}):undefined;
 if(!visited.length)return null;
 return <section className="atlas-book">
  <h3>{t('travel.evidence.sites',{count:format.format(visited.length),total:format.format(localStops(country).length)})}</h3>
  <details onToggle={e=>{if(!e.currentTarget.open)setReading(undefined);}}>
   <summary>{t('travel.evidence.read')}</summary>
   {reading?<OpenAtlas country={country} place={stops[reading].place} initial={reading} visited={visited} go={go}
    onReadBack={()=>{returnTo.current=reading;setReading(undefined);}}/>:<nav>{visited.map(id=><button key={id} data-read={id} onClick={()=>setReading(id)}>{t(stops[id].title)}</button>)}</nav>}
  </details>
  <Evidence country={country} notes={state.notes} answer={answer} go={go}/>
 </section>;
}
