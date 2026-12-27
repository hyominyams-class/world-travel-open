import { describe, it, expect } from 'vitest';
import { bareClothing, changeClothing, validClothing } from '../src/life/clothing';
import { newTrip, reduceTrip, loadTrip, saveTrip, storageKey } from '../src/life/state';
import { ambienceLevels } from '../src/life/LifeSoundscape';

describe('wearable clothing', () => {
  it('requires a raincoat for the hood and swaps outer layers without losing gloves', () => {
    const bare = bareClothing();
    expect(changeClothing(bare, 'hood')).toBe(bare);
    let clothing = changeClothing(changeClothing(bare, 'gloves'), 'raincoat');
    clothing = changeClothing(clothing, 'hood');
    expect(clothing).toEqual({ raincoat: true, hood: true, gloves: true, coat: false });
    clothing = changeClothing(clothing, 'coat');
    expect(clothing).toEqual({ raincoat: false, hood: false, gloves: true, coat: true });
    expect(validClothing({ ...clothing, hood: true })).toBe(false);
    expect(validClothing({ ...clothing, raincoat: true })).toBe(false);
  });
  it('requires free hands and keeps clothing when holding a prop or changing places', () => {
    let state = reduceTrip(newTrip('monsoon_day'), { type: 'next' });
    state = reduceTrip(state, { type: 'clothing', item: 'raincoat' });
    state = reduceTrip(state, { type: 'clothing', item: 'hood' });
    state = reduceTrip(state, { type: 'pack', item: 'water' });
    state = reduceTrip(state, { type: 'hold', item: 'water' });
    expect(reduceTrip(state, { type: 'clothing', item: 'coat' })).toBe(state);
    expect(reduceTrip(state, { type: 'next' }).clothing).toEqual(state.clothing);
  });
  it('upgrades old v2 clothing without changing progress, and round-trips the new fields', () => {
    const state = { ...newTrip('winter_cold'), stage: 'namsan_walk' as const, clothing: { ...bareClothing(), coat: true, gloves: true } };
    const legacy = { ...state, clothing: { coat: true, gloves: true } };
    const data = new Map([[storageKey('winter_cold'), JSON.stringify(legacy)]]);
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    expect(loadTrip('winter_cold', storage)).toEqual(state);
    const rain = { ...state, clothing: { ...bareClothing(), raincoat: true, hood: true } };
    expect(saveTrip(rain, storage)).toBe(true);
    expect(loadTrip('winter_cold', storage)).toEqual(rain);
  });
  it('muffles rain under a hood while retaining indoor and umbrella precedence', () => {
    const outdoors = { outdoors: true, raining: true, umbrella: false, muted: false };
    expect(ambienceLevels({ ...outdoors, hood: true }).rainCutoff).toBeLessThan(ambienceLevels(outdoors).rainCutoff);
    expect(ambienceLevels({ ...outdoors, hood: true, umbrella: true }).rainCutoff).toBe(2500);
    expect(ambienceLevels({ ...outdoors, hood: true, outdoors: false }).rainCutoff).toBe(1200);
  });
});
