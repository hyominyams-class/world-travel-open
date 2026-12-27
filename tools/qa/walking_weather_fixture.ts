import {countryDefinitions, type CountryId} from '../../src/travel/countries';
import {newTravel, reduceTravel, validTravel, type TravelState} from '../../src/travel/state';
import {driftTiming, rainTiming, skipEvent, startEvent} from '../../src/travel/newMaps/authoredEvent';
import {travelWeather} from '../../src/travel/weather';

export const weatherWalkingCases = {
  'gangnam-snow': {country:'kr', place:'gangnam', effect:'Winter snow'},
  'kinigi-rain': {country:'rw', place:'rw_kinigi', effect:'Travel weather rain'},
  'tiksi-drift': {country:'ru', place:'ru_tiksi_town', effect:'RU wind lifted surface snow'},
  'tundra-summer': {country:'ru', place:'ru_tiksi_tundra', effect:null},
} as const;

export type WeatherWalkingCase = keyof typeof weatherWalkingCases;

function completePrefix(state:TravelState, country:CountryId, through:string) {
  const {steps} = countryDefinitions[country];
  const event = steps.findIndex(step => step.id === through);
  if (event < 0 || event === steps.length-1) throw Error(`Unknown weather milestone: ${through}`);
  const progress = state[country];
  progress.index = event+1;
  progress.completed = steps.slice(0, progress.index).map(step => step.id);
  return progress;
}

/** Free visit fixtures exercise the authored weather while keeping peak intensity constant. */
export function seedWeatherWalking(workload:WeatherWalkingCase) {
  const profile = weatherWalkingCases[workload];
  const state = newTravel();
  state.mode = 'free';
  state.activeCountry = profile.country;
  state.freePlace = profile.place;
  state.controlsHelp = 'read';
  state.onboarding.phase = 'complete';

  if (workload === 'kinigi-rain') {
    const progress = completePrefix(state, 'rw', 'rw_clouds');
    const rwanda = progress.rwanda!;
    rwanda.visit = 'rw_highland_shower';
    rwanda.lightJacket = true;
    rwanda.meal = {ordered:true, paid:true, tray:'returned', bites:1, cleaned:true};
    rwanda.rain = {...startEvent(rwanda.rain), elapsedActiveSeconds:rainTiming.peakReady};
  }
  if (workload === 'tiksi-drift') {
    const progress = completePrefix(state, 'ru', 'ru_wind_warning');
    const russia = progress.russia!;
    progress.coat = russia.winterKit.coat = true;
    progress.gloves = russia.winterKit.gloves = true;
    russia.drift = {...startEvent(russia.drift), elapsedActiveSeconds:driftTiming.peakReady};
  }

  if (!validTravel(state)) throw Error(`Invalid ${workload} saved state`);
  const frame = travelWeather(state);
  const matches = {
    'gangnam-snow': frame.season === 'winter' && frame.snowIntensity === .8 && frame.minute === 1440,
    'kinigi-rain': frame.visitId === 'rw_highland_shower' && frame.rainIntensity === .8,
    'tiksi-drift': frame.season === 'winter' && frame.groundSnowDrift === .8,
    'tundra-summer': frame.visitId === 'ru_summer_light' && frame.season === 'summer' && frame.groundSnowDrift === 0,
  };
  if (!matches[workload]) throw Error(`Wrong ${workload} weather: ${JSON.stringify(frame)}`);
  return {state, frame, profile};
}

/** Completed journey used by QA for the game's in-page revisit control. */
export function seedRwandaRevisit():TravelState {
  const {state}=seedWeatherWalking('kinigi-rain');
  const {steps}=countryDefinitions.rw,progress=state.rw;
  state.freePlace='rw_kigali';
  progress.index=steps.length-1;
  progress.completed=steps.map(step=>step.id);
  progress.complete=true;
  progress.questRevision=2;
  progress.fieldObservations=['rw_volcanoes'];
  progress.rwanda!.rain=skipEvent(progress.rwanda!.rain,rainTiming);
  const next=reduceTravel(state,{type:'free',place:'rw_kinigi'});
  if(!validTravel(state)||!validTravel(next)||next.freePlace!=='rw_kinigi')throw Error('Invalid Rwanda revisit fixture');
  return state;
}
