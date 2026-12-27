import { describe, expect, it } from 'vitest';
import { translate, type Locale } from '../src/i18n/catalog';
import {
  loadTrip, newTrip, objectiveKey, ownsHeldItem, reduceTrip, saveTrip, storageKey, validTrip,
  type LifeAction, type LifeState,
} from '../src/life/state';

const play = (state: LifeState, ...actions: LifeAction[]) => actions.reduce(reduceTrip, state);
const next: LifeAction = { type: 'next' }, enter: LifeAction = { type: 'enter' };

function checkout(umbrella: boolean): LifeState {
  let state = play(newTrip('summer'), next);
  if (umbrella) state = reduceTrip(state, { type: 'pack', item: 'umbrella' });
  return play(state, next, enter, next, { type: 'book', book: 4 }, next, next);
}

describe('life trip progress', () => {
  it('returns directly from the library with a packed umbrella', () => {
    const checked = checkout(true);
    expect(checked.stage).toBe('library_exit_rain');
    expect(checked.borrowedBook).toBe(4);
    expect(checked.minute).toBe(17 * 60 + 20);
    const outside = reduceTrip(checked, next);
    expect(outside.stage).toBe('return_point');
    expect(outside.umbrellaOpen).toBe(true);
    expect(outside.heldItem).toBe('umbrella');
    const home = reduceTrip(outside, enter);
    expect(home.stage).toBe('home_end');
    expect(home.umbrellaOpen).toBe(false);
    expect(home.heldItem).toBe('none');
    expect(home.borrowedBook).toBe(4);
    expect(reduceTrip(home, next)).toBe(home);
  });

  it('visits the shop when an umbrella was not packed and keeps the purchased color', () => {
    let state = play(checkout(false), next, enter);
    expect(state.stage).toBe('shop_purchase');
    state = reduceTrip(state, { type: 'buy', color: 'navy' });
    expect(state.stage).toBe('shop_exit');
    expect(state.pack.umbrella).toBe(true);
    expect(state.umbrellaColor).toBe('navy');
    expect(reduceTrip(state, { type: 'buy', color: 'sand' })).toBe(state);
    state = reduceTrip(state, next);
    expect(state.stage).toBe('return_point');
    expect(state.umbrellaOpen).toBe(true);
    expect(state.heldItem).toBe('umbrella');
    expect(reduceTrip(state, enter).stage).toBe('home_end');
  });

  it('completes the cafe sequence with water and returns home', () => {
    let state = play(newTrip('city'), next, next, enter, next, next, next);
    expect(state.stage).toBe('cafe_window');
    state = reduceTrip(state, next);
    expect(state.pack.water).toBe(true);
    expect(state.waterUsed).toBe(false);
    expect(play(state, next, enter).stage).toBe('home_end');
  });

  it('keeps park and observatory photo IDs unique and allows the return walk', () => {
    let state = play(newTrip('autumn'), next, next, { type: 'photo', id: 'park-1', place: 'namsan' });
    expect(state.photos).toHaveLength(1);
    expect(reduceTrip(state, { type: 'photo', id: 'park-1', place: 'namsan' })).toBe(state);
    expect(reduceTrip(state, { type: 'photo', id: 'wrong-place', place: 'observatory' })).toBe(state);
    expect(reduceTrip(state, { type: 'photo', id: ' ', place: 'namsan' })).toBe(state);
    state = play(state, enter, { type: 'photo', id: 'tower-1', place: 'observatory' });
    expect(state.photos.map(photo => photo.id)).toEqual(['park-1', 'tower-1']);
    state = reduceTrip(state, { type: 'leave' });
    expect(state.stage).toBe('namsan_walk');
    expect(reduceTrip(state, { type: 'leave' }).stage).toBe('home_end');
  });

  it('prevents duplicate consumption and unowned equipment actions', () => {
    const initial = newTrip('summer');
    expect(reduceTrip(initial, { type: 'umbrella' })).toBe(initial);
    expect(reduceTrip(initial, { type: 'water' })).toBe(initial);
    let state = play(initial, next, { type: 'pack', item: 'water' }, next, { type: 'water' });
    expect(state.waterUsed).toBe(true);
    expect(reduceTrip(state, { type: 'water' })).toBe(state);
    expect(reduceTrip(state, { type: 'pack', item: 'cap' })).toBe(state);
  });

  it('persists valid held items, keeps an empty bottle holdable, and stows on arriving home', () => {
    let state = play(newTrip('summer'), next, { type: 'pack', item: 'water' }, next, { type: 'hold', item: 'water' });
    expect(state.heldItem).toBe('water');
    state = reduceTrip(state, { type: 'water' });
    expect(state.waterUsed).toBe(true);
    expect(state.heldItem).toBe('water');
    expect(ownsHeldItem(state, 'water')).toBe(true);
    expect(reduceTrip(state, { type: 'hold', item: 'book' })).toBe(state);
    const home = reduceTrip({ ...state, stage: 'return_point' }, enter);
    expect(home.heldItem).toBe('none');
  });

  it('holds the borrowed book after checkout, opens an umbrella in hand, and limits the camera to autumn', () => {
    const loaned = checkout(true);
    expect(loaned.heldItem).toBe('book');
    const umbrella = reduceTrip(loaned, { type: 'umbrella' });
    expect(umbrella.heldItem).toBe('umbrella');
    expect(umbrella.umbrellaOpen).toBe(true);
    expect(reduceTrip(umbrella, { type: 'umbrella' }).heldItem).toBe('umbrella');
    expect(reduceTrip(newTrip('summer'), { type: 'hold', item: 'camera' })).toEqual(newTrip('summer'));
    expect(reduceTrip(newTrip('autumn'), { type: 'hold', item: 'camera' }).heldItem).toBe('camera');
  });

  it('closes an open umbrella when another item is held and keeps it held when folded', () => {
    const open = reduceTrip({ ...checkout(true), pack: { water: true, cap: false, umbrella: true } }, { type: 'umbrella' });
    expect(open.umbrellaOpen).toBe(true);
    const water = reduceTrip(open, { type: 'hold', item: 'water' });
    expect(water.heldItem).toBe('water');
    expect(water.umbrellaOpen).toBe(false);
    const folded = reduceTrip(open, { type: 'umbrella' });
    expect(folded.heldItem).toBe('umbrella');
    expect(folded.umbrellaOpen).toBe(false);
  });

  it('keeps home time still and bounds active clock deltas after a suspended frame', () => {
    const home = newTrip('autumn');
    expect(reduceTrip(home, { type: 'clock', seconds: 30 })).toBe(home);
    const outside = play(home, next, next);
    for (const seconds of [0, -1, NaN, Infinity]) expect(reduceTrip(outside, { type: 'clock', seconds })).toBe(outside);
    expect(reduceTrip(outside, { type: 'clock', seconds: 3600 }).minute).toBeCloseTo(outside.minute + 0.8);
    expect(reduceTrip({ ...outside, minute: 1154.8 }, { type: 'clock', seconds: 2 }).minute).toBe(1155);
  });

  it('changes translated objectives while preserving mid-quest equipment, photos and camera pose', () => {
    const state = play(checkout(true), { type: 'pose', place: 'library', pose: { position: [2, 1.5, 4], target: [0, 1.5, 1] } });
    expect(state.heldItem).toBe('book');
    const before = structuredClone(state);
    const labels = (['ko', 'en', 'es'] as Locale[]).map(locale => translate(locale, objectiveKey(state.stage)));
    expect(new Set(labels).size).toBe(3);
    expect(state).toEqual(before);
    expect(JSON.stringify(state)).not.toContain('language');
  });
});

describe('life persistence validation', () => {
  it('round-trips raw progress and permits unavailable or blocked storage', () => {
    const state = checkout(true), data = new Map<string, string>();
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    expect(saveTrip(state, storage)).toBe(true);
    expect(loadTrip('summer', storage)).toEqual(state);
    expect(loadTrip('city', storage)).toEqual(newTrip('city'));
    expect(saveTrip(state, null)).toBe(false);
    expect(saveTrip(state, { setItem: () => { throw new Error('blocked'); } })).toBe(false);
    expect(loadTrip('summer', { getItem: () => { throw new Error('blocked'); } })).toEqual(newTrip('summer'));
  });

  it('migrates pre-held-item version 1 saves to a stowed item without changing progress', () => {
    const state = checkout(true);
    const legacy = { ...state, version: 1 } as unknown as Partial<LifeState>;
    delete legacy.heldItem;
    const storage = { getItem: () => JSON.stringify(legacy) };
    expect(validTrip(legacy, 'summer')).toBe(false);
    expect(loadTrip('summer', storage)).toEqual({ ...state, heldItem: 'none', guideSeen: true, explanations: [] });
  });

  it('migrates a legacy open umbrella into hand and rejects invisible open umbrella saves', () => {
    const open = reduceTrip(checkout(true), { type: 'umbrella' });
    const legacy = { ...open, version: 1 } as unknown as Partial<LifeState>;
    delete legacy.heldItem;
    expect(loadTrip('summer', { getItem: () => JSON.stringify(legacy) })).toEqual({ ...open, heldItem: 'umbrella', guideSeen: true, explanations: [] });
    const invisible = { ...open, heldItem: 'book' };
    expect(validTrip(invisible, 'summer')).toBe(false);
    expect(loadTrip('summer', { getItem: () => JSON.stringify(invisible) })).toEqual(newTrip('summer'));
  });

  it('rejects corrupt JSON, invalid stage/scenario pairs and malformed data', () => {
    const fresh = newTrip('summer');
    const corrupt: unknown[] = [
      null, [], {}, { ...fresh, stage: 'observatory' }, { ...fresh, version: 3 },
      { ...fresh, minute: -1 }, { ...fresh, selectedBook: 8 }, { ...fresh, borrowedBook: 9 },
      { ...fresh, umbrellaColor: '__proto__' }, { ...fresh, umbrellaColor: 'constructor' },
      { ...fresh, heldItem: 'suitcase' },
      { ...fresh, pack: { ...fresh.pack, cap: 'yes' } }, { ...fresh, poses: [] },
      { ...fresh, poses: { library: { position: [0, 0, 0], target: [0, 1] } } },
      { ...fresh, photos: [null] }, { ...fresh, photos: [{ id: '', place: 'namsan', minute: 800 }] },
      { ...fresh, photos: [{ id: 'bad', place: 'namsan', minute: 2000 }] },
      { ...fresh, photos: Array(2).fill({ id: 'duplicate', place: 'namsan', minute: 800 }) },
    ];
    for (const value of corrupt) {
      expect(validTrip(value, 'summer')).toBe(false);
      expect(loadTrip('summer', { getItem: () => JSON.stringify(value) })).toEqual(fresh);
    }
    expect(loadTrip('summer', { getItem: () => '{broken' })).toEqual(fresh);
    expect(storageKey('summer')).not.toBe(storageKey('autumn'));
  });

  it('rejects an invalid runtime color and camera pose without disturbing progress', () => {
    const state = play(checkout(false), next, enter);
    expect(reduceTrip(state, { type: 'buy', color: '__proto__' as never })).toBe(state);
    expect(reduceTrip(state, { type: 'pose', place: 'cityhall', pose: { position: [0, NaN, 3], target: [0, 0, 0] } })).toBe(state);
  });
});
