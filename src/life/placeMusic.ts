/**
 * Per-place background music.
 *
 * Music is streamed through a media element instead of decoded into an
 * AudioBuffer: a 60-90 s stereo track would cost ~20-30 MB of PCM on a phone,
 * while a streaming element keeps only a small decode window. Two elements
 * exist so a place change or a loop seam can crossfade; only one plays outside
 * those short overlaps. Nothing is kept for a place the player has left.
 */
import type { Place } from './state';
import generatedTracks from './placeMusic.generated.json';

export type MusicPlace = Place;
export interface PlaceMusicTrack {
  /** Stable asset id; also the file stem under /audio/bgm/v1/. */
  id: string;
  /** Seconds of the loop body. The file carries a short copy of the head after it. */
  loopEnd: number;
  /** Relative trim so every track sits at the same perceived level. */
  gain: number;
}

export const MUSIC_VERSION = 'v1';
/** Written by tools/audio/encode_place_music.mjs. A place without an entry stays silent. */
export const placeMusicTracks: Partial<Record<MusicPlace, PlaceMusicTrack>> = generatedTracks as Partial<Record<MusicPlace, PlaceMusicTrack>>;

export function placeMusicTrack(place: string): PlaceMusicTrack | null {
  return (placeMusicTracks as Record<string, PlaceMusicTrack | undefined>)[place] ?? null;
}
export function placeMusicSources(track: PlaceMusicTrack): { m4a: string; mp3: string } {
  const stem = `/audio/bgm/${MUSIC_VERSION}/${track.id}`;
  return { m4a: `${stem}.m4a`, mp3: `${stem}.mp3` };
}

export interface MusicMixState {
  /** 0..1 player setting. */
  volume: number;
  muted: boolean;
  /** Something else owns the soundtrack (arrival film, photo, pause). */
  suppressed?: boolean;
  rainIntensity?: number;
  outdoors?: boolean;
  bodyExhausted?: boolean;
}
/** Base level keeps music under the place ambience; the settings slider scales it. */
export const MUSIC_BASE_GAIN = .26;
export function musicLevel(state: MusicMixState, trackGain = 1): number {
  if (state.muted || state.suppressed) return 0;
  const volume = Math.max(0, Math.min(1, state.volume));
  const rain = state.outdoors ? Math.max(0, Math.min(1, state.rainIntensity ?? 0)) : 0;
  const duck = (1 - rain * .3) * (state.bodyExhausted ? .6 : 1);
  return MUSIC_BASE_GAIN * trackGain * volume * volume * duck;
}

/** Seconds; place changes are slower than loop seams. */
export const PLACE_FADE = 2.4;
export const SEAM_FADE = .35;
/** Seconds of the head copied after the loop body in every encoded file. */
export const HEAD_COPY = 5;
const SEAM_PREPARE = 4;

interface Voice {
  element: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  track: PlaceMusicTrack | null;
  place: string | null;
  releaseTimer?: ReturnType<typeof setTimeout>;
}

function preferredSource(element: HTMLAudioElement, track: PlaceMusicTrack): string {
  const sources = placeMusicSources(track);
  const aac = typeof element.canPlayType === 'function' ? element.canPlayType('audio/mp4; codecs="mp4a.40.2"') : '';
  return aac ? sources.m4a : sources.mp3;
}

/** A 1-sample silent WAV used once from the enabling gesture so iOS allows later play() calls. */
const SILENT_WAV = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQIAAAAAAA==';

export class PlaceMusic {
  private voices: Voice[] = [];
  private current: Voice | null = null;
  private prepared: Voice | null = null;
  private seamStarting = false;
  private place: string | null = null;
  private state: MusicMixState = { volume: .7, muted: true };
  private seamTimer?: ReturnType<typeof setInterval>;
  private disposed = false;
  private failed = new Set<string>();

  static supported(context: AudioContext): boolean {
    return typeof (context as Partial<AudioContext>).createMediaElementSource === 'function' && typeof globalThis.Audio === 'function';
  }

  constructor(private readonly context: AudioContext, private readonly output: AudioNode, private readonly createElement: () => HTMLAudioElement = () => new Audio()) {
    for (let i = 0; i < 2; i++) {
      const element = this.createElement();
      element.preload = 'none';
      element.crossOrigin = 'anonymous';
      element.setAttribute?.('playsinline', '');
      const source = context.createMediaElementSource(element);
      const gain = context.createGain(); gain.gain.value = 0;
      source.connect(gain).connect(output);
      const voice: Voice = { element, source, gain, track: null, place: null };
      element.addEventListener('error', () => { if (voice.track) this.failed.add(voice.track.id); });
      this.voices.push(voice);
    }
  }

  /** Must run synchronously inside the enabling user gesture. */
  unlock(): void {
    for (const voice of this.voices) {
      if (voice.track) { void voice.element.play().catch(() => {}); continue; }
      voice.element.src = SILENT_WAV;
      void voice.element.play().then(() => { if (!voice.track) { voice.element.pause(); this.release(voice); } }).catch(() => {});
    }
  }

  /** Select the track for a place. Preloads it so it can start when audio is enabled. */
  setPlace(place: string): void {
    if (this.disposed || place === this.place) return;
    this.place = place;
    const track = placeMusicTrack(place);
    const previous = this.current;
    if (previous && previous.track && track && previous.track.id === track.id) { previous.place = place; return; }
    if (previous) this.fadeOut(previous, PLACE_FADE);
    this.current = null;
    if (!track || this.failed.has(track.id)) return;
    const voice = this.idleVoice(previous);
    this.load(voice, track, place, 0);
    this.current = voice;
    this.apply(PLACE_FADE);
  }

  update(state: MusicMixState): void {
    if (this.disposed) return;
    this.state = state;
    this.apply(.5);
  }

  get stats() {
    return {
      place: this.place, track: this.current?.track?.id ?? null,
      playing: this.voices.filter(voice => !voice.element.paused).length,
      loaded: this.voices.filter(voice => voice.track).map(voice => voice.track!.id),
      level: this.current ? this.current.gain.gain.value : 0,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.seamTimer) clearInterval(this.seamTimer);
    for (const voice of this.voices) { this.release(voice); voice.source.disconnect(); voice.gain.disconnect(); }
    this.voices = []; this.current = null;
  }

  private audible(): boolean { return musicLevel(this.state) > 0; }

  private apply(fade: number): void {
    const voice = this.current, now = this.context.currentTime;
    if (!voice?.track) { this.watchSeam(false); return; }
    const level = musicLevel(this.state, voice.track.gain);
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(level, now, fade / 3);
    if (level > 0) {
      if (voice.element.paused) void voice.element.play().catch(() => {});
      this.watchSeam(true);
    } else if (!this.audible()) {
      // Silence must not keep decoding in the background.
      if (this.state.muted || this.state.suppressed) setTimeout(() => { if (this.current === voice && !this.audible()) voice.element.pause(); }, 400);
      this.watchSeam(false);
    }
  }

  private load(voice: Voice, track: PlaceMusicTrack, place: string, offset: number): void {
    if (voice.releaseTimer) { clearTimeout(voice.releaseTimer); voice.releaseTimer = undefined; }
    voice.gain.gain.cancelScheduledValues(this.context.currentTime);
    voice.gain.gain.setValueAtTime(0, this.context.currentTime);
    voice.track = track; voice.place = place;
    voice.element.preload = 'auto';
    const src = preferredSource(voice.element, track);
    if (!voice.element.src.endsWith(src)) voice.element.src = src;
    try { voice.element.currentTime = offset; } catch { /* Seek after metadata. */ }
  }

  private idleVoice(avoid: Voice | null): Voice {
    return this.voices.find(voice => voice !== avoid && !voice.track) ?? this.voices.find(voice => voice !== avoid) ?? this.voices[0];
  }

  private fadeOut(voice: Voice, seconds: number): void {
    const now = this.context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0, now, seconds / 4);
    if (voice.releaseTimer) clearTimeout(voice.releaseTimer);
    voice.releaseTimer = setTimeout(() => { voice.releaseTimer = undefined; if (voice !== this.current) this.release(voice); }, seconds * 1000 + 200);
  }

  /** Drop the stream entirely: the browser frees its decoder and buffered data. */
  private release(voice: Voice): void {
    if (voice.releaseTimer) { clearTimeout(voice.releaseTimer); voice.releaseTimer = undefined; }
    voice.element.pause();
    voice.track = null; voice.place = null;
    voice.element.preload = 'none';
    voice.element.removeAttribute('src');
    try { voice.element.load(); } catch { /* Detached element. */ }
  }

  private watchSeam(on: boolean): void {
    if (on && !this.seamTimer) this.seamTimer = setInterval(() => this.checkSeam(), 60);
    else if (!on && this.seamTimer) { clearInterval(this.seamTimer); this.seamTimer = undefined; }
  }

  /**
   * The file holds the loop body followed by a copy of its head (HEAD_COPY s),
   * so the next pass can start on identical audio while the old one keeps
   * playing. The partner element is buffered a few seconds before the seam.
   */
  private checkSeam(): void {
    const voice = this.current;
    if (!voice?.track || voice.element.paused) return;
    const position = voice.element.currentTime, track = voice.track;
    if (position < track.loopEnd - SEAM_PREPARE) return;
    let next = this.prepared;
    if (!next || next === voice || next.track?.id !== track.id) {
      next = this.idleVoice(voice);
      if (next.track) this.release(next);
      this.load(next, track, voice.place ?? this.place ?? '', 0);
      this.prepared = next;
    }
    if (position < track.loopEnd || this.seamStarting) return;
    this.seamStarting = true;
    const partner = next;
    try { partner.element.currentTime = position - track.loopEnd; } catch { /* Not seekable yet; starts at 0. */ }
    void partner.element.play().then(() => {
      this.seamStarting = false; this.prepared = null;
      if (this.disposed || this.current !== voice) { if (partner !== this.current) this.release(partner); return; }
      // Re-align to the old pass after the start latency, then crossfade.
      const drift = voice.element.currentTime - track.loopEnd - partner.element.currentTime;
      if (Math.abs(drift) > .04) { try { partner.element.currentTime += drift; } catch { /* Keep the small offset. */ } }
      this.current = partner;
      const now = this.context.currentTime, level = musicLevel(this.state, track.gain);
      partner.gain.gain.cancelScheduledValues(now);
      partner.gain.gain.setValueAtTime(0, now);
      partner.gain.gain.linearRampToValueAtTime(level, now + SEAM_FADE);
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + SEAM_FADE);
      voice.releaseTimer = setTimeout(() => { voice.releaseTimer = undefined; if (voice !== this.current) this.release(voice); }, SEAM_FADE * 1000 + 300);
    }).catch(() => { this.seamStarting = false; });
  }
}
