import {it,expect} from 'vitest';
import {messages,translate} from '../src/i18n/catalog';
import {hubSteps,koreaSteps,stepKey,guideKey} from '../src/travel/story';
import {guideConversation,guideConversations,guideQuestion,guideInReach,guideMayPrecedeActivity,gaugePages,type GuideConversation} from '../src/travel/guideContent';
import {quizDefinitions} from '../src/travel/activities';
import {SQUALL_TIMING} from '../src/travel/singapore/weather';
import {newTravel} from '../src/travel/state';
import {singaporeSteps} from '../src/travel/singapore/story';
it('registers every travel objective and guide in three languages',()=>{for(const st of [...hubSteps,...koreaSteps]){const keys=[stepKey(st.id),...(st.guide?[guideKey(st.guide)]:[])];for(const key of keys){expect(messages[key],key).toBeDefined();for(const lang of ['ko','en','es'] as const)expect(translate(lang,key).length).toBeGreaterThan(1);}}});
it('uses identical parameters across travel translations',()=>{for(const [key,row] of Object.entries(messages).filter(([key])=>key.startsWith('travel.'))){const parameters=(s:string)=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();expect(parameters(row[1]),key).toEqual(parameters(row[0]));expect(parameters(row[2]),key).toEqual(parameters(row[0]));}});
const conversationKeys=(c:GuideConversation)=>[...c.intro,...(c.question?[c.question.prompt,...c.question.choices.flatMap(choice=>[choice.label,choice.reply])]:[]),...(c.outro??[])];
const params={temperature:'31.8',humidity:'65',summerTemperature:'31.8'};
it('resolves every conversation page and both rain branches in all three languages',()=>{
 for(const rainSeconds of [0,180,240]){
  const state=newTravel();state.kr.rainSeconds=rainSeconds;state.sg.rainSeconds=rainSeconds;
  for(const step of [...hubSteps,...koreaSteps,...singaporeSteps].filter(step=>step.guide)){
   for(const key of conversationKeys(guideConversation(step.guide!,guideKey(step.guide!),state))){
    expect(messages[key],key).toBeDefined();
    for(const locale of ['ko','en','es'] as const)expect(translate(locale,key,params),key).not.toMatch(/\{\w+\}/);
   }
  }
 }
});
it('waits for a relevant object or safe seat, and never calls stopped rain ongoing',()=>{
 const order=koreaSteps.find(step=>step.id==='order')!;
 expect(guideInReach(order,[0,0,4.1])).toBe(false);
 expect(guideInReach(order,[order.at[0],0,order.at[1]])).toBe(true);
 expect(koreaSteps.find(step=>step.id==='autumn_sit')?.guide).toBeUndefined();
 expect(koreaSteps.find(step=>step.id==='autumn_stand')?.guide).toBe('autumnLeaves');
 const state=newTravel();state.kr.rainSeconds=240;
 expect(guideConversation('summerRain','travel.guide.summerRain',state).intro[0]).toBe('travel.lesson.rainContinuing');
 state.kr.completed.push('rain_rest');
 expect(guideConversation('summerRain','travel.guide.summerRain',state).intro[0]).toBe('travel.lesson.rainPassed');
});
it('describes the actual north-facing observatory view in every language',()=>{
 expect(translate('ko','travel.guide.view')).toContain('북쪽 산');
 expect(translate('en','travel.guide.view')).toContain('northern mountains');
 expect(translate('es','travel.guide.view')).toContain('montañas del norte');
 for(const locale of ['ko','en','es'] as const)expect(translate(locale,'travel.guide.view')).not.toMatch(/강,|river|río/i);
});
it('explains first, then asks one translated why-question at five stops in each city',()=>{
 const kr=koreaSteps.filter(step=>step.guide&&guideQuestion(step.guide));
 const sg=singaporeSteps.filter(step=>step.guide&&guideQuestion(step.guide));
 expect(kr.map(step=>step.guide)).toEqual(['heat','summerRain','autumnLeaves','winter','bungeoppangShape']);
 expect(sg.map(step=>step.guide)).toEqual(['sg_arrival','sg_arcade','sg_meal','sg_squall','sg_roots']);
 for(const step of [...kr,...sg]){
  const conversation=guideConversations[step.guide!],question=conversation.question!;
  expect(conversation.intro.length,step.guide).toBeGreaterThan(0);
  expect(question.choices,step.guide).toHaveLength(3);
  for(const key of [question.prompt,...question.choices.flatMap(choice=>[choice.label,choice.reply])]){
   expect(messages[key],key).toHaveLength(3);
   for(const locale of ['ko','en','es'] as const)expect(translate(locale,key,params).trim().length,key).toBeGreaterThan(0);
  }
  if(question.activity)expect(question.choices.map(choice=>choice.id)).toEqual([...quizDefinitions[question.activity].options]);
 }
 // The right answer is not always in the same place.
 const positions=new Set([...kr,...sg].map(step=>{const q=guideQuestion(step.guide!)!;return q.choices.findIndex(choice=>choice.id===q.correct);}));
 expect(positions.size).toBe(3);
});
it('never repeats a required quiz that was already answered in its conversation',()=>{
 const state=newTravel();
 expect(guideConversation('heat','travel.guide.heat',state).question?.activity).toBe('humidity');
 state.kr.activities.humidity={status:'complete',answer:'sweat',outcome:'correct'};
 const after=guideConversation('heat','travel.guide.heat',state);
 expect(after.question).toBeUndefined();expect(after.intro.length).toBeGreaterThan(0);
 expect(guideMayPrecedeActivity('heat')).toBe(true);expect(guideMayPrecedeActivity('bungeoppangShape')).toBe(true);expect(guideMayPrecedeActivity('sg_squall')).toBe(true);expect(guideMayPrecedeActivity('cityLights')).toBe(false);
 expect(koreaSteps.find(step=>step.guide==='bungeoppangShape')?.id).toBe('snack_clean');
});
it('shows the weather readout only on pages that read it aloud',()=>{
 for(const key of gaugePages)for(const locale of ['ko','en','es'] as const)expect(translate(locale,key),key).toMatch(/\{(temperature|humidity)\}/);
 for(const c of Object.values(guideConversations))for(const key of conversationKeys(c))if(!gaugePages.has(key))expect(messages[key][0],key).not.toMatch(/온도계|습도계/);
});
it('ends Singapore with a summary and the photo review, without an unrelated Thai comparison',()=>{
 const state=newTravel();
 expect(guideConversation('sg_complete','travel.guide.sg_complete',state).intro).toEqual(['travel.guide.sg_complete','travel.guide.sg_summary','travel.lesson.reviewPhotos']);
 expect(singaporeSteps.filter(step=>step.guide==='sg_complete')).toHaveLength(1);
 expect(Object.keys(messages).some(key=>key==='travel.guide.sg_savanna')).toBe(false);
});
it('explains the squall once heavy rain is falling and the temperature has dropped',()=>{
 const step=singaporeSteps.find(step=>step.id==='sg_squall')!;
 const state=newTravel();
 expect(guideQuestion(step.guide!)?.activity).toBe('sg_squall');
 state.sg.rainSeconds=SQUALL_TIMING.heavy-1;
 expect(guideInReach(step,[step.at[0],0,step.at[1]],state)).toBe(false);
 state.sg.rainSeconds=SQUALL_TIMING.heavy;
 expect(guideInReach(step,[step.at[0],0,step.at[1]],state)).toBe(true);
});
