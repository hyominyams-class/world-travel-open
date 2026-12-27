import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => { vi.resetModules(); vi.stubGlobal('indexedDB', new IDBFactory()); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const store = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};
const settle = () => new Promise(resolve => setTimeout(resolve, 600));

describe('travel save IndexedDB copy', () => {
  it('restores the journey after localStorage is cleared', async () => {
    const { newTravel, reduceTravel, saveTravel, loadTravel, TRAVEL_SAVE_KEY } = await import('../src/travel/state');
    const { restoreTravelSave } = await import('../src/travel/saveMirror');
    const storage = store();
    const journey = reduceTravel(newTravel(), { type: 'hub' });
    expect(saveTravel(journey, storage)).toBe(true);
    const saved = storage.data.get(TRAVEL_SAVE_KEY);
    await settle();

    const cleared = store();
    expect(await restoreTravelSave(TRAVEL_SAVE_KEY, cleared)).toBe(true);
    expect(cleared.data.get(TRAVEL_SAVE_KEY)).toBe(saved);
    const direct = store();
    direct.setItem(TRAVEL_SAVE_KEY, saved!);
    expect(loadTravel(cleared)).toEqual(loadTravel(direct));
    expect(loadTravel(cleared).saveRecovery).toBeUndefined();
  });

  it('keeps a newer local save', async () => {
    const { newTravel, reduceTravel, saveTravel, TRAVEL_SAVE_KEY } = await import('../src/travel/state');
    const { restoreTravelSave } = await import('../src/travel/saveMirror');
    const storage = store();
    saveTravel(reduceTravel(newTravel(), { type: 'selectDestination', countryId: 'sg' }), storage);
    await settle();
    const local = '{"newer":true}';
    storage.setItem(TRAVEL_SAVE_KEY, local);
    storage.setItem(TRAVEL_SAVE_KEY + '.savedAt', String(Date.now() + 60_000));
    expect(await restoreTravelSave(TRAVEL_SAVE_KEY, storage)).toBe(false);
    expect(storage.data.get(TRAVEL_SAVE_KEY)).toBe(local);
  });

  it('does nothing without IndexedDB', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const { restoreTravelSave, TRAVEL_SAVE_STORAGE_KEY } = await import('../src/travel/saveMirror');
    const storage = store();
    expect(await restoreTravelSave(TRAVEL_SAVE_STORAGE_KEY, storage)).toBe(false);
    expect(storage.data.size).toBe(0);
  });
});
