import {FieldTrialPanel,ShadeComparison} from './FieldTrialPanel';
import {countryDiscoveries} from './fieldDiscoveries';
import {useState} from 'react';
import {useLocale} from '../i18n';
import {activityKey,countryActivityIds,fieldJourney,fieldQuizAvailable,isQuiz,type PhotoMissionId,type QuizId} from './activities';
import {countryDefinitions,type CountryId} from './countries';
import {photoSubjects} from './photo';
import type {TravelState} from './state';
import {FieldQuizDialog} from './TravelQuiz';
import {askQuiz} from './guideContent';

export function FieldJourneyRecords({state,initialQuiz,onAnswer,onRevisit}:{state:TravelState;initialQuiz?:QuizId;onAnswer(country:CountryId,id:QuizId,answer:string):void;onRevisit?(country:CountryId,id:PhotoMissionId):void}){
 const {t,locale}=useLocale();
 const active=state.activeCountry;
 const [question,setQuestion]=useState<QuizId|undefined>(initialQuiz);
 if(!fieldJourney(state[active])&&!state[active].fieldDiscoveries?.length)return null;
 const progress=state[active];
 const observations=countryDefinitions[active].photoMissions.filter(id=>progress.fieldObservations?.includes(id));
 const discoveries=countryDiscoveries(active).filter(clue=>progress.fieldDiscoveries?.includes(clue.id));
 const answered=countryActivityIds(active).filter(id=>isQuiz(id)&&progress.activities[id].status==='complete').length;
 const questions=countryActivityIds(active).filter((id):id is QuizId=>isQuiz(id)&&fieldQuizAvailable(active,progress,id));
 const answer=question?progress.activities[question].answer:undefined;
 return <section className="travel-menu">
  <FieldTrialPanel country={active} progress={progress}/>
  {(active==='kr'||active==='eg')&&state.kr.completed.includes('heat_walk')&&state.eg.completed.includes('eg_climate_lesson')&&<ShadeComparison/>}
  <h3>{t('travel.discovery.heading',{count:new Intl.NumberFormat(locale).format(discoveries.length)})}</h3>
  {discoveries.length>0&&<ul className="travel-discovery-records">{discoveries.map(clue=><li key={clue.id}><strong>{t(clue.title)}</strong><p>{t(clue.note)}</p></li>)}</ul>}
  {observations.length>0&&<><h3>{t('travel.fieldJourney.observations')}</h3><ul>{observations.map(id=><li key={id}>{t(`life.place.${photoSubjects[id].place}`)} · {id==='ru_winter_coast'?t('travel.fieldJourney.winterCoast'):t(activityKey(id,'guide'))}</li>)}</ul></>}
  {onRevisit&&state.mode!=='country'&&progress.complete&&countryDefinitions[active].photoMissions.map(id=><button key={id} onClick={()=>onRevisit(active,id)}>
   {t(`life.place.${photoSubjects[id].place}`)} · {t('travel.revisit')}
  </button>)}
  {questions.length>0&&<><h3>{t('travel.fieldJourney.questions')} · {new Intl.NumberFormat(locale).format(answered)}/5</h3>
   {questions.map(id=><button key={id} aria-haspopup="dialog" onClick={()=>setQuestion(id)}>{t(`travel.quiz.${id}.question`)}{progress.activities[id].status==='complete'&&<span className="travel-quiz-complete">✓ {t('travel.quiz.completedBadge')}</span>}</button>)}
   {question&&questions.includes(question)&&<FieldQuizDialog key={question} question={askQuiz(question)} answer={answer}
    countryLabel={countryDefinitions[active].name} fromRecords onClose={()=>setQuestion(undefined)}
    onAnswer={choice=>onAnswer(active,question,choice)}/>}
  </>}
 </section>;
}
