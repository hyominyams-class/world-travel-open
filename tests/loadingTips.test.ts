import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { translate, type Locale } from '../src/i18n/catalog';
import { loadLoadingTipIndex, loadingTips, nextLoadingTipIndex } from '../src/travel/loadingTips';

it('pairs distinct shipped city images with complete localized geography tips', () => {
  expect(loadingTips).toHaveLength(12);
  expect(new Set(loadingTips.map(item => item.image)).size).toBe(loadingTips.length);
  expect(new Set(loadingTips.map(item => item.weather))).toEqual(new Set(['sun', 'rain', 'cloudy', 'snow']));
  for (const item of loadingTips) {
    expect(existsSync(`public${item.image}`), item.id).toBe(true);
    for (const locale of ['ko', 'en', 'es'] as Locale[]) {
      expect(translate(locale, item.city).trim().length, item.id).toBeGreaterThan(0);
      expect(translate(locale, item.fact).trim().length, item.id).toBeGreaterThan(0);
    }
  }
});

it('keeps the current tip across a reload and wraps after the full set', () => {
  const values = new Map([['travel.loading.tip-index.v1', '0']]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  expect(loadLoadingTipIndex(storage)).toBe(0);
  for (let index = 1; index <= loadingTips.length; index++) {
    expect(nextLoadingTipIndex(storage)).toBe(index % loadingTips.length);
    expect(loadLoadingTipIndex(storage)).toBe(index % loadingTips.length);
  }
});

it('opens a page load on a random city when nothing is stored', () => {
  const first = loadLoadingTipIndex({ getItem: () => null });
  expect(Number.isInteger(first)).toBe(true);
  expect(first).toBeGreaterThanOrEqual(0);
  expect(first).toBeLessThan(loadingTips.length);
});
