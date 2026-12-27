import {YunaPortrait,yuna,quizLook,type YunaLook} from './YunaPortrait';
import {useWindowExit} from './useWindowExit';
import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {ArrowRight,Check,X} from 'lucide-react';
import {useLocale,type MessageKey} from '../i18n';
import type {GuideQuestion} from './guideContent';
import {useSecondaryTouchActivation} from './secondaryTouch';
import {restoreHudFocus} from './hudFocus';
import './reading.css';

interface QuizProps {
 retry?:boolean;
 question:GuideQuestion;
 answer?:string;
 onAnswer(choice:string):void;
 nextLabel:MessageKey;
 onContinue():void;
 onSkip?():void;
 reference?:ReactNode;
 onExpression?(pose:number):void;
}

export function TravelQuiz({question,answer:firstAnswer,retry,onAnswer,nextLabel,onContinue,onSkip,reference,onExpression}:QuizProps){
 const {t}=useLocale();
 const [practice,setPractice]=useState<string|null>(null);
 const answer=practice===null?firstAnswer:practice||undefined;
 useEffect(()=>{onExpression?.(!answer?yuna.explain:answer===question.correct?yuna.cheer:yuna.warm);},[onExpression,answer,question.correct]);
 const [selected,setSelected]=useState(answer);
 const group=useId(),heading=useId();
 const title=useRef<HTMLHeadingElement>(null);
 const feedback=useRef<HTMLDivElement>(null);
 const next=useRef<HTMLButtonElement>(null);
 const reply=question.choices.find(choice=>choice.id===answer)?.reply;

 useEffect(()=>{
  if(answer)feedback.current?.scrollIntoView({block:'nearest'});
  else title.current?.scrollIntoView({block:'nearest'});
  (answer?next.current:title.current)?.focus({preventScroll:true});
 },[answer]);

 return <form className="travel-reading-quiz" aria-labelledby={heading} onSubmit={event=>{
  event.preventDefault();
  if(selected&&!answer){
   if(practice===null)onAnswer(selected);
   else setPractice(selected);
  }
 }}>
  <div className="travel-reading-scroll" tabIndex={0}>
   <h2 id={heading} ref={title} className="travel-reading-heading" tabIndex={-1}>{t(question.prompt)}</h2>
   {practice!==null&&<small>{t('travel.trial.practice')}</small>}
   <fieldset className="travel-reading-choices" aria-labelledby={heading} disabled={!!answer}>{question.choices.map(choice=>{
    const correct=!!answer&&choice.id===question.correct;
    return <label key={choice.id} className={correct?'is-correct':undefined}>
     <input type="radio" name={group} value={choice.id} checked={(answer??selected)===choice.id} onChange={()=>setSelected(choice.id)}/>
     <span>{t(choice.label)}</span>
     {correct&&<span className="travel-reading-mark"><Check size={16} aria-hidden="true"/>{t('travel.quiz.correctMark')}</span>}
    </label>;
   })}</fieldset>
   {reply&&<div ref={feedback} className="travel-reading-feedback" role="status">
    <strong>{t(answer===question.correct?'travel.quiz.correct':'travel.quiz.answerShown')}</strong>
    <p>{t(reply)}</p>
   </div>}
   {reference}
  </div>
  <div className="travel-reading-actions">
   {retry&&answer&&answer!==question.correct&&<button type="button" className="travel-reading-secondary" onClick={()=>{setSelected(undefined);setPractice('');}}>{t('travel.trial.retry')}</button>}
   {onSkip&&<button type="button" className="travel-reading-secondary" onClick={onSkip}>{t('travel.skip')}</button>}
   {answer?<button ref={next} type="button" className="travel-reading-primary" onClick={onContinue}>{t(nextLabel)}<ArrowRight size={18} aria-hidden="true"/></button>:
    <button type="submit" className="travel-reading-primary" disabled={!selected}>{t('travel.quiz.check')}</button>}
  </div>
 </form>;
}

export function FieldQuizDialog({countryLabel,look,onClose,fromRecords=false,...quiz}:Omit<QuizProps,'onContinue'|'nextLabel'> & {
 countryLabel:MessageKey;look?:YunaLook;
 fromRecords?:boolean;
 onClose():void;
}){
 const {t,locale}=useLocale();
 const [pose,setPose]=useState<number>(yuna.explain);
 const dialog=useRef<HTMLDialogElement>(null);
 const dismiss=useWindowExit(dialog,onClose);
 const closeTouch=useSecondaryTouchActivation(dismiss);
 useEffect(()=>{
  const previous=document.activeElement;
  const node=dialog.current;
  node?.showModal();
  return ()=>{
   node?.close();
   queueMicrotask(()=>{
    if(previous instanceof HTMLElement&&previous.isConnected&&previous!==document.body){
     previous.focus({preventScroll:true});
     if(document.activeElement===previous)return;
    }
    if(!fromRecords){
     const launcher=document.querySelector<HTMLElement>('.travel-field-question');
     launcher?launcher.focus({preventScroll:true}):restoreHudFocus(previous);
    }
   });
  };
 },[fromRecords]);
 return <dialog ref={dialog} className="travel-quiz-dialog" lang={locale} aria-label={t(quiz.question.prompt)} onCancel={event=>{event.preventDefault();event.stopPropagation();dismiss();}}>
  <header className="travel-reading-header">
   <span><span className="quiz-host"><YunaPortrait pose={pose} look={look??quizLook(quiz.question.id)}/></span>{t('travel.guide.yuna')} · {t(countryLabel)}</span>
   <button type="button" className="travel-reading-close" autoFocus {...closeTouch} aria-label={t('travel.close')}><X size={21} aria-hidden="true"/></button>
  </header>
  <TravelQuiz {...quiz} onExpression={setPose} retry onContinue={dismiss} nextLabel={fromRecords?'travel.quiz.backToRecords':'travel.guide.finish'}/>
 </dialog>;
}
