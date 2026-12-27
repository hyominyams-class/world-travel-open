import { describe, expect, it } from 'vitest';
import { messages, resolveLocale, translate, type Locale } from '../src/i18n/catalog';
import { interactionLabel } from '../src/i18n/journey';
import { hasChosenLanguage } from '../src/i18n/languageChoice';

describe('localization contract', () => {
  it('preserves legacy saved language choices so arrival guides are not blocked', () => {
    for (const locale of ['ko', 'en', 'es']) {
      expect(hasChosenLanguage(locale, null)).toBe(true);
      expect(hasChosenLanguage(locale, 'true')).toBe(true);
    }
  });
  it('keeps an unconfirmed browser default unconfirmed across reloads', () => {
    expect(hasChosenLanguage(null, null)).toBe(false);
    expect(hasChosenLanguage('es', 'false')).toBe(false);
    expect(hasChosenLanguage('invalid', 'true')).toBe(false);
    expect(hasChosenLanguage(null, 'true')).toBe(false);
    expect(hasChosenLanguage('ko', 'invalid')).toBe(false);
  });
  it('prefers saved choice, accepts regional languages, and falls back to English', () => {
    expect(resolveLocale('es', ['ko-KR'])).toBe('es');
    expect(resolveLocale(null, ['fr-FR', 'es-MX', 'en-US'])).toBe('es');
    expect(resolveLocale('invalid', ['ko-KR'])).toBe('ko');
    expect(resolveLocale(null, ['fr-FR'])).toBe('en');
    expect(resolveLocale(null, [])).toBe('en');
  });
  it('requires nonempty translations and matching placeholders in all locales', () => {
    for (const row of Object.values(messages)) {
      const tokens = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
      expect(row).toHaveLength(3);
      for (const value of row) {
        expect(value.trim().length).toBeGreaterThan(0);
        expect(tokens(value)).toEqual(tokens(row[0]));
      }
    }
  });
  it('interpolates values as plain text without interpreting replacement patterns', () => {
    expect(translate('es', 'journey.next', { distance: 12 })).toBe('Próxima parada · 12 m');
    expect(translate('en', 'travel.to', { place: '$& <Seoul>' })).toBe('Go to $& <Seoul>');
  });
  it('localizes the same interaction without changing its game data', () => {
    const item = { id: 'board', action: 'weather-board' as const, label: '기존 안내', position: [0, 0, 0], radius: 3 };
    const original = structuredClone(item);
    const labels = (['ko', 'en', 'es'] as Locale[]).map(locale => interactionLabel(locale, item));
    expect(new Set(labels).size).toBe(3);
    expect(item).toEqual(original);
    expect(interactionLabel('es', { ...item, targetZone: 'cafe' })).toBe('Ir a Cafetería Sanchaek');
    expect(interactionLabel('en', { ...item, labelMessage: { key: 'common.close' } })).toBe('Close');
  });
});
