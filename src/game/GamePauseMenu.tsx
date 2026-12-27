import { useEffect, useRef } from 'react';
import { ArrowLeft, Images, Play, X } from 'lucide-react';
import { LanguageSwitcher, useLocale } from '../i18n';
import { GraphicsQualityControl } from '../life/GraphicsQualityControl';
import type { GraphicsQuality } from '../life/graphicsQuality';
import { type PlayerAvatarId } from '../life/playerAvatar';

export function GamePauseMenu({ onResume, onExit, onAlbum, quality, onQuality, avatar, onAvatar }: { onResume(): void; onExit(): void; onAlbum(): void;quality:GraphicsQuality;onQuality(value:GraphicsQuality):void;avatar:PlayerAvatarId;onAvatar(value:PlayerAvatarId):void }) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.showModal();
    return () => { queueMicrotask(() => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); }); };
  }, []);
  return <dialog ref={dialog} className="game-pause-menu" aria-labelledby="game-pause-title" onCancel={event => { event.preventDefault(); onResume(); }}>
    <header><span className="game-eyebrow">{t('game.name')}</span><button type="button" className="game-icon-button" aria-label={t('common.close')} onClick={onResume}><X size={20} /></button></header>
    <h2 id="game-pause-title">{t('game.pause.title')}</h2>
    <button autoFocus type="button" className="game-button game-button-primary" onClick={onResume}><Play size={18} />{t('life.action.resume')}</button>
    <button type="button" className="game-button game-button-secondary" onClick={onAlbum}><Images size={18} />{t('life.action.gallery')}</button>
    <button type="button" className="game-button game-button-secondary" onClick={onExit}><ArrowLeft size={18} />{t('game.pause.scenarios')}</button>
    <div className="game-pause-languages"><p>{t('game.language')}</p><LanguageSwitcher /></div>
    <GraphicsQualityControl value={quality} onChange={onQuality} />
    <a href="/assets/life/ATTRIBUTION.md" target="_blank" rel="noreferrer">{t('life.sources')}</a>
    <p className="game-controls-hint">{t('life.firstPerson.controls')}</p>
  </dialog>;
}
