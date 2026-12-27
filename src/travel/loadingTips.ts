import type { MessageKey } from '../i18n';

export type LoadingTip = {
  id: string;
  image: string;
  mobileImage?: string;
  generated?: boolean;
  city: MessageKey;
  fact: MessageKey;
  weather: 'sun' | 'rain' | 'cloudy' | 'snow';
};

export const loadingTips: readonly LoadingTip[] = [
  { id: 'london-rain', image: '/assets/travel/loading-cities-v2/london-rain.jpg', city: 'travel.loading.city.london', fact: 'travel.loading.tip.london', weather: 'rain' },
  { id: 'aswan-sun', image: '/assets/travel/loading-cities-v2/aswan-sun.jpg', city: 'travel.loading.city.aswan', fact: 'travel.loading.tip.aswan', weather: 'sun' },
  { id: 'singapore-rain', image: '/assets/travel/loading-cities-v2/singapore-rain.jpg', city: 'travel.loading.city.singapore', fact: 'travel.loading.tip.singapore', weather: 'rain' },
  { id: 'seville-sun', image: '/assets/travel/loading-cities-v2/seville-sun.jpg', city: 'travel.loading.city.seville', fact: 'travel.loading.tip.seville', weather: 'sun' },
  { id: 'new-york-sun', image: '/assets/travel/loading-cities-v2/new-york-sun.jpg', city: 'travel.loading.city.newYork', fact: 'travel.loading.tip.newYork', weather: 'sun' },
  { id: 'rio-cloudy', image: '/assets/travel/loading-cities-v2/rio-cloudy.jpg', city: 'travel.loading.city.rio', fact: 'travel.loading.tip.rio', weather: 'cloudy' },
  { id: 'sydney-sun', image: '/assets/travel/loading-cities-v2/sydney-sun.jpg', city: 'travel.loading.city.sydney', fact: 'travel.loading.tip.sydney', weather: 'sun' },
  { id: 'tokyo-rain', image: '/assets/travel/loading-cities-v2/tokyo-rain.jpg', city: 'travel.loading.city.tokyo', fact: 'travel.loading.tip.tokyo', weather: 'rain' },
  { id: 'cape-town-cloudy', image: '/assets/travel/loading-cities-v2/cape-town-cloudy.jpg', city: 'travel.loading.city.capeTown', fact: 'travel.loading.tip.capeTown', weather: 'cloudy' },
  { id: 'mexico-city-sun', image: '/assets/travel/loading-cities-v2/mexico-city-sun.jpg', city: 'travel.loading.city.mexicoCity', fact: 'travel.loading.tip.mexicoCity', weather: 'sun' },
  { id: 'rome-rain', image: '/assets/travel/loading-cities-v2/rome-rain.jpg', city: 'travel.loading.city.rome', fact: 'travel.loading.tip.rome', weather: 'rain' },
  { id: 'quebec-snow', image: '/assets/travel/loading-cities-v2/quebec-snow.jpg', city: 'travel.loading.city.quebec', fact: 'travel.loading.tip.quebec', weather: 'snow' },
];

const STORAGE_KEY = 'travel.loading.tip-index.v1';
// Every page load opens on a random city; later loading screens rotate from there.
let fallbackIndex = Math.floor(Math.random() * loadingTips.length);

type TipStorage = Pick<Storage, 'getItem' | 'setItem'>;

function storage(): TipStorage | null {
  try { return typeof window === 'undefined' ? null : window.sessionStorage; }
  catch { return null; }
}

try { storage()?.setItem(STORAGE_KEY, String(fallbackIndex)); }
catch { /* The in-memory random start still applies. */ }

export function loadLoadingTipIndex(source: Pick<Storage, 'getItem'> | null = storage()): number {
  try {
    const saved = source?.getItem(STORAGE_KEY);
    if (saved !== null && saved !== undefined) {
      const index = Number(saved);
      if (Number.isInteger(index) && index >= 0) return index % loadingTips.length;
    }
  } catch { /* Loading art is optional when storage is blocked. */ }
  return fallbackIndex;
}

export function nextLoadingTipIndex(source: TipStorage | null = storage()): number {
  const next = (loadLoadingTipIndex(source) + 1) % loadingTips.length;
  fallbackIndex = next;
  try { source?.setItem(STORAGE_KEY, String(next)); }
  catch { /* Keep the rotation in memory for this tab. */ }
  return next;
}
