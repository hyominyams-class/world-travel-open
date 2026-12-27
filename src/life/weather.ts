import type { LifeState, Scenario } from './state';

export const weatherProfiles = ['summer_shower', 'autumn_cool', 'winter_cold', 'monsoon_day'] as const;
export type WeatherProfile = typeof weatherProfiles[number];
export const weatherPhases = ['heat', 'clouding', 'squall', 'shower', 'easing', 'after_shower', 'cool', 'cold', 'monsoon', 'legacy_clear', 'legacy_rain'] as const;
export type WeatherPhase = typeof weatherPhases[number];
export interface WeatherProgress {
  contentVersion: 1;
  profileId: Scenario;
  phase: WeatherPhase;
  elapsedSeconds: number;
  started: boolean;
}
export interface LifeWeatherFrame {
  temperatureC: number;
  humidityPct: number;
  wetness?:number;
  snowIntensity?: number;
  groundSnowDrift?:number;
  visitId?:string;
  rainIntensity: number; // Authored visual intensity, not hourly precipitation in mm.
  cloudCover: number;
  dustIntensity?:number;dateTime?:string;
  climateCode?:string; timezone?:string; windDirectionDeg?:number; gustStrength?:number;
  windSpeedMps: number;
  minute: number;
  season: 'summer' | 'autumn' | 'winter';
  phase: WeatherPhase;
  sourceKind: 'curated'|'reanalysis'|'authored';
  sourceId: 'seoul-life-weather-2026-09-v1'|'singapore-authored-squall-v1'|'egypt-authored-dust-v1'|'rwanda-authored-rain-v1'|'russia-authored-drift-v1';
}

/** Authored studio conditions, isolated from the running quest and saved weather. */
export function previewWeatherFrame(season:LifeWeatherFrame['season'],hour:number,rain:boolean):LifeWeatherFrame {
 const daylight=Math.max(0,Math.sin((hour-6)*Math.PI/12));
 const temperatures={summer:[27.4,32.4],autumn:[12.8,18.2],winter:[-4.8,2.6]} as const;
 const [low,high]=temperatures[season];
 return {temperatureC:rain?(season==='winter'?2:season==='summer'?24.6:14):low+(high-low)*daylight,
  humidityPct:rain?90:season==='winter'?52:season==='autumn'?57:63,
  rainIntensity:rain?.8:0,snowIntensity:0,cloudCover:rain?.95:.2,windSpeedMps:rain?2.6:1.5,
  minute:hour*60,season,phase:rain?'monsoon':season==='winter'?'cold':season==='autumn'?'cool':'heat',sourceKind:'curated',sourceId:'seoul-life-weather-2026-09-v1'};
}
export const SHOWER_TIMING = { clouding: 8, shower: 98, easing: 138 } as const;
export function showerPhase(seconds: number): WeatherPhase {
  return seconds < SHOWER_TIMING.clouding ? 'clouding' : seconds < SHOWER_TIMING.shower ? 'shower' : seconds < SHOWER_TIMING.easing ? 'easing' : 'after_shower';
}
export function initialWeather(scenario: Scenario): WeatherProgress {
  const phase: WeatherPhase = (scenario === 'summer_shower'||scenario==='korea_journey') ? 'heat' : scenario === 'autumn_cool' ? 'cool' : scenario === 'winter_cold' ? 'cold' : scenario === 'monsoon_day' ? 'monsoon' : 'legacy_clear';
  return { contentVersion: 1, profileId: scenario, phase, elapsedSeconds: 0, started: false };
}
export function advanceWeather(state: LifeState, seconds: number): WeatherProgress {
  const w = state.weather;
  if(state.scenario==='korea_journey') {
    if(state.journey?.chapter==='autumn'||state.journey?.chapter==='winter'||!w.started)return w;
    const elapsedSeconds=Math.min(138,w.elapsedSeconds+seconds);
    return elapsedSeconds===w.elapsedSeconds?w:{...w,started:true,elapsedSeconds,phase:elapsedSeconds<14?'clouding':'monsoon'};
  }
  if (state.scenario !== 'summer_shower' || (!w.started && state.stage !== 'library_exit_rain')) return w;
  const elapsedSeconds = Math.min(SHOWER_TIMING.easing, w.elapsedSeconds + seconds);
  if (w.started && elapsedSeconds === w.elapsedSeconds) return w;
  return { ...w, started: true, elapsedSeconds, phase: showerPhase(elapsedSeconds) };
}
const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
/** The clear summer plaza reading of the Korea journey; later chapters refer back to it. */
export const JOURNEY_SUMMER_CLEAR_C = 35;
export const JOURNEY_WINTER_HUMIDITY_PCT = 40;

/** One authored frame feeds the meter, journal, sky, rain and sound. No ERA5 files are overwritten. */
export function lifeWeather(state: LifeState): LifeWeatherFrame {
  const w = state.weather;
  const frame: LifeWeatherFrame = { temperatureC: 24, humidityPct: 58, rainIntensity: 0, cloudCover: .2, windSpeedMps: 1.5, minute: state.minute, season: 'summer', phase: w.phase, sourceKind: 'curated', sourceId: 'seoul-life-weather-2026-09-v1' };
  if(state.scenario==='korea_journey') {
    if(state.journey?.chapter==='winter')return {...frame,season:'winter',phase:'cold',temperatureC:-6.8,humidityPct:JOURNEY_WINTER_HUMIDITY_PCT,windSpeedMps:2.4,cloudCover:.85,snowIntensity:.8};
    if(state.journey?.chapter==='autumn')return {...frame,season:'autumn',phase:'cool',temperatureC:18.2,humidityPct:57,windSpeedMps:2.1};
    const cloud=w.started?Math.min(1,w.elapsedSeconds/8):0,wet=w.started?Math.max(0,Math.min(1,(w.elapsedSeconds-8)/6)):0;
    return {...frame,temperatureC:mix(JOURNEY_SUMMER_CLEAR_C,24.6,wet),humidityPct:mix(65,92,wet),cloudCover:mix(.15,.98,cloud),rainIntensity:wet*.8,windSpeedMps:mix(1.2,2.6,wet)};
  }
  if (state.scenario === 'summer_shower') {
    const wet = w.phase === 'shower' ? Math.min(1, (w.elapsedSeconds - 8) / 5) : w.phase === 'easing' ? 1 - (w.elapsedSeconds - 98) / 40 : 0;
    const cloud = w.phase === 'heat' ? 0 : w.phase === 'clouding' ? w.elapsedSeconds / 8 : w.phase === 'after_shower' ? .3 : 1;
    const cooled = w.phase === 'after_shower' ? .65 : w.phase === 'easing' ? mix(1, .65, (w.elapsedSeconds - 98) / 40) : wet;
    return { ...frame, temperatureC: mix(32.4, 27.6, cooled), humidityPct: mix(63, 88, cooled), rainIntensity: wet, cloudCover: mix(.15, .95, cloud), windSpeedMps: mix(1.2, 3.4, wet) };
  }
  if (state.scenario === 'autumn_cool' || state.scenario === 'autumn') return { ...frame, temperatureC: mix(18.2, 15.8, (state.minute - 960) / 195), humidityPct: 57, windSpeedMps: 2.1, season: 'autumn' };
  if (state.scenario === 'winter_cold') return { ...frame, temperatureC: mix(-13.4, -15.1, (state.minute - 1035) / 105), humidityPct: 38, windSpeedMps: 3.8, cloudCover: .35, season: 'winter' };
  if (state.scenario === 'monsoon_day') return { ...frame, temperatureC: 24.6, humidityPct: 92, rainIntensity: .65 + .15 * Math.sin(state.minute / 18), cloudCover: .98, windSpeedMps: 2.6 };
  if (state.scenario === 'summer') return { ...frame, temperatureC: state.borrowedBook === null ? 31 : 27, humidityPct: state.borrowedBook === null ? 63 : 88, rainIntensity: state.borrowedBook === null ? 0 : 1, cloudCover: state.borrowedBook === null ? .2 : .95, phase: state.borrowedBook === null ? 'legacy_clear' : 'legacy_rain' };
  return frame;
}

export const explanationIds = ['departure', 'weather_change', 'after_shower', 'arrival'] as const;
export type ExplanationId = typeof explanationIds[number];
export interface WeatherExplanation {
  id: ExplanationId;
  minute: number;
  temperatureC: number;
  humidityPct: number;
  phase: WeatherPhase;
  seen: boolean;
}
/** Store the observation once; translating or revisiting it never recalculates historic values. */
export function recordExplanation(state: LifeState, id: ExplanationId): LifeState {
  if (state.explanations.some(entry => entry.id === id)) return state;
  const frame = lifeWeather(state);
  const entry: WeatherExplanation = { id, minute: frame.minute, temperatureC: frame.temperatureC, humidityPct: frame.humidityPct, phase: frame.phase, seen: false };
  return { ...state, explanations: [...state.explanations, entry] };
}
