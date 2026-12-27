import {YunaPortrait,foodExpression,yunaLooks} from '../YunaPortrait';
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore,type Dispatch,type SetStateAction} from 'react';
import {ingredients} from './inspection';
import {ArrowLeft,ArrowRight,BookOpen,RotateCw,Utensils,ScanSearch,ZoomOut} from 'lucide-react';
import {useLocale} from '../../i18n';
import {Dialog} from '../TravelEntry';
import {foods,type FoodId} from '../fieldGuide';
import {stops} from '../culture/stops';
import {menu,type FoodJournal,type Serving} from './catalog';
import type {ServingView} from './presentation';
import './tasting.css';

const portrait='(max-width:600px) and (orientation:portrait)';
function watchPortrait(update:()=>void){
 const media=matchMedia(portrait);
 media.addEventListener('change',update);
 return ()=>media.removeEventListener('change',update);
}
const isPortrait=()=>matchMedia(portrait).matches;

type Phase='menu'|'preparing'|'ready'|'eating'|'settling'|'finished'|'failed';
export function Tasting({initial,journal,single=false,view,onView:setView,retrySave,onTaste,onClose,onBook,reduced,nextToken}:{
 initial:Serving;journal?:FoodJournal;single?:boolean;view?:ServingView;onView:Dispatch<SetStateAction<ServingView|undefined>>;
 retrySave?:()=>void;onTaste:(id:FoodId)=>void;onClose:()=>void;onBook:(id:FoodId)=>void;reduced:boolean;nextToken:()=>number;
}){
 const {t}=useLocale();
 const [item,select]=useState(initial);
 const [phase,setPhase]=useState<Phase>('menu');
 const narrow=useSyncExternalStore(watchPortrait,isPortrait,()=>false);
 const [showDetail,setShowDetail]=useState(false);
 const layout=useRef<HTMLDivElement>(null);
 const focusItem=useRef(false);
 const menuScroll=useRef(0);

 // Warm only the renderer module. Geometry remains on demand until the player confirms.
 useEffect(()=>{void import('./props').catch(()=>{});},[]);
 const firstTaste=useRef(false);
 const token=useRef<number|undefined>(undefined);
 const entry=foods[item.food];
 const details=ingredients[item.food];
 const whole=()=>setView(v=>v&&{...v,focus:undefined});
 const title=t(item.style==='share'?'food.fulPair':entry.name);
 const choices=single?[initial]:menu.filter(m=>m.stop===item.stop);
 useEffect(()=>()=>{token.current=undefined;setView(undefined);},[setView]);
 // Let the player see the bite or the new liquid level, then clear the stage
 // before Yuna speaks. No second confirmation is required to put the dish down.
 useEffect(()=>{
  if(phase!=='settling')return;
  const timer=window.setTimeout(()=>setView(v=>v&&{...v,clearing:true}),540);
  return ()=>window.clearTimeout(timer);
 },[phase,setView]);
 const prepare=()=>{
  const id=nextToken();
  token.current=id;
  firstTaste.current=!journal?.tasted.includes(item.food);
  setPhase('preparing');
  const quiet=reduced||matchMedia('(prefers-reduced-motion:reduce)').matches;
  setView({token:id,item,angle:0,eating:false,reduced:quiet,
   report:(key,event)=>{
    if(token.current!==key)return;
    if(event==='finished'&&!quiet){setPhase('settling');return;}
    if(event==='cleared'||event==='finished'){
     token.current=undefined;
     setView(undefined);
     setPhase('finished');
     return;
    }
    if(event==='consumed'){onTaste(item.food);return;}
    if(event==='failed')setView(undefined);
    setPhase(event);
   }});
 };
 const back=()=>{
  token.current=undefined;
  setView(undefined);
  focusItem.current=true;
  setPhase('menu');
 };
 const shopping=phase==='menu'||phase==='failed';
 const onePane=narrow&&choices.length>1;
 const listOnly=onePane&&!showDetail&&phase==='menu';
 const detailOnly=onePane&&!listOnly;
 const showList=()=>{
  focusItem.current=true;
  setShowDetail(false);
  setPhase('menu');
 };
 useLayoutEffect(()=>{
  const node=layout.current;
  if(!node||!shopping)return;
  const body=node.closest<HTMLElement>('.travel-dialog-body');
  if(!body)return;
  const panel=node.querySelector<HTMLElement>('article');
  if(panel)panel.scrollTop=0;
  if(detailOnly){
   body.scrollTop=0;
   node.querySelector<HTMLElement>('h3')?.focus({preventScroll:true});
  }else if(focusItem.current){
   const button=node.querySelector<HTMLButtonElement>('[aria-pressed=true]');
   body.scrollTop=menuScroll.current;
   button?.focus({preventScroll:true});
   button?.scrollIntoView({block:'nearest'});
   focusItem.current=false;
  }
 },[item.food,shopping,detailOnly]);
 const choose=(choice:Serving)=>{
  menuScroll.current=layout.current?.closest<HTMLElement>('.travel-dialog-body')?.scrollTop??0;
  select(choice);
  setShowDetail(true);
  setPhase('menu');
 };
 const finished=phase==='finished';
 const advance=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{
  if(finished)advance.current?.focus({preventScroll:true});
 },[finished]);
 const showingFood=phase==='ready'||phase==='preparing';
 return <Dialog layout="game" kind="order" title={shopping?t('food.menu'):title}
  className={'tasting '+(shopping?'tasting-menu':finished?'tasting-live with-yuna':'tasting-live')} onClose={onClose} onClosing={()=>{token.current=undefined;setView(undefined);}} onEscape={view?.focus?whole:showingFood?back:shopping&&detailOnly?showList:undefined}
  notice={retrySave&&<div role="alert" className="travel-modal-notice tasting-save">
   <span>{t('travel.saveFailed')}</span><button type="button" onClick={retrySave}>{t('food.retrySave')}</button>
  </div>}
  footer={listOnly?<><span>{title}</span><button className="travel-primary" onClick={()=>choose(item)}>{t('food.details')}<ArrowRight size={18}/></button></>
   :shopping?<>{detailOnly?<button onClick={showList}><ArrowLeft size={17}/>{t('food.menu')}</button>:<span>{title}</span>}<button className="travel-primary" onClick={prepare}>{t(phase==='failed'?'food.retry':'food.serve')}<ArrowRight size={20}/></button></>
   :finished?<section className={'tasting-note travel-ticket travel-guide travel-reading-guide'+(firstTaste.current?' is-first':'')} data-reading-mode="prose" aria-live="polite">
     <YunaPortrait pose={foodExpression(item.food)} look={yunaLooks[stops[item.stop].place]}/>
     <div className="travel-guide-copy">
      <span>{t('travel.guide.yuna')}</span>
      <div className="travel-guide-body" tabIndex={0}><p>{t(`food.guide.${item.food}`)}</p></div>
      <div className="tasting-guide-actions">
       <button type="button" className="guide-book" onClick={()=>onBook(item.food)}><BookOpen size={17}/>{t('food.book')}</button>
       <button type="button" ref={advance} className="travel-primary" onClick={onClose} aria-label={t('food.done')} title={t('food.done')}><ArrowRight size={29} aria-hidden="true"/></button>
      </div>
     </div>
    </section>
   :showingFood?<><button type="button" className="taste-back" onClick={back} title={t('food.back')}><ArrowLeft size={17}/>{t('food.menu')}</button>
    <button className="travel-primary" disabled={phase!=='ready'} onClick={()=>{setPhase('eating');setView(v=>v&&{...v,focus:undefined,eating:true});}}><Utensils size={18}/>{t(phase==='preparing'?'food.prepare':item.style==='sip'?'food.sip':item.style==='share'?'food.scoop':'food.taste')}</button></>:undefined}>
  {shopping?<div ref={layout} className={'tasting-layout'+(onePane?' is-single':'')}>
   {!detailOnly&&<aside><strong>{t(stops[item.stop].title)}</strong>
    {choices.map(m=><button key={m.food} data-food={m.food} aria-pressed={item.food===m.food} onClick={()=>choose(m)}>
     <img src={foods[m.food].image} alt=""/><span>{t(foods[m.food].name)}<small>{t(journal?.tasted.includes(m.food)?'food.tasted':'food.found')}</small></span></button>)}
   </aside>}
   {!listOnly&&<article><img src={entry.image} alt={t(entry.name)}/><small>{t('travel.field.illustration')}</small>
    <h3 tabIndex={-1}>{title}</h3><p>{t(entry.detail)}</p>{phase==='failed'&&<p role="alert">{t('food.failed')}</p>}</article>}
  </div>:<div className="tasting-stage" aria-live="polite">
   {phase==='ready'&&view?.focus&&details?<div className="tasting-inspect" role="group" aria-label={t('food.inspect')}>
    {details.map(focus=><button key={focus.name} aria-pressed={view.focus===focus}
      onClick={()=>setView(v=>v&&{...v,focus})}>{t(focus.name)}</button>)}
    <button onClick={whole}><ZoomOut size={18}/>{t('food.whole')}</button>
   </div>:phase==='ready'&&<div className="tasting-tools">
    <button onClick={()=>setView(v=>v&&{...v,angle:(v.angle+Math.PI/3)%(Math.PI*2)})}><RotateCw size={17}/>{t('food.look')}</button>
    {details&&<button onClick={()=>setView(v=>v&&{...v,focus:details[0]})}><ScanSearch size={18}/>{t('food.inspect')}</button>}
   </div>}
  </div>}
 </Dialog>;
}
