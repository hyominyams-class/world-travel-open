import { afterEach, describe, expect, it, vi } from 'vitest';
import { musicLevel, MUSIC_BASE_GAIN, PlaceMusic, placeMusicSources, placeMusicTracks, type PlaceMusicTrack } from '../src/life/placeMusic';
import { defaultAudioMix, loadAudioMix, parseAudioMix, saveAudioMix } from '../src/life/audioMix';
import { places } from '../src/life/state';

function fakeElement() {
  const listeners: Record<string, (() => void)[]> = {};
  const element = {
    src: '', preload: 'none', crossOrigin: '', paused: true, currentTime: 0,
    setAttribute: vi.fn(), removeAttribute: vi.fn((name: string) => { if (name === 'src') element.src = ''; }),
    canPlayType: vi.fn(() => 'probably'),
    play: vi.fn(async () => { element.paused = false; }),
    pause: vi.fn(() => { element.paused = true; }),
    load: vi.fn(),
    addEventListener: vi.fn((type: string, fn: () => void) => { (listeners[type] ??= []).push(fn); }),
    emit(type: string) { for (const fn of listeners[type] ?? []) fn(); },
  };
  return element;
}
function fakeContext() {
  const param = () => ({ value: 0, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(function (this: { value: number }, v: number) { this.value = v; }), linearRampToValueAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn((next: unknown) => next), disconnect: vi.fn() });
  return {
    currentTime: 5,
    createGain: vi.fn(() => ({ ...node(), gain: param() })),
    createMediaElementSource: vi.fn(() => node()),
  };
}
const track: PlaceMusicTrack = { id: 'cityhall', loopEnd: 60, gain: 1 };

afterEach(() => { vi.useRealTimers(); for (const key of Object.keys(placeMusicTracks)) if (key.startsWith('test_')) delete (placeMusicTracks as Record<string, unknown>)[key]; });

describe('place music level', () => {
  it('stays under the ambience bed, follows the slider and ducks for heavy rain outdoors only', () => {
    const base = musicLevel({ volume: 1, muted: false });
    expect(base).toBe(MUSIC_BASE_GAIN);
    expect(musicLevel({ volume: .5, muted: false })).toBeCloseTo(base * .25);
    expect(musicLevel({ volume: 1, muted: false, outdoors: true, rainIntensity: 1 })).toBeLessThan(base);
    expect(musicLevel({ volume: 1, muted: false, outdoors: false, rainIntensity: 1 })).toBe(base);
    expect(musicLevel({ volume: 1, muted: true })).toBe(0);
    expect(musicLevel({ volume: 1, muted: false, suppressed: true })).toBe(0);
    expect(musicLevel({ volume: 0, muted: false })).toBe(0);
  });
  it('only lists real place ids, one track each, under the web loop budget', () => {
    for (const [place, entry] of Object.entries(placeMusicTracks)) {
      expect(places).toContain(place);
      expect(entry!.id).toBe(place);
      expect(entry!.loopEnd).toBeGreaterThanOrEqual(30);
      expect(entry!.loopEnd).toBeLessThanOrEqual(75);
    }
    const ids = Object.values(placeMusicTracks).map(entry => entry!.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(placeMusicSources(track)).toEqual({ m4a: '/audio/bgm/v1/cityhall.m4a', mp3: '/audio/bgm/v1/cityhall.mp3' });
  });
});

describe('place music streaming', () => {
  function setup() {
    vi.useFakeTimers();
    (placeMusicTracks as Record<string, PlaceMusicTrack>).test_a = { id: 'test_a', loopEnd: 40, gain: 1 };
    (placeMusicTracks as Record<string, PlaceMusicTrack>).test_b = { id: 'test_b', loopEnd: 50, gain: .8 };
    const context = fakeContext(), elements: ReturnType<typeof fakeElement>[] = [];
    const music = new PlaceMusic(context as unknown as AudioContext, {} as AudioNode, () => { const el = fakeElement(); elements.push(el); return el as unknown as HTMLAudioElement; });
    return { context, elements, music };
  }
  it('uses two streaming elements and never an AudioBuffer', () => {
    const { context, elements, music } = setup();
    expect(elements).toHaveLength(2);
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(2);
    music.dispose();
  });
  it('loads the place track, plays only when audible, and pauses when muted', async () => {
    const { elements, music } = setup();
    music.setPlace('test_a');
    expect(elements[0].src).toBe('/audio/bgm/v1/test_a.m4a');
    expect(elements[0].play).not.toHaveBeenCalled();
    music.update({ volume: .7, muted: false });
    expect(elements[0].play).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    music.update({ volume: .7, muted: true });
    vi.advanceTimersByTime(500);
    expect(elements[0].paused).toBe(true);
    music.dispose();
  });
  it('falls back to MP3 where AAC is unsupported', () => {
    const { elements, music } = setup();
    elements[0].canPlayType.mockReturnValue('');
    music.setPlace('test_a');
    expect(elements[0].src).toBe('/audio/bgm/v1/test_a.mp3');
    music.dispose();
  });
  it('crossfades to the next place on the other element and releases the old stream', () => {
    const { elements, music } = setup();
    music.update({ volume: 1, muted: false });
    music.setPlace('test_a');
    music.setPlace('test_b');
    expect(elements[1].src).toBe('/audio/bgm/v1/test_b.m4a');
    expect(music.stats.loaded.sort()).toEqual(['test_a', 'test_b']);
    vi.advanceTimersByTime(3000);
    expect(music.stats.loaded).toEqual(['test_b']);
    expect(elements[0].removeAttribute).toHaveBeenCalledWith('src');
    expect(elements[0].load).toHaveBeenCalled();
    music.dispose();
  });
  it('a place without music fades out and releases everything', () => {
    const { elements, music } = setup();
    music.update({ volume: 1, muted: false });
    music.setPlace('test_a');
    music.setPlace('apartment_without_track');
    vi.advanceTimersByTime(3000);
    expect(music.stats.loaded).toEqual([]);
    expect(elements.every(el => el.src === '')).toBe(true);
    music.dispose();
  });
  it('hands the loop seam to the partner element at the matching offset', async () => {
    const { elements, music } = setup();
    music.update({ volume: 1, muted: false });
    music.setPlace('test_a');
    await Promise.resolve();
    elements[0].paused = false; elements[0].currentTime = 37;
    vi.advanceTimersByTime(70);
    expect(elements[1].src).toBe('/audio/bgm/v1/test_a.m4a');
    expect(elements[1].play).not.toHaveBeenCalled();
    elements[0].currentTime = 40.02;
    vi.advanceTimersByTime(70);
    expect(elements[1].play).toHaveBeenCalledTimes(1);
    await Promise.resolve(); await Promise.resolve();
    expect(music.stats.track).toBe('test_a');
    vi.advanceTimersByTime(1000);
    expect(elements[0].src).toBe('');
    music.dispose();
  });
});

describe('audio mix preference', () => {
  it('parses, clamps and falls back to defaults', () => {
    expect(parseAudioMix(null)).toEqual(defaultAudioMix);
    expect(parseAudioMix('nope')).toEqual(defaultAudioMix);
    expect(parseAudioMix('{"music":2,"ambience":-1,"effects":0.4}')).toEqual({ music: 1, ambience: 0, effects: .4 });
    expect(parseAudioMix('{"music":"x"}')).toEqual(defaultAudioMix);
  });
  it('round-trips through storage and survives storage failures', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
    saveAudioMix(storage, { music: .3, ambience: .8, effects: .5 });
    expect(loadAudioMix(storage)).toEqual({ music: .3, ambience: .8, effects: .5 });
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(loadAudioMix(broken)).toEqual(defaultAudioMix);
    expect(() => saveAudioMix(broken, defaultAudioMix)).not.toThrow();
  });
});
