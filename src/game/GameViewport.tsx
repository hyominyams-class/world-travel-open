import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Smartphone } from 'lucide-react';
import { useLocale } from '../i18n';
import { enterGameFullscreen } from './fullscreen';
import './viewport.css';

const LandscapeBlocked = createContext(false);
export const useLandscapeBlocked = () => useContext(LandscapeBlocked);
const portraitQuery = '(any-pointer: coarse) and (orientation: portrait)';

/** Keep the running scene mounted while a phone/tablet is turned upright. */
export function GameViewport({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const [portrait, setPortrait] = useState(() => matchMedia(portraitQuery).matches);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const query = matchMedia(portraitQuery);
    const update = () => setPortrait(query.matches);
    query.addEventListener('change', update);
    document.documentElement.classList.add('game-viewport');
    // A fresh navigation may already have activation (installed app/browser dependent).
    // Otherwise retry during a real gesture, including direct /play and reloads.
    let entered = !!document.fullscreenElement;
    const request = () => { if (!entered) void enterGameFullscreen().then(ok => { if (ok) entered = true; }); };
    const key = (event: KeyboardEvent) => { if (event.key !== 'Escape' && !event.metaKey && !event.ctrlKey && !event.altKey) request(); };
    request();
    document.addEventListener('pointerup', request, true);
    document.addEventListener('click', request, true);
    document.addEventListener('keydown', key, true);
    return () => {
      query.removeEventListener('change', update);
      document.removeEventListener('pointerup', request, true);
      document.removeEventListener('click', request, true);
      document.removeEventListener('keydown', key, true);
      document.documentElement.classList.remove('game-viewport', 'game-portrait');
      try { screen.orientation?.unlock?.(); } catch { /* Unsupported orientation API. */ }
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('game-portrait', portrait);
    if (portrait) {
      if (document.pointerLockElement) document.exitPointerLock();
      dialog.current?.showModal();
    } else dialog.current?.close();
    if (!portrait) return;
    // Language/loading dialogs can become ready after this guide opens.
    const observer = new MutationObserver(records => {
      if (records.some(record => record.target instanceof HTMLDialogElement && record.target !== dialog.current && record.target.open)) {
        dialog.current?.close(); dialog.current?.showModal();
      }
    });
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    return () => observer.disconnect();
  }, [portrait]);
  return <LandscapeBlocked.Provider value={portrait}>
    <div className="game-viewport-content" inert={portrait}>{children}</div>
    <dialog ref={dialog} className="game-rotate-dialog" aria-labelledby="game-rotate-title" aria-describedby="game-rotate-copy" onKeyDown={event => { if (event.key !== 'Tab') event.stopPropagation(); }} onCancel={event => event.preventDefault()}>
      <Smartphone size={48} aria-hidden="true" />
      <h1 id="game-rotate-title">{t('game.rotate.title')}</h1>
      <p id="game-rotate-copy">{t('game.rotate.copy')}</p>
      <button type="button" onClick={() => void enterGameFullscreen()}>{t('game.rotate.action')}</button>
    </dialog>
  </LandscapeBlocked.Provider>;
}
