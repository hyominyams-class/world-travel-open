import { useEffect, useState } from 'react';
import { ArrowUp, ChevronRight, ChevronsUp, Compass, HeartPulse, Menu } from 'lucide-react';
import { useLocale } from '../i18n';
import { useSecondaryTouchActivation } from './secondaryTouch';
import { WornIcon } from './WornIcon';

const mobileHudQuery = '(any-pointer: coarse), (max-width: 1100px), (max-height: 550px)';

/** Presentation follows the viewport without replacing the running game scene. */
export function useMobileHud() {
  const [mobile, setMobile] = useState(() => matchMedia(mobileHudQuery).matches);
  useEffect(() => {
    const query = matchMedia(mobileHudQuery);
    const update = () => setMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return mobile;
}

export interface MobileStamina { value: number; low: boolean; empty: boolean; rising: boolean; status?: string; worn?: { id: string; label: string }[] }

export function MobileTravelHud({ objective, distance, bearing, onFocus, stamina, onObjective, onMenu, inert }: {
  objective: string; distance?: number; bearing?:number; onFocus?:()=>void; stamina?: MobileStamina; onObjective(): void; onMenu(): void; inert: boolean;
}) {
  const { t, locale } = useLocale();
  const orient=useSecondaryTouchActivation(()=>onFocus?.());
  const menuTouch = useSecondaryTouchActivation(onMenu);
  const objectiveTouch = useSecondaryTouchActivation(onObjective);
  const staminaTouch = useSecondaryTouchActivation(onObjective);
  const percent = stamina && new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.floor(stamina.value));
  return <header className="mobile-travel-hud" inert={inert}>
    <div className="mobile-hud-lead">
    <button className="mobile-hud-objective" {...objectiveTouch} aria-haspopup="dialog" aria-label={t('travel.mobile.objective', { objective })}>
      <Compass size={18} aria-hidden="true" />
      <h1>{objective}</h1>
      {distance !== undefined && <span className="mobile-hud-distance">{new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(distance)} m</span>}
      <ChevronRight size={16} aria-hidden="true" />
    </button>
    {distance!==undefined&&bearing!==undefined&&onFocus&&<button className="travel-icon field-orient" {...orient}
     aria-label={t('travel.mobile.direction',{distance:new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(distance)})}>
     <ArrowUp size={24} aria-hidden="true" style={{transform:`rotate(${bearing}rad)`}}/>
    </button>}
    {stamina && <button className={'mobile-hud-stamina' + (stamina.empty ? ' is-empty' : stamina.low ? ' is-low' : '') + (stamina.status ? ' has-status' : '') + (stamina.worn?.length ? ' has-worn' : '')} {...staminaTouch} aria-haspopup="dialog" aria-label={[t('travel.stamina.now', { percent: percent! }), stamina.status, stamina.worn?.length ? t('travel.worn.title') + ': ' + stamina.worn.map(item => item.label).join(', ') : undefined].filter(Boolean).join(' · ')}>
      <HeartPulse size={18} aria-hidden="true" />
      <span aria-hidden="true"><i style={{ width: stamina.value + '%' }} /></span>
      <b aria-hidden="true">{stamina.rising && <ChevronsUp size={14} />}{percent}%</b>
      {!!stamina.worn?.length && <em className="mobile-hud-worn" aria-hidden="true">{stamina.worn.map(item => <WornIcon key={item.id} id={item.id} size={15} />)}</em>}
      {stamina.status && <small aria-hidden="true">{stamina.status}</small>}
    </button>}
    </div>
    <button className="travel-icon mobile-hud-menu" {...menuTouch} aria-label={t('travel.mobile.menu')} aria-haspopup="dialog"><Menu size={22} /></button>
  </header>;
}
