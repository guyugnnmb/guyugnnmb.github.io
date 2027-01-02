import type { SpinType, TetrominoType } from './tetrisEngine';

export const TECH_STATS_STORAGE_KEY = 'guyugnnmb-tetris-tech-stats-v1';

export type TechniqueKey =
  | 'tSpinSingle'
  | 'tSpinDouble'
  | 'tSpinTriple'
  | 'tSpinMini'
  | 'tSpinZero'
  | 'quad'
  | 'allClear'
  | 'iSpin'
  | 'jSpin'
  | 'lSpin'
  | 'sSpin'
  | 'zSpin';

export type TechniqueCounts = Record<TechniqueKey, number>;

export interface TechniqueDefinition {
  key: TechniqueKey;
  label: string;
  zhLabel: string;
  pieceType: TetrominoType | null;
  group: 'tspin' | 'clear' | 'allspin';
}

export const TECHNIQUE_DEFINITIONS: readonly TechniqueDefinition[] = [
  { key: 'tSpinSingle', label: 'T-Spin Single', zhLabel: 'T旋单消', pieceType: 'T', group: 'tspin' },
  { key: 'tSpinDouble', label: 'T-Spin Double', zhLabel: 'T旋双消', pieceType: 'T', group: 'tspin' },
  { key: 'tSpinTriple', label: 'T-Spin Triple', zhLabel: 'T旋三消', pieceType: 'T', group: 'tspin' },
  { key: 'tSpinMini', label: 'T-Spin Mini', zhLabel: '迷你T旋', pieceType: 'T', group: 'tspin' },
  { key: 'tSpinZero', label: 'T-Spin 空转', zhLabel: 'T旋零消', pieceType: 'T', group: 'tspin' },
  { key: 'quad', label: 'Quad', zhLabel: '四连消', pieceType: 'I', group: 'clear' },
  { key: 'allClear', label: 'All Clear', zhLabel: '全消 PC', pieceType: null, group: 'clear' },
  { key: 'iSpin', label: 'I-Spin', zhLabel: 'I旋', pieceType: 'I', group: 'allspin' },
  { key: 'jSpin', label: 'J-Spin', zhLabel: 'J旋', pieceType: 'J', group: 'allspin' },
  { key: 'lSpin', label: 'L-Spin', zhLabel: 'L旋', pieceType: 'L', group: 'allspin' },
  { key: 'sSpin', label: 'S-Spin', zhLabel: 'S旋', pieceType: 'S', group: 'allspin' },
  { key: 'zSpin', label: 'Z-Spin', zhLabel: 'Z旋', pieceType: 'Z', group: 'allspin' },
];

export const TECHNIQUE_KEYS: readonly TechniqueKey[] = TECHNIQUE_DEFINITIONS.map((d) => d.key);

export interface TechniqueEventLike {
  pieceType: TetrominoType;
  lines: number;
  spin: SpinType;
  allClear: boolean;
}

export function createEmptyTechniqueCounts(): TechniqueCounts {
  return {
    tSpinSingle: 0,
    tSpinDouble: 0,
    tSpinTriple: 0,
    tSpinMini: 0,
    tSpinZero: 0,
    quad: 0,
    allClear: 0,
    iSpin: 0,
    jSpin: 0,
    lSpin: 0,
    sSpin: 0,
    zSpin: 0,
  };
}

export function getEventTechniqueKeys(event: TechniqueEventLike): TechniqueKey[] {
  const keys: TechniqueKey[] = [];

  if (event.spin === 't-spin') {
    if (event.lines <= 0) keys.push('tSpinZero');
    else if (event.lines === 1) keys.push('tSpinSingle');
    else if (event.lines === 2) keys.push('tSpinDouble');
    else keys.push('tSpinTriple');
  } else if (event.spin === 't-spin-mini') {
    keys.push('tSpinMini');
  } else if (event.spin === 'all-spin') {
    switch (event.pieceType) {
      case 'I':
        keys.push('iSpin');
        break;
      case 'J':
        keys.push('jSpin');
        break;
      case 'L':
        keys.push('lSpin');
        break;
      case 'S':
        keys.push('sSpin');
        break;
      case 'Z':
        keys.push('zSpin');
        break;
      default:
        break;
    }
  }

  if (event.lines === 4) {
    keys.push('quad');
  }

  if (event.allClear) {
    keys.push('allClear');
  }

  return keys;
}

export function applyEventToTechniqueCounts(
  counts: TechniqueCounts,
  event: TechniqueEventLike,
): TechniqueCounts {
  const keys = getEventTechniqueKeys(event);
  if (keys.length === 0) return counts;
  const next: TechniqueCounts = { ...counts };
  for (const key of keys) {
    next[key] += 1;
  }
  return next;
}

export function sumTSpinCounts(counts: TechniqueCounts): number {
  return (
    counts.tSpinSingle +
    counts.tSpinDouble +
    counts.tSpinTriple +
    counts.tSpinMini +
    counts.tSpinZero
  );
}

export function sumAllSpinCounts(counts: TechniqueCounts): number {
  return counts.iSpin + counts.jSpin + counts.lSpin + counts.sSpin + counts.zSpin;
}

export function sumTechniqueCounts(counts: TechniqueCounts): number {
  let total = 0;
  for (const key of TECHNIQUE_KEYS) {
    total += counts[key];
  }
  return total;
}

function clampNonNegInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

export function sanitizeTechniqueCounts(raw: unknown): TechniqueCounts {
  const base = createEmptyTechniqueCounts();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  for (const key of TECHNIQUE_KEYS) {
    base[key] = clampNonNegInt(obj[key]);
  }
  return base;
}

export function loadLifetimeTechniqueCounts(
  storage?: Pick<Storage, 'getItem'>,
): TechniqueCounts {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return createEmptyTechniqueCounts();
    const raw = store.getItem(TECH_STATS_STORAGE_KEY);
    if (!raw) return createEmptyTechniqueCounts();
    return sanitizeTechniqueCounts(JSON.parse(raw));
  } catch {
    return createEmptyTechniqueCounts();
  }
}

export function saveLifetimeTechniqueCounts(
  counts: TechniqueCounts,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(TECH_STATS_STORAGE_KEY, JSON.stringify(counts));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function resetLifetimeTechniqueCounts(
  storage?: Pick<Storage, 'setItem'>,
): TechniqueCounts {
  const empty = createEmptyTechniqueCounts();
  saveLifetimeTechniqueCounts(empty, storage);
  return empty;
}
