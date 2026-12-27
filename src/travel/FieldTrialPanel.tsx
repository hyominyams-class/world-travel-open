import {useState} from 'react';
import {useLocale} from '../i18n';
import type {CountryId} from './countries';
import type {CountryProgress} from './state';
import {trials,trialKey,trialFinished,trialResult,type TrialChoice} from './fieldTrials';
import {visitProfiles} from './newMaps/weather';
import './field-trial.css';

export function FieldTrialPanel({country,progress,choose}:{country:CountryId;progress:CountryProgress;choose?:(choice:TrialChoice)=>void}){
 const {locale,t}=useLocale(),trial=progress.trial;
 if(!trial||!trialFinished(country,progress)){
  if(!choose)return null;
  return <section className="field-trial">
   <p>{t(trialKey(country+'.prompt'))}</p>
   {trials[country].choices.map(option=><button type="button" key={option} aria-pressed={trial?.choice===option} onClick={()=>choose(option)}>{t(trialKey(option))}</button>)}
  </section>;
 }
 const fmt=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 const prediction=country!=='kr'&&country!=='sg';
 const match=['cooler','channel','lighter'].includes(trial.choice);
 return <section className="field-trial">
  {!choose&&<h3>{t('travel.trial.record')}</h3>}
  {prediction&&<p>{t(trialKey(country+'.prompt'))}</p>}
  <div className="field-trial-summary">
   <strong>{t(trialKey(trial.choice))}</strong>
   {prediction&&<b>{t(match?'travel.trial.match':'travel.trial.surprise')}</b>}
  </div>
  {country==='kr'&&(trial.via||trial.choice==='cityHall')&&<p>{t(trial.via?'travel.trial.viaDone':'travel.trial.notVia')}</p>}
  <p>{t(trialResult(country,trial),{
   shade:fmt.format(trial.shade),total:fmt.format(trial.seconds),low:fmt.format(visitProfiles.rw_city_dry.temperatureC),high:fmt.format(visitProfiles.rw_highland_morning.temperatureC),
  })}</p>
 </section>;
}

export function ShadeComparison(){
 const {t}=useLocale(),[choice,setChoice]=useState<'seoul'|'giza'>();
 return <section className="field-trial">
  <h3>{t('travel.trial.compare')}</h3><p>{t('travel.trial.transfer')}</p>
  {(['seoul','giza'] as const).map(city=><button key={city} type="button" aria-pressed={choice===city} onClick={()=>setChoice(city)}>{t(trialKey(city))}</button>)}
  {choice&&<p role="status"><strong>{t(choice==='giza'?'travel.trial.match':'travel.trial.surprise')}</strong> {t('travel.trial.why')}</p>}
 </section>;
}
