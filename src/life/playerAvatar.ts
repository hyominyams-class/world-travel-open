import avatarRender from './playerAvatarRender.generated.json';
import avatarFirstPersonRender from './playerAvatarFirstPersonRender.generated.json';

export const playerAvatarIds = ['woman'] as const;
/** 'man' remains readable as a legacy preference, never a loadable player. */
export type PlayerAvatarId = 'woman' | 'man';

export interface PlayerAvatarDefinition {
  id: PlayerAvatarId;
  url: string;
  /** Optional texture-only derivative; url remains the preserved original. */
  textureVariant?:{url:string;textureUrl:string;sha256:string;sourceSha256:string};
  /** Hands-only presentation; full-body paths keep the higher-resolution atlas. */
  firstPersonTextureVariant?:PlayerAvatarDefinition['textureVariant'];
  motions: { idle: string; walk: string; run: string };
  heightM: number;
  forwardYaw: number;
  /** A supplied standing pose, held until a dedicated idle clip is available. */
  idleFrame?: number;
}

export const playerAvatars: Record<typeof playerAvatarIds[number], PlayerAvatarDefinition> = {
  woman: { id: 'woman', url: '/assets/characters/player-cardigan-hair-v2.glb', textureVariant:{url:avatarRender.glb,textureUrl:avatarRender.sharedTextures.find(url=>url.endsWith('.ktx2'))!,sha256:avatarRender.contentSha256,sourceSha256:avatarRender.ktx2.sourceSha256}, firstPersonTextureVariant:{url:avatarFirstPersonRender.glb,textureUrl:avatarFirstPersonRender.sharedTextures.find(url=>url.endsWith('.ktx2'))!,sha256:avatarFirstPersonRender.contentSha256,sourceSha256:avatarFirstPersonRender.ktx2.sourceSha256}, motions: { idle: 'Idle_ReferencePose', walk: 'Walking', run: 'Running' }, heightM: 1.67, forwardYaw: Math.PI, idleFrame: 0 },
};

const STORAGE_KEY = 'seoul.player.avatar.v1';

export function loadPlayerAvatar(storage: Pick<Storage, 'getItem'> | null): PlayerAvatarId {
  try {
    const value = storage?.getItem(STORAGE_KEY);
    if (value === 'woman') return value as PlayerAvatarId;
  } catch { /* A blocked preference store keeps the default avatar playable. */ }
  return 'woman';
}

export function savePlayerAvatar(storage: Pick<Storage, 'setItem'> | null, avatar: PlayerAvatarId): boolean {
  try { storage?.setItem(STORAGE_KEY, 'woman'); return !!storage; } catch { return false; }
}
