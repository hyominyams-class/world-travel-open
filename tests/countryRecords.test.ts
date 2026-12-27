import {createElement,isValidElement,type ComponentProps,type ReactNode,type ReactElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it,vi} from 'vitest';
import {LocaleContext} from '../src/i18n/context';
import {translate,type Locale} from '../src/i18n/catalog';
import {Album,CountryRecords} from '../src/travel/TravelEntry';
import {FieldJourneyRecords} from '../src/travel/FieldJourneyRecords';
import {activityKey,quizDefinitions} from '../src/travel/activities';
import {countryOrder} from '../src/travel/countries';
import {newTravel,reduceTravel,type TravelAction} from '../src/travel/state';

function renderRecords(props:ComponentProps<typeof CountryRecords>,locale:Locale='en'){
 let siblings:ReactElement[]=[];
 function inspect(node:ReactNode){
  if(Array.isArray(node)){node.forEach(inspect);return;}
  if(!isValidElement<{children?:ReactNode}>(node))return;
  const children=node.props.children;
  if(Array.isArray(children)&&children.some(child=>isValidElement(child)&&child.type===FieldJourneyRecords)){
   // Keep the original elements: Children.toArray rewrites their keys.
   siblings=children.filter(isValidElement);
  }
  inspect(children);
 }
 function InspectRecords(){
  // Run inside React's renderer so CountryRecords uses real hooks. Keys are
  // element metadata and cannot be checked in the resulting HTML.
  const tree=CountryRecords(props);
  inspect(tree);
  return tree;
 }
 const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,languageChosen:true,setLocale:()=>{}}},createElement(InspectRecords)));
 const field=siblings.find(child=>child.type===FieldJourneyRecords) as ReactElement<ComponentProps<typeof FieldJourneyRecords>>;
 const album=siblings.find(child=>child.type===Album);
 expect(field).toBeDefined();expect(album).toBeDefined();
 expect(field.key).toBe(`field-${props.initialTab??props.state.activeCountry}`);
 expect(album!.key).toBe(`album-${props.initialTab??props.state.activeCountry}`);
 expect(new Set(siblings.map(child=>child.key)).size).toBe(siblings.length);
 expect(html.match(/<section class="travel-menu">/g)).toHaveLength(1);
 expect(html.match(/<ul class="travel-memories">/g)).toHaveLength(1);
 expect(html.match(/<div class="travel-album">/g)).toHaveLength(1);
 return {field,html:html.replaceAll('&#x27;',"'").replaceAll('&quot;','"').replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>')};
}

describe('CountryRecords sibling reconciliation regression',()=>{
 it.each(countryOrder)('renders field records and album with distinct sibling keys for %s',country=>{
  const state=newTravel();state[country].questRevision=2;
  renderRecords({state,initialTab:country});
 });

 for(const locale of ['ko','en','es'] as const)it.each(['correct','explained'] as const)(`updates rendered quiz feedback, badge and album after a %s answer in ${locale}`,outcome=>{
  let state=newTravel();
  state.kr.questRevision=2;state.kr.completed=['street'];
  const quiz=quizDefinitions.humidity;
  const answer=outcome==='correct'?quiz.correct:quiz.options.find(choice=>choice!==quiz.correct)!;
  const onAction=vi.fn((action:TravelAction)=>{state=reduceTravel(state,action);});
  const before=renderRecords({state,onAction,initialQuiz:'humidity'},locale);
  expect(before.html).toContain('0/5');
  expect(before.html).not.toContain('role="status"');
  expect(before.html).not.toContain('travel-quiz-complete');

  // Exercise CountryRecords' real answer handler and the parent reducer update.
  before.field.props.onAnswer('kr','humidity',answer);
  expect(onAction).toHaveBeenCalledExactlyOnceWith({type:'fieldQuiz',countryId:'kr',id:'humidity',answer});
  expect(state.kr.activities.humidity).toEqual({status:'complete',answer,outcome});
  const after=renderRecords({state,onAction,initialQuiz:'humidity'},locale);
  expect(after.html).toContain('1/5');
  expect(after.html).toContain('class="travel-reading-feedback" role="status"');
  expect(after.html).toContain(`<p>${translate(locale,`travel.quiz.humidity.reply.${answer}` as Parameters<typeof translate>[1])}</p>`);
  expect(after.html).toContain(`<span class="travel-quiz-complete">✓ ${translate(locale,'travel.quiz.completedBadge')}</span>`);
  expect(after.html).toContain('class="travel-reading-choices"');
  expect(after.html).toContain('disabled=""');
  expect(after.html).toContain(`checked="" value="${answer}"`);
  expect(after.html).toContain(translate(locale,activityKey('humidity')));
  expect(after.html).toContain(translate(locale,'travel.noPhotos'));
 });
});
