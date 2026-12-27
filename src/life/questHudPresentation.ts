import type { MessageKey } from '../i18n';
import { thirdPersonObjective } from './thirdPersonProgress';
import type { LifeState, Stage } from './state';

export type QuestSymbol = 'weather' | 'bag' | 'book' | 'walk' | 'photo' | 'drink' | 'home';
export type QuestCommand = 'next' | 'enter' | 'books' | 'photo' | 'gallery';
export interface HudQuest {
  id: string;
  title: MessageKey;
  dialogue: MessageKey;
  symbol: QuestSymbol;
  command: QuestCommand;
  action: MessageKey;
  waiting: boolean;
}

const steps: Record<Stage, [QuestSymbol, QuestCommand, MessageKey]> = {
  summer_walk:['walk','next','journey.kr.summerLook'],
  winter_walk:['weather','next','journey.kr.look'],
  home_forecast: ['weather', 'next', 'life.hud.action.weatherDone'],
  home_pack: ['bag', 'next', 'life.action.depart'],
  plaza_outbound: ['book', 'enter', 'life.action.enterLibrary'],
  library_lobby: ['book', 'next', 'life.action.shelf'],
  library_select: ['book', 'books', 'life.hud.action.chooseBook'],
  library_checkout: ['book', 'next', 'life.action.borrow'],
  library_exit_rain: ['weather', 'next', 'life.action.stepOutside'],
  shop_approach: ['walk', 'enter', 'life.action.enterShop'],
  shop_purchase: ['walk', 'next', 'third.action.continue'],
  shop_exit: ['walk', 'next', 'life.action.stepOutside'],
  return_point: ['home', 'enter', 'life.action.home'],
  namsan_walk: ['walk', 'enter', 'life.action.enterTower'],
  observatory: ['photo', 'photo', 'life.action.photo'],
  myeongdong_walk: ['walk', 'enter', 'life.action.enterCafe'],
  cafe_entry: ['drink', 'next', 'life.action.counter'],
  cafe_order: ['drink', 'next', 'life.action.order'],
  cafe_pickup: ['drink', 'next', 'life.action.pickup'],
  cafe_window: ['drink', 'next', 'life.action.rest'],
  cafe_return: ['drink', 'next', 'life.action.returnGlass'],
  city_return: ['home', 'enter', 'life.action.home'],
  home_end: ['home', 'gallery', 'life.action.gallery'],
};

/** Presentation only: never advance a stage or derive progress from a translation. */
export function currentHudQuest(state: LifeState): HudQuest {
  let [symbol, command, action] = steps[state.stage];
  if(state.scenario==='korea_journey') {
    if(state.stage==='return_point'){symbol='walk';action='journey.kr.toStreet';}
    if(state.stage==='cafe_entry')action='journey.kr.toWindow';
    if(state.stage==='cafe_window')action='journey.kr.look';
    if(state.stage==='cafe_return')action='journey.kr.travel';
    if(state.stage==='observatory'){command='next';action=state.journey?.nightReady?'journey.kr.toWinter':'journey.kr.look';}
    if(state.stage==='winter_walk'&&state.journey?.complete){command='gallery';action='life.action.gallery';}
  }
  const objective = thirdPersonObjective(state);
  const waiting = state.scenario==='korea_journey'&&state.stage==='return_point'&&state.weather.phase!=='monsoon'||state.stage === 'library_exit_rain' && state.scenario === 'summer_shower'
    && (!state.weather.started || state.weather.phase === 'clouding');
  return {
    id: `${state.scenario}:${state.stage}:${objective}`,
    title: state.scenario==='korea_journey'?(state.journey?.complete?'journey.kr.title.complete':state.stage==='winter_walk'?'journey.kr.title.winter':state.stage==='summer_walk'?'journey.kr.title.summer':state.stage.startsWith('library')?'journey.kr.title.library':state.stage==='cafe_return'?'journey.kr.title.travel':['namsan_walk','observatory'].includes(state.stage)?'journey.kr.title.autumn':'journey.kr.title.rain'):waiting ? 'life.hud.title.clouds' : `life.hud.title.${state.stage}` as MessageKey,
    dialogue: state.stage === 'home_forecast' ? 'life.hud.dialogue.weather'
      : state.stage === 'home_pack' ? 'life.hud.dialogue.depart'
      : state.stage === 'library_checkout' ? 'life.hud.dialogue.borrow'
      : state.stage === 'home_end' ? 'life.hud.dialogue.home' : objective,
    symbol, command, action: waiting ? 'life.action.watchWeather' : action, waiting,
  };
}

/** Ignore loading samples, floating-point noise and teleports between scenes. */
export function isQuestMovement(previous: readonly number[], current: readonly number[]): boolean {
  if (previous.length !== 3 || current.length !== 3 || ![...previous, ...current].every(Number.isFinite)) return false;
  const distance = Math.hypot(current[0] - previous[0], current[2] - previous[2]);
  return distance > .025 && distance < 4;
}
