import {airAssets,airCues,FieldAir} from './fieldAir';
import {ccStepAssets,footstepVariants} from './ccWeatherAudio';
import type {WindCharacter} from '../travel/climateExperience';
/** The synthesized bed remains as a fallback while user-supplied recordings decode. */
import {AudioLoadQueue} from './AudioLoadQueue';
import {audioCountry,countryAudioEvents,placeAudioEvents} from './audioPreload';
import {PlaceMusic} from './placeMusic';
import {defaultAudioMix,type AudioMix} from './audioMix';
export type BodyAudioCause = 'heat' | 'cold' | 'tired';
export type AudioSensoryLevel = 'full' | 'reduced' | 'off';
export interface AmbienceState {
  outdoors: boolean;
  windCharacter?:WindCharacter;windStrength?:number;windExposure?:number;
  bodyAmbient?:boolean;
  altitudeEffort?:number;
  openLandscape?:boolean;
  desert?:boolean;oasis?:boolean;
  forest?:boolean; gustStrength?:number; thunder?:boolean;
  /** Covered outdoor arcade, distinct from a closed interior. */
  sheltered?:boolean; rainIntensity?:number;
  raining: boolean;
  umbrella: boolean;
  hood?: boolean;
  muted: boolean;
  cityVariant?: 1 | 2;
  bodyCause?: BodyAudioCause | null;
  bodyVoice?: 'woman' | 'man';
  bodyIntensity?: number;
  bodyExhausted?: boolean;
  sensory?: AudioSensoryLevel;
  /** An arrival film or another full-screen soundtrack owns the music slot. */
  musicSuppressed?: boolean;
}
export function ambienceLevels(state: AmbienceState) {
  if (state.muted) return { wind: 0, rain: 0, room: 0, rainCutoff: 1000 };
  const rain=state.raining?Math.max(0,Math.min(1,state.rainIntensity??1)):0;
  const gust=Math.max(0,Math.min(1,state.gustStrength??0));
  return {
    wind: state.outdoors ? (.014+Math.max(gust,state.windStrength??0)*.22)*(state.sheltered?.65:1)*(state.windExposure??1) : .003,
    rain: rain * (state.outdoors ? state.sheltered ? .055 : state.umbrella ? .045 : .078 : .018),
    room: state.outdoors ? 0 : .005,
    rainCutoff: !state.outdoors ? 1200 : state.sheltered ? 4200 : state.umbrella ? 2500 : state.hood ? 2600 : 7200,
  };
}

/** Noise filtered into a wind edge, never a sustained musical whistle. */
export function windEdgePlan(state:AmbienceState){
 const strength=Math.max(0,Math.min(1,state.windStrength??0));
 const arctic=state.windCharacter==='arctic',dry=state.windCharacter==='dry';
 const scale=state.sensory==='off'?0:state.sensory==='reduced'?.25:1;
 return {frequency:arctic?950+strength*700:dry?1800:state.windCharacter==='humid'?2200:1400,
  gain:state.muted||!state.outdoors?0:strength*(arctic?.055:dry?.026:.014)*(state.windExposure??1)*(state.sheltered?.45:1)*scale};
}

export function recordingLevels(state: AmbienceState) {
  if (state.muted) return { city1: 0, city2: 0, rain: 0, rainCanopy: 0,wind:0,stormWind:0 };
  const intensity=state.raining?Math.max(0,Math.min(1,state.rainIntensity??1)):0;
  const gust=Math.max(0,Math.min(1,state.gustStrength??0));
  const city = state.outdoors&&!state.forest&&!state.openLandscape ? (state.desert?0:.22)*(1-intensity*.65) : 0;
  const cityVariant = state.cityVariant ?? 1;
  return {
    wind:state.outdoors?Math.min(.42,(state.windStrength??0)*.5)*(state.windExposure??1)*(state.sheltered?.5:1):.008,
    stormWind:state.outdoors&&['arctic','dry'].includes(state.windCharacter??'')?gust*.48*(state.windExposure??1)*(state.sheltered?.35:1)*(state.sensory==='off'?0:state.sensory==='reduced'?.25:1):0,
    city1: cityVariant === 1 ? city : 0,
    city2: cityVariant === 2 ? city : 0,
    rain: intensity*(state.outdoors ? state.sheltered ? .40 : state.umbrella ? .28 : .58 : .19)*(1+gust*.22),
    rainCanopy: intensity*(state.outdoors ? state.umbrella ? .30 : state.sheltered ? .20 : 0 : 0),
  };
}

/** Playback trim per breath/shiver file so both voices sit near −30 LUFS (momentary max) at intensity .5.
 * Untrimmed, the woman's files peaked 3–8 dB over every action sound and the man's were 5–7 dB under hers (2026-12-09). */
export const bodyCueTrim = { womanShiver: .7, womanGasp: .7, manShiver: 1.25, manGasp: 1.6 } as const;
export function bodyCuePlan(cause: BodyAudioCause | null | undefined, intensity = 0, sensory: AudioSensoryLevel = 'full', exhausted=false) {
  if (!cause || sensory === 'off' || intensity <= 0) return null;
  const strength = Math.max(0, Math.min(1, intensity));
  const sensoryScale = sensory === 'reduced' ? .25 : 1;
  return {
    asset: cause === 'cold'&&!exhausted ? 'shiver' as const : 'gasp' as const,
    gain: (.12 + strength * (exhausted?.26:.18)) * sensoryScale,
    cooldown: exhausted ? 3.6 : cause === 'cold' ? 12 - strength * 4 : 9 - strength * 3,
  };
}

type Track = 'wind' | 'rain' | 'room';
type LoopRecording = 'city1' | 'city2' | 'rain' | 'rainCanopy' | 'wind' | 'stormWind';
type Recording = LoopRecording | 'womanShiver' | 'womanGasp' | 'manShiver' | 'manGasp';
const recordingAssets: Record<Recording, string> = {
  city1: '/audio/travel/amb_city_01.mp3',
  city2: '/audio/travel/amb_city_02.mp3',
  rain: '/audio/cc-weather-v1/rain.mp3',
  wind:'/audio/cc-weather-v1/wind.mp3',stormWind:'/audio/cc-weather-v1/storm-wind.mp3',
  rainCanopy: '/audio/travel/sfx/rain_umbrella.mp3',
  womanShiver: '/audio/travel/body_shiver_woman_01.mp3',
  womanGasp: '/audio/travel/body_gasp_woman_02.mp3',
  manShiver: '/audio/travel/sfx/body_shiver_man.mp3',
  manGasp: '/audio/travel/sfx/body_gasp_man.mp3',
};
const actionAssets = {
  ...airAssets,
  clothPull: '/audio/travel/sfx/cloth_pull_v2.mp3',
  ...ccStepAssets,
  footCamel:'/audio/egypt/camel-hoof-v1.wav',footSand:'/audio/egypt/foot-sand-v1.wav',
  footStone: '/audio/cc-weather-v1/stone-1.mp3', footWood: '/audio/cc-weather-v1/wood-1.mp3', footWet: '/audio/travel/sfx/contacts-v2/foot_wet.mp3', footRun: '/audio/travel/sfx/contacts-v2/foot_run.mp3', footSnow: '/audio/cc-weather-v1/snow-1.mp3',
  umbrellaUnfold: '/audio/travel/sfx/umbrella_unfold.mp3', umbrellaSlide: '/audio/travel/sfx/umbrella_slide.mp3', umbrellaLock: '/audio/travel/sfx/umbrella_lock.mp3', umbrellaUnlock: '/audio/travel/sfx/umbrella_unlock.mp3', umbrellaFold: '/audio/travel/sfx/umbrella_fold.mp3',
  bookPickup: '/audio/travel/sfx/book_pickup.mp3', bookPlace: '/audio/travel/sfx/book_place.mp3', bookOpen: '/audio/travel/sfx/book_open.mp3', bookPage: '/audio/travel/sfx/book_page_turn.mp3', bookClose: '/audio/travel/sfx/book_close.mp3',
  cupPickup: '/audio/travel/sfx/cup_pickup.mp3', cupPlace: '/audio/travel/sfx/cup_place.mp3', iceRattle: '/audio/travel/sfx/ice_rattle.mp3', strawSip: '/audio/travel/sfx/straw_sip.mp3', cupSip: '/audio/travel/sfx/cup_sip.mp3', waterPour: '/audio/travel/sfx/water_pour.mp3', dispenserStart: '/audio/travel/sfx/dispenser_start.mp3', dispenserStop: '/audio/travel/sfx/dispenser_stop.mp3',
  productPickup: '/audio/travel/sfx/product_pickup.mp3', barcodeScan: '/audio/travel/sfx/barcode_scan.mp3', cardTap: '/audio/travel/sfx/card_tap.mp3', paymentApproved: '/audio/travel/sfx/payment_approved.mp3', paperBag: '/audio/travel/sfx/paper_bag.mp3',
  doorOpen: '/audio/travel/sfx/door_open.mp3', doorClose: '/audio/travel/sfx/door_close.mp3', cafeBell: '/audio/travel/sfx/cafe_bell.mp3', cameraShutter: '/audio/travel/sfx/camera_shutter.mp3',
  bungeoppangBite: '/audio/travel/sfx/bungeoppang_bite.mp3',
  trayPick: '/audio/new-maps/tray-pick-v1.wav', trayPlace: '/audio/new-maps/tray-place-v1.wav',
  warmCupPick: '/audio/new-maps/warm-cup-pick-v1.wav',
} as const;
type ActionRecording = keyof typeof actionAssets;
/** offset skips a file's silent lead-in; duration ends it before an unrelated tail (faded, no click). */
export interface ActionCue { asset: ActionRecording; delay?: number; gain?: number; offset?: number; duration?: number; }
/** Measured with ffmpeg (5% RMS onset, 2026-12-09). Each trim puts the audible contact on the event frame.
 * level evens out the source files (BS.1770 momentary max through the real gain chain, 2026-12-09):
 * picks ≈ −32 LUFS, places ≈ −33.5, footsteps ≈ −40 (sand −41, camel hoof −39). */
export const assetTrim: Partial<Record<ActionRecording, { offset?: number; duration?: number; level?: number }>> = {
  bookPlace: { offset: 1.04, level: 1.25 }, // 1.05 s of silence, then the book's thump peaks 60 ms later
  umbrellaUnlock: { offset: .24 },   // the latch click sat 260 ms into the file
  umbrellaUnfold: { offset: .03 },
  doorOpen: { offset: .08 },         // handle click at ~100 ms
  bookOpen: { level: 2.2 },          // −41.7 → −34.9, beside the other book sounds
  trayPick: { level: 3.2 },          // Rwanda tray was −42, ten dB under the Seoul cup
  trayPlace: { level: 2.7 },
  warmCupPick: { level: 2.8 },       // Russia cup −41 → −32
  footSand: { level: 6 },            // Egypt sand steps were −56.6, inaudible under the desert wind
  footCamel: { level: 4 },
  footRun: { level: 1.35 },
  ccWood2: { offset: .025, level: .69 }, ccWood3: { level: .78 },
  footSnow: { level: .84 }, ccSnow2: { level: 1.22 }, ccSnow3: { level: .65 }, ccSnow4: { level: .78 }, ccSnow5: { level: .65 }, ccSnow6: { level: .62 },
  ccGravel: { level: 1.15 }, ccMud: { level: 1.15 }, ccLeaves1: { level: .78 }, ccLeaves2: { level: .85 },
  cardTap: { duration: .6 },         // drops a second reader beep at 0.9 s that doubled the approval chime
  barcodeScan: { duration: .45 },    // one scan beep; the second at 0.55 s collided with the approval
  dispenserStart: { duration: .6 },  // drops a stray clunk at 1.4 s, mid-pour
  waterPour: { offset: .35 },        // pour becomes audible at 0.43 s
  footStone: { offset: .035, level: 1.46 }, // 45 ms lead silence on the most common city footstep
};
export const audioAssetCount = Object.keys(recordingAssets).length + Object.keys(actionAssets).length;

const oneShot: Partial<Record<string, ActionRecording>> = {
  book_pickup: 'bookPickup', book_place: 'bookPlace', book_open: 'bookOpen', book_page: 'bookPage', book_close: 'bookClose',
  cup_place: 'cupPlace', straw_sip: 'strawSip', product_pickup: 'productPickup', barcode_scan: 'barcodeScan', paper_bag: 'paperBag',
  fabric_swipe: 'clothPull', door_open: 'doorOpen', door_close: 'doorClose', camera_shutter: 'cameraShutter', curry_puff_bite: 'bungeoppangBite', bungeoppang_bite: 'bungeoppangBite',
  tray_pick: 'trayPick', tray_place: 'trayPlace', warm_cup_pick: 'warmCupPick',
};
export function actionCuePlan(kind: string): ActionCue[] | null {
  if (kind.startsWith('foot:')) {
    const surface = kind.split(':').at(-1);
    const asset: ActionRecording = kind.includes(':camel:')?'footCamel':surface==='earth'?(kind.includes('eg_giza')||kind.includes('eg_siwa')?'footSand':'ccGravel'):surface==='mud'?'ccMud':surface==='leaves'?'ccLeaves1':surface === 'wood' ? 'footWood' : surface === 'wet' ? 'footWet' : surface === 'snow' ? 'footSnow' : surface === 'run' ? 'footRun' : 'footStone';
    return [{ asset, gain: .24 }];
  }
  if (oneShot[kind]) return [{ asset: oneShot[kind]!, gain: .72 }];
  if (kind === 'cup_pickup') return [{ asset: 'cupPickup', gain: .72 }, { asset: 'iceRattle', delay: .08, gain: .30 }];
  if (kind === 'umbrella_open') return [{ asset: 'umbrellaUnfold', gain: .60 }, { asset: 'umbrellaSlide', delay: .16, gain: .48 }, { asset: 'umbrellaLock', delay: 1.03, gain: .66 }];
  if (kind === 'umbrella_close') return [{ asset: 'umbrellaUnlock', gain: .62 }, { asset: 'umbrellaFold', delay: .12, gain: .56 }];
  if (kind === 'card_payment') return [{ asset: 'cardTap', gain: .58 }, { asset: 'paymentApproved', delay: .30, gain: .48 }];
  if (kind === 'retail_payment') return [{ asset: 'barcodeScan', gain: .42 }, { asset: 'cardTap', delay: .24, gain: .58 }, { asset: 'paymentApproved', delay: .54, gain: .48 }];
  // The cafe stream shows for 2.0 s after the 0.05 s cue: pour ends with it and the stop click peaks there.
  if (kind === 'water_fill') return [{ asset: 'dispenserStart', gain: .48 }, { asset: 'waterPour', delay: .10, duration: 1.85, gain: .50 }, { asset: 'dispenserStop', delay: 1.45, gain: .48 }];
  if (kind === 'cafe_entry') return [{ asset: 'doorOpen', gain: .45 }, { asset: 'cafeBell', delay: .18, gain: .42 }];
  // Generic action kinds used to fall back to synthetic tones; give each a recorded contact instead.
  // Cups and bottles without a straw (Seoul water and hot drink, Egypt bottle, Russia tea): a sip, then a swallow.
  if (kind === 'drink') return [{ asset: 'cupSip', gain: .65 }];
  if (kind === 'eat') return [{ asset: 'bungeoppangBite', gain: .58 }];
  // A spoon meeting a ceramic bowl; Rwanda and Russia eat with spoons, not a crisp bite.
  if (kind === 'spoon_scoop') return [{ asset: 'cupPlace', gain: .65, duration: .35 }]; // −34 LUFS: softer than a bite, not buried
  if (kind === 'irrigate') return [{ asset: 'waterPour', gain: .46 }];
  // The rider's two feet reach the sand when the dismount puts them beside the camel.
  if (kind === 'dismount') return [{ asset: 'footSand', gain: .42 }, { asset: 'footSand', delay: .18, gain: .34 }];
  // Singapore tidy: the snack wrapper lands at 36%, the cup reaches the return shelf 1.36 s later (2.6 s action).
  if (kind === 'sg_tidy') return [{ asset: 'paperBag', gain: .60 }, { asset: 'cupPlace', delay: 1.36, gain: .62 }];
  return null;
}

const initial: AmbienceState = { outdoors: false, raining: false, umbrella: false, muted: true, bodyCause: null, bodyVoice: 'woman', bodyIntensity: 0, sensory: 'full' };
function recordingPriority(key:Recording,state:AmbienceState):number{
  const levels=recordingLevels({...state,muted:false}),voice=state.bodyVoice??'woman';
  const body=bodyCuePlan(state.bodyCause,state.bodyIntensity,state.sensory,state.bodyExhausted);
  if(key in levels&&levels[key as LoopRecording]>0||body&&key===`${voice}${body.asset==='shiver'?'Shiver':'Gasp'}`)return 0;
  return key.startsWith(voice)?10:20;
}
function browserContext(): AudioContext {
  const Context = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) throw new Error('Audio is unavailable');
  return new Context({latencyHint:'interactive'});
}

export class LifeSoundscape {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private footSequence=0;
  private readonly air=new FieldAir();
  private tracks: Partial<Record<Track, GainNode>> = {};
  private sources: AudioBufferSourceNode[] = [];
  private nodes: AudioNode[] = [];
  private rainFilter: BiquadFilterNode | null = null;
  private windEdge:GainNode|null=null;
  private windEdgeFilter:BiquadFilterNode|null=null;
  private windFilter: BiquadFilterNode | null = null;
  /** Ambience (beds, weather, birds) and effects (actions, steps, body) are separate player-adjustable buses. */
  private ambienceBus: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private music: PlaceMusic | null = null;
  private musicPlace: string | null = null;
  private mix: AudioMix = defaultAudioMix;
  private recordingBuffers: Partial<Record<Recording, AudioBuffer>> = {};
  private recordingGains: Partial<Record<LoopRecording, GainNode>> = {};
  private recordingsLoading: Promise<void> | null = null;
  private actionBuffers: Partial<Record<ActionRecording, AudioBuffer>> = {};
  /** Country whose effect buffers are resident; null loads every effect (no place given yet). */
  private actionCountry: string | null = null;
  private actionScope: Set<ActionRecording> | null = null;
  private requestedActions = new Set<ActionRecording>();
  private readonly loads=new AudioLoadQueue(2);
  private preferredActions=new Set<ActionRecording>();
  private activeActions = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();
  private bodyCue: { source: AudioBufferSourceNode; gain: GainNode; trim: number } | null = null;
  private bodyTimer:ReturnType<typeof setTimeout>|undefined;
  private nextBodyCueAt = 0;
  private nextEnvironmentCue=0;
  private environmentCues=new Set<()=>void>();
  private lastBodyCause: BodyAudioCause | null = null;
  private state = initial;
  private operation = 0;
  private disposed = false;
  enabled = false;
  onBodyGasp?:()=>void;

  constructor(private readonly createContext: () => AudioContext = browserContext) {}

  /** Allocate the silent context while a scene is loading. Audio remains gated
   * by enable(), which is called from a user gesture. */
  prepare(place?:string): boolean {
    if (this.disposed) return false;
    if(place)this.setPlace(place);
    if (this.context) return true;
    try { this.context = this.createContext(); void this.loadActionRecordings(); return true; }
    catch { return false; }
  }

  /** Call directly from a user gesture; construction alone never starts audio. */
  async enable(): Promise<boolean> {
    if (this.disposed) return false;
    const operation = ++this.operation;
    try {
      if (!this.master) this.build();
      this.music?.unlock();
      const context = this.context!;
      await context.resume();
      if (this.disposed || operation !== this.operation) return false;
      if (context.state !== 'running') throw new Error('Audio could not resume');
      this.enabled = true;
      this.loads.resume();
      this.update(this.state);
      void this.loadRecordings();
      void this.loadActionRecordings();
      return true;
    } catch (error) {
      this.enabled = false;
      this.silence();
      throw error;
    }
  }

  disable(): void {
    this.operation++;
    this.enabled = false;
    this.loads.pause();
    this.stopBodyCue();
    this.stopActionCues();
    this.stopEnvironmentCues();
    this.air.clear();
    this.music?.update({volume:this.mix.music,muted:true});
    this.silence();
    void this.context?.suspend().catch(() => { /* The master gain remains at zero. */ });
  }

  update(state: AmbienceState): void {
    if(!!this.state.thunder!==!!state.thunder||!!this.state.forest!==!!state.forest)this.nextEnvironmentCue=0;
    if(state.muted||this.state.thunder&&!state.thunder||this.state.forest&&!state.forest)this.stopEnvironmentCues();
    if(this.context&&this.enabled&&!state.muted&&this.context.currentTime>=this.nextEnvironmentCue){if(state.thunder){this.environmentCue('thunder');this.nextEnvironmentCue=this.context.currentTime+18;}else if(state.forest){this.environmentCue('bird');this.nextEnvironmentCue=this.context.currentTime+7;}}
    const enteredExhaustion=state.bodyExhausted&&!this.state.bodyExhausted;
    this.state = state;
    for(const key of Object.keys(recordingAssets) as Recording[])this.loads.prioritize('recording:'+key,recordingPriority(key,state));
    const context = this.context;
    if (!context || !this.master) return;
    const levels = ambienceLevels(state);
    const muted = !this.enabled || state.muted;
    if (muted) this.stopActionCues();
    this.master.gain.cancelScheduledValues(context.currentTime);
    if (muted) this.master.gain.setValueAtTime(0, context.currentTime);
    else this.master.gain.setTargetAtTime(1, context.currentTime, .18);
    for (const type of ['wind', 'rain', 'room'] as const) {
      this.tracks[type]?.gain.setTargetAtTime(levels[type]*(type==='wind'&&this.recordingBuffers.wind?.duration?.5:type==='rain'&&this.recordingBuffers.rain?.duration?.22:1), context.currentTime, .20);
    }
    this.rainFilter?.frequency.setTargetAtTime(levels.rainCutoff, context.currentTime, .35);
    const edge=windEdgePlan(state);
    this.windEdge?.gain.setTargetAtTime(edge.gain,context.currentTime,.6);
    this.windEdgeFilter?.frequency.setTargetAtTime(edge.frequency,context.currentTime,.8);
    this.windFilter?.frequency.setTargetAtTime(320+Math.max(0,Math.min(1,state.gustStrength??0))*1100,context.currentTime,.16);
    this.ambienceBus?.gain.setTargetAtTime(this.mix.ambience, context.currentTime, .1);
    this.effectsBus?.gain.setTargetAtTime(this.mix.effects, context.currentTime, .1);
    this.music?.update({volume:this.mix.music,muted,suppressed:state.musicSuppressed,rainIntensity:state.raining?state.rainIntensity??1:0,outdoors:state.outdoors,bodyExhausted:state.bodyExhausted});
    if(this.ambienceBus&&this.effectsBus)this.air.update(context,this.musicPlace??'',muted?{...state,muted:true}:state,
      this.actionBuffers,this.ambienceBus,this.effectsBus);
    const recordings = recordingLevels(state);
    for (const type of ['city1', 'city2', 'rain', 'rainCanopy','wind','stormWind'] as const) {
      this.recordingGains[type]?.gain.setTargetAtTime(this.enabled ? recordings[type] : 0, context.currentTime, .35);
    }
    const cue = bodyCuePlan(state.bodyCause, state.bodyIntensity, state.sensory,state.bodyExhausted);
    if(cue&&state.bodyAmbient)cue.cooldown=18+(1-(state.bodyIntensity??0))*8;
    if(enteredExhaustion){if(this.lastBodyCause==='cold')this.stopBodyCue();this.nextBodyCueAt=0;}
    if(cue&&this.bodyCue)this.bodyCue.gain.gain.setTargetAtTime(cue.gain*this.bodyCue.trim,context.currentTime,.2);
    if (muted || !cue) {
      this.stopBodyCue();
      this.lastBodyCause = null;
    } else if (state.bodyCause !== this.lastBodyCause || context.currentTime >= this.nextBodyCueAt) {
      this.playBodyCue(cue.asset, state.bodyVoice ?? 'woman', cue.gain, cue.cooldown);
      this.lastBodyCause = state.bodyCause ?? null;
    }
  }

  /** Authored contact feedback; callers may bypass a situational mute for the photo shutter only. */
  action(kind:string, allowWhileMuted=false):void {
    if(kind.startsWith('eat:')||kind.startsWith('drink:'))kind=kind.split(':')[0];
    if(['inspect','walk','travel','sit','stand','none','view','lie','rise','open'].includes(kind))return;
    if(kind==='ui_complete'){this.uiChime();return;}
    const context=this.context;if(!context||!this.enabled||this.state.muted&&!allowWhileMuted||!this.master)return;
    let plan=actionCuePlan(kind);
    if(kind.startsWith('foot:')&&plan){const cue=plan[0],variants=footstepVariants[cue.asset as keyof typeof footstepVariants] as readonly ActionRecording[]|undefined;const ready=variants?.filter(key=>this.actionBuffers[key]);if(ready?.length)plan=[{...cue,asset:ready[this.footSequence++%ready.length]}];plan=plan.map(c=>({...c,gain:(c.gain??.24)*1.35}));}
    this.prepareAction(kind);
    if(plan&&plan.every(cue=>this.actionBuffers[cue.asset])){for(const cue of plan)this.playActionCue(cue,allowWhileMuted);return;}
    this.syntheticAction(kind,allowWhileMuted);
  }

  private syntheticAction(kind:string,allowWhileMuted=false):void {
    const context=this.context;if(!context||!this.enabled||this.state.muted&&!allowWhileMuted||!this.master)return;
    const destination=allowWhileMuted?context.destination:this.effectsBus??this.master;
    if(kind==='camera_shutter'){
      // The recorded cue may still be loading on the very first photograph.
      // Two short filtered clicks keep that first shutter recognizable.
      for(const [delay,duration,gainValue] of [[0,.045,.22],[.075,.065,.16]]){
        const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate),data=buffer.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/(context.sampleRate*duration*.18));
        const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
        source.buffer=buffer;filter.type='highpass';filter.frequency.value=1500;gain.gain.value=gainValue;
        source.connect(filter).connect(gain).connect(destination);source.start(context.currentTime+delay);
        source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      }
      return;
    }
    if(kind==='fabric_swipe')return; // Never substitute a generic tone for cloth.
    if(['paper','cup','eat','drink'].includes(kind)||kind.startsWith('foot:')){
      const duration=kind==='paper'?.24:kind==='cup'?.10:kind.startsWith('foot:')?.075:.16;
      const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++){const t=i/context.sampleRate;data[i]=(Math.random()*2-1)*Math.exp(-t/(duration*.25))*(kind==='paper'?.5:.24);}
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();source.buffer=buffer;filter.type=kind==='paper'?'highpass':'lowpass';filter.frequency.value=kind==='paper'?1400:kind==='cup'?2400:kind.endsWith('snow')?600:kind.endsWith('wood')?900:1400;gain.gain.value=.055;source.connect(filter).connect(gain).connect(destination);source.start();source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      if(kind!=='cup')return;
    }
    const tones=kind==='cup'?[1350,2100]:kind==='card'?[880,1174]:kind==='open'?[210]:kind==='drink'||kind==='eat'?[170]:[640];
    tones.forEach((frequency,index)=>{const oscillator=context.createOscillator(),gain=context.createGain();oscillator.type=kind==='card'?'sine':'triangle';oscillator.frequency.value=frequency;const start=context.currentTime+index*.10;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.008,start+.008);gain.gain.exponentialRampToValueAtTime(.0001,start+.09);oscillator.connect(gain).connect(destination);oscillator.start(start);oscillator.stop(start+.10);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};});
  }

  /** Soft two-note confirmation for a finished objective; never overlaps itself. */
  private nextUiChime=0;
  private uiChime():void{
    const context=this.context;if(!context||!this.enabled||this.state.muted||!this.effectsBus||context.currentTime<this.nextUiChime)return;
    this.nextUiChime=context.currentTime+1.2;
    [[659.25,0],[987.77,.11]].forEach(([frequency,delay])=>{
      const oscillator=context.createOscillator(),gain=context.createGain(),start=context.currentTime+delay;
      oscillator.type='sine';oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.05,start+.012);gain.gain.exponentialRampToValueAtTime(.0001,start+.55);
      oscillator.connect(gain).connect(this.effectsBus!);oscillator.start(start);oscillator.stop(start+.6);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    });
  }

  private environmentCue(kind:'bird'|'thunder') {
    const context=this.context;if(!context||!this.master)return;
    if(kind==='bird'){
      for(let i=0;i<3;i++){const oscillator=context.createOscillator(),gain=context.createGain(),start=context.currentTime+i*.17;oscillator.type='sine';oscillator.frequency.setValueAtTime(1850+i*180,start);oscillator.frequency.exponentialRampToValueAtTime(2700-i*120,start+.055);gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.009,start+.012);gain.gain.exponentialRampToValueAtTime(.0001,start+.11);oscillator.connect(gain).connect(this.ambienceBus??this.master);this.ownEnvironmentCue(oscillator,[gain]);oscillator.start(start);oscillator.stop(start+.12);}
    }else{
      const length=context.sampleRate*3,buffer=context.createBuffer(1,length,context.sampleRate),samples=buffer.getChannelData(0);let previous=0;
      for(let i=0;i<length;i++){previous=(previous+(Math.random()*2-1)*.03)/1.03;samples[i]=previous*Math.sin(Math.PI*i/length)*Math.exp(-i/length*2);}
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();source.buffer=buffer;filter.type='lowpass';filter.frequency.value=380;gain.gain.value=.6;source.connect(filter).connect(gain).connect(this.ambienceBus??this.master);this.ownEnvironmentCue(source,[filter,gain]);source.start();
    }
  }

  private ownEnvironmentCue(source:AudioScheduledSourceNode,nodes:AudioNode[]){
    const cleanup=()=>{source.onended=null;source.disconnect();for(const node of nodes)node.disconnect();this.environmentCues.delete(stop);};
    const stop=()=>{try{source.stop();}catch{/* Already ended. */}cleanup();};
    this.environmentCues.add(stop);source.onended=cleanup;
  }
  private stopEnvironmentCues(){for(const stop of [...this.environmentCues])stop();}

  private playActionCue(cue: ActionCue, allowWhileMuted: boolean): void {
    const context=this.context,buffer=this.actionBuffers[cue.asset];if(!context||!this.master||!buffer)return;
    const trim={...assetTrim[cue.asset],...cue},offset=Math.min(trim.offset??0,Math.max(0,buffer.duration-.05)),level=(cue.gain??.65)*(trim.level??1)*.48*(allowWhileMuted?this.mix.effects:1);
    const source=context.createBufferSource(),gain=context.createGain(),active={source,gain},at=context.currentTime+(cue.delay??0);source.buffer=buffer;gain.gain.value=level;
    source.connect(gain).connect(allowWhileMuted?context.destination:this.effectsBus??this.master);this.activeActions.add(active);
    if(trim.duration!==undefined){const end=at+trim.duration;gain.gain.setValueAtTime(level,Math.max(at,end-.06));gain.gain.linearRampToValueAtTime(0,end);source.start(at,offset,trim.duration);}
    else source.start(at,offset);
    source.onended=()=>{this.activeActions.delete(active);source.disconnect();gain.disconnect();};
  }

  private stopActionCues(): void {
    for(const action of this.activeActions){action.source.onended=null;try{action.source.stop();}catch{/* Already stopped. */}action.source.disconnect();action.gain.disconnect();}
    this.activeActions.clear();
  }

  private silence(): void {
    const context = this.context;
    if (!context || !this.master) return;
    this.master.gain.cancelScheduledValues(context.currentTime);
    this.master.gain.setValueAtTime(0, context.currentTime);
  }

  private build(): void {
    const context = this.context ?? this.createContext();
    this.context = context;
    const master = context.createGain(); master.gain.value = 0; master.connect(context.destination); this.master = master;
    const ambienceBus = context.createGain(); ambienceBus.gain.value = this.mix.ambience; ambienceBus.connect(master); this.ambienceBus = ambienceBus;
    const effectsBus = context.createGain(); effectsBus.gain.value = this.mix.effects; effectsBus.connect(master); this.effectsBus = effectsBus;
    this.nodes.push(ambienceBus, effectsBus);
    if (PlaceMusic.supported(context)) { try { this.music = new PlaceMusic(context, master); if (this.musicPlace) this.music.setPlace(this.musicPlace); } catch { this.music = null; } }
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    (['wind', 'rain', 'room'] as const).forEach((type, index) => {
      const source = context.createBufferSource(); source.loop = true;let loopBuffer=buffer;
      if(type==='wind'){
        // A long, seamless noise bed avoids the static hiss and obvious four-second repeat.
        const windBuffer=context.createBuffer(1,context.sampleRate*12,context.sampleRate),windData=windBuffer.getChannelData(0);
        for(let i=0;i<windData.length;i++){
          const phase=i/windData.length*Math.PI*2;
          const envelope=.70+.18*Math.sin(phase*2)+.12*Math.sin(phase*5+.8);
          windData[i]=(Math.random()*2-1)*envelope;
        }
        loopBuffer=windBuffer;
      }
      source.buffer=loopBuffer;
      const lowpass = context.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = type === 'rain' ? 6500 : type === 'wind' ? 500 : 240; lowpass.Q.value = .35;
      const gain = context.createGain(); gain.gain.value = 0;
      source.connect(lowpass);
      if (type === 'rain') {
        const highpass = context.createBiquadFilter(); highpass.type = 'highpass'; highpass.frequency.value = 500;
        lowpass.connect(highpass).connect(gain); this.nodes.push(highpass); this.rainFilter = lowpass;
      } else {lowpass.connect(gain);if(type==='wind')this.windFilter=lowpass;}
      if(type==='wind'){
        const edge=context.createBiquadFilter();edge.type='bandpass';edge.frequency.value=1100;edge.Q.value=1.2;
        const edgeGain=context.createGain();edgeGain.gain.value=0;
        source.connect(edge).connect(edgeGain).connect(ambienceBus);this.windEdge=edgeGain;this.windEdgeFilter=edge;this.nodes.push(edge,edgeGain);
      }
      gain.connect(ambienceBus); source.start(0, index * .73);
      this.tracks[type] = gain; this.sources.push(source); this.nodes.push(lowpass, gain);
    });
  }

  private async loadRecordings(): Promise<void> {
    if (this.recordingsLoading) return this.recordingsLoading;
    const context = this.context;
    if (!context || typeof fetch !== 'function' || typeof context.decodeAudioData !== 'function') return;
    this.recordingsLoading = (async () => {
      await Promise.all((Object.entries(recordingAssets) as [Recording, string][]).map(([key, path]) => this.loads.enqueue('recording:'+key,recordingPriority(key,this.state),async signal => {
        try {
          const response = await fetch(path,{signal});if(!response.ok||signal.aborted)return;
          const bytes=await response.arrayBuffer();if(signal.aborted)return;
          const buffer=await context.decodeAudioData(bytes);
          if(this.disposed||this.context!==context||signal.aborted)return;
          this.recordingBuffers[key]=buffer;
          if(['city1','city2','rain','rainCanopy','wind','stormWind'].includes(key))this.startRecordingLoop(key as LoopRecording);
          this.update(this.state);
        } catch { /* Synthetic ambience remains available. */ }
      })));
    })();
    return this.recordingsLoading;
  }

  private async loadActionRecordings(): Promise<void> {
    const keys=(Object.keys(actionAssets) as ActionRecording[]).filter(key=>!this.actionScope||this.actionScope.has(key));
    await Promise.all(keys.map(key=>this.requestAction(key,this.actionPriority(key))));
  }
  private actionPriority(key:ActionRecording):number{return this.preferredActions.has(key)||key in ccStepAssets?1:30;}
  private requestAction(key:ActionRecording,priority:number):Promise<void>{
    const context=this.context;if(!context||typeof fetch!=='function'||typeof context.decodeAudioData!=='function'||this.disposed)return Promise.resolve();
    if(this.actionBuffers[key])return Promise.resolve();
    if(this.requestedActions.has(key)){this.loads.prioritize('action:'+key,priority);return Promise.resolve();}
    this.requestedActions.add(key);
    return this.loads.enqueue('action:'+key,priority,async signal=>{
      try{const response=await fetch(actionAssets[key],{signal});if(!response.ok||signal.aborted)return;const bytes=await response.arrayBuffer();if(signal.aborted)return;const buffer=await context.decodeAudioData(bytes);
        // A country change during decode releases the result instead of keeping it resident.
        if(!this.disposed&&this.context===context&&!signal.aborted&&(!this.actionScope||this.actionScope.has(key)))this.actionBuffers[key]=buffer;}catch{/* The existing contact fallback stays synchronous. */}
    }).finally(()=>this.requestedActions.delete(key));
  }
  /** Effect assets a whole country can need, including every footstep variant of its surfaces. */
  private countryScope(place:string):Set<ActionRecording>{
    const keys=new Set<ActionRecording>();
    const country=audioCountry(place);
    if(country==='sg')for(const key of airCues('sg_kampong'))keys.add(key);
    if(country==='rw')keys.add('hillBreath');
    for(const event of countryAudioEvents(place))for(const cue of actionCuePlan(event)??[]){keys.add(cue.asset);for(const variant of (footstepVariants as Record<string,readonly string[]>)[cue.asset]??[])keys.add(variant as ActionRecording);}
    return keys;
  }

  private startRecordingLoop(key: LoopRecording): void {
    const context = this.context, buffer = this.recordingBuffers[key];
    if (!context || !this.master || !buffer || this.recordingGains[key]) return;
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffer; source.loop = true; gain.gain.value = 0;
    source.connect(gain).connect(this.ambienceBus ?? this.master); source.start();
    this.recordingGains[key] = gain; this.sources.push(source); this.nodes.push(gain);
  }

  setPlace(place:string):void{
    if(this.musicPlace!==place)this.air.clear();
    this.musicPlace=place;this.music?.setPlace(place);
    this.preferredActions=new Set(placeAudioEvents(place).flatMap(event=>actionCuePlan(event)?.map(cue=>cue.asset)??[]));
    for(const key of airCues(place))this.preferredActions.add(key);
    const country=audioCountry(place);
    if(country!==this.actionCountry){
      this.actionCountry=country;this.actionScope=this.countryScope(place);
      // Leaving a country frees the decoded effects only it used.
      for(const key of Object.keys(this.actionBuffers) as ActionRecording[])if(!this.actionScope.has(key))delete this.actionBuffers[key];
      if(this.context)void this.loadActionRecordings();
    }
    for(const key of Object.keys(actionAssets) as ActionRecording[])this.loads.prioritize('action:'+key,this.actionPriority(key));
  }
  /** Player volume per bus (0..1). Applied with a short ramp; the master mute switch is separate. */
  setMix(mix:AudioMix):void{this.mix=mix;if(this.context&&this.master)this.update(this.state);}
  get musicStats(){return this.music?.stats??null;}
  prepareAction(kind:string):void{for(const cue of actionCuePlan(kind)??[]){this.actionScope?.add(cue.asset);void this.requestAction(cue.asset,-10);}}
  get loadingStats(){return {...this.loads.stats,recordings:Object.keys(this.recordingBuffers).length,actions:Object.keys(this.actionBuffers).length,pcmBytes:[...Object.values(this.recordingBuffers),...Object.values(this.actionBuffers)].reduce((sum,buffer)=>sum+(buffer?.length??0)*(buffer?.numberOfChannels??0)*4,0)};}

  private playBodyCue(asset: 'shiver' | 'gasp', voice: 'woman' | 'man', gainValue: number, cooldown: number): void {
    const key: Recording = `${voice}${asset==='shiver'?'Shiver':'Gasp'}` as Recording;
    const context = this.context, buffer = this.recordingBuffers[key];
    if (!context || !this.master || !buffer || this.bodyCue) return;
    const source = context.createBufferSource(), gain = context.createGain();
    const trim = bodyCueTrim[key as keyof typeof bodyCueTrim] ?? 1;
    source.buffer = buffer; gain.gain.value = gainValue*trim;
    if(this.bodyTimer!==undefined){clearTimeout(this.bodyTimer);this.bodyTimer=undefined;}
    source.connect(gain).connect(this.effectsBus ?? this.master); source.start();
    if(asset==='gasp'&&voice==='woman')this.onBodyGasp?.();
    this.bodyCue = { source, gain, trim }; this.nextBodyCueAt = context.currentTime + cooldown;
    source.onended = () => {
      const current=this.bodyCue?.source===source;
      if(current)this.bodyCue=null;
      source.disconnect(); gain.disconnect();
      // Empty stamina may stay at exactly zero, with no React dependency
      // changes. Schedule the next breath from audio completion, not renders.
      if(current&&!this.disposed&&this.enabled&&!this.state.muted&&bodyCuePlan(this.state.bodyCause,this.state.bodyIntensity,this.state.sensory,this.state.bodyExhausted)){
        this.bodyTimer=setTimeout(()=>{this.bodyTimer=undefined;this.update(this.state);},Math.max(20,(this.nextBodyCueAt-context.currentTime)*1000));
      }
    };
  }

  private stopBodyCue(): void {
    if(this.bodyTimer!==undefined){clearTimeout(this.bodyTimer);this.bodyTimer=undefined;}
    const cue = this.bodyCue;
    if (!cue) return;
    this.bodyCue = null;
    try { cue.source.stop(); } catch { /* The cue has already ended. */ }
    cue.source.disconnect(); cue.gain.disconnect();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.operation++; this.enabled = false; this.silence();
    this.loads.dispose();
    this.stopBodyCue();
    this.stopActionCues();
    this.stopEnvironmentCues();
    this.air.clear();
    this.music?.dispose(); this.music = null;
    this.sources.forEach(source => { try { source.stop(); } catch { /* Already stopped. */ } source.disconnect(); });
    this.nodes.forEach(node => node.disconnect()); this.master?.disconnect();
    void this.context?.close().catch(() => { /* Already closed or browser context was lost. */ });
    this.context = null; this.master = null;this.windEdge=null;this.windEdgeFilter=null; this.rainFilter = null; this.sources = []; this.nodes = []; this.tracks = {}; this.recordingGains = {}; this.recordingBuffers = {}; this.actionBuffers = {}; this.ambienceBus = null; this.effectsBus = null;
  }
}
