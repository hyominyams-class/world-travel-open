import { useEffect, useRef } from 'react';
import { BookOpen, X } from 'lucide-react';
import { useLocale, type MessageKey } from '../i18n';
import { isNewWeatherTrip, type LifeState } from './state';
import '../travel/reading.css';
import { lifeWeather, type LifeWeatherFrame, type WeatherExplanation, type WeatherProfile } from './weather';

export function WeatherMeter({ frame }: { frame: Pick<LifeWeatherFrame, 'temperatureC' | 'humidityPct'> }) {
  const { locale, t } = useLocale();
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const humidity = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  return <dl className="life-weather-meter">
    <div><dt>{t('life.meter.outdoor')}</dt><dd><span>{number.format(frame.temperatureC)}</span><small>°C</small></dd></div>
    <div><dt>{t('life.meter.humidity')}</dt><dd><span>{humidity.format(frame.humidityPct)}</span><small>%</small></dd></div>
  </dl>;
}

export function QuestIntroduction({ state, onClose, thirdPerson=false }: { state: LifeState; onClose(): void; thirdPerson?:boolean }) {
  const { t, locale } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.showModal();
    return () => { queueMicrotask(() => { const target = previous instanceof HTMLElement && previous.isConnected && previous !== document.body ? previous : document.getElementById('life-quest-launcher'); target?.focus({ preventScroll: true }); }); };
  }, []);
  return <dialog ref={dialog} className="life-introduction life-reading" lang={locale} aria-labelledby="life-intro-title" aria-describedby="life-intro-copy" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><span className="life-guide-identity"><BookOpen size={19} aria-hidden="true" />{t('life.guide.role')}</span><button autoFocus type="button" className="life-icon" aria-label={t('common.close')} onClick={onClose}><X size={20} /></button></header>
    <h2 id="life-intro-title">{t(`life.scenario.${state.scenario}`)}</h2>
    <p id="life-intro-copy">{t(thirdPerson?`third.guide.${state.scenario}`:`life.guide.${state.scenario}`)}</p>
    <WeatherMeter frame={lifeWeather(state)} />
    <p className="life-weather-provenance">{t('life.weather.curated')}</p>
    <button type="button" className="life-primary" onClick={onClose}>{t(state.stage === 'home_forecast' ? 'life.guide.confirm' : 'life.guide.continue')}</button>
  </dialog>;
}

export function WeatherDetails({ state, onClose }: { state: LifeState; onClose(): void }) {
  const { t, locale } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.showModal();
    return () => { queueMicrotask(() => { const target = previous instanceof HTMLElement && previous.isConnected && previous !== document.body ? previous : document.getElementById('life-quest-launcher'); target?.focus({ preventScroll: true }); }); };
  }, []);
  return <dialog ref={dialog} className="life-introduction life-reading" lang={locale} aria-labelledby="life-meter-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id="life-meter-title">{t('life.meter.title')}</h2><button autoFocus type="button" className="life-icon" aria-label={t('common.close')} onClick={onClose}><X size={20} /></button></header>
    <WeatherMeter frame={lifeWeather(state)} /><p>{t('life.weather.sourceDetail')}</p>
  </dialog>;
}

function Note({ entry, scenario }: { entry: WeatherExplanation; scenario: LifeState['scenario'] }) {
  const { locale, t } = useLocale();
  const numeric = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(Date.UTC(2026, 8, 12, 0, entry.minute - 540)));
  const profile: WeatherProfile = isNewWeatherTrip(scenario) ? scenario as WeatherProfile : scenario === 'autumn' ? 'autumn_cool' : scenario === 'summer' ? 'summer_shower' : 'autumn_cool';
  const copy: MessageKey = entry.id === 'after_shower' ? 'life.note.afterShower' : entry.id === 'weather_change' && scenario === 'summer_shower' ? 'life.note.shower' : `life.climate.${profile}`;
  return <li><header><strong>{t(`life.weather.note.${entry.id}`)}</strong><time>{time}</time></header>
    <p>{t('life.meter.reading', { temperature: numeric.format(entry.temperatureC), humidity: numeric.format(entry.humidityPct) })}</p>
    {isNewWeatherTrip(scenario) && <p>{t(copy)}</p>}
  </li>;
}

export function WeatherGuidance({ state }: { state: LifeState }) {
  const { t } = useLocale();
  if (!isNewWeatherTrip(state.scenario)) return null;
  const latest = state.explanations.at(-1);
  const key: MessageKey = latest?.id === 'after_shower' ? 'life.note.afterShower'
    : latest?.id === 'weather_change' && state.scenario === 'summer_shower' ? 'life.note.shower'
    : `life.climate.${state.scenario as WeatherProfile}`;
  return <p className="life-weather-guidance life-reading">{t(key)}</p>;
}

export function WeatherNotes({ state, onRead }: { state: LifeState; onRead(): void }) {
  const { t } = useLocale();
  return <details className="life-weather-notes life-reading" onToggle={event => { if (event.currentTarget.open) onRead(); }}>
    <summary>{t('life.weather.journal')}{state.explanations.some(e => !e.seen) && <span className="life-unread-dot" aria-label={t('life.quest.unread')} />}</summary>
    <ol>{state.explanations.map(entry => <Note key={entry.id} entry={entry} scenario={state.scenario} />)}</ol>
    <details className="life-climate-source"><summary>{t('life.climate.more')}</summary><p>{t('life.weather.sourceDetail')}</p><a href="https://www.weather.go.kr/w/climate/statistics/korea.do" target="_blank" rel="noreferrer">{t('life.climate.source')}</a>{state.scenario === 'monsoon_day' && <a href="https://data.kma.go.kr/climate/rainySeason/selectRainySeasonList.do" target="_blank" rel="noreferrer">{t('life.climate.monsoonSource')}</a>}</details>
    {state.explanations.some(e => !e.seen) && <button type="button" className="life-secondary" onClick={onRead}>{t('life.weather.readNotes')}</button>}
  </details>;
}
