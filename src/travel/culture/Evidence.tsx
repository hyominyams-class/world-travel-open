import {useState} from 'react';
import {ArrowRight,Check,House,Landmark,Mountain,Palmtree,Waves} from 'lucide-react';
import type {CountryId} from '../countries';
import {useLocale,type MessageKey} from '../../i18n';
import {stops,type StopId} from './stops';
import {earnedStamp,evidence,fieldPairs,pairComplete,type EvidenceLog,type EvidenceAnswer} from './routes';
import type {FieldNotes} from './explore';
import './evidence.css';

const badges={kr:Landmark,sg:Waves,eg:Palmtree,rw:Mountain,ru:House};
export function Stamp({country}:{country:CountryId}){
 const {t}=useLocale(),Icon=badges[country];
 return <span className={'field-stamp field-stamp-'+country}><Icon size={27} aria-hidden="true"/>{t(`travel.evidence.${country}.name`)}</span>;
}
export type AnswerHandler=(country:CountryId,answer:EvidenceAnswer)=>void;
export function Evidence({country,notes,answer,go,showLinks=true}:{country:CountryId;notes?:FieldNotes;answer?:AnswerHandler;go?:(id:StopId)=>void;showLinks?:boolean}){
 const {t}=useLocale();
 const [practice,setPractice]=useState<EvidenceAnswer|null>(),[selected,setSelected]=useState<EvidenceAnswer>();
 const quiz=evidence[country],visited=notes?.visited??[],won=earnedStamp(country,notes?.answers);
 const response=practice===undefined?notes?.answers?.[country]?.last:practice;
 const ready=pairComplete(country,visited),correct=response===quiz.correct;
 return <section className="evidence" data-evidence={country}>
  <h4>{t('travel.evidence.link')}</h4>
  <h3>{t(`travel.culture.question.${country}`)}</h3>
  {showLinks&&<div className="evidence-sites">{fieldPairs[country].map(id=>{
   const done=visited.includes(id);
   const content=<>{done&&<Check size={17} aria-label={t('travel.culture.noted')}/>}{t(stops[id].title)}</>;
   return go?<button key={id} data-evidence-site={id} onClick={()=>go(id)}>{content}<ArrowRight size={16}/></button>:<span key={id}>{content}</span>;
  })}</div>}
  {!ready?<p>{t('travel.evidence.pending')}</p>:<>
   {won&&<Stamp country={country}/>}
   {won&&practice!==undefined&&<small>{t('travel.evidence.keep')}</small>}
   {response?<div role="status" className="evidence-reply">
    <strong>{t(correct?'travel.evidence.correct':'travel.evidence.wrong')}</strong>
    <p>{t(`travel.evidence.${country}.${correct?'why':'hint'}`)}</p>
    <button type="button" onClick={()=>{setPractice(null);setSelected(undefined);}}>{t(correct?'travel.evidence.review':'travel.evidence.again')}</button>
   </div>:<form onSubmit={event=>{
    event.preventDefault();
    if(!selected)return;
    if(won)setPractice(selected);
    else {setPractice(undefined);answer?.(country,selected);}
   }}>
    {quiz.choices.map(choice=><button key={choice} type="button" data-answer={choice} aria-pressed={choice===selected}
     onClick={()=>setSelected(choice)}>{t(`travel.evidence.${country}.${choice}` as MessageKey)}</button>)}
    <button className="travel-primary" type="submit" disabled={!selected||!answer&&!won}>{t('travel.quiz.check')}</button>
   </form>}
  </>}
 </section>;
}
