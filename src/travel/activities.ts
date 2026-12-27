import {newMapPresentations} from './newMaps/progress';
import {isNewMapCountry} from './countries';
import {rwandaActivityIds,russiaActivityIds,newMapActivityGates} from './newMaps/content';
import {quizDefinitions} from './quizDefinitions';
import type { MessageKey } from '../i18n/catalog';
import { activeProgress, currentPlace, currentStep, type TravelState, type CountryProgress } from './state';
import { countryDefinitions,type CountryId } from './countries';
import { SQUALL_TIMING } from './singapore/weather';

export const activityIds = ['humidity', 'rain_window', 'jangma', 'leaf_color', 'autumn_seoul', 'winter_wind', 'bungeoppang'] as const;
export const singaporeActivityIds=['sg_equator','sg_bay','sg_walkway','sg_food_cultures','sg_squall','sg_buttress','sg_forest'] as const;
export const egyptActivityIds=['eg_dry_shade','eg_pyramids','eg_dust_wind','eg_oasis_water','eg_palm_shade','eg_oasis_farm','eg_daily_food'] as const;
/** Retired quizzes stay in saved records as legacy so older journeys still load. */
export const retiredActivityIds=['sg_humidity','sg_weather_climate','eg_climate'] as const;
export type ActivityId = typeof rwandaActivityIds[number] | typeof russiaActivityIds[number] | typeof egyptActivityIds[number] | typeof activityIds[number] | typeof singaporeActivityIds[number] | typeof retiredActivityIds[number];
export const countryActivityIds=(country:string)=>countryDefinitions[(Object.hasOwn(countryDefinitions,country)?country:'kr') as CountryId].activityIds;
export type PhotoMissionId = 'rw_hills'|'rw_volcanoes'|'ru_winter_coast'|'ru_summer_tundra' | 'rain_window' | 'autumn_seoul' | 'sg_bay' | 'sg_forest'|'eg_pyramids'|'eg_oasis_farm';
export type QuizId = keyof typeof quizDefinitions;
export interface ActivityResult {
  status: 'pending' | 'complete' | 'observed' | 'legacy';
  answer?: string;
  outcome?: 'correct' | 'explained';
  photoId?: string;
}
export type ActivityRecords = Record<ActivityId, ActivityResult>;
export const freshActivities = (): ActivityRecords => Object.fromEntries([...[...activityIds,...singaporeActivityIds,...egyptActivityIds,...rwandaActivityIds,...russiaActivityIds].map(id=>[id,{status:'pending'}] as const),...retiredActivityIds.map(id=>[id,{status:'legacy'}] as const)]) as ActivityRecords;
/** Existing saves have no revision marker. Only a new run opts into field objectives. */
export const fieldJourney=(progress:Pick<CountryProgress,'questRevision'>)=>progress.questRevision===2;
export const fieldRecords:Record<CountryId,PhotoMissionId>={
 kr:'autumn_seoul',sg:'sg_forest',eg:'eg_oasis_farm',rw:'rw_volcanoes',ru:'ru_summer_tundra',
};

/** The step that waits for each quiz or photo. */
export const activityGates: Record<string, ActivityId> = {
 ...newMapActivityGates,
 street:'humidity',coffee_stand:'rain_window',umbrella_open:'jangma',autumn_stand:'leaf_color',winter_depart:'autumn_seoul',coat:'winter_wind',snack_clean:'bungeoppang',
 sg_shade:'sg_equator',sg_bay_photo:'sg_bay',sg_stall:'sg_walkway',sg_clouds:'sg_food_cultures',sg_squall:'sg_squall',sg_roots:'sg_buttress',sg_forest_photo:'sg_forest',
 eg_climate_lesson:'eg_dry_shade',eg_ride_view_b:'eg_pyramids',eg_dust_clear:'eg_dust_wind',eg_oasis_lesson:'eg_oasis_water',eg_crop_layers:'eg_palm_shade',eg_oasis_photo:'eg_oasis_farm',eg_daily_lesson:'eg_daily_food',
};
/** The conversation that asks each quiz. */
export const quizLessons:Record<QuizId,string>={
 rw_altitude:"rw_highland",rw_farm_conditions:"rw_farming",rw_local_meal:"rw_meal",rw_dry_season_rain:"rw_rain",rw_rainfall_seasons:"rw_landscape",ru_polar_night:"ru_winter",ru_wind_shelter:"ru_shelter",ru_meal_layers:"ru_meal",ru_climate_records:"ru_weather",ru_tundra_summer:"ru_tundra",
 humidity:'heat',jangma:'summerRain',leaf_color:'autumnLeaves',winter_wind:'winter',bungeoppang:'bungeoppangShape',
 sg_equator:'sg_arrival',sg_walkway:'sg_arcade',sg_food_cultures:'sg_meal',sg_squall:'sg_squall',sg_buttress:'sg_roots',
 eg_dry_shade:'eg_climate',eg_dust_wind:'eg_dust',eg_oasis_water:'eg_water',eg_palm_shade:'eg_layers',eg_daily_food:'eg_meal',
};
export {quizDefinitions} from './quizDefinitions';

export function pendingActivity(s:TravelState):ActivityId|null {
  if(s.mode!=='country')return null;
  if(isNewMapCountry(s.activeCountry)&&currentStep(s).presentationPolicy==='actionThenGuide'&&!newMapPresentations(s)[currentStep(s).id])return null;
  const p=activeProgress(s),id=activityGates[countryDefinitions[s.activeCountry].steps[p.index]?.id];
  if(!id)return null;
  if(fieldJourney(p))return id===fieldRecords[s.activeCountry]&&!p.fieldObservations?.includes(id)?id:null;
  if(p.activities[id].status!=='pending')return null;
  if(isPhotoMission(id))return id;
  // A quiz waits for the step whose conversation asks it, and for the squall to reach the downpour.
  return currentStep(s).guide===quizLessons[id as QuizId]&&(id!=='sg_squall'||s.sg.rainSeconds>=SQUALL_TIMING.heavy)?id:null;
}
export const isPhotoMission=(id:ActivityId):id is PhotoMissionId=>Object.values(countryDefinitions).some(country=>country.photoMissions.includes(id as PhotoMissionId));
export const isQuiz=(id:ActivityId):id is QuizId=>Object.hasOwn(quizDefinitions,id);
export const activityKey=(id:ActivityId,part='objective')=>`travel.${isPhotoMission(id)?'photo':'quiz'}.${id}.${part}` as MessageKey;
export function activitiesDone(records:ActivityRecords,country:CountryId='kr',revision?:number,fieldObservations?:readonly PhotoMissionId[]):boolean {
 if(revision===2)return !!fieldObservations?.includes(fieldRecords[country]);
 return countryActivityIds(country).every(id=>records[id].status!=='pending');
}

export function fieldQuizAvailable(country:CountryId,progress:CountryProgress,id:QuizId):boolean {
 if(!fieldJourney(progress)||!countryActivityIds(country).includes(id))return false;
 const step=countryDefinitions[country].steps.find(candidate=>activityGates[candidate.id]===id);
 return !!step&&progress.completed.includes(step.id);
}

/** Keep a nearby question available through short follow-up actions and arrival. */
export function offeredFieldQuiz(state:TravelState):QuizId|undefined {
 const progress=activeProgress(state);
 if(state.mode!=='country'||!fieldJourney(progress))return undefined;
 const place=currentPlace(state),steps=countryDefinitions[state.activeCountry].steps;
 for(const stepId of progress.completed.slice(-5).reverse()){
  const index=steps.findIndex(step=>step.id===stepId),step=steps[index];
  if(!step)return undefined;
  const entering=step.place!==place&&step.kind==='travel'&&steps[index+1]?.place===place;
  if(step.place!==place&&!entering)break;
  const id=activityGates[stepId];
  if(id&&isQuiz(id)&&fieldQuizAvailable(state.activeCountry,progress,id)&&progress.activities[id].status==='pending')return id;
  if(entering)break;
 }
 return undefined;
}

export function fieldPhotoAvailable(s:TravelState,id:PhotoMissionId):boolean {
 return fieldJourney(activeProgress(s))&&s.mode!=='hub'&&countryDefinitions[s.activeCountry].photoMissions.includes(id);
}

/** A goal describes an experience; the action button describes the next physical act. */
export function experienceKey(step:string):MessageKey {
 if(step.startsWith('rw_'))return step.startsWith('rw_meal')||['rw_musanze_arrive','rw_market_walk','rw_farm_view','rw_to_kinigi'].includes(step)?'travel.rw.experience.musanze':['rw_kigali_arrive','rw_city_walk','rw_city_view','rw_city_photo','rw_to_musanze'].includes(step)?'travel.rw.experience.kigali':'travel.rw.experience.kinigi';
 if(step.startsWith('ru_'))return ['ru_station_arrive','ru_station_walk','ru_station_view','ru_winter_photo','ru_to_summer'].includes(step)?'travel.ru.experience.station':['ru_summer_arrive','ru_tundra_walk','ru_tundra_view','ru_summer_photo','ru_return_path','ru_summary','ru_return'].includes(step)?'travel.ru.experience.summer':'travel.ru.experience.winter';
 if(step.startsWith('eg_'))return `travel.eg.experience.${['eg_siwa_arrive','eg_water_source','eg_irrigate','eg_follow_water','eg_oasis_lesson','eg_crop_layers','eg_oasis_photo','eg_dates'].includes(step)?'siwa':['eg_cairo_arrive','eg_cairo_street','eg_meal_order','eg_meal','eg_daily_lesson','eg_return'].includes(step)?'cairo':'giza'}`;
 if(step.startsWith('sg_')){
  const group=['sg_sun_walk','sg_shade','sg_shade_stand','sg_bay_photo','sg_to_kampong'].includes(step)?'sun':['sg_clouds','sg_shelter','sg_squall'].includes(step)?'storm':['sg_wet_walk','sg_to_forest'].includes(step)?'after':['sg_canopy','sg_roots','sg_forest_photo','sg_return'].includes(step)?'forest':'street';
  return `travel.sg.experience.${group}`;
 }
  const groups:Record<string,string[]>={
    book:['book','book_table','cinematic','depart'],
    plaza:['heat_walk','street','cafe_door'],
    order:['order','coffee_pay','coffee_pick'],
    cafe:['coffee_table','coffee_sit','coffee_drink','coffee_down','coffee_stand','coffee_collect'],
    returnCup:['coffee_return','cafe_exit'],
    rain:['first_rain','shop_door'],
    umbrella:['umbrella_pick','umbrella_counter','umbrella_pay','umbrella_collect','shop_exit','umbrella_open'],
    rainWalk:['rain_lane','rain_rest','autumn_depart'],
    autumn:['autumn_walk','autumn_sit','autumn_stand','tower_door'],
    view:['view','dusk','winter_depart'],
    winter:['coat','gloves','crossing_wait','crossing','gangnam_view'],
    snack:['snack_order','snack_pay','snack_pick','snack_eat','snack_clean','return_library'],
  };
  return `travel.experience.${Object.keys(groups).find(key=>groups[key].includes(step))??'book'}` as MessageKey;
}
