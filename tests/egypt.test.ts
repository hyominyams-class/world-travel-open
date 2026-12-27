import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {IDBFactory} from 'fake-indexeddb';
import {newTravel,reduceTravel,currentStep,currentPlace,canAct,validTravel,migrateTravel,saveTravel,loadTravel,TRAVEL_SAVE_KEY,type TravelState} from '../src/travel/state';
import {egyptSteps,egyptPlaces} from '../src/travel/egypt/story';
import {egyptObservationIds} from '../src/travel/egypt/observations';
import {egyptWeather,dustIntensity} from '../src/travel/egypt/weather';
import {egyptSheltered} from '../src/travel/egypt/progress';
import {pendingActivity,isPhotoMission,quizDefinitions,type QuizId} from '../src/travel/activities';
import {photoSubjects} from '../src/travel/photo';
import {guideConversation,guideConversations,guideQuestion,guideInReach,type GuideConversation} from '../src/travel/guideContent';
import {messages,translate} from '../src/i18n/catalog';
import {stepKey,guideKey} from '../src/travel/story';
import {foods,foodForAction,orderFoods} from '../src/travel/fieldGuide';

/** Reducer integration simulates legal events; actual movement and visual QA are separate. */
const enter=(field=false)=>{
 let s=reduceTravel(newTravel(),{type:'country',countryId:'eg'});
 for(let i=0;i<2;i++){const step=currentStep(s);s=reduceTravel(s,{type:'completed',id:step.id,place:step.place,position:[step.at[0],0,step.at[1]],runId:s.eg.runId});}
 const film=reduceTravel(s,{type:'selectDestination',countryId:'eg'});if(!field)delete film.eg.questRevision;return reduceTravel(film,{type:'cinematicFinished',countryId:'eg',runId:film.eg.runId});
};
const complete=(s:TravelState)=>{const step=currentStep(s);return reduceTravel(s,{type:'completed',id:step.id,place:step.place,observation:step.observation,position:[step.at[0],0,step.at[1]],runId:s.eg.runId});};
const tick=(s:TravelState,count:number,position:number[])=>{for(let i=0;i<count;i++)s=reduceTravel(s,{type:'tick',seconds:1,position});return s;};
const at=(id:string)=>{const s=enter();s.eg.index=egyptSteps.findIndex(step=>step.id===id);s.eg.completed=egyptSteps.slice(0,s.eg.index).map(step=>step.id);return s;};
/** Yuna's talk as the dialogue plays it: explanation, the question with its reply, then the closing lines. */
function readGuide(s:TravelState,id:string,wrong=false):TravelState{
 const question=guideQuestion(id);
 if(question&&pendingActivity(s)===question.activity){
  const quiz=question.activity as QuizId,answer=wrong?quizDefinitions[quiz].options.find(value=>value!==quizDefinitions[quiz].correct)!:quizDefinitions[quiz].correct;
  s=reduceTravel(s,{type:'quizAnswer',id:quiz,answer});
  s=reduceTravel(s,{type:'quizReview',id:quiz});
 }
 return reduceTravel(s,{type:'guide',id});
}
const conversationKeys=(c:GuideConversation)=>[...c.intro,...(c.question?[c.question.prompt,...c.question.choices.flatMap(choice=>[choice.label,choice.reply])]:[]),...(c.outro??[])];

describe('Egypt journey and save v9',()=>{
 it('enters through the library and offers 24 actions in three places',()=>{
  const s=enter();expect(s.mode).toBe('country');expect(s.activeCountry).toBe('eg');expect(currentStep(s).id).toBe('eg_giza_arrive');expect(validTravel(s)).toBe(true);
  expect(egyptSteps).toHaveLength(24);expect(new Set(egyptSteps.map(step=>step.id)).size).toBe(24);expect(new Set(egyptSteps.map(step=>step.place))).toEqual(new Set(egyptPlaces));
 });
 it('walks around the pyramids, sits to rest, then learns while remaining seated',()=>{
  let s=at('eg_sun_shade');
  expect(currentStep(s)).toMatchObject({observation:'eg_sphinx',kind:'inspect',seconds:14});
  s=complete(s);expect(currentStep(s).observation).toBe('eg_stone');s=complete(s);expect(currentStep(s).observation).toBe('eg_sun');
  s=complete(s);expect(currentStep(s)).toMatchObject({observation:'eg_shade',kind:'sit',seconds:12,at:[22,71]});
  expect(pendingActivity(s)).toBeNull();expect(s.eg.seated).toBe(false);
  s=complete(s);expect(currentStep(s).id).toBe('eg_climate_lesson');expect(s.eg.seated).toBe(true);
  expect(pendingActivity(s)).toBe('eg_dry_shade');expect(canAct(s)).toBe(false);
  const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>void data.set(key,value)};
  expect(saveTravel(s,storage)).toBe(true);s=loadTravel(storage);expect(s.eg.seated).toBe(true);
  s=readGuide(s,'eg_climate');s=complete(s);
  expect(currentStep(s).id).toBe('eg_prepare');expect(s.eg.seated).toBe(false);
 });
 it('continues a legacy partial sun/shade stop at the bench without repeating its completed walk',()=>{
  const s=at('eg_sun_shade');s.eg.observations=['eg_sun'];
  const loaded=migrateTravel(s)!;
  expect(currentStep(loaded)).toMatchObject({observation:'eg_shade',kind:'sit',at:[22,71]});
  expect(loaded.eg.runId).toBe(s.eg.runId);expect(loaded.kr).toEqual(s.kr);expect(loaded.sg).toEqual(s.sg);
 });
 it.each([false,true])('completes the Egypt route without touching Korea or Singapore (field journey: %s)',field=>{
  let s=enter(field);const kr=structuredClone(s.kr),sg=structuredClone(s.sg);
  for(const base of egyptSteps){
   let attempts=0;
   do{
    expect(++attempts,base.id).toBeLessThan(5);
    let st=currentStep(s);expect(st.id).toBe(base.id);
    if(st.id==='eg_dust_clear')s=tick(s,145,[100,0,107]);
    if(st.id==='eg_follow_water')s=tick(s,20,[-13,0,-8]);
    if(st.guide&&!s.eg.guides.includes(st.guide))s=readGuide(s,st.guide,true);
    const activity=pendingActivity(s);
    if(activity&&isPhotoMission(activity)&&field)s=reduceTravel(s,{type:'observe',id:activity,position:[...([photoSubjects[activity].at[0],0,photoSubjects[activity].at[1]])]});
    else if(activity&&isPhotoMission(activity))s=reduceTravel(s,{type:'photoAccepted',id:activity,runId:s.eg.runId,photo:{id:'egypt-'+activity,place:st.place,minute:egyptWeather(s).minute,weather:JSON.stringify(egyptWeather(s)),mission:activity,subject:photoSubjects[activity].subject,storage:'saved'}});
    if(st.id==='eg_mount'){
     expect(canAct(s)).toBe(true);
     s=reduceTravel(s,{type:'camelPose',mode:'mounting',pose:s.eg.egypt!.mount.pose,safeFoot:[35,0,46]});
     s=reduceTravel(s,{type:'camelPose',mode:'riding',pose:s.eg.egypt!.mount.pose});
    }
    if(st.id==='eg_shelter'&&s.eg.egypt!.mount.mode==='riding'){
     s=reduceTravel(s,{type:'camelPose',mode:'dismounting',pose:{position:[-10,0,-53],yaw:1},safeFoot:[-15,0,-53]});
     s=reduceTravel(s,{type:'camelPose',mode:'onFoot',pose:s.eg.egypt!.mount.pose});
     st=currentStep(s);expect(st.kind).toBe('walk');
    }
    s=complete(s);expect(validTravel(s),base.id).toBe(true);
   }while(!s.eg.completed.includes(base.id));
  }
  expect(s.eg.complete).toBe(true);expect(s.mode).toBe('hub');expect(s.eg.completed).toHaveLength(24);expect(s.eg.observations).toEqual(egyptObservationIds);
  expect(s.eg.photos).toHaveLength(field?0:2);
  expect(Object.keys(s.eg.photoCompletions)).toEqual(field?[]:['eg_pyramids','eg_oasis_farm']);
  if(field)expect(s.eg.fieldObservations).toEqual(['eg_oasis_farm']);
  for(const id of ['eg_dry_shade','eg_dust_wind','eg_oasis_water','eg_palm_shade','eg_daily_food'] as const)expect(s.eg.activities[id]).toMatchObject(field?{status:'pending'}:{status:'complete',outcome:'explained'});
  expect(s.eg.activities.eg_climate.status).toBe('legacy');
  expect(s.eg.guides).toContain('eg_layers');expect(s.kr).toEqual(kr);expect(s.sg).toEqual(sg);expect(s.history.filter(record=>record.runId===s.eg.runId)).toHaveLength(1);
 });
 it('keeps both earlier countries exactly while migrating an actual v7-shaped save',()=>{
  const old:any=newTravel();old.version=7;delete old.eg;
  old.kr.poses.cityhall={position:[2,1.45,25],target:[0,1.45,40]};old.sg.poses.sg_marina={position:[3,1.45,60],target:[0,1.45,25]};
  old.kr.photos=[{id:'kr-photo',place:'cityhall',minute:780,storage:'saved'}];old.sg.photos=[{id:'sg-photo',place:'sg_marina',minute:660,storage:'saved'}];
  const restored=migrateTravel(old)!;expect(restored.version).toBe(10);expect(restored.kr).toEqual(old.kr);expect(restored.sg).toEqual(old.sg);expect(restored.eg.index).toBe(0);expect(validTravel(restored)).toBe(true);
 });
 it('restores completed mount checkpoints and rolls interrupted transitions back to a safe side',()=>{
  const s=at('eg_mount');s.eg.egypt!.equipment={outfit:true,hat:true,sunglasses:true};s.eg.egypt!.mount={mode:'mounting',pose:{position:[39,.08,41],yaw:.7},safeFoot:[36,.08,44]};
  const mounted=migrateTravel(s)!;expect(mounted.eg.egypt!.mount.mode).toBe('onFoot');expect(mounted.eg.poses.eg_giza?.position).toEqual([36,1.53,44]);expect(s.eg.egypt!.mount.mode).toBe('mounting');
  s.eg.egypt!.mount.mode='dismounting';const dismounted=migrateTravel(s)!;expect(dismounted.eg.egypt!.mount.mode).toBe('riding');expect(dismounted.eg.egypt!.mount.pose).toEqual(s.eg.egypt!.mount.pose);
  s.eg.egypt!.mount.mode='riding';expect(migrateTravel(s)?.eg.egypt!.mount).toEqual(s.eg.egypt!.mount);
 });
 it('preserves mounted location, gear, dust, irrigation, meals and read conversations in the persistent save',()=>{
  const s=at('eg_mount');s.eg.egypt!.equipment={outfit:true,hat:true,sunglasses:true};s.eg.egypt!.mount.mode='riding';s.eg.egypt!.mount.pose={position:[-42,0,18],yaw:2.1};
  s.eg.egypt!.dust={started:true,seconds:39,observed:false};s.eg.egypt!.irrigation={opened:true,seconds:7};s.eg.egypt!.food={ordered:true,readySeconds:14,mealEaten:true,datesEaten:true,waterSips:1};
  s.eg.guides=['eg_arrival','eg_climate','eg_ready'];
  const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>void data.set(key,value)};
  expect(saveTravel(s,storage)).toBe(true);const restored=loadTravel({getItem:storage.getItem});expect(restored.eg).toEqual(s.eg);expect(JSON.parse(data.get(TRAVEL_SAVE_KEY)!).version).toBe(10);
 });
 it('saves the completed alighting location before walking inside, instead of restoring the old boarding position',()=>{
  let s=at('eg_shelter');s.eg.poses.eg_giza={position:[37.05,1.45,44.35],target:[38,1.45,43]};s.eg.egypt!.mount.mode='dismounting';
  const pose={position:[-10,0,-53] as [number,number,number],yaw:.7},safeFoot=[-11.05,0,-52.7];
  s=reduceTravel(s,{type:'camelPose',mode:'onFoot',pose,safeFoot});expect(s.eg.poses.eg_giza?.position).toEqual([-11.05,1.45,-52.7]);expect(s.eg.egypt!.mount.pose.position).toEqual([-10,0,-53]);
  const restored=migrateTravel(s)!;expect(restored.eg.poses.eg_giza?.position).toEqual([-11.05,1.45,-52.7]);expect(restored.eg.poses.eg_giza?.target[0]).toBeCloseTo(-11.05-Math.sin(.7));expect(restored.eg.egypt!.mount.mode).toBe('onFoot');expect(currentStep(restored).at).toEqual([100,107]);expect(restored.eg.index).toBe(8);
  expect(reduceTravel(restored,{type:'completed',id:'eg_shelter',place:'eg_giza',position:safeFoot,runId:restored.eg.runId})).toBe(restored);
 });
 it('watches the palm weave first, then explains the layers and asks before the walk counts',()=>{
  let s=at('eg_crop_layers');expect(currentStep(s)).toMatchObject({observation:'eg_palm_weave',kind:'inspect',seconds:12,at:[24,-36]});expect(currentStep(s).guide).toBeUndefined();expect(pendingActivity(s)).toBeNull();
  s=complete(s);expect(s.eg.completed).not.toContain('eg_crop_layers');expect(currentStep(s)).toMatchObject({guide:'eg_layers',kind:'walk',at:[24,-36]});expect(pendingActivity(s)).toBe('eg_palm_shade');expect(canAct(s)).toBe(false);
  s=readGuide(s,'eg_layers');expect(s.eg.activities.eg_palm_shade).toMatchObject({status:'complete',outcome:'correct'});expect(complete(s).eg.completed).toContain('eg_crop_layers');
 });
 it.each([false,true])('accepts the weaving finish in front of the stool and continues to dates (field journey: %s)',field=>{
  let s=at('eg_crop_layers');if(field)s.eg.questRevision=2;
  const before=structuredClone(s),step=currentStep(s);
  s=reduceTravel(s,{type:'completed',id:step.id,place:step.place,observation:step.observation,position:[25.70,0,-36.02],runId:s.eg.runId});
  expect(s.eg.observations).toContain('eg_palm_weave');expect(s.eg.seated).toBe(false);
  expect(s.kr).toEqual(before.kr);expect(s.sg).toEqual(before.sg);
  expect(currentStep(s).guide).toBe('eg_layers');s=readGuide(s,'eg_layers');s=complete(s);
  expect(currentStep(s).id).toBe('eg_oasis_photo');
  if(field)s=reduceTravel(s,{type:'observe',id:'eg_oasis_farm',position:[24,0,-45]});
  else s=reduceTravel(s,{type:'photoAccepted',id:'eg_oasis_farm',runId:s.eg.runId,photo:{id:'weave-next-photo',mission:'eg_oasis_farm',subject:photoSubjects.eg_oasis_farm.subject,place:'eg_siwa',minute:900,storage:'saved'}});
  s=complete(s);expect(currentStep(s).id).toBe('eg_dates');expect(validTravel(s)).toBe(true);
 });
 it('holds the dust clock until the player gets off and walks inside the shelter',()=>{
  let s=at('eg_shelter');s.eg.egypt!.dust.started=true;s.eg.egypt!.mount.mode='riding';s=tick(s,100,[100,0,107]);expect(s.eg.egypt!.dust.seconds).toBe(60);
  s=reduceTravel(s,{type:'camelPose',mode:'onFoot',pose:{position:[-10,0,-53],yaw:0}});expect(currentStep(s).at).toEqual([100,107]);
  expect(reduceTravel(s,{type:'completed',id:'eg_shelter',place:'eg_giza',position:[-10,0,-53],runId:s.eg.runId})).toBe(s);
  s=complete(s);expect(s.eg.egypt!.dust.observed).toBe(true);s=tick(s,85,[100,0,107]);expect(s.eg.egypt!.dust.seconds).toBe(145);expect(egyptSheltered([100,0,107])).toBe(true);
 });
 it('talks and asks about the dust inside the shelter, then plays the compressed storm only there',()=>{
  let s=at('eg_dust_clear');s.eg.egypt!.dust={started:true,observed:true,seconds:60};
  expect(guideInReach(currentStep(s),[100,0,107],s)).toBe(true);expect(guideInReach(currentStep(s),[90,0,107],s)).toBe(false);
  expect(pendingActivity(s)).toBe('eg_dust_wind');expect(canAct(s)).toBe(false);s=readGuide(s,'eg_dust');expect(canAct(s)).toBe(true);
  s=reduceTravel(s,{type:'tick',seconds:.25,position:[100,0,107],stormScene:true});expect(s.eg.egypt!.dust.seconds).toBe(62);
  s=reduceTravel(s,{type:'tick',seconds:.25,position:[90,0,107],stormScene:true});expect(s.eg.egypt!.dust.seconds).toBe(62.25);
  expect(currentStep(s).seconds).toBe(12);
 });
 it('reconnects an old shelter pose at the moved facility while preserving countries and progress',()=>{
  const s=at('eg_dust_clear');s.eg.egypt!.dust={started:true,observed:true,seconds:60};s.eg.poses.eg_giza={position:[-20,1.45,-61],target:[-20,1.45,-50]};
  const loaded=migrateTravel(s)!;expect(loaded.eg.poses.eg_giza).toEqual({position:[100,1.45,107],target:[100,1.45,118]});expect(loaded.eg.index).toBe(s.eg.index);expect(loaded.eg.egypt!.dust).toEqual(s.eg.egypt!.dust);expect(loaded.kr).toEqual(s.kr);expect(loaded.sg).toEqual(s.sg);
 });
 it('keeps a once-opened irrigation channel running without repeating the valve action',()=>{
  let s=at('eg_irrigate');s=complete(s);expect(currentStep(s).id).toBe('eg_follow_water');expect(canAct(s)).toBe(false);s=tick(s,19,[-13,0,-8]);expect(canAct(s)).toBe(false);s=tick(s,1,[-13,0,-8]);expect(canAct(s)).toBe(true);
  const repeated={type:'completed' as const,id:'eg_irrigate',place:'eg_siwa' as const,position:[-15,0,23],runId:s.eg.runId};expect(reduceTravel(s,repeated)).toBe(s);expect(s.eg.egypt!.irrigation.seconds).toBe(20);
 });
 it('rejects stale completion and photo callbacks and keeps other countries on restart',()=>{
  const s=at('eg_ride_view_b');s.eg.egypt!.mount.mode='riding';expect(reduceTravel(s,{type:'photoAccepted',id:'eg_pyramids',runId:'stale',photo:{id:'wrong',mission:'eg_pyramids',subject:'pyramids',place:'eg_giza',minute:720}})).toBe(s);
  const st=currentStep(s);expect(reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[st.at[0],0,st.at[1]],runId:'stale'})).toBe(s);const next=reduceTravel(s,{type:'restart'});expect(next.kr).toEqual(s.kr);expect(next.sg).toEqual(s.sg);expect(next.eg.runId).not.toBe(s.eg.runId);
 });
});

describe('Egypt learning and localized contracts',()=>{
 it('keeps the first choice over a reload, completes once its reply is acknowledged, then finishes the talk',()=>{
  let s=at('eg_climate_lesson');const answer={type:'quizAnswer' as const,id:'eg_dry_shade' as const,answer:'cooler'};
  expect(pendingActivity(s)).toBe('eg_dry_shade');expect(reduceTravel(s,{type:'quizReview',id:'eg_dry_shade'})).toBe(s);expect(reduceTravel(s,{...answer,answer:'unknown'})).toBe(s);
  s=reduceTravel(s,answer);expect(s.eg.activities.eg_dry_shade).toEqual({status:'pending',answer:'cooler'});expect(reduceTravel(s,{...answer,answer:'sweat'})).toBe(s);
  s=migrateTravel(s)!;expect(s.eg.activities.eg_dry_shade.answer).toBe('cooler');expect(pendingActivity(s)).toBe('eg_dry_shade');
  s=reduceTravel(s,{type:'quizReview',id:'eg_dry_shade'});expect(s.eg.activities.eg_dry_shade).toMatchObject({status:'complete',answer:'cooler',outcome:'explained'});expect(pendingActivity(s)).toBeNull();expect(reduceTravel(s,answer)).toBe(s);
  const rest=guideConversation('eg_climate',guideKey('eg_climate'),s);expect(rest.question).toBeUndefined();expect(rest.outro).toEqual(['travel.lesson.eg_climate.3','travel.lesson.eg_climate.4']);
  expect(canAct(s)).toBe(false);s=reduceTravel(s,{type:'guide',id:'eg_climate'});expect(canAct(s)).toBe(true);
 });
 it('asks five questions, each inside the talk at the step that waits for it',()=>{
  const asked=egyptSteps.filter(step=>step.guide&&guideQuestion(step.guide)).map(step=>[step.id,guideQuestion(step.guide!)!.activity]);
  expect(asked).toEqual([['eg_climate_lesson','eg_dry_shade'],['eg_dust_clear','eg_dust_wind'],['eg_oasis_lesson','eg_oasis_water'],['eg_crop_layers','eg_palm_shade'],['eg_daily_lesson','eg_daily_food']]);
  for(const [step,quiz] of asked){const s=at(step);if(step==='eg_crop_layers')s.eg.observations=['eg_palm_weave'];expect(pendingActivity(s),step).toBe(quiz);}
 });
 it('registers every Egypt stage, observation, guide page, quiz choice and reply in ko/en/es',()=>{
  const s=enter(),keys=new Set(egyptSteps.map(step=>stepKey(step.id)));
  for(const step of egyptSteps){if(!step.guide)continue;for(const key of conversationKeys(guideConversations[step.guide]))keys.add(key);}
  keys.add('travel.lesson.eg_dust.cleared.1');keys.add('travel.lesson.eg_dust.cleared.4');
  for(const id of egyptObservationIds)keys.add(`travel.eg.observe.${id}` as keyof typeof messages);
  for(const key of keys){expect(messages[key],key).toHaveLength(3);for(const locale of ['ko','en','es'] as const)expect(translate(locale,key).trim().length,key).toBeGreaterThan(0);}
  const before=JSON.stringify(s);for(const locale of ['ko','en','es'] as const)for(const key of keys)translate(locale,key);expect(JSON.stringify(s)).toBe(before);
 });
 it.each([false,true])('introduces the spring before its panorama and preserves saved progress (field=%s)',field=>{
  let s=at('eg_water_source');if(field)s.eg.questRevision=2;
  const step=currentStep(s);expect(step).toMatchObject({guide:'eg_spring',observation:'eg_well'});
  expect(guideInReach(step,[-12,0,48],s)).toBe(true);expect(guideInReach(step,[-12,0,48.01],s)).toBe(false);
  expect(guideConversation('eg_spring',guideKey('eg_spring'),s).intro).toEqual(['travel.lesson.eg_spring.1','travel.lesson.eg_spring.2']);
  expect(canAct(s)).toBe(false);expect(complete(s)).toBe(s);s=readGuide(s,'eg_spring');expect(canAct(s)).toBe(true);
  expect(migrateTravel(s)!.eg.guides).toContain('eg_spring');s=complete(s);expect(currentStep(s).id).toBe('eg_irrigate');
  const restored=migrateTravel(s)!;expect(restored.eg.index).toBe(s.eg.index);expect(restored.eg.completed).toEqual(s.eg.completed);
 });
 it('offers Egyptian images for dates, ful, baladi and water',()=>{
  expect(orderFoods('eg','eg_meal_order')).toEqual(['eg_ful','eg_baladi']);expect(foodForAction('eg','eg_dates')).toBe('eg_dates');expect(foodForAction('eg','egyptWater')).toBe('eg_water');
  for(const id of ['eg_dates','eg_ful','eg_baladi','eg_water'] as const){expect(foods[id].country).toBe('eg');expect(foods[id].image).toContain('egypt-');}
 });
 it('prepares clothes and sunglasses and permits mounting without a hat',()=>{
  let s=complete(at('eg_prepare'));
  expect(s.eg.egypt!.equipment).toEqual({outfit:true,hat:false,sunglasses:true});
  s=readGuide(s,'eg_ready');s=complete(s);
  expect(currentStep(s).id).toBe('eg_mount');expect(canAct(s)).toBe(true);
 });
 it('reduces sun stamina drain with long sleeves without applying the removed hat bonus',()=>{
  const s=enter(),event={type:'exposure' as const,place:'eg_giza' as const,seconds:1,position:[0,0,100],shade:false,stationary:true,running:false,moving:false};
  const bare=reduceTravel(s,event);s.eg.egypt!.equipment={outfit:true,hat:false,sunglasses:true};const protectedState=reduceTravel(s,event);
  s.eg.egypt!.equipment.hat=true;expect(reduceTravel(s,event).eg.vitals).toEqual(protectedState.eg.vitals);
  expect(protectedState.eg.vitals.stamina).toBeGreaterThan(bare.eg.vitals.stamina);expect(protectedState.eg.vitals.heatExposure).toBeGreaterThan(0);
 });
 it('recovers 25 stamina points in ten shaded rest seconds in each Egypt place',()=>{
  for(const id of ['eg_sun_shade','eg_water_source','eg_cairo_street']){
   let s=at(id);s.eg.vitals.stamina=40;
   const event={type:'exposure' as const,place:currentPlace(s),seconds:1,position:[0,0,100],shade:true,stationary:true,running:false,moving:false};
   for(let i=0;i<10;i++)s=reduceTravel(s,event);
   expect(s.eg.vitals.stamina).toBeCloseTo(65);
  }
 });
 it('keeps Korea and Singapore shade rest at their existing rates',()=>{
  for(const country of ['kr','sg'] as const){
   let s=newTravel();s.mode='country';s.activeCountry=country;s.onboarding.phase='complete';s[country].vitals.stamina=40;
   const event={type:'exposure' as const,place:currentPlace(s),seconds:1,position:[0,0,100],shade:true,stationary:true,running:false,moving:false};
   for(let i=0;i<10;i++)s=reduceTravel(s,event);
   expect(s[country].vitals.stamina).toBeCloseTo(45);
  }
 });
 it('recovers more slowly while walking and stops the Egypt shade bonus in sunlight or while running',()=>{
  for(const [shade,running,expected] of [[true,false,47.5],[true,true,30.4],[false,false,36.8]] as const){
   let s=enter();s.eg.vitals.stamina=40;
   for(let i=0;i<10;i++)s=reduceTravel(s,{type:'exposure',place:'eg_giza',seconds:1,position:[0,0,100],shade,stationary:false,running,moving:true});
   expect(s.eg.vitals.stamina).toBeCloseTo(expected);
  }
 });
 it('uses the Egypt shade rate inside the dust shelter, bounds recovery and preserves it after reconnect',()=>{
  let s=enter();s.eg.vitals={...s.eg.vitals,stamina:0,low:true,runLocked:true};
  const event={type:'exposure' as const,place:'eg_giza' as const,seconds:1,position:[100,0,107],shade:false,stationary:true,running:false,moving:false};
  for(let i=0;i<6;i++)s=reduceTravel(s,event);
  expect(s.eg.vitals.stamina).toBe(15);expect(s.eg.vitals.runLocked).toBe(false);expect(s.eg.vitals.low).toBe(true);
  const memory=new Map<string,string>(),storage={getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>void memory.set(key,value)};
  expect(saveTravel(s,storage)).toBe(true);s=loadTravel(storage);
  for(let i=0;i<8;i++)s=reduceTravel(s,event);
  expect(s.eg.vitals.stamina).toBe(35);expect(s.eg.vitals.low).toBe(false);
  for(let i=0;i<40;i++)s=reduceTravel(s,event);
  expect(s.eg.vitals.stamina).toBe(100);expect(validTravel(s)).toBe(true);
 });
 it('uses each selected historical day and its ERA5 weather while the compressed dust remains authored',()=>{
  const s=enter();const giza=egyptWeather(s);expect(giza.dateTime).toBe('2023-06-02T12:00:00+03:00');expect(giza.temperatureC).toBeCloseTo(41.1);expect(giza.humidityPct).toBe(16);expect(giza.sourceKind).toBe('reanalysis');expect(giza.timezone).toBe('Africa/Cairo');
  s.eg.index=10;s.eg.completed=egyptSteps.slice(0,10).map(step=>step.id);expect(egyptWeather(s).dateTime).toBe('2023-06-03T15:00:00+03:00');s.eg.index=18;s.eg.completed=egyptSteps.slice(0,18).map(step=>step.id);expect(egyptWeather(s).dateTime).toBe('2023-06-09T10:00:00+03:00');
  expect(dustIntensity(65,true)).toBeCloseTo(.89);expect(dustIntensity(145,true)).toBe(0);expect(dustIntensity(100,false)).toBe(0);
 });
});

describe('Egypt corrupt-save and photograph recovery',()=>{
 beforeEach(()=>vi.stubGlobal('indexedDB',new IDBFactory()));afterEach(()=>vi.unstubAllGlobals());
 it('stores photograph pixels separately and retains receipts when an album item is unavailable',async()=>{
  const {savePhoto,loadPhoto}=await import('../src/life/photoStore');let s=at('eg_ride_view_b');s.eg.egypt!.mount.mode='riding';const frame=egyptWeather(s),id='eg-actual-photo';
  const pixels=new Blob([new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aHc8AAAAASUVORK5CYII=','base64'))],{type:'image/png'});
  const weatherSnapshot={dateTime:frame.dateTime,timezone:frame.timezone!,temperatureC:frame.temperatureC,humidityPct:frame.humidityPct,sourceKind:frame.sourceKind,sourceId:frame.sourceId,dustIntensity:frame.dustIntensity};
  await savePhoto(id,pixels);s=reduceTravel(s,{type:'photoAccepted',id:'eg_pyramids',runId:s.eg.runId,photo:{id,place:currentPlace(s),minute:frame.minute,weather:frame.phase,weatherSnapshot,mission:'eg_pyramids',subject:photoSubjects.eg_pyramids.subject,storage:'saved'}});
  expect((await loadPhoto(id))?.size).toBe(pixels.size);expect(s.eg.photoCompletions.eg_pyramids).toEqual({photoId:id,runId:s.eg.runId});expect(s.eg.photos[0].weatherSnapshot).toEqual(weatherSnapshot);
  weatherSnapshot.temperatureC=30;expect(s.eg.photos[0].weatherSnapshot?.temperatureC).toBeCloseTo(41.1);expect(migrateTravel(s)?.eg.photos[0].weatherSnapshot?.dateTime).toBe('2023-06-02T12:00:00+03:00');
  s.eg.photos=[];expect(validTravel(s)).toBe(true);expect(migrateTravel(s)?.eg.activities.eg_pyramids.status).toBe('complete');
 });
 it('rejects nonfinite photograph weather before recording an activity receipt',()=>{
  const s=at('eg_ride_view_b'),photo={id:'bad-weather',place:'eg_giza' as const,minute:720,mission:'eg_pyramids' as const,subject:photoSubjects.eg_pyramids.subject,weatherSnapshot:{timezone:'Africa/Cairo',temperatureC:NaN,humidityPct:16,sourceKind:'reanalysis',sourceId:'egypt-authored-dust-v1'}};
  expect(reduceTravel(s,{type:'photoAccepted',id:'eg_pyramids',runId:s.eg.runId,photo})).toBe(s);
  s.eg.photos=[photo];expect(validTravel(s)).toBe(false);expect(migrateTravel(s)).toBeUndefined();
 });
 it('preserves a free photograph’s season and copied historical weather across save restoration',()=>{
  let s=enter();const frame=egyptWeather(s),weatherSnapshot={dateTime:frame.dateTime,timezone:frame.timezone!,temperatureC:frame.temperatureC,humidityPct:frame.humidityPct,sourceKind:frame.sourceKind,sourceId:frame.sourceId,dustIntensity:frame.dustIntensity};
  s=reduceTravel(s,{type:'photo',id:'eg-free-sunlight',place:'eg_giza',minute:frame.minute,storage:'saved',season:frame.season,weather:frame.phase,weatherSnapshot});
  expect(s.eg.photos[0]).toMatchObject({id:'eg-free-sunlight',countryId:'eg',season:'summer',weather:'heat',weatherSnapshot});expect(s.eg.photos[0].mission).toBeUndefined();expect(s.eg.photoCompletions).toEqual({});
  weatherSnapshot.humidityPct=99;const restored=migrateTravel(s)!;expect(restored.eg.photos[0].weatherSnapshot?.humidityPct).toBe(16);expect(restored.eg.photos[0].weatherSnapshot?.dateTime).toBe('2023-06-02T12:00:00+03:00');
  expect(reduceTravel(restored,{type:'photo',id:'eg-free-sunlight',place:'eg_giza',minute:frame.minute})).toBe(restored);
 });
 it('rejects free photograph weather with invalid values without adding album metadata',()=>{
  const s=enter(),event={type:'photo' as const,id:'bad-free-weather',place:'eg_giza' as const,minute:720,weatherSnapshot:{timezone:'Africa/Cairo',temperatureC:41.1,humidityPct:16,sourceKind:'reanalysis',sourceId:'egypt-authored-dust-v1',dustIntensity:Infinity}};
  expect(reduceTravel(s,event)).toBe(s);expect(s.eg.photos).toEqual([]);
 });
 it.each([
  ['missing mount',(s:TravelState)=>{(s.eg.egypt as any).mount=null;}],
  ['missing safe position',(s:TravelState)=>{(s.eg.egypt!.mount as any).safeFoot=null;}],
  ['missing equipment',(s:TravelState)=>{(s.eg.egypt as any).equipment={};}],
  ['invalid dust',(s:TravelState)=>{s.eg.egypt!.dust.started='yes' as any;}],
  ['invalid meal',(s:TravelState)=>{s.eg.egypt!.food.waterSips=1.5;}],
  ['missing place timer',(s:TravelState)=>{delete (s.eg.egypt!.secondsByPlace as any).eg_siwa;}],
  ['forged answer',(s:TravelState)=>{s.eg.activities.eg_dry_shade={status:'pending',answer:'unknown'};}],
  ['invalid pose',(s:TravelState)=>{s.eg.poses.eg_giza={position:[NaN,0,0],target:[0,0,0]};}],
  ['foreign place',(s:TravelState)=>{s.eg.poses.cityhall={position:[0,0,0],target:[0,0,0]};}],
  ['Korean home visit',(s:TravelState)=>{s.eg.restVisit={returnPlace:'cityhall',returnPose:{position:[0,0,0],target:[0,0,0]},stepId:'heat_walk',rested:true};}],
  ['invalid vitality',(s:TravelState)=>{s.eg.vitals.stamina=Infinity;}],
  ['completed quiz without reply',(s:TravelState)=>{s.eg.activities.eg_dry_shade={status:'complete'};}],
 ])('rejects %s without throwing',(_label,corrupt)=>{const s=enter();corrupt(s);expect(()=>validTravel(s)).not.toThrow();expect(validTravel(s)).toBe(false);expect(()=>migrateTravel(s)).not.toThrow();expect(migrateTravel(s)).toBeUndefined();});
 it('can acknowledge the shared library guide after an Egypt journey without reopening it forever',()=>{let s=enter();s={...s,mode:'hub',hubIndex:0};s=reduceTravel(s,{type:'guide',id:'welcome'});expect(s.eg.guides).toContain('welcome');expect(validTravel(s)).toBe(true);expect(migrateTravel(s)?.eg.guides).toContain('welcome');});

});
