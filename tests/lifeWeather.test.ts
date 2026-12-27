import { describe, expect, it } from 'vitest';
import { legacyStorageKey, loadTrip, newTrip, ownsHeldItem, reduceTrip, saveTrip, storageKey, validTrip, type LifeState } from '../src/life/state';
import { lifeWeather, SHOWER_TIMING, weatherProfiles } from '../src/life/weather';
import { loadQuestVisibility, saveQuestVisibility } from '../src/life/questPreferences';
import { RunInput, movementSpeed } from '../src/life/locomotion';
import { moveWithSliding } from '../src/world/cityhallGeometry';
import { translate } from '../src/i18n/catalog';

const next = (s: LifeState) => reduceTrip(s, { type: 'next' });
const enter = (s: LifeState) => reduceTrip(s, { type: 'enter' });
function elapse(s: LifeState, seconds: number): LifeState {
  for (let i = 0; i < seconds; i++) s = reduceTrip(s, { type: 'clock', seconds: 1 });
  return s;
}
function checkout(umbrella = true) {
  let s = next(newTrip('summer_shower'));
  if (umbrella) s = reduceTrip(s, { type: 'pack', item: 'umbrella' });
  return next(next(next(enter(next(s)))));
}
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
};

describe('four authored weather outings', () => {
  it('has four independently saved profiles and localizes without changing observations', () => {
    for (const profile of weatherProfiles) {
      const s = newTrip(profile);
      expect(validTrip(s, profile)).toBe(true);
      expect(lifeWeather(s).sourceKind).toBe('curated');
      const before = structuredClone(s);
      for (const locale of ['ko', 'en', 'es'] as const) {
        expect(translate(locale, `life.scenario.${profile}`)).not.toContain('life.scenario');
        expect(translate(locale, `life.guide.${profile}`)).not.toContain('life.guide');
      }
      expect(s).toEqual(before);
    }
    expect(new Set(weatherProfiles.map(storageKey)).size).toBe(4);
    expect(lifeWeather(newTrip('summer_shower')).temperatureC).toBeGreaterThan(30);
    expect(lifeWeather(newTrip('winter_cold')).temperatureC).toBeLessThan(-10);
  });

  it('starts the cloud cue once at the doorway, then requires a completed manual umbrella action', () => {
    const loaned = checkout();
    expect(loaned.stage).toBe('library_exit_rain');
    expect(lifeWeather(loaned).rainIntensity).toBe(0);
    expect(loaned.weather.started).toBe(false);
    expect(next(loaned)).toBe(loaned);
    const clouds = elapse(loaned, 4);
    expect(clouds.weather.phase).toBe('clouding');
    expect(lifeWeather(clouds).cloudCover).toBeGreaterThan(lifeWeather(loaned).cloudCover);
    const shower = elapse(clouds, 12);
    expect(lifeWeather(shower).rainIntensity).toBe(1);
    expect(next(shower)).toBe(shower);
    // Merely equipping the umbrella, or cancelling its animation, dispatches no completion.
    const held = reduceTrip(shower, { type: 'hold', item: 'umbrella' });
    expect(held.umbrellaOpen).toBe(false);
    expect(next(held)).toBe(held);
    const opened = reduceTrip(held, { type: 'umbrella' });
    expect(opened.umbrellaPracticed).toBe(true);
    expect(next(opened).stage).toBe('return_point');
    expect(elapse(enter(next(opened)), 180).weather.phase).toBe('after_shower');
  });

  it('does not wait indefinitely for shopping and still permits practice after the rain ends', () => {
    const approach = next(elapse(checkout(false), 15));
    expect(approach.stage).toBe('shop_approach');
    const shopping = elapse(enter(approach), 240);
    expect(shopping.weather.phase).toBe('after_shower');
    expect(lifeWeather(shopping).rainIntensity).toBe(0);
    const bought = reduceTrip(shopping, { type: 'buy', color: 'navy' });
    expect(next(bought)).toBe(bought);
    expect(bought.umbrellaOpen).toBe(false);
    const home = enter(next(reduceTrip(bought, { type: 'umbrella' })));
    expect(home.stage).toBe('home_end');
    expect(home.umbrellaColor).toBe('navy');
    expect(home.weather.elapsedSeconds).toBe(SHOWER_TIMING.easing);
    expect(elapse(home, 10)).toBe(home);
  });

  it('retains event time, rain phase and original explanation readings through reload', () => {
    const s = elapse(checkout(), 60), store = memory();
    saveTrip(s, store);
    expect(loadTrip('summer_shower', store)).toEqual(s);
    const finished = elapse(loadTrip('summer_shower', store), 90);
    expect(finished.weather.phase).toBe('after_shower');
    expect(finished.explanations.find(e => e.id === 'weather_change')).toEqual(s.explanations.find(e => e.id === 'weather_change'));
    expect(finished.explanations.filter(e => e.id === 'weather_change')).toHaveLength(1);
    expect(lifeWeather(finished).temperatureC).toBeLessThan(lifeWeather(newTrip('summer_shower')).temperatureC);
    expect(reduceTrip(s, { type: 'clock', seconds: 3600 }).weather.elapsedSeconds).toBe(62);
  });

  it('keeps monsoon rain through the apartment, cafe, return and reload; old city stays clear', () => {
    let s = newTrip('monsoon_day');
    for (const type of ['next', 'next', 'enter', 'next', 'next', 'next', 'next', 'next', 'enter'] as const) {
      expect(lifeWeather(s).rainIntensity).toBeGreaterThan(0);
      s = reduceTrip(s, { type });
      const store = memory(); saveTrip(s, store); s = loadTrip('monsoon_day', store);
    }
    expect(s.stage).toBe('home_end');
    expect(lifeWeather(s).rainIntensity).toBeGreaterThan(0);
    expect(lifeWeather(newTrip('city')).rainIntensity).toBe(0);
  });

  it('allows winter preparations and real photo metadata at the observatory', () => {
    let s = next(newTrip('winter_cold'));
    s = reduceTrip(s, { type: 'clothing', item: 'coat' });
    s = reduceTrip(s, { type: 'clothing', item: 'gloves' });
    s = enter(next(s));
    expect(s.stage).toBe('observatory');
    expect(s.clothing).toMatchObject({ coat: true, gloves: true });
    expect(s.minute).toBeGreaterThanOrEqual(18 * 60 + 30);
    expect(ownsHeldItem(s, 'camera')).toBe(true);
    s = reduceTrip(s, { type: 'photo', id: 'winter-night', place: 'observatory' });
    expect(s.photos[0].id).toBe('winter-night');
    for (let i = 0; i < 20; i++) s = reduceTrip(s, { type: 'photo', id: `winter-${i}`, place: 'observatory' });
    expect(s.photos).toHaveLength(12);
    expect(reduceTrip(s, { type: 'photo', id: 'wrong', place: 'cafe' })).toBe(s);
    expect(reduceTrip(s, { type: 'leave' }).clothing).toEqual(s.clothing);
  });
});

describe('save migration and quest presentation', () => {
  it('preserves a v1 rainy save and its raw original after a v2 write', () => {
    const original = { version: 1, scenario: 'summer', stage: 'return_point', pack: { water: true, umbrella: true, cap: false }, umbrellaColor: 'sand', umbrellaOpen: true, selectedBook: 3, borrowedBook: 3, photos: [], minute: 1055, poses: { cityhall: { position: [1, 1.67, 3], target: [1, 1.67, 4] } }, waterUsed: false };
    const raw = JSON.stringify(original), store = memory(); store.setItem(legacyStorageKey('summer'), raw);
    const s = loadTrip('summer', store);
    expect(s.stage).toBe('return_point'); expect(s.heldItem).toBe('umbrella'); expect(s.guideSeen).toBe(true);
    expect(s.poses).toEqual(original.poses); expect(s.minute).toBe(1055);
    expect(lifeWeather(s).rainIntensity).toBe(1);
    expect(saveTrip(s, store)).toBe(true);
    expect(store.getItem(legacyStorageKey('summer'))).toBe(raw);
    expect(loadTrip('summer', store)).toEqual(s);
    store.setItem(storageKey('summer'), '{corrupt');
    expect(loadTrip('summer', store)).toEqual(s);
  });

  it('marks the introduction and notes without advancing goals and saves visibility separately', () => {
    const fresh = newTrip('summer_shower');
    const seen = reduceTrip(fresh, { type: 'guideSeen' });
    expect(seen.stage).toBe('home_forecast');
    expect(reduceTrip(seen, { type: 'guideSeen' })).toBe(seen);
    expect(seen.pack).toEqual(fresh.pack);
    const store = memory(); saveTrip(seen, store); saveQuestVisibility(false, store);
    expect(loadQuestVisibility(store)).toBe(false);
    expect(loadTrip('summer_shower', store)).toEqual(seen);
    expect(next(seen).stage).toBe('home_pack');
    expect(loadQuestVisibility(store)).toBe(false);
    expect(saveQuestVisibility(true, null)).toBe(false);
    expect(loadQuestVisibility({ getItem: () => { throw Error('blocked'); } })).toBe(true);
  });

  it('rejects inconsistent weather, duplicate notes and damaged v2 fields', () => {
    const s = newTrip('summer_shower');
    for (const weather of [{ ...s.weather, elapsedSeconds: -1 }, { ...s.weather, phase: 'shower' }, { ...s.weather, profileId: 'monsoon_day' }, { ...s.weather, started: true, phase: 'heat' }]) expect(validTrip({ ...s, weather }, s.scenario)).toBe(false);
    expect(validTrip({ ...s, explanations: [...s.explanations, ...s.explanations] }, s.scenario)).toBe(false);
    expect(validTrip({ ...s, guideSeen: 'false' }, s.scenario)).toBe(false);
  });
});

describe('running controls and safe movement', () => {
  it('combines hold and toggle predictably, clearing both on interruption', () => {
    const input = new RunInput();
    input.shift(true); expect(input.running).toBe(true);
    input.toggle(); input.shift(false); expect(input.running).toBe(true);
    input.toggle(); expect(input.running).toBe(false);
    input.toggle(); input.shift(true); input.clear(); expect(input.running).toBe(false);
    expect(movementSpeed('cityhall', true) / movementSpeed('cityhall', false)).toBeCloseTo(1.5);
    expect(movementSpeed('myeongdong', false)).toBe(2.65);
  });
  it('retains collision substeps against thin walls even for a long running displacement', () => {
    const p = moveWithSliding({ x: 0, z: 0 }, { x: 5.1, z: .4 }, { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, [{ x: 2, z: 0, width: .03, depth: 6 }], []);
    expect(p.x).toBeLessThan(2 - .38);
    expect(p.z).toBeCloseTo(.4);
  });
});

it('requires protection again when a previously practised umbrella was stowed before the shower', () => {
  let s = next(newTrip('summer_shower'));
  s = reduceTrip(s, { type: 'pack', item: 'umbrella' });
  s = reduceTrip(s, { type: 'umbrella' });
  s = next(next(next(enter(next(s)))));
  expect(s.stage).toBe('library_exit_rain');
  expect(s.heldItem).toBe('book');
  expect(s.umbrellaOpen).toBe(false);
  expect(validTrip(s, s.scenario)).toBe(true);
  s = elapse(s, 16);
  expect(next(s)).toBe(s);
  expect(next(reduceTrip(s, { type: 'umbrella' })).stage).toBe('return_point');
});
