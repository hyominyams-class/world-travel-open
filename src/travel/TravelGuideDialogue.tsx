import {YunaPortrait,yuna,type YunaLook} from './YunaPortrait';
import {useWindowExit} from './useWindowExit';
import {restoreHudFocus} from './hudFocus';
import {useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowRight,ChevronsRight} from 'lucide-react';
import {useLocale,type MessageKey} from '../i18n';
import type {GuideConversation,GuideQuestion} from './guideContent';
import {TravelQuiz} from './TravelQuiz';

type Beat={kind:'page';keys:readonly MessageKey[]}|{kind:'question';question:GuideQuestion};

function proseBeats(keys:readonly MessageKey[],singlePage:boolean):Beat[]{
 if(!singlePage)return keys.map(key=>({kind:'page',keys:[key]}));
 return keys.length?[{kind:'page',keys}]:[];
}

/** Keep the open conversation fixed while the answer and language update. */
export function TravelGuideDialogue({conversation,answer,startAtQuestion,pose,poses,look,tutorial=false,temperature,humidity,summerTemperature,height,embedded=false,onClose,onAnswer,onQuestionContinue,onPage,media,title,tip,finishLabel='travel.guide.finish',combinePages=false,gaugePages}:{
 media?:ReactNode;conversation:GuideConversation;answer?:string;startAtQuestion?:boolean;pose:number;look?:YunaLook;poses?:readonly number[];embedded?:boolean;tutorial?:boolean;temperature?:number;humidity?:number;summerTemperature?:number;height?:number;
 title?:MessageKey;tip?:MessageKey;finishLabel?:MessageKey;combinePages?:boolean;gaugePages?:ReadonlySet<MessageKey>;
 onClose(skip:boolean):void;onAnswer?(question:GuideQuestion,choice:string):void;onQuestionContinue?(question:GuideQuestion):void;onPage?(key:MessageKey|null):void;
}){
 const {t,locale}=useLocale();
 const headingId=useId();
 const windowRef=useRef<HTMLElement>(null);
 const skip=useWindowExit(windowRef,()=>onClose(tutorial));
 const finish=useWindowExit(windowRef,()=>onClose(false));
 const body=useRef<HTMLDivElement>(null);
 const [flow,setFlow]=useState(()=>{
  const {question,intro,outro=[]}=conversation;
  if(combinePages&&!question)return {beats:proseBeats([...intro,...outro],true),start:0};
  const introduction=proseBeats(intro,combinePages);
  const questions=question?[{kind:'question',question} as const]:[];
  return {
   beats:[...introduction,...questions,...proseBeats(outro,combinePages)],
   start:startAtQuestion&&question?introduction.length:0,
  };
 });
 const [index,setIndex]=useState(flow.start);
 const [confirmed,setConfirmed]=useState(answer);
 const beat=flow.beats[index],last=index===flow.beats.length-1;
 const gaugeKey=beat?.kind==='page'?(beat.keys.find(key=>gaugePages?.has(key))??beat.keys[0]):null;

 // Keep short dialogue on one ticket. Split only the current overflowing
 // passage, preserving both the reading position and the question that follows.
 useLayoutEffect(()=>{
  const node=body.current;
  if(!node||beat?.kind!=='page'||beat.keys.length<2)return;
  const fit=()=>{
   if(!node.clientHeight||node.scrollHeight<=node.clientHeight+2)return;
   const split=Math.ceil(beat.keys.length/2);
   setFlow(prev=>{
    if(prev.beats[index]!==beat)return prev;
    const beats=prev.beats.slice();
    beats.splice(index,1,{kind:'page',keys:beat.keys.slice(0,split)},{kind:'page',keys:beat.keys.slice(split)});
    return {...prev,beats};
   });
  };
  fit();
  const observer=new ResizeObserver(fit);
  observer.observe(node);
  for(const paragraph of node.children)observer.observe(paragraph);
  return ()=>observer.disconnect();
 },[beat,index,locale]);

 useEffect(()=>{
  const previous=document.activeElement;
  return()=>queueMicrotask(()=>restoreHudFocus(previous));
 },[]);
 useEffect(()=>{
  onPage?.(gaugeKey);
  if(body.current){
   body.current.scrollTop=0;
   if(index!==flow.start&&body.current.scrollHeight>body.current.clientHeight+2)body.current.focus({preventScroll:true});
  }
 },[index,gaugeKey]);
 useEffect(()=>()=>onPage?.(null),[]);
 if(!beat)return null;

 const number=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 const params={temperature:temperature===undefined?'':number.format(temperature),humidity:humidity===undefined?'':number.format(humidity),
  summerTemperature:summerTemperature===undefined?'':number.format(summerTemperature),height:height===undefined?'':number.format(height)};
 const reaction=!confirmed?yuna.explain:beat.kind==='question'&&confirmed===beat.question.correct?yuna.cheer:yuna.warm;
 const expression=beat.kind==='question'?reaction:poses?.[index]??(index>0&&pose===yuna.surprised?yuna.explain:pose);
 const advance=()=>{
  if(beat.kind==='question')onQuestionContinue?.(beat.question);
  if(!last)setIndex(index+1);
  else if(embedded)onClose(false); // The room owns this transition.
  else finish();
 };
 const label=last?finishLabel:flow.beats[index+1]?.kind==='question'?'travel.quiz.open':'travel.guide.readExplanation';
 const identity=tutorial?'travel.tutorial.title':'travel.guide.yuna';
 return <section ref={windowRef} className="travel-guide travel-reading-guide travel-ticket" lang={locale} data-reading-mode={beat.kind==='question'?'question':'prose'} role={embedded?"group":"dialog"} aria-labelledby={headingId} aria-describedby={beat.kind==='page'?'travel-guide-text':undefined}>
   <YunaPortrait pose={expression} look={look}/>
   {beat.kind==='page'&&media}
   <div className="travel-guide-copy">
    <span id={title&&beat.kind==='page'?undefined:headingId}>{t(identity)}</span>
    {beat.kind==='question'?<TravelQuiz reference={media} question={beat.question} answer={confirmed} nextLabel={label} onContinue={advance} onSkip={skip} onAnswer={choice=>{
     setConfirmed(choice);
     onAnswer?.(beat.question,choice);
    }}/>:<>
     <div ref={body} key={index} className="travel-guide-body" tabIndex={0} aria-live="polite" onKeyDown={event=>{
       if(event.key==='Enter'&&!event.repeat&&event.target===event.currentTarget){event.preventDefault();advance();}
      }}>
      {title&&<h2 id={headingId} className="travel-reading-heading">{t(title)}</h2>}
      {beat.keys.map((key,paragraph)=><p key={key} id={paragraph===0?'travel-guide-text':undefined}>{t(key,params)}</p>)}
      {tip&&last&&<p className="travel-reading-tip">{t(tip)}</p>}
     </div>
     <div className="ticket-progress">
      <span className="ticket-rule"/>
      <span className="ticket-stops" aria-hidden="true">{flow.beats.map((_,n)=><i key={n} data-active={n===index}/>)}</span>
      <span className="ticket-rule"/>
      {flow.beats.length>1&&<small>{t('travel.guide.page',{current:number.format(index+1),total:number.format(flow.beats.length)})}</small>}
     </div>
     <div className="travel-guide-actions travel-reading-actions">
      {(!embedded&&(tutorial||flow.beats.length>1))&&<button type="button" className="travel-reading-secondary" onClick={skip}>
       {t(tutorial?'travel.tutorial.skip':'travel.skip')}<ChevronsRight size={18} aria-hidden="true"/>
      </button>}
      <button type="button" className="travel-reading-primary travel-primary" autoFocus={index===flow.start}
       aria-label={t(label)} title={t(label)} onClick={advance}>
       <ArrowRight size={34} strokeWidth={2.7} aria-hidden="true"/>
      </button>
     </div>
    </>}
   </div>
  </section>;
}
