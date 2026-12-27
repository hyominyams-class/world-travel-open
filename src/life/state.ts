import { journeyStages, journeyTransition, cinematicIds, type CinematicId, type JourneyProgress } from './journeyScenario';
import { bareClothing, changeClothing, validClothing, type ClothingItem, type ClothingState } from './clothing';
import type { MessageKey } from '../i18n/catalog';
import { advanceWeather, explanationIds, initialWeather, lifeWeather, recordExplanation, showerPhase, weatherPhases, type WeatherExplanation, type WeatherProgress } from './weather';

export const scenarios = ['korea_journey', 'summer', 'autumn', 'city', 'summer_shower', 'autumn_cool', 'winter_cold', 'monsoon_day'] as const;
export type Scenario = typeof scenarios[number];
export const places = ['apartment', 'cityhall', 'library', 'convenience', 'myeongdong', 'cafe', 'namsan', 'observatory', 'gangnam', 'sg_marina', 'sg_kampong', 'sg_rainforest', 'eg_giza', 'eg_siwa', 'eg_cairo', 'rw_kigali', 'rw_musanze', 'rw_kinigi', 'ru_tiksi_town', 'ru_tiksi_station', 'ru_tiksi_tundra'] as const;
export type Place = typeof places[number];
export const stages = ['home_forecast', 'home_pack', 'plaza_outbound', 'library_lobby', 'library_select', 'library_checkout', 'library_exit_rain', 'shop_approach', 'shop_purchase', 'shop_exit', 'return_point', 'namsan_walk', 'observatory', 'myeongdong_walk', 'cafe_entry', 'cafe_order', 'cafe_pickup', 'cafe_window', 'cafe_return', 'city_return', 'home_end', 'summer_walk', 'winter_walk'] as const;
export type Stage = typeof stages[number];
export type PackItem = 'water' | 'cap' | 'umbrella';
export const bookColors = ['#315b62', '#c19559', '#8d6557', '#70775c', '#52647b', '#ae817f', '#88816d', '#604e67'] as const;
export type UmbrellaColor = 'sage' | 'navy' | 'sand';
export const heldItems = ['none', 'water', 'umbrella', 'book', 'camera'] as const;
export type HeldItem = typeof heldItems[number];
export const umbrellaColors: Record<UmbrellaColor, string> = { sage: '#70836a', navy: '#34485a', sand: '#b8a078' };
export interface Pose { position: number[]; target: number[] }
export interface LifeState {
  journey?:JourneyProgress; cinematic?:CinematicId; cinematicTime?:number; watchedCinematics?:CinematicId[];
  version: 2; scenario: Scenario; stage: Stage; pack: Record<PackItem, boolean>;
  umbrellaColor: UmbrellaColor; umbrellaOpen: boolean; selectedBook: number; borrowedBook: number | null;
  photos: { id: string; place: Place; minute: number }[]; minute: number; heldItem: HeldItem;
  poses: Partial<Record<Place, Pose>>; waterUsed: boolean;
  weather: WeatherProgress; guideSeen: boolean; explanations: WeatherExplanation[];
  clothing: ClothingState; umbrellaPracticed: boolean;
}
export const stagePlace: Record<Stage, Place> = {
  summer_walk:'cityhall', winter_walk:'gangnam',
  home_forecast: 'apartment', home_pack: 'apartment', home_end: 'apartment',
  plaza_outbound: 'cityhall', library_lobby: 'library', library_select: 'library', library_checkout: 'library', library_exit_rain: 'library',
  shop_approach: 'cityhall', shop_purchase: 'convenience', shop_exit: 'convenience', return_point: 'cityhall',
  namsan_walk: 'namsan', observatory: 'observatory', myeongdong_walk: 'myeongdong', cafe_entry: 'cafe', cafe_order: 'cafe', cafe_pickup: 'cafe', cafe_window: 'cafe', cafe_return: 'cafe', city_return: 'myeongdong',
};
export const stageView: Partial<Record<Stage, string>> = {
  home_forecast:'forecast', home_pack:'pack', home_end:'home', library_lobby:'entrance', library_select:'shelf', library_checkout:'checkout', library_exit_rain:'exit', shop_purchase:'display', shop_exit:'exit',
  cafe_entry:'interior', cafe_order:'counter', cafe_pickup:'counter', cafe_window:'window', cafe_return:'interior', observatory:'room',
};
export const objectiveKey = (stage: Stage): MessageKey => stage==='summer_walk'?'journey.kr.summerWalk':stage==='winter_walk'?'journey.kr.winterWalk':`life.goal.${stage}`;
export const isParkTrip = (scenario: Scenario) => ['autumn', 'autumn_cool', 'winter_cold'].includes(scenario);
export const isLibraryTrip = (scenario: Scenario) => scenario === 'summer' || scenario === 'summer_shower';
export const isNewWeatherTrip = (scenario: Scenario) => !['summer', 'autumn', 'city'].includes(scenario);
export function newTrip(scenario: Scenario): LifeState {
  const state: LifeState = { version: 2, scenario, stage: 'home_forecast', pack: { water: false, cap: false, umbrella: false }, umbrellaColor: 'sage', umbrellaOpen: false, selectedBook: 0, borrowedBook: null, photos: [], minute: isLibraryTrip(scenario) ? 13 * 60 : scenario === 'winter_cold' ? 17 * 60 + 15 : scenario === 'monsoon_day' ? 11 * 60 : 16 * 60, poses: {}, waterUsed: false, heldItem: 'none', weather: initialWeather(scenario), guideSeen: false, explanations: [], clothing: bareClothing(), umbrellaPracticed: false };
  if(scenario==='korea_journey'){state.stage='library_lobby';state.minute=780;state.journey={chapter:'summer',complete:false};state.watchedCinematics=[];}
  return recordExplanation(state, 'departure');
}
export function needsUmbrellaAction(state: LifeState): boolean {
  return state.scenario === 'summer_shower' && ['library_exit_rain', 'shop_exit'].includes(state.stage) && state.pack.umbrella && (!state.umbrellaPracticed || lifeWeather(state).rainIntensity > 0 && !state.umbrellaOpen);
}
export function tripObjective(state: LifeState): MessageKey {
  if (state.scenario === 'summer_shower') {
    if (state.stage === 'library_exit_rain') {
      if (!state.weather.started || state.weather.phase === 'clouding') return 'life.goal.watchClouds';
      if (!state.pack.umbrella) return 'life.goal.shop_approach';
      if (!needsUmbrellaAction(state)) return 'life.goal.readyHome';
      return state.weather.phase === 'after_shower' ? 'life.goal.showerEnded' : 'life.goal.showerUmbrella';
    }
    if (state.stage === 'shop_exit' && !needsUmbrellaAction(state)) return 'life.goal.readyHome';
    if (state.stage === 'return_point' && !state.umbrellaOpen) return 'life.goal.walkHome';
  }
  if (state.scenario === 'winter_cold' && state.stage === 'observatory') return 'life.goal.winterView';
  return objectiveKey(state.stage);
}
export type LifeAction =
  | {type:'cinematicProgress';id:CinematicId;seconds:number} | {type:'cinematicDone';id:CinematicId} | {type:'replayScenic';id:CinematicId}
  | {type:'guideSeen'} | {type:'readExplanations'} | {type:'clothing';item:ClothingItem}
  | {type:'next'} | {type:'pack';item:PackItem} | {type:'book';book:number}
  | {type:'buy';color:UmbrellaColor} | {type:'umbrella'} | {type:'water'}
  | {type:'hold';item:HeldItem} | {type:'enter'} | {type:'leave'} | {type:'photo';id:string;place:Place}
  | {type:'clock';seconds:number} | {type:'pose';place:Place;pose:Pose};
export function ownsHeldItem(state: Pick<LifeState, 'scenario' | 'pack' | 'borrowedBook'>, item: HeldItem): boolean {
  return item === 'none'
    || item === 'water' && state.pack.water
    || item === 'umbrella' && state.pack.umbrella
    || item === 'book' && state.borrowedBook !== null
    || item === 'camera' && isParkTrip(state.scenario);
}
export function reduceTrip(state: LifeState, action: LifeAction): LifeState {
  if(action.type==='cinematicProgress')return state.cinematic===action.id&&Number.isFinite(action.seconds)&&action.seconds>=0&&action.seconds<=40&&action.seconds>(state.cinematicTime??0)?{...state,cinematicTime:action.seconds}:state;
  if(action.type==='cinematicDone')return state.cinematic===action.id?{...state,...(action.id==='autumn_dusk'?{minute:1140,journey:{...state.journey!,nightReady:true}}:{}),cinematic:undefined,cinematicTime:undefined,watchedCinematics:[...new Set([...(state.watchedCinematics??[]),action.id])]}:state;
  if(action.type==='replayScenic')return !state.cinematic&&state.watchedCinematics?.includes(action.id)?{...state,cinematic:action.id,cinematicTime:0}:state;
  if(state.cinematic&&!['pose','guideSeen','readExplanations'].includes(action.type))return state;
  const journeyResult=journeyTransition(state,action);if(journeyResult)return journeyResult;
  const s = state.stage;
  const move = (stage:Stage, extra:Partial<LifeState> = {}):LifeState => {
    const moved = {...state,stage,...extra};
    if (moved.heldItem !== 'umbrella') moved.umbrellaOpen = false;
    if (stage === 'home_end') return recordExplanation({ ...moved, heldItem: 'none', umbrellaOpen: false }, 'arrival');
    if (['namsan_walk', 'myeongdong_walk'].includes(stage)) return recordExplanation(moved, 'weather_change');
    return moved;
  };
  if(action.type==='pose') return validPose(action.pose)?{...state,poses:{...state.poses,[action.place]:action.pose}}:state;
  if (action.type === 'guideSeen') return state.guideSeen ? state : { ...state, guideSeen: true };
  if (action.type === 'readExplanations') return state.explanations.every(e => e.seen) ? state : { ...state, explanations: state.explanations.map(e => ({ ...e, seen: true })) };
  if (action.type === 'clothing' && s !== 'home_forecast' && s !== 'home_end' && state.heldItem === 'none') return { ...state, clothing: changeClothing(state.clothing, action.item) };
  if(action.type==='clock') {
    if (!Number.isFinite(action.seconds) || action.seconds <= 0) return state;
    const seconds = Math.min(action.seconds, 2);
    const weather = advanceWeather(state, seconds);
    const minute = state.scenario==='korea_journey'&&(state.journey?.chapter==='autumn'||state.journey?.chapter==='winter')?state.minute:stagePlace[s] === 'apartment' ? state.minute : Math.min(isParkTrip(state.scenario) ? 19.25 * 60 : 19 * 60, state.minute + seconds * (isParkTrip(state.scenario) ? .4 : .10));
    if (weather === state.weather && minute === state.minute) return state;
    let updated = { ...state, minute, weather };
    if(state.scenario==='korea_journey'&&weather.phase==='monsoon'&&state.weather.phase!=='monsoon')updated={...updated,journey:{chapter:'rain',complete:false}};
    if (weather.phase === 'shower'||state.scenario==='korea_journey'&&weather.phase==='monsoon') updated = recordExplanation(updated, 'weather_change');
    if (weather.phase === 'after_shower') updated = recordExplanation(updated, 'after_shower');
    return updated;
  }
  if(action.type==='pack' && s==='home_pack') {
    const removingHeld = state.pack[action.item] && state.heldItem === action.item;
    return {...state,pack:{...state.pack,[action.item]:!state.pack[action.item]}, ...(removingHeld ? { heldItem: 'none' as const, umbrellaOpen: false } : {})};
  }
  if(action.type==='book' && s==='library_select' && Number.isInteger(action.book) && action.book>=0 && action.book<8) return {...state,selectedBook:action.book};
  if(action.type==='buy' && s==='shop_purchase' && Object.hasOwn(umbrellaColors,action.color)) return move('shop_exit',{pack:{...state.pack,umbrella:true},umbrellaColor:action.color});
  if(action.type==='hold' && (s !== 'home_end' || action.item === 'none') && heldItems.includes(action.item) && ownsHeldItem(state, action.item)) return {...state,heldItem:action.item,umbrellaOpen:action.item==='umbrella'?state.umbrellaOpen:false};
  if(action.type==='umbrella' && s !== 'home_end' && state.pack.umbrella) return {...state,umbrellaOpen:!state.umbrellaOpen,heldItem:'umbrella',umbrellaPracticed:state.umbrellaPracticed || !state.umbrellaOpen};
  if(action.type==='water' && s !== 'home_end' && state.pack.water && !state.waterUsed) return {...state,waterUsed:true,heldItem:'water',umbrellaOpen:false};
  if(action.type==='photo' && action.id.trim().length>0 && (isParkTrip(state.scenario)||state.scenario==='korea_journey') && ['namsan_walk','observatory','winter_walk'].includes(s) && action.place===stagePlace[s] && state.photos.length<12 && !state.photos.some(p=>p.id===action.id)) return {...state,photos:[...state.photos,{id:action.id,place:action.place,minute:state.minute}]};
  if(action.type==='enter') {
    if(s==='plaza_outbound') return move('library_lobby');
    if(s==='shop_approach') return move('shop_purchase');
    if(s==='return_point' || s==='city_return') return move('home_end',{umbrellaOpen:false});
    if(s==='namsan_walk') return move('observatory', state.scenario === 'winter_cold' ? { minute: Math.max(state.minute, 18 * 60 + 30) } : {});
    if(s==='myeongdong_walk') return move('cafe_entry');
  }
  if(action.type==='leave') {
    if(s==='observatory') return move('namsan_walk');
    if(s==='namsan_walk') return move('home_end');
    if(['cafe_entry','cafe_order','cafe_pickup','cafe_window','cafe_return'].includes(s)) return move('city_return');
  }
  if(action.type==='next') {
    switch(s) {
      case 'home_forecast': return move('home_pack');
      case 'home_pack': return move(isLibraryTrip(state.scenario)?'plaza_outbound':isParkTrip(state.scenario)?'namsan_walk':'myeongdong_walk');
      case 'library_lobby': return move('library_select');
      case 'library_select': return move('library_checkout');
      case 'library_checkout': return move('library_exit_rain',{borrowedBook:state.selectedBook,minute:state.scenario === 'summer' ? 17*60+20 : state.minute,heldItem:'book'});
      case 'library_exit_rain':
        if (state.scenario === 'summer_shower') {
          if (!state.weather.started || state.weather.phase === 'clouding') return state;
          if (needsUmbrellaAction(state)) return state;
          return move(state.pack.umbrella ? 'return_point' : 'shop_approach');
        }
        return move(state.pack.umbrella?'return_point':'shop_approach',{umbrellaOpen:state.pack.umbrella,heldItem:state.pack.umbrella?'umbrella':state.heldItem});
      case 'shop_exit':
        if (state.scenario === 'summer_shower') return needsUmbrellaAction(state) ? state : move('return_point');
        return move('return_point',{umbrellaOpen:true,heldItem:'umbrella'});
      case 'cafe_entry': return move('cafe_order');
      case 'cafe_order': return move('cafe_pickup');
      case 'cafe_pickup': return move('cafe_window');
      case 'cafe_window': return move('cafe_return',{pack:{...state.pack,water:true},waterUsed:false});
      case 'cafe_return': return move('city_return');
    }
  }
  return state;
}
export function isRaining(state:LifeState):boolean { return lifeWeather(state).rainIntensity > 0; }
export function validPose(p:unknown):p is Pose {
  const q=p as Pose;return !!q && [q.position,q.target].every(a=>Array.isArray(a)&&a.length===3&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<30000));
}
const legacyStages:Record<'summer'|'autumn'|'city',readonly Stage[]> = {
  summer:['home_forecast','home_pack','plaza_outbound','library_lobby','library_select','library_checkout','library_exit_rain','shop_approach','shop_purchase','shop_exit','return_point','home_end'],
  autumn:['home_forecast','home_pack','namsan_walk','observatory','home_end'],
  city:['home_forecast','home_pack','myeongdong_walk','cafe_entry','cafe_order','cafe_pickup','cafe_window','cafe_return','city_return','home_end'],
};
const allowedStages: Record<Scenario, readonly Stage[]> = { korea_journey:journeyStages, ...legacyStages, summer_shower: legacyStages.summer, autumn_cool: legacyStages.autumn, winter_cold: legacyStages.autumn, monsoon_day: legacyStages.city };
export function validTrip(value:unknown, scenario:Scenario):value is LifeState {
  const v=value as LifeState;
  return !!v && v.version===2 && v.scenario===scenario && allowedStages[scenario].includes(v.stage)
    && (v.scenario!=='korea_journey'||!!v.journey&&['summer','rain','autumn','winter'].includes(v.journey.chapter)&&typeof v.journey.complete==='boolean'&&(v.journey.nightReady===undefined||typeof v.journey.nightReady==='boolean'))
    && (v.cinematic===undefined||cinematicIds.includes(v.cinematic))
    && (v.cinematicTime===undefined||Number.isFinite(v.cinematicTime)&&v.cinematicTime>=0&&v.cinematicTime<=40)
    && (v.watchedCinematics===undefined||Array.isArray(v.watchedCinematics)&&v.watchedCinematics.length<=cinematicIds.length&&v.watchedCinematics.every(id=>cinematicIds.includes(id)))
    && validWeather(v) && typeof v.guideSeen === 'boolean' && typeof v.umbrellaPracticed === 'boolean'
    && validClothing(v.clothing)
    && Array.isArray(v.explanations) && v.explanations.length <= explanationIds.length && new Set(v.explanations.map(e => e?.id)).size === v.explanations.length
    && v.explanations.every(e => !!e && explanationIds.includes(e.id) && Number.isFinite(e.minute) && e.minute >= 0 && e.minute <= 1440 && Number.isFinite(e.temperatureC) && Math.abs(e.temperatureC) <= 80 && Number.isFinite(e.humidityPct) && e.humidityPct >= 0 && e.humidityPct <= 100 && weatherPhases.includes(e.phase) && typeof e.seen === 'boolean')
    && !!v.pack && ['water','cap','umbrella'].every(k=>typeof v.pack[k as PackItem]==='boolean')
    && Object.hasOwn(umbrellaColors,v.umbrellaColor) && typeof v.umbrellaOpen==='boolean' && typeof v.waterUsed==='boolean'
    && heldItems.includes(v.heldItem)
    && (!v.umbrellaOpen || v.pack.umbrella && v.heldItem==='umbrella')
    && (v.stage!=='home_end' || v.heldItem==='none' && !v.umbrellaOpen)
    && Number.isInteger(v.selectedBook) && v.selectedBook>=0 && v.selectedBook<8
    && (v.borrowedBook===null||(Number.isInteger(v.borrowedBook)&&v.borrowedBook>=0&&v.borrowedBook<8))
    && Number.isFinite(v.minute) && v.minute>=0 && v.minute<=1440
    && !!v.poses && typeof v.poses==='object' && !Array.isArray(v.poses) && Object.entries(v.poses).every(([k,p])=>places.includes(k as Place)&&validPose(p))
    && Array.isArray(v.photos) && v.photos.length<=12 && v.photos.every(p=>!!p&&typeof p.id==='string'&&p.id.trim().length>0&&places.includes(p.place)&&Number.isFinite(p.minute)&&p.minute>=0&&p.minute<=1440)
    && new Set(v.photos.map(p=>p.id)).size===v.photos.length;
}
function validWeather(state: LifeState): boolean {
  const w = state.weather;
  if (!w || w.contentVersion !== 1 || w.profileId !== state.scenario || !weatherPhases.includes(w.phase) || !Number.isFinite(w.elapsedSeconds) || w.elapsedSeconds < 0 || w.elapsedSeconds > 138 || typeof w.started !== 'boolean') return false;
  if(state.scenario==='korea_journey')return state.journey?.chapter==='winter'?w.phase==='cold'&&!w.started&&w.elapsedSeconds===0:state.journey?.chapter==='autumn'?w.phase==='cool'&&!w.started:w.started?w.phase===(w.elapsedSeconds<14?'clouding':'monsoon'):w.phase==='heat'&&w.elapsedSeconds===0;
  if (state.scenario === 'summer_shower') return w.started ? w.phase === showerPhase(w.elapsedSeconds) : w.phase === 'heat' && w.elapsedSeconds === 0;
  return w.phase === initialWeather(state.scenario).phase && !w.started && w.elapsedSeconds === 0;
}
export const storageKey = (scenario:Scenario) => `seoul.life.v2.${scenario}`;
export const legacyStorageKey = (scenario:Scenario) => `seoul.life.v1.${scenario}`;
function migrateTrip(value: unknown, scenario: Scenario): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const legacy = value as Record<string, unknown>;
  // Upgrade pre-raincoat v2 saves without resetting progress or winter equipment.
  if (legacy.version === 2 && legacy.clothing && typeof legacy.clothing === 'object') {
    const clothing = legacy.clothing as Record<string, unknown>;
    const journey=legacy.journey as JourneyProgress|undefined;
    const upgrade=scenario==='korea_journey'&&journey?.chapter==='autumn'&&journey.complete?{journey:{...journey,complete:false,nightReady:true},minute:1140}:{};
    return { ...legacy, ...upgrade, clothing: { raincoat: false, hood: false, ...clothing } };
  }
  if (legacy.version !== 1 || !['summer', 'autumn', 'city'].includes(scenario)) return value;
  const pack = legacy.pack as Record<string, unknown> | undefined;
  const heldItem = Object.hasOwn(legacy, 'heldItem') ? legacy.heldItem : legacy.umbrellaOpen === true && pack?.umbrella === true ? 'umbrella' : 'none';
  return { ...legacy, version: 2, heldItem: legacy.stage === 'home_end' ? 'none' : heldItem, umbrellaOpen: legacy.stage === 'home_end' ? false : legacy.umbrellaOpen, weather: initialWeather(scenario), guideSeen: legacy.stage !== 'home_forecast', explanations: [], clothing: bareClothing(), umbrellaPracticed: legacy.umbrellaOpen === true };
}
export function loadTrip(scenario:Scenario,storage:Pick<Storage,'getItem'>|null):LifeState {
  // Never write into the v1 key: the original remains available even if a v2 save fails.
  for (const key of [storageKey(scenario), legacyStorageKey(scenario)]) {
    try {
      const value = migrateTrip(JSON.parse(storage?.getItem(key) ?? 'null'), scenario);
      if (validTrip(value, scenario)) return value;
    } catch { /* Corrupt or blocked storage starts a playable trip. */ }
  }
  return newTrip(scenario);
}
export function saveTrip(state:LifeState,storage:Pick<Storage,'setItem'>|null):boolean {
  try {if(!storage || !validTrip(state, state.scenario))return false;storage.setItem(storageKey(state.scenario),JSON.stringify(state));return true;}catch{return false;}
}
