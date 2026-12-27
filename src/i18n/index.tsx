import { LocaleContext } from './context';
import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { resolveLocale, translate, type Locale, type MessageKey, type MessageParams, type MessageRef, type LocalizedText } from './catalog';
import { hasChosenLanguage } from './languageChoice';
export * from './catalog';
export const LOCALE_STORAGE_KEY = 'seoul.locale';
export const LOCALE_CHOSEN_STORAGE_KEY = 'seoul.locale.chosen';
const languageNames: Record<Locale, string> = { ko: '한국어', en: 'English', es: 'Español' };
function initialLocale(): Locale {
  let saved: string | null = null;
  try { saved = localStorage.getItem(LOCALE_STORAGE_KEY); } catch { /* Private browsing: keep selection in memory. */ }
  return resolveLocale(saved, typeof navigator === 'undefined' ? [] : navigator.languages);
}
// A separate context module keeps provider and consumers aligned during catalog hot reloads.
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, updateLocale] = useState<Locale>(initialLocale);
  const [languageChosen, setLanguageChosen] = useState(() => {
    try {
      return hasChosenLanguage(localStorage.getItem(LOCALE_STORAGE_KEY), localStorage.getItem(LOCALE_CHOSEN_STORAGE_KEY));
    } catch { return false; }
  });
  const setLocale = useCallback((choice: Locale) => {
    updateLocale(choice);
    setLanguageChosen(true);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, choice);
      localStorage.setItem(LOCALE_CHOSEN_STORAGE_KEY, 'true');
    } catch { /* Keep the explicit choice for this session when storage is blocked. */ }
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      // Keep browser-derived defaults distinct from migrated or explicit choices after reload.
      localStorage.setItem(LOCALE_CHOSEN_STORAGE_KEY, String(languageChosen));
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch { /* UI still switches when storage is unavailable. */ }
  }, [locale, languageChosen]);
  return <LocaleContext.Provider value={{ locale, languageChosen, setLocale }}>{children}</LocaleContext.Provider>;
}
export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale requires LocaleProvider');
  return {
    ...value,
    t: (key: MessageKey, params?: MessageParams) => translate(value.locale, key, params),
    content: (text: LocalizedText | MessageRef) => 'key' in text
      ? translate(value.locale, text.key, text.params)
      : text[value.locale] || text.en || text.ko,
  };
}
export function LanguageSwitcher({ onSelect }: { onSelect?(): void } = {}) {
  const { locale, setLocale } = useLocale();
  return <div className="language-switcher" role="group" aria-label="한국어 / English / Español">
    {(['ko', 'en', 'es'] as const).map(id => <button key={id} type="button" lang={id}
      aria-pressed={locale === id} onClick={() => { setLocale(id); onSelect?.(); }}>{languageNames[id]}</button>)}
  </div>;
}
