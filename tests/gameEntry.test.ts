import { describe, expect, it } from 'vitest';
import { readGameRoute, readInitialGameRoute, playPath, readStudioTab } from '../src/game/routes';
import { hasOutingProgress, prepareOuting } from '../src/game/session';
import { newTrip, reduceTrip, saveTrip, storageKey } from '../src/life/state';
import { weatherProfiles } from '../src/life/weather';

const route = (path: string) => readGameRoute(new URL(path, 'http://localhost'));
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
};

describe('game and studio entry routes', () => {
  it('starts at the travel title and hub while preserving legacy playable URLs', () => {
    expect(route('/')).toEqual({ kind: 'title' });
    expect(route('/login')).toEqual({ kind: 'title' });
    expect(route('/play')).toEqual({ kind: 'world' });
    expect(route('/scenarios')).toEqual({ kind: 'scenarios' });
    for (const id of weatherProfiles) expect(route(playPath(id))).toEqual({ kind: 'play', scenario: id });
  });
  it('keeps legacy review URLs in the studio and ignores inspection flags on gameplay URLs', () => {
    for (const path of ['/studio', '/studio?scene=life&place=cafe', '/?scene=life&place=library', '/?scene=cityhall', '/?scene=journey', '/?scene=cafe-v2']) expect(route(path)).toEqual({ kind: 'studio' });
    expect(route('/play/winter_cold?place=cafe&view=window&weather=rain&scene=life')).toEqual({ kind: 'play', scenario: 'winter_cold' });
    expect(route('/login?scene=life')).toEqual({ kind: 'title' });
  });
  it('retains valid old outings and safely returns invalid play paths to selection', () => {
    for (const id of ['summer', 'autumn', 'city'] as const) expect(route(playPath(id))).toEqual({ kind: 'play', scenario: id });
    for (const path of ['/play/unknown', '/play/__proto__', '/play/summer_shower/extra']) expect(route(path)).toEqual({ kind: 'scenarios' });
    expect(route('/scenarios/')).toEqual({ kind: 'scenarios' });
  });
});

it('sends a direct /play page load to the title so the trip starts from the library', () => {
  expect(readInitialGameRoute(new URL('/play', 'https://example.org'))).toEqual({ kind: 'title' });
  expect(readInitialGameRoute(new URL('/play/', 'https://example.org'))).toEqual({ kind: 'title' });
  expect(readInitialGameRoute(new URL('/play?qa=1', 'http://127.0.0.1'), true)).toEqual({ kind: 'world' });
  expect(readInitialGameRoute(new URL('/', 'https://example.org'))).toEqual({ kind: 'title' });
  expect(readGameRoute(new URL('/play', 'https://example.org'))).toEqual({ kind: 'world' });
});

it('restores the selected inspection tab from a studio URL', () => {
  for (const tab of ['life', 'board', 'materials', 'map', 'weather', 'references', 'journey', 'city', 'cafe-study'] as const) expect(readStudioTab(new URL(`http://localhost/studio?scene=${tab}`))).toBe(tab);
  expect(readStudioTab(new URL('http://localhost/?scene=cityhall-v2'))).toBe('city');
  expect(readStudioTab(new URL('http://localhost/?scene=cafe-v2'))).toBe('cafe-study');
});

describe('starting and continuing a day', () => {
  it('continues the selected save with equipment, observations and poses intact', () => {
    const store = memory();
    let trip = reduceTrip(newTrip('summer_shower'), { type: 'guideSeen' });
    trip = reduceTrip(trip, { type: 'next' });
    trip = reduceTrip(trip, { type: 'pack', item: 'umbrella' });
    trip = reduceTrip(trip, { type: 'pose', place: 'apartment', pose: { position: [1, 1.45, 1], target: [0, 1, -2] } });
    saveTrip(trip, store);
    const before = store.getItem(storageKey('summer_shower'));
    expect(hasOutingProgress(trip)).toBe(true);
    expect(prepareOuting('summer_shower', false, store)).toEqual(trip);
    expect(store.getItem(storageKey('summer_shower'))).toBe(before);
  });
  it('starts a fresh outing without discarding the photo album or unrelated saves', () => {
    const store = memory();
    const winter = { ...newTrip('winter_cold'), stage: 'home_end' as const, guideSeen: true, photos: [{ id: 'winter-photo', place: 'observatory' as const, minute: 1120 }] };
    saveTrip(winter, store); saveTrip(newTrip('monsoon_day'), store);
    const other = store.getItem(storageKey('monsoon_day'));
    const fresh = prepareOuting('winter_cold', true, store);
    expect(fresh.stage).toBe('home_forecast'); expect(fresh.guideSeen).toBe(false);
    expect(fresh.photos).toEqual(winter.photos); expect(fresh.pack.umbrella).toBe(false);
    expect(store.getItem(storageKey('monsoon_day'))).toBe(other);
  });
  it('continues in memory when storage is blocked, without introducing authentication state', () => {
    const trip = reduceTrip(newTrip('autumn_cool'), { type: 'next' });
    const store = { getItem: () => { throw Error('blocked'); }, setItem: () => { throw Error('blocked'); } };
    expect(prepareOuting('autumn_cool', false, store, trip)).toEqual(trip);
    expect(hasOutingProgress(newTrip('monsoon_day'))).toBe(false);
    expect(JSON.stringify(prepareOuting('monsoon_day', false, null))).not.toMatch(/token|password|authenticated/);
  });
});
