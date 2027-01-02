import {
  SOUND_PACKS,
  playTetrisSfx,
  preloadSoundPack,
  previewSoundPack,
  type PlaySfxOptions,
  type SoundPackId,
  type TetrisSfxKind,
} from './tetrisAudio';

export {
  SOUND_PACKS,
  playTetrisSfx,
  preloadSoundPack,
  previewSoundPack,
  type PlaySfxOptions,
  type SoundPackId,
  type TetrisSfxKind,
};

export const HANDLING_STORAGE_KEY = 'guyugnnmb-tetris-handling-v1';

export const SDF_INFINITY = 41;

export interface TetrisHandlingConfig {
  /** Delayed Auto Shift (ms) before horizontal auto-repeat starts */
  dasMs: number;
  /** Auto Repeat Rate (ms) between horizontal steps; 0 = instant wall shift */
  arrMs: number;
  /** Soft Drop Factor multiplier (1-40); 41 represents Infinity (Sonic Drop) */
  sdf: number;
  /** DAS Cut Delay (ms) applied briefly after locking a piece */
  dcdMs: number;
  /** Enable synthesized gameplay audio */
  sfxEnabled: boolean;
  /** Selected competitive audio pack */
  soundPack: SoundPackId;
  /** Audio master volume (0-100) */
  sfxVolume: number;
}

export interface HandlingPreset {
  id: string;
  name: string;
  desc: string;
  config: Pick<TetrisHandlingConfig, 'dasMs' | 'arrMs' | 'sdf' | 'dcdMs'>;
}

export const HANDLING_PRESETS: readonly HandlingPreset[] = [
  {
    id: 'tetrio-default',
    name: 'TETR.IO 默认',
    desc: '167ms / 33ms / 6×',
    config: { dasMs: 167, arrMs: 33, sdf: 6, dcdMs: 17 },
  },
  {
    id: 'competitive',
    name: '竞技顺手',
    desc: '133ms / 0ms / ∞',
    config: { dasMs: 133, arrMs: 0, sdf: SDF_INFINITY, dcdMs: 0 },
  },
  {
    id: 'pro',
    name: '极速竞技',
    desc: '100ms / 0ms / ∞',
    config: { dasMs: 100, arrMs: 0, sdf: SDF_INFINITY, dcdMs: 0 },
  },
];

const VALID_PACK_IDS = new Set<SoundPackId>(SOUND_PACKS.map((p) => p.id));

export function createDefaultHandling(): TetrisHandlingConfig {
  return {
    dasMs: 133,
    arrMs: 0,
    sdf: SDF_INFINITY,
    dcdMs: 0,
    sfxEnabled: true,
    soundPack: 'tetrio',
    sfxVolume: 80,
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function sanitizeHandlingConfig(raw: unknown): TetrisHandlingConfig {
  const def = createDefaultHandling();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  return {
    dasMs: clampInt(obj.dasMs, 50, 250, def.dasMs),
    arrMs: clampInt(obj.arrMs, 0, 80, def.arrMs),
    sdf: clampInt(obj.sdf, 1, SDF_INFINITY, def.sdf),
    dcdMs: clampInt(obj.dcdMs, 0, 60, def.dcdMs),
    sfxEnabled: typeof obj.sfxEnabled === 'boolean' ? obj.sfxEnabled : def.sfxEnabled,
    soundPack:
      typeof obj.soundPack === 'string' && VALID_PACK_IDS.has(obj.soundPack as SoundPackId)
        ? (obj.soundPack as SoundPackId)
        : def.soundPack,
    sfxVolume: clampInt(obj.sfxVolume, 0, 100, def.sfxVolume),
  };
}

export function loadHandlingConfig(storage?: Pick<Storage, 'getItem'>): TetrisHandlingConfig {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return createDefaultHandling();
    const raw = store.getItem(HANDLING_STORAGE_KEY);
    if (!raw) return createDefaultHandling();
    return sanitizeHandlingConfig(JSON.parse(raw));
  } catch {
    return createDefaultHandling();
  }
}

export function saveHandlingConfig(config: TetrisHandlingConfig, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(HANDLING_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
