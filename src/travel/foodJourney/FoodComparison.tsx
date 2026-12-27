import {useState} from 'react';
import {Check,Stamp} from 'lucide-react';
import {useLocale} from '../../i18n';
import type {CountryId} from '../countries';
import {foods,type FoodId} from '../fieldGuide';
import type {FoodJournal} from './catalog';

const pairs={
 kr:['kr_hotteok','bungeoppang'],sg:['sg_kaya','sg_laksa'],eg:['eg_ful','eg_taameya'],
 rw:['rw_ugali','rw_potato_beans'],ru:['ru_cream','ru_berries'],
} as const satisfies Record<CountryId,readonly [FoodId,FoodId]>;
export function FoodComparison({country,journal,complete}:{country:CountryId;journal?:FoodJournal;complete:boolean}){
 const {t}=useLocale();
 const [open,setOpen]=useState(false);
 const [choice,setChoice]=useState<boolean>();
 const ids=pairs[country],canCompare=ids.every(id=>journal?.tasted.includes(id));
 if(!canCompare)return null;
 return <div className="food-comparison">
  {complete&&<div className="food-table" aria-hidden="true">
    {Object.values(foods).filter(f=>f.country===country).map(f=><img key={f.id} src={f.image} alt=""/>)}
   </div>}
  <button aria-expanded={open} onClick={()=>setOpen(!open)}><Stamp size={20}/>
   {complete?t('food.complete'):t('food.compare')}</button>
  {open&&<section>
   <div className="food-pair">{ids.map(id=><figure key={id}><img alt="" src={foods[id].image}/><figcaption>{t(foods[id].name)}</figcaption></figure>)}</div>
   <h3>{t(`food.${country}.ask`)}</h3>
   <div>{(country==='kr'||country==='eg'?[true,false]:[false,true]).map(correct=>
    <button key={String(correct)} aria-pressed={choice===correct} onClick={()=>setChoice(correct)}>
     {t(`food.${country}.${correct?'yes':'no'}`)}
    </button>)}</div>
   {choice!==undefined&&<p role="status">{choice?<Check size={19}/>:t('food.hint')} {t(`food.${country}.why`)}</p>}
  </section>}
 </div>;
}

/** A single cross-country spread from two scenes the player actually tasted. */
export function WinterTables({journal}:{journal?:FoodJournal}){
 const {t}=useLocale();
 if(!journal?.tasted.includes('broth')||!journal.tasted.includes('ru_fish_soup'))return null;
 return <details className="food-comparison food-stops">
  <summary><Stamp size={18}/>{t('food.contrast')}</summary>
  <section>
   <div className="food-pair">{(['broth','ru_fish_soup'] as const).map(id=>
    <figure key={id}><img src={foods[id].image} loading="lazy" alt=""/>
     <figcaption>{t(foods[id].name)}</figcaption><small>{t('travel.field.illustration')}</small>
    </figure>)}</div>
   <p>{t('food.contrast.note')}</p>
  </section>
 </details>;
}
