import { scenarios, type Scenario } from '../life/state';

export type GameRoute =
  | { kind: 'title' | 'login' | 'scenarios' | 'studio' | 'world' }
  | { kind: 'play'; scenario: Scenario };

/** Old inspection URLs continue to open the studio, never the live game. */
export function readGameRoute(url: URL): GameRoute {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (path === '/studio' || path.startsWith('/studio/')) return { kind: 'studio' };
  if (path === '/login') return { kind: 'title' };
  if (path === '/play') return { kind: 'world' };
  if (path === '/scenarios') return { kind: 'scenarios' };
  if (path.startsWith('/play/')) {
    const id = path.slice(6);
    return scenarios.includes(id as Scenario) ? { kind: 'play', scenario: id as Scenario } : { kind: 'scenarios' };
  }
  if (path === '/' && url.searchParams.has('scene')) return { kind: 'studio' };
  return { kind: 'title' };
}

/**
 * A page load that lands directly on the travel game (a typed or shared `/play`
 * link, or a refresh) goes to the title so every trip starts from the library.
 * Local QA runs keep direct entry with `?qa`.
 */
export function readInitialGameRoute(url: URL, localQa = false): GameRoute {
  const route = readGameRoute(url);
  return route.kind === 'world' && !localQa ? { kind: 'title' } : route;
}

export const playPath = (scenario: Scenario) => `/play/${scenario}`;

export const studioTabs = ['life', 'cafe-study', 'journey', 'city', 'board', 'references', 'materials', 'weather', 'map'] as const;
export type StudioTab = typeof studioTabs[number];
export function readStudioTab(url: URL): StudioTab {
  const scene = url.searchParams.get('scene');
  if (scene === 'cafe-v2') return 'cafe-study';
  if (scene?.startsWith('cityhall')) return 'city';
  return studioTabs.includes(scene as StudioTab) ? scene as StudioTab : 'life';
}
