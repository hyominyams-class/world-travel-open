import {fieldJourney} from './activities';
import {newMapGuideQuizzes} from './newMaps/content';
import {newMapMessages} from './newMaps/messages';
import {isNewMapCountry} from './countries';
import {newMapPresentations} from './newMaps/progress';
import {seoulRainSeconds} from './seoulRain';
import type { MessageKey } from '../i18n/catalog';
import { activeProgress, type TravelState } from './state';
import type { TravelStep } from './story';
import type { QuizId } from './activities';
import {quizDefinitions} from './quizDefinitions';
import { SQUALL_TIMING } from './singapore/weather';
import { DUST_TIMING } from './egypt/weather';
import { egyptSheltered } from './egypt/progress';
import { stepInteractionRadius } from './interactionRegion';

/** Every question Yuna asks is a recorded quiz: three choices, a reply for each, one correct answer. */
export interface GuideQuestion {
 id:QuizId;
 activity:QuizId;
 correct:string;
 prompt:MessageKey;
 choices:readonly {id:string;label:MessageKey;reply:MessageKey}[];
}
/** What the player just felt and the gauges show → one "why" question → a closing line toward the next action. */
export interface GuideConversation {
 intro:readonly MessageKey[];
 question?:GuideQuestion;
 outro?:readonly MessageKey[];
}

export const askQuiz=(id:QuizId):GuideQuestion=>({
 id,
 activity:id,
 correct:quizDefinitions[id].correct,
 prompt:`travel.quiz.${id}.question` as MessageKey,
 choices:quizDefinitions[id].options.map(option=>({id:option,label:`travel.quiz.${id}.${option}` as MessageKey,reply:`travel.quiz.${id}.reply.${option}` as MessageKey})),
});
const lesson=(id:string,pages:readonly (string|number)[])=>pages.map(page=>`travel.lesson.${id}.${page}` as MessageKey);

export const guideConversations:Record<string,GuideConversation>={
 ...Object.fromEntries(Object.keys(newMapMessages).filter(key=>/^travel\.(rw|ru)\.guide\./.test(key)).map(key=>{const [,country,,name]=key.split('.');const id=country+'_'+name,quiz=newMapGuideQuizzes[id];return [id,{intro:[key as MessageKey],...(quiz?{question:askQuiz(quiz)}:{})}];})),
 heat:{intro:['travel.lesson.heat','travel.lesson.heatGauges','travel.lesson.heatHumid'],question:askQuiz('humidity'),outro:['travel.lesson.heatRest']},
 cafe:{intro:['travel.lesson.cafe','travel.lesson.eoljuga','travel.lesson.studentTea']},
 iced:{intro:['travel.lesson.iced','travel.lesson.shower']},
 convenience:{intro:['travel.lesson.convenience']},
 summerRain:{intro:['travel.lesson.rainContinuing','travel.lesson.summerRainShare'],question:askQuiz('jangma'),outro:['travel.lesson.jangmaLife']},
 autumn:{intro:['travel.lesson.autumn','travel.lesson.autumnAir']},
 autumnLeaves:{intro:['travel.lesson.autumnLeaves'],question:askQuiz('leaf_color'),outro:['travel.lesson.autumnRed','travel.lesson.danpungNori']},
 namsan:{intro:['travel.lesson.namsan']},
 cityLights:{intro:['travel.lesson.cityLights','travel.lesson.toWinter']},
 winter:{intro:['travel.lesson.winter','travel.lesson.winterGauge','travel.lesson.seasonGap'],question:askQuiz('winter_wind'),outro:['travel.lesson.winterHumidity','travel.lesson.coatOn']},
 winterClothes:{intro:['travel.lesson.winterClothes']},
 bungeoppangShape:{intro:['travel.lesson.bungeoppangShape','travel.lesson.bungeoppangName'],question:askQuiz('bungeoppang')},
 complete:{intro:['travel.lesson.complete','travel.lesson.seasonsLife','travel.lesson.reviewPhotos']},
 sg_arrival:{intro:['travel.guide.sg_arrival','travel.guide.sg_gauges','travel.guide.sg_yearRound'],question:askQuiz('sg_equator'),outro:['travel.guide.sg_findShade']},
 sg_shade:{intro:['travel.guide.sg_shade','travel.guide.sg_shadeHumid']},
 sg_merlion:{intro:['travel.guide.sg_merlion','travel.guide.sg_lionCity']},
 sg_kampong:{intro:['travel.guide.sg_kampong','travel.guide.sg_mosque']},
 sg_arcade:{intro:['travel.guide.sg_arcade','travel.guide.sg_heritageTrades'],question:askQuiz('sg_walkway'),outro:['travel.guide.sg_arcadeLater']},
 sg_food:{intro:['travel.guide.sg_food','travel.guide.sg_curryPuff']},
 sg_meal:{intro:['travel.guide.sg_meal'],question:askQuiz('sg_food_cultures')},
 sg_clouds:{intro:['travel.guide.sg_clouds']},
 sg_squall:{intro:['travel.guide.sg_squall','travel.guide.sg_squallName','travel.guide.sg_squallGauge'],question:askQuiz('sg_squall')},
 sg_afterRain:{intro:['travel.guide.sg_afterRain','travel.guide.sg_afterRainGauge','travel.guide.sg_toForest']},
 sg_forest:{intro:['travel.guide.sg_forest','travel.guide.sg_rainforest']},
 sg_roots:{intro:['travel.guide.sg_roots'],question:askQuiz('sg_buttress')},
 sg_complete:{intro:['travel.guide.sg_complete','travel.guide.sg_summary','travel.lesson.reviewPhotos']},
 eg_arrival:{intro:lesson('eg_arrival',[1,2,3])},
 eg_climate:{intro:lesson('eg_climate',[1,2]),question:askQuiz('eg_dry_shade'),outro:lesson('eg_climate',[3,4])},
 eg_ready:{intro:lesson('eg_ready',[1,2])},
 eg_pyramids:{intro:lesson('eg_pyramids',[1,2])},
 eg_dust_warn:{intro:lesson('eg_dust_warn',[1])},
 eg_dust:{intro:lesson('eg_dust',[1,2]),question:askQuiz('eg_dust_wind'),outro:lesson('eg_dust',[3,4])},
 eg_siwa:{intro:lesson('eg_siwa',[1,2])},
 eg_spring:{intro:lesson('eg_spring',[1,2])},
 eg_water:{intro:lesson('eg_water',[1,2]),question:askQuiz('eg_oasis_water'),outro:lesson('eg_water',[3,4])},
 eg_layers:{intro:lesson('eg_layers',['craft',1,2]),question:askQuiz('eg_palm_shade'),outro:lesson('eg_layers',[3,4])},
 eg_dates:{intro:lesson('eg_dates',[1,2])},
 eg_cairo:{intro:lesson('eg_cairo',[1,2,3])},
 eg_meal:{intro:lesson('eg_meal',[1,2]),question:askQuiz('eg_daily_food'),outro:lesson('eg_meal',[3,4])},
 eg_complete:{intro:lesson('eg_complete',[1,2])},
};

/** Field journeys keep complete explanations and lead to observation rather than required photos.
 * Other guides retain all their pages; weather-dependent replacements are applied separately below.
 * Legacy conversations above remain the source for quest revisions before 2.
 */
const fieldJourneyConversations:Readonly<Partial<Record<string,GuideConversation>>>={
 heat:{intro:['travel.fieldGuide.krHeat','travel.lesson.heatGauges','travel.lesson.heatHumid'],outro:['travel.lesson.heatRest']},
 cafe:{intro:['travel.lesson.cafe','travel.lesson.studentTea']},
 complete:{intro:['travel.lesson.complete','travel.lesson.seasonsLife']},
 sg_arrival:{intro:['travel.guide.sg_arrival','travel.guide.sg_gauges','travel.guide.sg_yearRound'],outro:['travel.guide.sg_findShade']},
 sg_merlion:{intro:['travel.guide.sg_merlion','travel.fieldGuide.sgLionCity']},
 sg_squall:{intro:['travel.guide.sg_squall','travel.guide.sg_squallName','travel.guide.sg_squallGauge']},
 sg_afterRain:{intro:['travel.guide.sg_afterRain','travel.guide.sg_afterRainGauge','travel.guide.sg_toForest']},
 sg_complete:{intro:['travel.guide.sg_complete','travel.guide.sg_summary']},
 eg_arrival:{intro:lesson('eg_arrival',[1,2,3])},
 eg_climate:{intro:['travel.guide.desertShadeBody']},
 eg_pyramids:{intro:['travel.lesson.eg_pyramids.1','travel.fieldGuide.egPyramids']},
 eg_layers:{intro:lesson('eg_layers',['craft',1,2]),outro:['travel.fieldGuide.egLayers']},
 eg_cairo:{intro:lesson('eg_cairo',[1,2,3])},
 eg_complete:{intro:['travel.lesson.eg_complete.1','travel.fieldGuide.egComplete']},
 rw_complete:{intro:['travel.fieldGuide.rwComplete']},
 ru_complete:{intro:['travel.fieldGuide.ruComplete']},
};

/** Pages that point at the temperature and humidity readout; the HUD shows it while they are open. */
export const gaugePages:ReadonlySet<MessageKey>=new Set<MessageKey>(['travel.lesson.heatGauges','travel.lesson.autumn','travel.lesson.winterGauge','travel.lesson.winterHumidity','travel.guide.sg_gauges','travel.guide.sg_squallGauge','travel.guide.sg_afterRainGauge','travel.lesson.eg_arrival.2','travel.lesson.eg_climate.2','travel.lesson.eg_cairo.2']);

export const guideQuestion=(id:string):GuideQuestion|undefined=>guideConversations[id]?.question;

/** The question stays while its quiz is open; an answered quiz keeps its explanation and closing lines. */
export function guideConversation(id:string, fallback:MessageKey, state:TravelState):GuideConversation {
 const base=guideConversations[id];
 if(!base)return {intro:[fallback]};
 const cleared=id==='eg_dust'&&(state.eg.egypt?.dust.seconds??0)>=DUST_TIMING.clear;
 const intro=id==='rw_rain'&&state.rw.rwanda?.rain.completed?['travel.rw.rain.passed' as MessageKey,...base.intro]:id==='ru_shelter'&&state.ru.russia?.drift.completed?['travel.ru.wind.passed' as MessageKey,...base.intro]:id==='summerRain'&&seoulRainSeconds(state.kr)>=240?['travel.lesson.rainPassed' as MessageKey,...base.intro.slice(1)]:cleared?['travel.lesson.eg_dust.cleared.1' as MessageKey,...base.intro.slice(1)]:base.intro;
 const outro=cleared&&base.outro?[...base.outro.slice(0,-1),'travel.lesson.eg_dust.cleared.4' as MessageKey]:base.outro;
 const progress=activeProgress(state);
 if(fieldJourney(progress)&&state.mode==='country'){
  if(id==='sg_clouds'&&progress.trial?.choice==='covered')return {intro:['travel.trial.alreadyCovered']};
  if(state.activeCountry==='ru'&&id==='ru_meal'&&progress.fieldRest==='water')return {intro:['travel.fieldGuide.ruWaterRest']};
  if(id==='summerRain'&&seoulRainSeconds(state.kr)>=240)return {intro:['travel.lesson.rainPassed'],outro:['travel.fieldJourney.afterRain']};
  return fieldJourneyConversations[id]??{intro,outro};
 }
 const linked=base.question?.activity,question=linked&&progress.activities[linked].status!=='pending'?undefined:base.question;
 return {intro,question,outro};
}

/** Guides that may open before their step's quiz or photo, because they ask or introduce it. */
export const guideMayPrecedeActivity=(id:string)=>!!guideQuestion(id)||id==='sg_merlion';

export function guideFinishLabel(id:string,objective:MessageKey,fieldRun:boolean):MessageKey {
 switch(id){
  case 'welcome':return 'travel.guide.lookAroundLibrary';
  case 'tutorialWelcome':return 'travel.guide.walk';
  case 'tutorialRun':return 'travel.guide.run';
  case 'tutorialLook':return 'travel.guide.look';
  case 'tutorialWeather':return 'travel.guide.weather';
  case 'tutorialRelation':return fieldRun?'travel.fieldJourney.shade':objective;
  case 'complete':case 'sg_complete':case 'eg_complete':case 'rw_complete':case 'ru_complete':return 'travel.continue';
  case 'eg_climate':return 'travel.guide.desertClothes';
  case 'eg_water':return 'travel.step.eg_crop_layers';
  case 'eg_meal':return 'travel.step.eg_return';
  case 'sg_afterRain':return 'travel.fieldJourney.wetStreet';
  default:return objective;
 }
}

const inPlace=['ru_meal','welcome','heat','autumn','winter','bungeoppangShape','sg_arrival','sg_kampong','sg_arcade','sg_meal','sg_clouds','sg_afterRain'];
/** Arrival, reflection and a just-finished action start in place; object lessons wait until the object is near. */
export function guideInReach(step:TravelStep, position:readonly number[], state?:TravelState):boolean {
 if(state&&isNewMapCountry(state.activeCountry)&&step.presentationPolicy==='actionThenGuide'&&!newMapPresentations(state)[step.id])return false;
 if(step.guide==='sg_squall'&&(state?.sg.rainSeconds??0)<SQUALL_TIMING.heavy)return false;
 if(inPlace.includes(step.guide??'')||state&&fieldJourney(activeProgress(state))&&['sg_forest','ru_summer'].includes(step.guide??''))return true;
 const distance=Math.hypot(position[0]-step.at[0],position[2]-step.at[1]),near=distance<=Math.max(2,stepInteractionRadius(step));
 // The warning comes on the ride back; the dust talk starts anywhere inside the shelter once off the camel.
 if(step.guide==='eg_dust_warn')return near||(state?.eg.egypt?.dust.seconds??0)>=20;
 if(step.guide==='eg_dust')return state?.eg.egypt?.mount.mode==='onFoot'&&egyptSheltered(position);
 // The Merlion introduction opens before its photo spot becomes active.
 return step.guide==='sg_merlion'?distance<=3:near;
}

export function hudHint(stepId:string):MessageKey|null {
 return stepId==='coffee_pick'?'travel.hud.pickup':stepId==='crossing_wait'||stepId==='crossing'?'travel.hud.crossing':stepId==='dusk'?'travel.hud.dusk':null;
}
