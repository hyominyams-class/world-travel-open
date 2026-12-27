/** Player-adjustable volumes. The master on/off switch stays a separate preference. */
export interface AudioMix { music: number; ambience: number; effects: number; }
export const audioMixChannels = ['music', 'ambience', 'effects'] as const;
export type AudioMixChannel = typeof audioMixChannels[number];
export const defaultAudioMix: AudioMix = Object.freeze({ music: .7, ambience: 1, effects: 1 });
export const AUDIO_MIX_KEY = 'travel.audio.mix.v1';

function clamp(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}
export function parseAudioMix(raw: string | null | undefined): AudioMix {
  if (!raw) return defaultAudioMix;
  try {
    const value = JSON.parse(raw) as Partial<Record<AudioMixChannel, unknown>>;
    return { music: clamp(value.music, defaultAudioMix.music), ambience: clamp(value.ambience, defaultAudioMix.ambience), effects: clamp(value.effects, defaultAudioMix.effects) };
  } catch { return defaultAudioMix; }
}
export function loadAudioMix(storage: Pick<Storage, 'getItem'> | null | undefined): AudioMix {
  try { return parseAudioMix(storage?.getItem(AUDIO_MIX_KEY)); } catch { return defaultAudioMix; }
}
export function saveAudioMix(storage: Pick<Storage, 'setItem'> | null | undefined, mix: AudioMix): void {
  try { storage?.setItem(AUDIO_MIX_KEY, JSON.stringify(mix)); } catch { /* The choice still applies in this tab. */ }
}
