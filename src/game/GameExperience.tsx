import {enterGameFullscreen} from './fullscreen';
import { TravelTitle, travelStorage } from '../travel/TravelEntry';
import { PlaceLoadingScreen } from '../travel/PlaceLoadingScreen';
import { loadLoadingTipIndex } from '../travel/loadingTips';
import { currentPlace, loadTravel } from '../travel/state';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, CloudRain, Leaf, MapPin, Mountain, Snowflake, CloudSunRain, UserRound } from 'lucide-react';
import { useLocale, type MessageKey } from '../i18n';
import { loadTrip, newTrip, stagePlace, type LifeState, type Scenario } from '../life/state';
import { lifeWeather, weatherProfiles, type WeatherProfile } from '../life/weather';
import { gameStorage, hasOutingProgress, prepareOuting } from './session';
import { playPath, type GameRoute } from './routes';

const TravelPage = lazy(() => import('../travel/TravelPage'));
const LifePage = lazy(() => import('../life/LifePage'));
const artRoot = '/assets/game-entry/';
const weatherIcons = { summer_shower: CloudSunRain, autumn_cool: Leaf, winter_cold: Snowflake, monsoon_day: CloudRain };

function EntryHeader({ back, onBack }: { back?: boolean; onBack(): void }) {
  const { t } = useLocale();
  return <header className="game-entry-header">
    <button type="button" className={back ? 'game-back-button' : 'game-wordmark'} onClick={onBack} aria-label={t(back ? 'game.back' : 'game.backToTitle')}>
      {back ? <ArrowLeft size={20} /> : <Mountain size={25} />}<span>{t(back ? 'game.back' : 'game.name')}</span>
    </button>
  </header>;
}

function RestartDialog({ onCancel, onStart }: { onCancel(): void; onStart(): void }) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.showModal();
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className="game-pause-menu" aria-labelledby="game-restart-title" aria-describedby="game-restart-copy" onCancel={event => { event.preventDefault(); onCancel(); }}>
    <h2 id="game-restart-title">{t('game.restart.title')}</h2><p id="game-restart-copy">{t('game.restart.copy')}</p>
    <button type="button" className="game-button game-button-primary" onClick={onStart}>{t('game.fresh')}<ArrowRight size={18} /></button>
    <button autoFocus type="button" className="game-button game-button-secondary" onClick={onCancel}>{t('game.cancel')}</button>
  </dialog>;
}

export function GameExperience({ route, navigate }: { route: GameRoute; navigate(path: string): void }) {
  const { locale, t } = useLocale();
  const [selected, setSelected] = useState<WeatherProfile>('summer_shower');
  const [memories, setMemories] = useState<Partial<Record<Scenario, LifeState>>>({});
  const [launch, setLaunch] = useState<LifeState>();
  const [confirmFresh, setConfirmFresh] = useState(false);
  const [artFailed, setArtFailed] = useState(false);
  const radioButtons = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    setConfirmFresh(false); setArtFailed(false);
    if (route.kind !== 'play') setLaunch(undefined);
  }, [route.kind]);
  const checkpoint = useCallback((state: LifeState) => setMemories(previous => previous[state.scenario] === state ? previous : { ...previous, [state.scenario]: state }), []);
  const savedTrip = (id: Scenario) => memories[id] ?? loadTrip(id, gameStorage());
  const start = (id: Scenario, fresh = false) => {
    void enterGameFullscreen();
    const state = prepareOuting(id, fresh, gameStorage(), memories[id]);
    setLaunch(state); setMemories(previous => ({ ...previous, [id]: state }));
    setConfirmFresh(false); navigate(playPath(id));
  };
  const leave = (state: LifeState) => {
    setMemories(previous => ({ ...previous, [state.scenario]: state }));
    if (weatherProfiles.includes(state.scenario as WeatherProfile)) setSelected(state.scenario as WeatherProfile);
    navigate('/scenarios');
  };
  if (route.kind === 'world') {
    const travel = loadTravel(travelStorage());
    const destinationKey: MessageKey = travel.mode === 'hub' ? 'travel.library' : `life.place.${currentPlace(travel)}`;
    return <Suspense fallback={<PlaceLoadingScreen destinationKey={destinationKey} tipIndex={loadLoadingTipIndex()} />}><TravelPage navigate={navigate}/></Suspense>;
  }
  if (route.kind === 'title') return <TravelTitle navigate={navigate}/>;
  if (route.kind === 'play') return <main className="game-play">
    <Suspense fallback={<div className="game-loading" role="status"><Mountain size={34} /><p>{t('game.loading')}</p></div>}>
      <LifePage key={route.scenario} presentation="game" initialTrip={launch?.scenario === route.scenario ? launch : savedTrip(route.scenario)} onExit={leave} onCheckpoint={checkpoint} />
    </Suspense>
  </main>;

  if (route.kind === 'login') return <main className="game-shell game-login-page">
    <div className="game-backdrop" aria-hidden="true">{!artFailed && <img key="login-art" src={`${artRoot}seoul-login-v1.png`} alt="" fetchPriority="high" onError={() => setArtFailed(true)} />}<div className="game-backdrop-shade" /></div>
    <EntryHeader back onBack={() => navigate('/')} />
    <section className="game-login-panel" aria-labelledby="game-login-title">
      <p className="game-eyebrow">{t('game.login.eyebrow')}</p>
      <h1 id="game-login-title">{t('game.login.title')}</h1>
      <p className="game-login-copy">{t('game.login.copy')}</p>
      <div className="game-login-actions">
        <button type="button" className="game-button game-button-primary" onClick={() => navigate('/scenarios')}><UserRound size={19} />{t('game.login.button')}<ArrowRight size={19} /></button>
        <button type="button" className="game-button game-button-secondary" onClick={() => navigate('/scenarios')}>{t('game.login.guest')}<ChevronRight size={19} /></button>
      </div>
      <p className="game-local-note">{t('game.login.local')}</p>
    </section>
    <footer className="game-entry-footer"><span><MapPin size={14} />{t('game.setting')}</span><span>{t('game.name')}</span></footer>
  </main>;

  const chosen = savedTrip(selected);
  const hasSave = hasOutingProgress(chosen);
  const frame = lifeWeather(newTrip(selected));
  const SelectedIcon = weatherIcons[selected];
  const legacy = (['summer', 'autumn', 'city'] as const).map(id => savedTrip(id)).filter(hasOutingProgress);
  return <main className="game-shell game-scenarios-page">
    <EntryHeader back onBack={() => navigate('/login')} />
    <section className="game-scenarios-content" aria-labelledby="game-scenarios-title">
      <div className="game-scenarios-heading"><p className="game-eyebrow">{t('game.scenarios.eyebrow')}</p><h1 id="game-scenarios-title">{t('game.scenarios.title')}</h1><p>{t('game.scenarios.copy')}</p></div>
      <button type="button" className="game-button game-button-primary journey-start" onClick={()=>start('korea_journey')}><BookOpen size={22}/><span><strong>{t('life.scenario.korea_journey')}</strong><small>{t('journey.kr.route')}</small></span><ArrowRight size={20}/></button>
      <div className="game-scenario-grid" role="radiogroup" aria-labelledby="game-scenarios-title" onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const direction = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? 3 : (weatherProfiles.indexOf(selected) + direction + 4) % 4;
        setSelected(weatherProfiles[index]); radioButtons.current[index]?.focus();
      }}>
        {weatherProfiles.map((id, index) => {
          const Icon = weatherIcons[id]; const current = savedTrip(id); const saved = hasOutingProgress(current);
          return <button ref={el => { radioButtons.current[index] = el; }} key={id} type="button" role="radio" aria-checked={selected === id} tabIndex={selected === id ? 0 : -1} className={`game-scenario-card game-scenario-${id}`} onClick={() => setSelected(id)} aria-labelledby={`scenario-name-${id}`} aria-describedby={`scenario-copy-${id}`}>
            <div className="game-scenario-art" aria-hidden="true"><img src={`${artRoot}seoul-scenarios-v1.png`} alt="" style={{ '--panel': index } as CSSProperties} /><span className="game-scenario-weather"><Icon size={19} /></span>{selected === id && <span className="game-selection-check"><Check size={17} /></span>}</div>
            <div className="game-scenario-copy"><span className="game-scenario-route">{t(`game.scenario.${id}.route`)}</span><h2 id={`scenario-name-${id}`}>{t(`game.scenario.${id}`)}</h2><p id={`scenario-copy-${id}`}>{t(`game.scenario.${id}.copy`)}</p><span className="game-save-status">{saved ? <Check size={12} /> : <span className="game-small-dot" />}{t(saved ? current.stage === 'home_end' ? 'game.complete' : 'game.saved' : 'game.new')}</span></div>
          </button>;
        })}
      </div>
      {legacy.length > 0 && <details className="game-legacy"><summary>{t('game.legacy')}</summary>{legacy.map(state => <button type="button" key={state.scenario} onClick={() => start(state.scenario)}>{t(`life.scenario.${state.scenario}`)}<ArrowRight size={15} /></button>)}</details>}
    </section>
    <div className="game-start-bar">
      <div className="game-chosen-summary"><SelectedIcon size={28} /><div><small>{t(hasSave ? 'game.continue' : 'game.selected')}</small><strong>{hasSave ? t('game.progress', { place: t(`life.place.${stagePlace[chosen.stage]}`) }) : t(`game.scenario.${selected}`)}</strong></div></div>
      <div className="game-departure-weather"><span>{t('game.departure')}</span><strong>{new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(frame.temperatureC)}°C <small>· {new Intl.NumberFormat(locale).format(frame.humidityPct)}%</small></strong></div>
      <div className="game-start-actions">{hasSave && <button type="button" className="game-fresh-button" onClick={() => setConfirmFresh(true)}>{t('game.fresh')}</button>}<button type="button" className="game-button game-button-primary" onClick={() => start(selected)}>{t(hasSave ? 'game.continue' : 'game.start')}<ArrowRight size={20} /></button></div>
    </div>
    {confirmFresh && <RestartDialog onCancel={() => setConfirmFresh(false)} onStart={() => start(selected, true)} />}
  </main>;
}
