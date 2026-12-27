import type {FieldNotes} from './explore';
import type {AnswerHandler} from './Evidence';
import {useEffect,useState,type ComponentType} from 'react';
import type {Place} from '../../life/state';
import type {CountryId} from '../countries';
import {useLocale} from '../../i18n';
import type {StopId} from './stops';
export interface AtlasProps{onReadBack?:()=>void;notes?:FieldNotes;answer?:AnswerHandler;country:CountryId;place:Place;initial?:StopId;visited?:readonly StopId[];
 near?:(id:StopId)=>boolean;record?:(id:StopId)=>void;go?:(id:StopId)=>void;
}
export function OpenAtlas(props:AtlasProps){
 const {t}=useLocale();
 const [Panel,setPanel]=useState<ComponentType<AtlasProps>>(),[failed,setFailed]=useState(false),[attempt,tryAgain]=useState(0);
 useEffect(()=>{
  let live=true;
  import('./Atlas').then(m=>{if(live)setPanel(()=>m.default);},()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[attempt]);
 if(Panel)return <Panel {...props}/>;
 if(failed)return <div role="alert"><p>{t('travel.culture.failed')}</p><button onClick={()=>{setFailed(false);tryAgain(v=>v+1);}}>{t('travel.culture.retry')}</button></div>;
 return <p role="status">{t('life.loading')}</p>;
}
