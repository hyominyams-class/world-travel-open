import { useLandscapeBlocked } from '../game/GameViewport';
import {FirstLanguageDialog} from '../i18n/FirstLanguageDialog';
import { scenicSequences } from './cinematics';
import { Component, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, Camera, Check, Compass, Download, Ellipsis, Home, Images, MapPin, Pause, Play, RotateCcw, Umbrella, Volume2, VolumeX, X } from 'lucide-react';
import { useLocale, type Locale, type MessageKey } from '../i18n';
import LifeScene, { type LifeControls, type LifeReadout } from './LifeScene';
import { bookColors, isRaining, loadTrip, newTrip, places, reduceTrip, saveTrip, scenarios, stagePlace, type LifeAction, type LifeState, type Place, type Pose, type Scenario, type Stage } from './state';
import { getDestination, getReturnDestination } from './navigation';
import { loadPhoto, savePhoto } from './photoStore';
import { LifeSoundscape } from './LifeSoundscape';
import { previewWeatherFrame, lifeWeather } from './weather';
import { QuestIntroduction, WeatherMeter, WeatherNotes, WeatherDetails } from './QuestGuide';
import { loadQuestVisibility, saveQuestVisibility } from './questPreferences';
import { nextThirdPerson } from './thirdPersonProgress';
import { currentHudQuest } from './questHudPresentation';
import { HudJournal, QuestHud } from './QuestHud';
import { canWorldInteract, type WorldInteraction } from './worldInteraction';
import { GamePauseMenu } from '../game/GamePauseMenu';
import { GraphicsQualityControl } from './GraphicsQualityControl';
import { loadGraphicsQuality, saveGraphicsQuality, type GraphicsQuality } from './graphicsQuality';
import { loadPlayerAvatar, savePlayerAvatar, type PlayerAvatarId } from './playerAvatar';
import './third-person.css';
import './quest-hud.css';
import './hud-responsive.css';

const LAST_SCENARIO = 'seoul.life.scenario';
const outdoorPlaces = new Set<Place>(['cityhall', 'myeongdong', 'namsan', 'gangnam']);
const views: Record<Place, readonly string[]> = {rw_kigali:['start'],rw_musanze:['start'],rw_kinigi:['start'],ru_tiksi_town:['start'],ru_tiksi_station:['start'],ru_tiksi_tundra:['start'],eg_giza:['start'],eg_siwa:['start'],eg_cairo:['start'],sg_marina:['start'],sg_kampong:['start'],sg_rainforest:['start'],
  gangnam:['street'],
  apartment: ['forecast', 'pack', 'home'], cityhall: ['plaza', 'library', 'shop', 'return'],
  library: ['entrance', 'shelf', 'checkout', 'exit'], convenience: ['aisle', 'display', 'exit'],
  myeongdong: ['street', 'cafe', 'return'], cafe: ['interior', 'counter', 'window'],
  namsan: ['trail', 'tower', 'view'], observatory: ['room', 'down', 'dusk'],
};
const EMPTY_READOUT: LifeReadout = { position: [0, 0, 0], yaw: 0, distance: Infinity, near: false, route: [], fps: 0, ready: false };
function storage(): Storage | null { try { return window.localStorage; } catch { return null; } }
function initialScenario(): Scenario {
  try { const value = storage()?.getItem(LAST_SCENARIO); if (scenarios.includes(value as Scenario)) return value as Scenario; } catch { /* Continue in memory. */ }
  return 'summer_shower';
}
function clockText(minute: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(Date.UTC(2026, 8, 9, 0, Math.floor(minute) - 540)));
}
function placeKey(place: Place): MessageKey { return `life.place.${place}`; }
function viewKey(view: string,place?:Place): MessageKey { return view==='street'&&place==='gangnam'?'life.view.gangnam':`life.view.${view}` as MessageKey; }

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode; reset: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(previous: Readonly<{ reset: string }>) { if (previous.reset !== this.props.reset && this.state.failed) this.setState({ failed: false }); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function MiniMap({ readout }: { readout: LifeReadout }) {
  const { t } = useLocale();
  const clipId = useId();
  const world = readout.map;
  const points = [...readout.route, readout.position].filter(p => p.length >= 3 && p.every(Number.isFinite));
  const xs = points.map(p => p[0]); const zs = points.map(p => p[2]);
  const bounds = world?.walkBounds ?? { minX: Math.min(...xs, -1), maxX: Math.max(...xs, 1), minZ: Math.min(...zs, -1), maxZ: Math.max(...zs, 1) };
  const scale = 110 / Math.max(bounds.maxX - bounds.minX + 16, bounds.maxZ - bounds.minZ + 16, 25);
  const projectXZ = (x: number, z: number) => [63 + (x - (bounds.minX + bounds.maxX) / 2) * scale, 63 + (z - (bounds.minZ + bounds.maxZ) / 2) * scale];
  const project = (p: number[]) => projectXZ(p[0], p[2]);
  const rectangle = (r: { x: number; z: number; width: number; depth: number }) => {
    const [x, y] = projectXZ(r.x - r.width / 2, r.z - r.depth / 2);
    return { x, y, width: r.width * scale, height: r.depth * scale };
  };
  const ringPoints = (ring: number[][]) => ring.map(p => projectXZ(p[0], p[1]).join(',')).join(' ');
  const player = project(readout.position);
  const destination = readout.route.length ? project(readout.route[readout.route.length - 1]) : null;
  return <svg className="life-minimap" role="img" aria-label={t('life.a11y.minimap')} viewBox="0 0 126 126">
    <defs><clipPath id={clipId}><rect x="3" y="3" width="120" height="120" rx="3" /></clipPath></defs>
    <g clipPath={`url(#${clipId})`}>
      <path d="M0 31.5H126M0 63H126M0 94.5H126M31.5 0V126M63 0V126M94.5 0V126" className="life-map-grid" />
      {world?.navObstacles?.map((shape, index) => 'ring' in shape ? <polygon key={`land-${index}`} points={ringPoints(shape.ring)} className="life-map-land" /> : <rect key={`land-${index}`} {...rectangle(shape)} className="life-map-land" />)}
      {world?.colliders.map((shape, index) => <rect key={`building-${index}`} {...rectangle(shape)} className="life-map-building" />)}
      {world?.collisionPolygons.map(shape => <polygon key={shape.id} points={ringPoints(shape.ring)} className="life-map-building" />)}
      <polyline points={readout.route.map((p: number[]) => project(p).join(',')).join(' ')} className="life-map-route" />
      {destination && <><circle cx={destination[0]} cy={destination[1]} r="6" className="life-map-destination" /><circle cx={destination[0]} cy={destination[1]} r="2" fill="#192e3e" /></>}
      <g transform={`translate(${player[0]},${player[1]}) rotate(${readout.yaw * 180 / Math.PI})`}><circle r="7" fill="#f8f9f5" /><path d="M0 -5 L3.5 3.5 L0 2 L-3.5 3.5Z" fill="#294b64" /></g>
    </g>
  </svg>;
}

function PhotoCard({ photo }: { photo: LifeState['photos'][number] }) {
  const { locale, t } = useLocale();
  const [url, setUrl] = useState<string>();
  const [extension, setExtension] = useState('jpg');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true; let objectUrl: string | undefined;
    loadPhoto(photo.id).then(blob => {
      if (!active) return;
      if (!blob) { setFailed(true); return; }
      objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); setExtension(blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg');
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [photo.id]);
  const time = clockText(photo.minute, locale);
  return <figure className="life-photo-card">
    {url ? <img src={url} alt={t('life.gallery.alt', { place: t(placeKey(photo.place)), time })} /> : <div className="life-photo-placeholder">{t(failed ? 'life.error.photoLoad' : 'life.loading')}</div>}
    <figcaption><span>{t(placeKey(photo.place))}<time>{time}</time></span>{url && <a href={url} download={`seoul-${photo.place}-${photo.id}.${extension}`}><Download size={15} />{t('life.action.download')}</a>}</figcaption>
  </figure>;
}

function PhotoAlbum({ photos, onClose }: { photos: LifeState['photos']; onClose(): void }) {
  const { locale, t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="life-album" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header><div><small>{t('life.gallery.count', { count: new Intl.NumberFormat(locale).format(photos.length) })}</small><h2>{t('life.gallery.title')}</h2></div><button autoFocus type="button" className="life-icon" onClick={onClose} aria-label={t('common.close')}><X size={21} /></button></header>
    {photos.length ? <div className="life-photo-grid">{photos.map(photo => <PhotoCard key={photo.id} photo={photo} />)}</div> : <p className="life-album-empty">{t('life.gallery.empty')}</p>}
  </dialog>;
}

export interface LifePageProps {
  presentation?: 'studio' | 'game';
  initialTrip?: LifeState;
  onExit?(state: LifeState): void;
  onCheckpoint?(state: LifeState): void;
}
export default function LifePage({ presentation = 'studio', initialTrip, onExit, onCheckpoint }: LifePageProps) {
  const game = presentation === 'game';
  const { locale, t, languageChosen } = useLocale();
  const landscapeBlocked = useLandscapeBlocked();
  const [state, setState] = useState(() => game ? initialTrip ?? loadTrip(initialScenario(), storage()) : newTrip('summer_shower'));
  const query = new URLSearchParams(location.search);
  const requestedPlace = query.get('place') as Place;
  const initialPlace: Place = places.includes(requestedPlace) ? requestedPlace : 'apartment';
  const requestedView = query.get('view');
  const preview = !game;
  const [previewPlace, setPreviewPlace] = useState<Place>(initialPlace);
  const [previewView, setPreviewView] = useState(() => requestedView && views[initialPlace].includes(requestedView) ? requestedView : views[initialPlace][0]);
  const [previewTime, setPreviewTime] = useState(() => query.has('time')&&[0, 14, 18, 19].includes(Number(query.get('time'))) ? Number(query.get('time')) : 14);
  const [previewWeather, setPreviewWeather] = useState<'clear' | 'rain'>(() => query.get('weather') === 'rain' ? 'rain' : 'clear');
  const [previewSeason, setPreviewSeason] = useState<'summer' | 'autumn' | 'winter'>(() => query.get('season') === 'winter' ? 'winter' : query.get('season') === 'autumn' ? 'autumn' : 'summer');
  const [paused, setPaused] = useState(false);
  const [quality,setQuality]=useState(()=>loadGraphicsQuality(storage()));
  const changeQuality=(value:GraphicsQuality)=>{setQuality(value);if(!saveGraphicsQuality(storage(),value))setNotice('graphics.saveFailed');};
  const [avatar,setAvatar]=useState<PlayerAvatarId>(()=>loadPlayerAvatar(storage()));
  const changeAvatar=(value:PlayerAvatarId)=>{setAvatar(value);savePlayerAvatar(storage(),value);};
  const [soundOn, setSoundOn] = useState(false);
  const [soundBusy, setSoundBusy] = useState(false);
  const [tabHidden, setTabHidden] = useState(() => document.hidden);
  const sound = useRef<LifeSoundscape | null>(null);
  const mounted = useRef(true);
  const [questOpen, setQuestOpen] = useState(() => game ? loadQuestVisibility(storage()) : true);
  const [questExpanded,setQuestExpanded]=useState(false);
  const [hudToolsOpen,setHudToolsOpen]=useState(false);
  const [compactHud,setCompactHud]=useState(()=>window.matchMedia('(max-width: 700px), (max-height: 550px)').matches);
  useEffect(()=>{const media=window.matchMedia('(max-width: 700px), (max-height: 550px)');const update=()=>setCompactHud(media.matches);media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
  useEffect(()=>{if(!hudToolsOpen)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setHudToolsOpen(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[hudToolsOpen]);
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  const [meterOpen, setMeterOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const journalRef = useRef(false); journalRef.current = journalOpen;
  useEffect(() => { setJournalOpen(false); }, [state.stage]);
  const [introReplay, setIntroReplay] = useState(false);
  const questLauncher = useRef<HTMLButtonElement>(null);
  const guideOpen = !preview && !paused && (!game || languageChosen) && (!state.guideSeen || introReplay);
  const closeQuest = () => { setQuestOpen(false); questLauncher.current?.focus({ preventScroll: true }); };
  const [uiStorageFailed, setUiStorageFailed] = useState(false);
  useEffect(() => { if (game) setUiStorageFailed(!saveQuestVisibility(questOpen, storage())); }, [questOpen, game]);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [arrivalPlace, setArrivalPlace] = useState<Place | undefined>(undefined);
  const lastGamePlace = useRef<Place | undefined>(undefined);
  const arrivalTimer = useRef<number | undefined>(undefined);
  const [readout, setReadout] = useState<LifeReadout>(EMPTY_READOUT);
  const [notice, setNotice] = useState<MessageKey>();
  const [storageFailed, setStorageFailed] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const controls = useRef<LifeControls | null>(null);
  const stateRef = useRef(state); stateRef.current = state;
  const readoutRef = useRef(readout); readoutRef.current = readout;
  const previewRef = useRef(preview); previewRef.current = preview;
  const cinematic=preview?undefined:state.cinematic;
  const languageVisible = game && readout.ready && !languageChosen && !paused && !guideOpen && !meterOpen && !journalOpen && !galleryOpen && !cinematic;
  const pausedRef = useRef(paused || galleryOpen || guideOpen || meterOpen); pausedRef.current = landscapeBlocked || (game && !languageChosen) || paused || galleryOpen || guideOpen || meterOpen || !!cinematic;
  const captureBusy = useRef(false);
  const operation = useRef(0);
  const place = preview ? previewPlace : stagePlace[state.stage];
  const outdoor = outdoorPlaces.has(place);
  useEffect(() => {
    if (!game) {
      lastGamePlace.current = undefined;
      setArrivalPlace(undefined);
      return;
    }
    const previous = lastGamePlace.current;
    lastGamePlace.current = place;
    if (!previous || previous === place) return;
    setArrivalPlace(place);
    if (arrivalTimer.current !== undefined) window.clearTimeout(arrivalTimer.current);
    arrivalTimer.current = window.setTimeout(() => {
      arrivalTimer.current = undefined;
      setArrivalPlace(undefined);
    }, 2800);
  }, [game, place]);
  useEffect(() => () => {
    if (arrivalTimer.current !== undefined) window.clearTimeout(arrivalTimer.current);
  }, []);
  const dispatch = useCallback((action: LifeAction) => setState(previous => reduceTrip(previous, action)), []);
  const finishCinematic=useCallback((id:NonNullable<LifeState['cinematic']>)=>{dispatch({type:'cinematicDone',id});setPaused(false);},[dispatch]);
  const onReady = useCallback((value: LifeControls) => { controls.current = value; }, []);

  const onReadout = useCallback((value: LifeReadout) => setReadout(value), []);
  const onPose = useCallback((pose: Pose) => {
    if (!preview) setState(previous => previous.scenario === state.scenario ? reduceTrip(previous, { type: 'pose', place, pose }) : previous);
  }, [state.scenario, place, preview]);
  const onEnter = useCallback(() => {
    if (!previewRef.current && !pausedRef.current && readoutRef.current.near && readoutRef.current.ready && readoutRef.current.settled && readoutRef.current.stage===stateRef.current.stage) dispatch({ type: 'enter' });
  }, [dispatch]);
  useEffect(() => {
    mounted.current = true; sound.current = new LifeSoundscape();
    const visibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => { mounted.current = false; operation.current++; sound.current?.dispose(); sound.current = null; document.removeEventListener('visibilitychange', visibility); };
  }, []);
  const weather = preview?previewWeatherFrame(previewSeason,previewTime,previewWeather==='rain'):lifeWeather(state);
  const raining = preview ? previewWeather === 'rain' : weather.rainIntensity > 0;
  useEffect(()=>sound.current?.setPlace(place),[place]);
  useEffect(() => {
    sound.current?.update({ outdoors: outdoor, raining, umbrella: false, hood: false, muted: paused || galleryOpen || guideOpen || meterOpen || journalOpen || tabHidden || !readout.ready });
  }, [outdoor, raining, preview, state.umbrellaOpen, state.clothing.hood, paused, galleryOpen, guideOpen, meterOpen, journalOpen, tabHidden, readout.ready]);
  const toggleSound = async () => {
    if (!sound.current || soundBusy) return;
    if (soundOn) { sound.current.disable(); setSoundOn(false); return; }
    setSoundBusy(true);
    try { const enabled = await sound.current.enable(); if (mounted.current) { setSoundOn(enabled); setNotice(undefined); } }
    catch { if (mounted.current) { setSoundOn(false); setNotice('life.error.audio'); } }
    finally { if (mounted.current) setSoundBusy(false); }
  };
  useEffect(() => { if (game) { setStorageFailed(!saveTrip(state, storage())); onCheckpoint?.(state); } }, [state, game, onCheckpoint]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden && !previewRef.current && !pausedRef.current && !journalRef.current && readoutRef.current.ready && readoutRef.current.settled && readoutRef.current.stage === stateRef.current.stage) dispatch({ type: 'clock', seconds: 1 }); }, 1000);
    const save = () => { if (!game) return; const current = stateRef.current; const pose = previewRef.current ? undefined : controls.current?.getPose(); const checkpoint = pose ? reduceTrip(current, { type: 'pose', place: stagePlace[current.stage], pose }) : current; saveTrip(checkpoint, storage()); onCheckpoint?.(checkpoint); };
    window.addEventListener('pagehide', save);
    return () => { clearInterval(timer); window.removeEventListener('pagehide', save); save(); };
  }, [dispatch, game, onCheckpoint]);
  useEffect(() => {
    operation.current++; captureBusy.current = false;
    setCapturing(false); setReadout(EMPTY_READOUT);
  }, [place, preview]);
  useEffect(() => { setNotice(undefined); }, [state.stage]);
  const choosePlace = (next: Place) => { operation.current++; captureBusy.current = false; setCapturing(false); setPreviewPlace(next); setPreviewView(views[next][0]); };
  type OperationSnapshot = { scenario: Scenario; stage: Stage; place: Place; preview: boolean };
  const isCurrentOperation = (id: number, snapshot: OperationSnapshot) => mounted.current && operation.current === id
    && stateRef.current.scenario === snapshot.scenario && stateRef.current.stage === snapshot.stage
    && (snapshot.preview || (!previewRef.current && !pausedRef.current));
  const cancelOperation = () => {
    operation.current++; captureBusy.current = false;
    if (mounted.current) { setCapturing(false); }
  };
  const capture = async () => {
    if (!controls.current || captureBusy.current || !readout.ready || pausedRef.current) return;
    if (!preview && state.photos.length >= 12) { setNotice('life.gallery.limit'); return; }
    const current = stateRef.current; const capturedPlace = place; const wasPreview = preview;
    const snapshot: OperationSnapshot = { scenario: current.scenario, stage: current.stage, place: capturedPlace, preview: wasPreview };
    const controller = controls.current;
    captureBusy.current = true; setCapturing(true); setNotice(undefined);
    try {
      const id = ++operation.current;
      if (soundOn) sound.current?.action('camera_shutter');
      const blob = await controller.capture();
      if (!isCurrentOperation(id, snapshot) || !blob.size) return;
      const photoId = crypto.randomUUID();
      if (wasPreview) {
        const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `seoul-${capturedPlace}-${photoId}.${blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'}`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        try { await savePhoto(photoId, blob); } catch { if (mounted.current) setNotice('life.error.photoStore'); return; }
        if (!isCurrentOperation(id, snapshot)) return;
        const recorded = reduceTrip(current, { type: 'photo', id: photoId, place: capturedPlace });
        if (stateRef.current.scenario === current.scenario && stateRef.current.stage === current.stage) setState(previous => ({ ...previous, photos: recorded.photos }));
        setNotice('life.gallery.saved');
      }
    } catch { if (mounted.current) setNotice('life.error.capture'); }
    finally { captureBusy.current = false; if (mounted.current) setCapturing(false); }
  };
  const next = () => {
    if(pausedRef.current||previewRef.current||!readoutRef.current.ready||!readoutRef.current.settled||readoutRef.current.stage!==stateRef.current.stage)return;
    if(getDestination(stateRef.current,stagePlace[stateRef.current.stage])&&!readoutRef.current.near)return;
    setState(previous=>nextThirdPerson(previous));
  };
  const interactWithWorld = (action: WorldInteraction) => {
    if (previewRef.current || pausedRef.current || !readoutRef.current.ready || !readoutRef.current.settled || !canWorldInteract(stateRef.current, action)) return;
    if (action.type === 'pack') return;
    if (action.type === 'meter') { setMeterOpen(true); return; }
    if (action.type === 'borrow') { void next(); return; }
    dispatch(action);
    if(action.type==='book')setJournalOpen(true);
  };
  const returnDestination = !preview && state.stage === 'namsan_walk' ? getReturnDestination(state, place) : null;
  const nearReturn = !!returnDestination && Math.hypot(readout.position[0] - returnDestination.position[0], readout.position[2] - returnDestination.position[2]) <= returnDestination.radius;
  const time = clockText(preview ? previewTime * 60 : state.minute, locale);
  const distance = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Number.isFinite(readout.distance) ? Math.max(0, readout.distance) : 0);
  const quest = currentHudQuest(state);
  const needsApproach=quest.command!=='gallery'&&!!getDestination(state,place);
  const actionDisabled=!readout.ready||!readout.settled||readout.stage!==state.stage||pausedRef.current||journalOpen||capturing||quest.waiting||(needsApproach&&!readout.near);
  const performQuestAction=()=>{if(actionDisabled)return;if(quest.command==='books')setJournalOpen(true);else if(quest.command==='enter')onEnter();else if(quest.command==='photo')void capture();else if(quest.command==='gallery')setGalleryOpen(true);else next();};
  const interact=()=>{if(pausedRef.current||journalRef.current)return;if(!controls.current?.interact())performQuestAction();};
  const photoAvailable = preview || ['namsan_walk', 'observatory', 'winter_walk'].includes(state.stage);
  useEffect(() => {
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.metaKey||event.ctrlKey||event.altKey||event.repeat||pausedRef.current||journalRef.current||document.hidden||!readoutRef.current.ready)return;
      if(event.target instanceof HTMLElement&&['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName))return;
      if(event.key.toLowerCase()==='p'&&photoAvailable){event.preventDefault();void capture();}
    };
    window.addEventListener('keydown',onKeyDown);return()=>window.removeEventListener('keydown',onKeyDown);
  },[photoAvailable,place,state.stage]);

  const exitGame = () => {
    cancelOperation();
    const current = stateRef.current;
    const pose = readoutRef.current.ready ? controls.current?.getPose() : undefined;
    const checkpoint = pose ? reduceTrip(current, { type: 'pose', place: stagePlace[current.stage], pose }) : current;
    saveTrip(checkpoint, storage()); onCheckpoint?.(checkpoint); onExit?.(checkpoint);
  };
  useEffect(() => {
    if (!game) return;
    const menu = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
      event.preventDefault(); setPaused(true);
    };
    window.addEventListener('keydown', menu);
    return () => window.removeEventListener('keydown', menu);
  }, [game]);

  return <section className={`life-page third-person ${game ? 'life-game-mode hud-system' : 'life-studio-mode'} ${cinematic?'is-cinematic':''} ${hudToolsOpen?'is-hud-tools-open':''} ${compactHud&&questExpanded&&questOpen?'has-quest-sheet':''} ${preview&&!previewCollapsed?'has-preview-panel':''} ${game&&!languageVisible?'is-language-hidden':''}`}>
    {!game && <header className="life-heading"><div><p>{t('game.studio.description')}</p><h1>{t('game.studio.preview')}</h1></div></header>}
    <div className={`life-stage ${outdoor ? 'life-outdoor' : 'life-indoor'}`} aria-label={t('life.a11y.scene', { place: t(placeKey(place)) })}>
      <SceneBoundary reset={place} fallback={<div className="life-scene-error" role="alert">{t('life.error.scene')}</div>}>
        <LifeScene onSettingsRequest={game ? () => setPaused(true) : undefined} cinematic={cinematic} onCinematicEnd={finishCinematic} onCinematicProgress={(id,seconds)=>dispatch({type:'cinematicProgress',id,seconds})} onInteract={interact} avatar={avatar} quality={quality} place={place} state={state} preview={preview} view={preview ? previewView : undefined} timeOverride={preview ? previewTime : undefined} seasonOverride={preview ? previewSeason : undefined} weatherOverride={preview ? previewWeather : undefined} paused={landscapeBlocked || game && !languageChosen || paused || galleryOpen || guideOpen || meterOpen || journalOpen || compactHud&&questExpanded&&questOpen} onReady={onReady} onReadout={onReadout} onEnter={onEnter} onMeter={() => { cancelOperation(); setMeterOpen(true); }} onPose={onPose} onWorldAction={interactWithWorld} />
      </SceneBoundary>
      {!preview && place === 'apartment' && readout.ready && readout.meterAnchor && readout.meterAnchor[2] >= 0 && readout.meterAnchor[2] <= 1 && <button type="button" className="life-meter-anchor" style={{ left: readout.meterAnchor[0], top: readout.meterAnchor[1] }} onClick={() => { cancelOperation(); setMeterOpen(true); }} aria-label={t('life.meter.open')}><span aria-hidden="true">+</span></button>}

      {!game && <div className="third-weather"><span>{new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(weather.temperatureC)}°C</span><small>{new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(weather.humidityPct)}%</small></div>}
      <div className="life-location"><MapPin size={15} /><strong>{t(placeKey(place))}</strong><time title={t('life.weather.time', { time })}>{time}</time>{isRaining(state) && !preview && <Umbrella size={14} />}</div>
      {game && arrivalPlace && <div className="life-arrival-card" role="status" aria-live="polite" aria-atomic="true">
        <span>{t('life.arrival.label')}</span>
        <strong>{t(placeKey(arrivalPlace))}</strong>
      </div>}
      <div className="life-top-tools">
        <button id="life-quest-launcher" ref={questLauncher} type="button" className="life-quest-launcher" aria-label={t(preview ? 'life.preview.label' : 'life.quest.open')} aria-expanded={preview ? !previewCollapsed : questOpen} aria-controls="life-guide" onClick={() => preview ? setPreviewCollapsed(!previewCollapsed) : questOpen ? closeQuest() : setQuestOpen(true)}><BookOpen size={23} /><span>{t(preview ? 'life.preview.label' : 'life.quest.open')}</span>{!preview && state.explanations.some(e => !e.seen) && <span className="life-unread-dot" aria-label={t('life.quest.unread')} />}</button>
        <button type="button" className="life-icon life-sound-top" aria-label={t(soundOn ? 'life.sound.off' : 'life.sound.on')} aria-pressed={soundOn} disabled={soundBusy} onClick={() => void toggleSound()}>{soundOn ? <Volume2 size={23} /> : <VolumeX size={23} />}</button>
        <button type="button" className="life-icon life-hud-more" aria-label={t('life.hud.more')} aria-expanded={hudToolsOpen} aria-controls={hudToolsOpen?'life-hud-tools':undefined} onClick={()=>setHudToolsOpen(value=>!value)}><Ellipsis size={23}/></button>
        <button type="button" className="life-icon life-pause-top" aria-label={t(game ? 'game.pause.open' : paused ? 'life.action.resume' : 'life.action.pause')} onClick={() => { if (!paused) cancelOperation(); setPaused(!paused); }}>{paused ? <Play size={23} /> : <Pause size={23} />}</button>
      </div>
      {hudToolsOpen&&<div id="life-hud-tools" className="life-hud-tools"><button onClick={()=>{setHudToolsOpen(false);if(!paused)cancelOperation();setPaused(!paused);}}>{paused?<Play size={18}/>:<Pause size={18}/>} {t(game?'game.pause.open':paused?'life.action.resume':'life.action.pause')}</button><button onClick={()=>{setHudToolsOpen(false);void toggleSound();}} disabled={soundBusy}>{soundOn?<Volume2 size={18}/>:<VolumeX size={18}/>} {t(soundOn?'life.sound.off':'life.sound.on')}</button><button onClick={()=>{setHudToolsOpen(false);controls.current?.recenter();}}><Compass size={18}/>{t('third.camera.center')}</button>{!game&&<><button onClick={()=>controls.current?.zoom(-.6)}>{t('third.camera.in')}</button><button onClick={()=>controls.current?.zoom(.6)}>{t('third.camera.out')}</button></>}{photoAvailable&&<button onClick={()=>{setHudToolsOpen(false);void capture();}} disabled={capturing||!readout.ready||pausedRef.current||journalOpen}><Camera size={18}/>{t('life.action.photo')}</button>}{outdoor&&<button onClick={()=>{setHudToolsOpen(false);controls.current?.focusDestination();}}><Compass size={18}/>{t('life.action.focus')}</button>}</div>}
      {outdoor && readout.ready && <div className="life-map-wrap"><MiniMap readout={readout} />{!preview && <button type="button" aria-label={t('life.action.focus')} onClick={() => controls.current?.focusDestination()}><Compass size={16} /></button>}</div>}
      {preview && !previewCollapsed && <aside id="life-guide" className="life-panel">
          <div className="life-panel-kicker"><Compass size={14} />{t('life.preview.label')}</div>
          <label className="life-field"><span>{t('life.preview.place')}</span><select value={previewPlace} onChange={event => choosePlace(event.target.value as Place)}>{places.map(id => <option key={id} value={id}>{t(placeKey(id))}</option>)}</select></label>
          <label className="life-field"><span>{t('life.preview.view')}</span><select value={previewView} onChange={event => setPreviewView(event.target.value)}>{views[place].map(id => <option key={id} value={id}>{t(viewKey(id,place))}</option>)}</select></label>
          <div className="life-chips" role="group" aria-label={t('life.preview.time')}>{([{ value: 14, key: 'day' }, { value: 18, key: 'sunset' }, { value: 19, key: 'night' }] as const).map(item => <button type="button" key={item.key} aria-pressed={previewTime === item.value} onClick={() => setPreviewTime(item.value)}>{t(`life.preview.${item.key}`)}</button>)}</div>
          <div className="life-chips" role="group" aria-label={t('life.preview.season')}>{(['summer', 'autumn', 'winter'] as const).map(season => <button type="button" key={season} aria-pressed={previewSeason === season} onClick={() => setPreviewSeason(season)}>{t(`season.${season}`)}</button>)}</div>
          <div className="life-chips" role="group" aria-label={t('life.preview.weather')}>{(['clear', 'rain'] as const).map(weather => <button type="button" key={weather} aria-pressed={previewWeather === weather} onClick={() => setPreviewWeather(weather)}>{t(`life.preview.${weather}`)}</button>)}</div>
          <GraphicsQualityControl value={quality} onChange={changeQuality} />
          <a href="/" className="life-primary life-preview-return"><ArrowLeft size={16} />{t('game.backToTitle')}</a>

      </aside>}
      {!preview && questOpen && <QuestHud quest={quest} readout={readout}
        disabled={actionDisabled}
        onExpandedChange={setQuestExpanded}
        distance={needsApproach && readout.ready ? readout.near ? t(['return_point', 'city_return'].includes(state.stage) ? 'life.returnNearby' : 'life.arrived') : t('life.distance', { distance }) : undefined}
        onAction={performQuestAction}
        onClose={closeQuest} onJournal={() => { cancelOperation(); setJournalOpen(true); }} onFocus={() => controls.current?.focusDestination()} />}
      {!preview && <p className="hud-live" role="status" aria-live="polite" aria-atomic="true">{t(quest.title)}. {t(quest.dialogue)}</p>}
      {languageVisible && <FirstLanguageDialog onSelect={()=>requestAnimationFrame(()=>questLauncher.current?.focus({preventScroll:true}))} />}
      {!game && <div className="third-camera-controls" role="group" aria-label={t('third.camera.title')}>
        <button type="button" onClick={()=>controls.current?.zoom(-.6)} aria-label={t('third.camera.in')} disabled={pausedRef.current||journalOpen}>+</button>
        <button type="button" onClick={()=>controls.current?.zoom(.6)} aria-label={t('third.camera.out')} disabled={pausedRef.current||journalOpen}>−</button>
        <button type="button" onClick={()=>controls.current?.recenter()} aria-label={t('third.camera.center')} disabled={pausedRef.current||journalOpen}><Compass size={18}/></button>
      </div>}
      <div className="third-controls-hint">{t('journey.controls.desktop')}</div>
      <div className="third-touch-hint">{t('journey.controls.touch')}</div>
      {!preview&&!cinematic&&<button type="button" className="life-interact" disabled={actionDisabled} onClick={interact}><span className="life-interact-key" aria-hidden="true">E</span><span>{t(quest.action)}</span></button>}
      {cinematic&&<div className="life-cinematic" role="region" aria-label={t('journey.cinematic.title')}>
        <div className="life-cinematic-caption" role="status"><small>{t('journey.cinematic.title')}</small><h2>{t(`journey.cinematic.${cinematic}`)}</h2></div>
        <div className="life-cinematic-actions"><button type="button" onClick={()=>setPaused(!paused)}>{t(paused?'life.action.resume':'life.action.pause')}</button><button type="button" onClick={()=>finishCinematic(cinematic)}>{t('journey.cinematic.skip')}</button></div>
      </div>}
      {photoAvailable && <button type="button" className="life-camera" onClick={() => void capture()} disabled={capturing || !readout.ready || pausedRef.current || journalOpen || (!preview && state.photos.length >= 12)}><Camera size={20} /><span>{t(capturing ? 'life.action.photographing' : 'life.action.photo')}</span>{!preview && <small>{new Intl.NumberFormat(locale).format(state.photos.length)} / {new Intl.NumberFormat(locale).format(12)}</small>}</button>}

      {paused && !game && <div className="life-paused"><Pause size={28} /><p>{t('life.paused')}</p><button type="button" className="life-primary" onClick={() => setPaused(false)}><Play size={17} />{t('life.action.resume')}</button></div>}
    </div>
    {!game && <footer className="life-footer"><p>{t('third.controls')}</p><div><a href="/assets/life/ATTRIBUTION.md" target="_blank" rel="noreferrer">{t('life.sources')}</a></div></footer>}
    {game && paused && !cinematic && !galleryOpen && <GamePauseMenu avatar={avatar} onAvatar={changeAvatar} quality={quality} onQuality={changeQuality} onResume={() => setPaused(false)} onExit={exitGame} onAlbum={() => setGalleryOpen(true)} />}
    <p className={`life-notice ${storageFailed || uiStorageFailed ? 'life-notice-error' : ''}`} role="status" aria-live="polite">{notice ? t(notice) : storageFailed || uiStorageFailed ? t('life.error.progressSave') : ''}</p>
    {journalOpen && <HudJournal onClose={() => setJournalOpen(false)}>
      <h3>{t(quest.title)}</h3>
          {state.stage === 'home_forecast' && <div className="life-forecast-reading"><p>{t(`life.weather.phase.${weather.phase}`)}</p><WeatherMeter frame={weather} /><small>{t('life.weather.curated')}</small></div>}
          {state.stage === 'library_select' && <div className="life-books" role="group" aria-label={t('life.books.choose')}>{bookColors.map((color, index) => <button key={index} type="button" aria-pressed={state.selectedBook === index} onClick={() => dispatch({ type: 'book', book: index })}><span className="life-book-spine" style={{ backgroundColor: color }} /><span>{t(`life.book.${index}` as MessageKey)}</span>{state.selectedBook === index && <Check size={13} />}</button>)}</div>}
          {state.stage === 'library_select' && <button type="button" className="life-primary" onClick={next} disabled={!readout.ready || !readout.settled || needsApproach&&!readout.near}>{t('life.action.selectBook')}<ArrowRight size={16} /></button>}
          {state.stage === 'library_checkout' && <div className="life-book-choice"><BookOpen size={20} />{t(`life.book.${state.selectedBook}` as MessageKey)}</div>}
          {state.stage === 'observatory' && <><div className="life-chips" role="group" aria-label={t('life.preview.view')}>{views.observatory.map(id => <button type="button" key={id} onClick={() => controls.current?.view(id)}>{t(viewKey(id,place))}</button>)}</div><button type="button" className="life-secondary" onClick={() => dispatch({ type: 'leave' })}><ArrowDown size={16} />{t('life.action.leaveTower')}</button></>}
          {state.stage === 'namsan_walk' && state.scenario!=='korea_journey' && <button type="button" className="life-secondary" disabled={!nearReturn || !readout.ready || paused} onClick={() => { if (nearReturn) dispatch({ type: 'leave' }); }}><Home size={15} />{t('life.action.home')}</button>}
          {state.scenario!=='korea_journey' && place === 'cafe' && !['cafe_return'].includes(state.stage) && <button type="button" className="life-secondary" onClick={() => dispatch({ type: 'leave' })}><ArrowRight size={15} />{t('life.action.leaveCafe')}</button>}
          {state.stage === 'home_end' && <>{state.borrowedBook !== null && <p className="life-borrowed">{t('life.book.borrowed', { book: t(`life.book.${state.borrowedBook}` as MessageKey) })}</p>}<button type="button" className="life-primary" onClick={() => { setJournalOpen(false); setGalleryOpen(true); }}><Images size={17} />{t('life.action.gallery')}</button><button type="button" className="life-secondary" onClick={() => { setState(previous => ({ ...newTrip(previous.scenario), photos: previous.photos })); setPaused(false); }}><RotateCcw size={15} />{t('life.action.restart')}</button></>}
          {state.stage !== 'home_forecast' && <details className="life-current-weather"><summary>{t(`life.weather.phase.${weather.phase}`)}</summary><WeatherMeter frame={weather} /><button type="button" className="life-secondary" onClick={() => { cancelOperation(); setJournalOpen(false); setMeterOpen(true); }}>{t('life.meter.open')}</button></details>}
          {state.watchedCinematics?.filter(id=>scenicSequences[id].place===place).map(id=><button type="button" className="life-secondary" key={id} onClick={()=>{setJournalOpen(false);dispatch({type:'replayScenic',id});}}>{t('journey.cinematic.replay')}: {t(`journey.cinematic.${id}`)}</button>)}
          {state.scenario==='korea_journey'&&state.journey?.complete&&<p>{t('journey.kr.complete')}</p>}
          <WeatherNotes state={state} onRead={() => dispatch({ type: 'readExplanations' })} />
          <button type="button" className="life-replay" onClick={() => { cancelOperation(); setJournalOpen(false); setIntroReplay(true); }}>{t('life.guide.replay')}</button>
    </HudJournal>}
    {meterOpen && <WeatherDetails state={state} onClose={() => setMeterOpen(false)} />}
    {guideOpen && <QuestIntroduction thirdPerson state={state} onClose={() => { dispatch({ type: 'guideSeen' }); setIntroReplay(false); questLauncher.current?.focus({ preventScroll: true }); }} />}
    {galleryOpen && <PhotoAlbum photos={state.photos} onClose={() => setGalleryOpen(false)} />}
  </section>;
}
