import { useSyncExternalStore } from 'react';
import type { CatMood } from './pantryCatLogic';

export const EASTER_STORAGE_KEY = 'guyugnnmb-easter-v1';

export interface TetrisProgress {
  highScore: number;
  gamesPlayed: number;
  totalLines: number;
  maxLevel: number;
  hadTetrisClear: boolean;
}

export interface CatProgress {
  petCount: number;
  nightVisitCount: number;
  lastPetAt: string | null;
  seenMoods: CatMood[];
}

export interface PaletteProgress {
  openCount: number;
}

export interface EasterState {
  tetris: TetrisProgress;
  cat: CatProgress;
  palette: PaletteProgress;
}

export interface EasterAchievement {
  id: string;
  title: string;
  detail: string;
  unlocked: boolean;
}

export interface EasterSummary {
  unlockedCount: number;
  totalCount: number;
  completionPct: number;
  achievements: EasterAchievement[];
}

export function createDefaultEasterState(): EasterState {
  return {
    tetris: {
      highScore: 0,
      gamesPlayed: 0,
      totalLines: 0,
      maxLevel: 1,
      hadTetrisClear: false,
    },
    cat: {
      petCount: 0,
      nightVisitCount: 0,
      lastPetAt: null,
      seenMoods: [],
    },
    palette: {
      openCount: 0,
    },
  };
}

const VALID_MOODS = new Set<CatMood>(['dozing', 'alert', 'purring', 'stretch', 'night_owl']);

function clampNonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

export function sanitizeEasterState(raw: unknown): EasterState {
  const def = createDefaultEasterState();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const t = (obj.tetris && typeof obj.tetris === 'object' ? obj.tetris : {}) as Record<string, unknown>;
  const c = (obj.cat && typeof obj.cat === 'object' ? obj.cat : {}) as Record<string, unknown>;
  const p = (obj.palette && typeof obj.palette === 'object' ? obj.palette : {}) as Record<string, unknown>;

  const seenMoods = Array.isArray(c.seenMoods)
    ? Array.from(new Set(c.seenMoods.filter((m): m is CatMood => typeof m === 'string' && VALID_MOODS.has(m as CatMood))))
    : [];

  return {
    tetris: {
      highScore: clampNonNegInt(t.highScore, 0),
      gamesPlayed: clampNonNegInt(t.gamesPlayed, 0),
      totalLines: clampNonNegInt(t.totalLines, 0),
      maxLevel: Math.max(1, clampNonNegInt(t.maxLevel, 1)),
      hadTetrisClear: Boolean(t.hadTetrisClear),
    },
    cat: {
      petCount: clampNonNegInt(c.petCount, 0),
      nightVisitCount: clampNonNegInt(c.nightVisitCount, 0),
      lastPetAt: typeof c.lastPetAt === 'string' ? c.lastPetAt : null,
      seenMoods,
    },
    palette: {
      openCount: clampNonNegInt(p.openCount, 0),
    },
  };
}

export function loadEasterState(storage?: Pick<Storage, 'getItem'>): EasterState {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return createDefaultEasterState();
    const raw = store.getItem(EASTER_STORAGE_KEY);
    if (!raw) return createDefaultEasterState();
    return sanitizeEasterState(JSON.parse(raw));
  } catch {
    return createDefaultEasterState();
  }
}

export function saveEasterState(state: EasterState, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(EASTER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore SecurityError / QuotaExceededError in private browsing
  }
}

export function reduceRecordTetrisScore(
  state: EasterState,
  update: {
    score: number;
    linesDelta?: number;
    level?: number;
    tetrisClear?: boolean;
    incrementGame?: boolean;
  },
): EasterState {
  const nextHigh = Math.max(state.tetris.highScore, clampNonNegInt(update.score, 0));
  const nextGames = state.tetris.gamesPlayed + (update.incrementGame ? 1 : 0);
  const nextLines = state.tetris.totalLines + clampNonNegInt(update.linesDelta ?? 0, 0);
  const nextMaxLevel = Math.max(state.tetris.maxLevel, clampNonNegInt(update.level ?? 1, 1));
  const nextHadTetris = state.tetris.hadTetrisClear || Boolean(update.tetrisClear);

  if (
    nextHigh === state.tetris.highScore &&
    nextGames === state.tetris.gamesPlayed &&
    nextLines === state.tetris.totalLines &&
    nextMaxLevel === state.tetris.maxLevel &&
    nextHadTetris === state.tetris.hadTetrisClear
  ) {
    return state;
  }

  return {
    ...state,
    tetris: {
      highScore: nextHigh,
      gamesPlayed: nextGames,
      totalLines: nextLines,
      maxLevel: nextMaxLevel,
      hadTetrisClear: nextHadTetris,
    },
  };
}

export function reduceRecordCatPet(
  state: EasterState,
  info: { mood: CatMood; isNight: boolean; timestamp?: string },
): EasterState {
  const seenMoods = state.cat.seenMoods.includes(info.mood)
    ? state.cat.seenMoods
    : [...state.cat.seenMoods, info.mood];

  return {
    ...state,
    cat: {
      petCount: state.cat.petCount + 1,
      nightVisitCount: state.cat.nightVisitCount + (info.isNight ? 1 : 0),
      lastPetAt: info.timestamp ?? new Date().toISOString(),
      seenMoods,
    },
  };
}

export function reduceRecordPaletteOpen(state: EasterState): EasterState {
  return {
    ...state,
    palette: {
      openCount: state.palette.openCount + 1,
    },
  };
}

export function computeEasterSummary(state: EasterState): EasterSummary {
  const achievements: EasterAchievement[] = [
    {
      id: 'palette-scout',
      title: '键盘行者',
      detail: '通过 Cmd/Ctrl + K 呼出命令面板',
      unlocked: state.palette.openCount >= 1,
    },
    {
      id: 'cat-first',
      title: '茶水间初遇',
      detail: '轻点页脚黑猫互动 1 次',
      unlocked: state.cat.petCount >= 1,
    },
    {
      id: 'cat-regular',
      title: '窗台熟客',
      detail: '累计安抚茶水间黑猫 5 次',
      unlocked: state.cat.petCount >= 5,
    },
    {
      id: 'cat-night',
      title: '零点巡茶',
      detail: '在 23:00-05:00 时段遇见值班黑猫',
      unlocked: state.cat.nightVisitCount >= 1,
    },
    {
      id: 'tetris-starter',
      title: '方块入局',
      detail: '开启至少 1 局极简俄罗斯方块',
      unlocked: state.tetris.gamesPlayed >= 1,
    },
    {
      id: 'tetris-lines',
      title: '秩序整理',
      detail: '俄罗斯方块累计消除 10 行',
      unlocked: state.tetris.totalLines >= 10,
    },
    {
      id: 'tetris-score',
      title: '千分节奏',
      detail: '俄罗斯方块单局得分达到 1,000',
      unlocked: state.tetris.highScore >= 1000,
    },
  ];

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const totalCount = achievements.length;
  const completionPct = Math.round((unlockedCount / totalCount) * 100);

  return {
    unlockedCount,
    totalCount,
    completionPct,
    achievements,
  };
}

// Reactive singleton store for UI components
let currentState: EasterState = loadEasterState();
const listeners = new Set<() => void>();

function emit(next: EasterState) {
  if (next === currentState) return;
  currentState = next;
  saveEasterState(currentState);
  for (const fn of listeners) fn();
}

export function getEasterStateSnapshot(): EasterState {
  return currentState;
}

export function subscribeEasterState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function recordTetrisProgress(update: {
  score: number;
  linesDelta?: number;
  level?: number;
  tetrisClear?: boolean;
  incrementGame?: boolean;
}): void {
  emit(reduceRecordTetrisScore(currentState, update));
}

export function recordCatInteraction(info: { mood: CatMood; isNight: boolean; timestamp?: string }): void {
  emit(reduceRecordCatPet(currentState, info));
}

export function recordPaletteOpen(): void {
  emit(reduceRecordPaletteOpen(currentState));
}

export function resetAllEasterProgress(): void {
  emit(createDefaultEasterState());
}

export function useEasterState(): EasterState {
  return useSyncExternalStore(subscribeEasterState, getEasterStateSnapshot, createDefaultEasterState);
}
