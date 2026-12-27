import {useId,useState} from 'react';
import {Info} from 'lucide-react';
import {useLocale} from '../i18n';
import {placePhotos,foods} from './fieldGuide';
import type {ActionNarration as Narration} from './actionNarrations';
import './action-narration.css';
export function ActionNarration({entry,inline=false}:{entry:Narration;inline?:boolean}){
 const panelId=useId();
 const [visible,setVisible]=useState(()=>{try{return localStorage.getItem('travel.stories.visible')==='true';}catch{return false;}});
 const toggle=(value:boolean)=>{setVisible(value);try{localStorage.setItem('travel.stories.visible',String(value));}catch{/* Keep the preference for this visit. */}};
 const {t,locale}=useLocale(),photo=placePhotos.find(p=>p.id===entry.photo),food=entry.food?foods[entry.food]:undefined;
 const asset=photo?{url:photo.url,name:photo.name}:food?{url:food.image,name:food.name}:undefined;
 return <>
  {!inline&&<button type="button" className="travel-story-toggle" aria-expanded={visible} aria-controls={visible?panelId:undefined}
   aria-label={t(visible?'travel.story.hide':'travel.story.show')} onClick={()=>toggle(!visible)}><Info size={17} aria-hidden="true"/>{t('travel.story.show')}</button>}
  {(inline||visible)&&<aside id={panelId} className="travel-action-story" lang={locale} aria-label={t(entry.title)} data-story={entry.id}>
   <div className={'travel-action-story-main'+(asset?' has-image':'')}>
    {asset&&<img src={asset.url} alt={t(asset.name)} width="72" height="72" decoding="async"/>}
    <div className="travel-action-story-copy"><strong>{t(entry.title)}</strong><p>{t(entry.body)}</p></div>
   </div>
   {photo&&<small className="travel-action-story-source"><a href={photo.sourcePage} target="_blank" rel="noreferrer">{photo.creator}</a><a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a><span>{t('travel.field.resized')}</span></small>}
  </aside>}
 </>;
}
