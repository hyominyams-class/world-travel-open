import { createContext } from 'react';
import type { Locale } from './catalog';
export const LocaleContext = createContext<{ locale: Locale; languageChosen: boolean; setLocale(locale: Locale): void } | null>(null);
