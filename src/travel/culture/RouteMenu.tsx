import {menu} from '../foodJourney/catalog';
import {foods,type FoodId} from '../fieldGuide';
import type {FieldNotes} from './explore';
import {Evidence,type AnswerHandler} from './Evidence';
import {Check,MapPin,ArrowRight,Utensils} from 'lucide-react';
import {useLocale} from '../../i18n';
import type {CountryId} from '../countries';
import {fieldPairs,pairComplete} from './routes';
import {localStops,stops,type StopId} from './stops';
import './atlas.css';
export function RouteMenu({country,notes,answer,onGo,onLibrary,onFood}:{onFood?:(id:FoodId)=>void;country:CountryId;notes?:FieldNotes;answer:AnswerHandler;onGo:(id:StopId)=>void;onLibrary?:()=>void}){
 const {t,locale}=useLocale(),visited=notes?.visited??[],number=new Intl.NumberFormat(locale);
 const pair:readonly StopId[]=fieldPairs[country];
 const all=localStops(country).filter(id=>!pair.includes(id));
 const row=(id:StopId)=>{
  const s=stops[id];
  return <button type="button" key={id} data-route={id} onClick={()=>onGo(id)}>
   <span><small>{t(`life.place.${s.place}`)}</small>{t(s.title)}</span>
   {visited.includes(id)?<Check aria-label={t('travel.culture.noted')} size={21}/>:<ArrowRight size={18}/>}
  </button>;
 };
 return <section className="atlas atlas-routes">
  <h4>{t('travel.evidence.sites',{count:number.format(visited.filter(id=>stops[id].country===country).length),total:number.format(localStops(country).length)})}</h4>
  {pairComplete(country,visited)?<Evidence country={country} notes={notes} answer={answer} showLinks={false}/>:<>
   <h3>{t(`travel.culture.question.${country}`)}</h3>
   <p>{t('travel.culture.choose')}</p>
  </>}
  <div className="atlas-group atlas-pair">{pair.map(row)}</div>
  {onFood&&<details className="food-stops"><summary><Utensils size={17}/>{t('food.menu')}</summary>
   <div className="atlas-group">{menu.filter(m=>foods[m.food].country===country).map(m=>
    <button key={m.food} type="button" data-food-route={m.food} onClick={()=>onFood(m.food)}>
     <span><small>{t(`life.place.${stops[m.stop].place}`)}</small>{t(foods[m.food].name)}</span><ArrowRight size={18}/>
    </button>)}</div></details>}
  <div className="atlas-group"><h4><MapPin size={16}/>{t('travel.culture.other')}</h4>
   {all.map(row)}
  </div>
  {onLibrary&&<button type="button" onClick={onLibrary}>{t('travel.return')}</button>}
 </section>;
}
