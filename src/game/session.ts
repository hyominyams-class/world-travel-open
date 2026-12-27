import { loadTrip, newTrip, saveTrip, validTrip, type LifeState, type Scenario } from '../life/state';

export const LAST_GAME_SCENARIO = 'seoul.life.scenario';
export type GameStorage = Pick<Storage, 'getItem' | 'setItem'> | null;
export function gameStorage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}
export function hasOutingProgress(state: LifeState): boolean {
  return state.stage !== (state.scenario==='korea_journey'?'library_lobby':'home_forecast') || state.guideSeen;
}
export function prepareOuting(scenario: Scenario, fresh: boolean, storage: GameStorage, inMemory?: LifeState): LifeState {
  const saved = inMemory && validTrip(inMemory, scenario) ? inMemory : loadTrip(scenario, storage);
  // Starting another day keeps the photo album. It never deletes any image blobs.
  const next = fresh ? { ...newTrip(scenario), photos: saved.photos } : saved;
  saveTrip(next, storage);
  try { storage?.setItem(LAST_GAME_SCENARIO, scenario); } catch { /* Continue in this tab. */ }
  return next;
}
