import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useLocale } from './i18n';
import { readGameRoute, readInitialGameRoute } from './game/routes';
import { GameExperience } from './game/GameExperience';
import './game/game.css';
import { GameViewport } from './game/GameViewport';

const StudioApp = lazy(() => import('./StudioApp'));

export default function App() {
  const { locale, t } = useLocale();
  const [route, setRoute] = useState(() => {
    const url = new URL(location.href);
    const localQa = import.meta.env.DEV || (['127.0.0.1', 'localhost'].includes(url.hostname) && url.searchParams.has('qa'));
    const initial = readInitialGameRoute(url, localQa);
    if (initial.kind === 'title' && readGameRoute(url).kind === 'world') history.replaceState(null, '', '/');
    return initial;
  });
  const navigate = useCallback((path: string) => {
    history.pushState(null, '', path);
    setRoute(readGameRoute(new URL(location.href)));
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);
  useEffect(() => {
    const pop = () => setRoute(readGameRoute(new URL(location.href)));
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => {
    document.title = route.kind === 'studio' ? `${t('game.name')} · ${t('game.studio.title')}` : (route.kind === 'title'||route.kind === 'world') ? t('travel.title') : route.kind === 'play' ? t('game.name') : `${t('game.name')} · ${t(`game.page.${route.kind}`)}`;
    const description = t('travel.meta.description');
    for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      document.querySelector<HTMLMetaElement>(selector)?.setAttribute('content', description);
    }
    for (const selector of ['meta[property="og:image:alt"]', 'meta[name="twitter:image:alt"]']) {
      document.querySelector<HTMLMetaElement>(selector)?.setAttribute('content', t('travel.meta.imageAlt'));
    }
    document.querySelector<HTMLMetaElement>('meta[property="og:locale"]')?.setAttribute('content', {ko: 'ko_KR', en: 'en_US', es: 'es_ES'}[locale]);
  }, [locale, route.kind]);
  if (route.kind === 'studio') return <Suspense fallback={<div className="game-loading" role="status">{t('game.loadingStudio')}</div>}><StudioApp /></Suspense>;
  return <GameViewport><GameExperience route={route} navigate={navigate} /></GameViewport>;
}
