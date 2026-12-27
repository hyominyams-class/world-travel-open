import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Backpack, BookOpen, Camera, Check, ChevronDown, ChevronUp, CloudSun, Coffee, Footprints, Home, X } from 'lucide-react';
import { useLocale } from '../i18n';
import type { LifeReadout } from './LifeScene';
import { isQuestMovement, type HudQuest, type QuestSymbol } from './questHudPresentation';

const symbols = { weather: CloudSun, bag: Backpack, book: BookOpen, walk: Footprints, photo: Camera, drink: Coffee, home: Home } satisfies Record<QuestSymbol, typeof Backpack>;

export function QuestHud({ quest, readout, disabled, distance, onAction, onClose, onJournal, onFocus, onExpandedChange }: {
  quest: HudQuest; readout: LifeReadout; disabled: boolean; distance?: string;
  onAction(): void; onClose(): void; onJournal(): void; onFocus(): void;
  onExpandedChange?(expanded: boolean): void;
}) {
  const { t } = useLocale();
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 700px), (max-height: 550px)').matches);
  const [arrived, setArrived] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const lastQuest = useRef(quest.id);
  const lastPosition = useRef<{ id: string; point: number[] } | null>(null);
  const Icon = symbols[quest.symbol];

  useEffect(() => {
    if (lastQuest.current === quest.id) return;
    lastQuest.current = quest.id;
    lastPosition.current = null;
    setCompact(window.matchMedia('(max-width: 700px), (max-height: 550px)').matches);
    setArrived(true);
    const timer = window.setTimeout(() => setArrived(false), 1800);
    return () => clearTimeout(timer);
  }, [quest.id]);

  useEffect(() => { onExpandedChange?.(!compact); }, [compact, onExpandedChange]);
  useEffect(() => () => onExpandedChange?.(false), [onExpandedChange]);
  useEffect(() => { const media=window.matchMedia('(max-width: 700px), (max-height: 550px)'); const resize=()=>setCompact(media.matches); media.addEventListener('change',resize); return()=>media.removeEventListener('change',resize); }, []);
  useEffect(() => { if(window.matchMedia('(max-width: 700px), (max-height: 550px)').matches) panel.current?.querySelector<HTMLButtonElement>(compact?'.quest-hud-expand':'.quest-hud-collapse')?.focus({preventScroll:true}); }, [compact]);

  useEffect(() => {
    if (!readout.ready || !readout.settled) { lastPosition.current = null; return; }
    const previous = lastPosition.current;
    lastPosition.current = { id: quest.id, point: [...readout.position] };
    if (previous?.id === quest.id && isQuestMovement(previous.point, readout.position)
      && !panel.current?.contains(document.activeElement)) setCompact(true);
  }, [readout.position, readout.ready, readout.settled, quest.id]);

  return <aside id="life-guide" ref={panel} className={`quest-hud${compact ? ' quest-hud-compact' : ''}`} aria-labelledby="quest-hud-title" data-quest-id={quest.id} data-mode={compact ? 'compact' : 'expanded'} onClick={event=>{if(!compact&&window.matchMedia('(max-width: 700px), (max-height: 550px)').matches&&!(event.target as Element).closest('button'))setCompact(true);}}>
    <div className="quest-hud-corners" aria-hidden="true"><i /><i /><i /><i /></div>
    {compact ? <div className="quest-hud-compact-row">
      <button type="button" className="quest-hud-expand" onClick={() => setCompact(false)} aria-expanded="false" aria-label={t('life.hud.expand', { quest: t(quest.title) })}>
        <Icon size={21} aria-hidden="true" /><span id="quest-hud-title">{t(quest.title)}</span><ChevronDown size={17} aria-hidden="true" />
      </button>
      <button type="button" className="quest-hud-icon" onClick={onClose} aria-label={t('life.quest.close')}><X size={18} /></button>
    </div> : <>
      <header className="quest-hud-header">
        <span>{arrived && <Check size={15} aria-hidden="true" />}{t(arrived ? 'life.hud.next' : 'life.hud.new')}</span>
        <div><button type="button" className="quest-hud-icon quest-hud-collapse" onClick={() => setCompact(true)} aria-label={t('life.hud.collapse')} aria-expanded="true"><ChevronUp size={17} /></button><button type="button" className="quest-hud-icon" onClick={onClose} aria-label={t('life.quest.close')}><X size={21} /></button></div>
      </header>
      <div className="quest-hud-message" key={quest.id}>
        <h2 id="quest-hud-title">{t(quest.title)}</h2>
        <p>{t(quest.dialogue)}</p>
      </div>
      <footer className="quest-hud-action-row">
        <button type="button" className="quest-hud-symbol" onClick={onJournal} aria-label={t('life.hud.journal')} title={t('life.hud.journal')}><Icon size={36} strokeWidth={1.35} /></button>
        <button type="button" className="quest-hud-action" onClick={onAction} disabled={disabled || quest.waiting}>
          <span className="quest-hud-enter" aria-hidden="true">↵</span><span>{t(quest.action)}</span>
        </button>
      </footer>
      {distance && <button type="button" className="quest-hud-distance" onClick={onFocus}><Footprints size={14} aria-hidden="true" />{distance}</button>}
    </>}
  </aside>;
}

export function HudJournal({ children, onClose }: { children: ReactNode; onClose(): void }) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.showModal();
    return () => { queueMicrotask(() => {
      const target = previous instanceof HTMLElement && previous.isConnected ? previous : document.getElementById('life-quest-launcher');
      target?.focus({ preventScroll: true });
    }); };
  }, []);
  return <dialog ref={dialog} className="hud-journal" aria-labelledby="hud-journal-title" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.currentTarget === event.target) onClose(); }}>
    <header><div><BookOpen size={18} aria-hidden="true" /><h2 id="hud-journal-title">{t('life.hud.journal')}</h2></div><button autoFocus type="button" className="quest-hud-icon" onClick={onClose} aria-label={t('common.close')}><X size={21} /></button></header>
    <div className="hud-journal-content">{children}</div>
  </dialog>;
}
