import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {it,expect} from 'vitest';
import {LocaleContext} from '../src/i18n/context';
import {translate,type Locale} from '../src/i18n/catalog';
import {TravelGuideDialogue} from '../src/travel/TravelGuideDialogue';
import {guideConversation} from '../src/travel/guideContent';
import {newTravel} from '../src/travel/state';

const render=(locale:Locale,id:string)=>renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,setLocale(){}}},
 createElement(TravelGuideDialogue,{conversation:guideConversation(id,'travel.guide.heat',newTravel()),pose:0,tutorial:false,temperature:31.8,humidity:65,summerTemperature:31.8,onClose(){}})));

it('opens on what the player just felt, not on the question',()=>{
 for(const locale of ['ko','en','es'] as const){
  const html=render(locale,'heat');
  expect(html).toContain(translate(locale,'travel.lesson.heat'));
  expect(html).not.toContain(translate(locale,'travel.quiz.humidity.question'));
  expect(html).not.toContain('travel-guide-options');
  expect(html).toContain('1 / 5');
 }
});
