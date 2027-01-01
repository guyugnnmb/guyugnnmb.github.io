import type { ActiveTimerSnapshot, AppDataState, FocusSession, Settings, Tag, TaskItem } from '../types';

export const STORAGE_KEY = 'tomato_focus_state_v1';
export const TIMER_STORAGE_KEY = 'tomato_focus_active_timer_v1';
export const DATA_VERSION = 1;

export const DEFAULT_SETTINGS: Settings = {
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  dailyGoalMinutes: 120,
  autoStartBreak: false,
  autoStartNextFocus: false,
  soundEnabled: true,
  notificationEnabled: false,
  tabTitleEnabled: true,
};

export const DEFAULT_TAGS: Tag[] = [
  { id: 'tag-algo', name: '算法', tone: 0 },
  { id: 'tag-dev', name: '开发', tone: 1 },
  { id: 'tag-read', name: '阅读', tone: 2 },
  { id: 'tag-ops', name: '运维', tone: 3 },
  { id: 'tag-misc', name: '杂项', tone: 5 },
];

export function createEmptyState(): AppDataState {
  return {
    version: DATA_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    tags: DEFAULT_TAGS.map((t) => ({ ...t })),
    tasks: [],
    sessions: [],
    seenAchievementIds: [],
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function sanitizeSettings(raw: unknown): Settings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    pomodoroMinutes: clampInt(obj.pomodoroMinutes, 1, 120, DEFAULT_SETTINGS.pomodoroMinutes),
    shortBreakMinutes: clampInt(obj.shortBreakMinutes, 1, 30, DEFAULT_SETTINGS.shortBreakMinutes),
    longBreakMinutes: clampInt(obj.longBreakMinutes, 5, 60, DEFAULT_SETTINGS.longBreakMinutes),
    longBreakInterval: clampInt(obj.longBreakInterval, 2, 8, DEFAULT_SETTINGS.longBreakInterval),
    dailyGoalMinutes: clampInt(obj.dailyGoalMinutes, 15, 720, DEFAULT_SETTINGS.dailyGoalMinutes),
    autoStartBreak: typeof obj.autoStartBreak === 'boolean' ? obj.autoStartBreak : DEFAULT_SETTINGS.autoStartBreak,
    autoStartNextFocus:
      typeof obj.autoStartNextFocus === 'boolean' ? obj.autoStartNextFocus : DEFAULT_SETTINGS.autoStartNextFocus,
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    notificationEnabled:
      typeof obj.notificationEnabled === 'boolean' ? obj.notificationEnabled : DEFAULT_SETTINGS.notificationEnabled,
    tabTitleEnabled: typeof obj.tabTitleEnabled === 'boolean' ? obj.tabTitleEnabled : DEFAULT_SETTINGS.tabTitleEnabled,
  };
}

function sanitizeTags(raw: unknown): Tag[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_TAGS.map((t) => ({ ...t }));
  }
  const seen = new Set<string>();
  const cleaned: Tag[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 16) : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    cleaned.push({
      id,
      name,
      tone: clampInt(obj.tone, 0, 5, cleaned.length % 6),
    });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_TAGS.map((t) => ({ ...t }));
}

function sanitizeTasks(raw: unknown, fallbackTagId: string): TaskItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: TaskItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.title !== 'string' || !obj.title.trim()) continue;
    cleaned.push({
      id: obj.id,
      title: obj.title.trim().slice(0, 80),
      tagId: typeof obj.tagId === 'string' && obj.tagId ? obj.tagId : fallbackTagId,
      estimatedPomodoros: clampInt(obj.estimatedPomodoros, 1, 20, 2),
      completedPomodoros: clampInt(obj.completedPomodoros, 0, 999, 0),
      done: Boolean(obj.done),
      createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now(),
      completedAt:
        typeof obj.completedAt === 'number' && Number.isFinite(obj.completedAt) ? obj.completedAt : undefined,
    });
  }
  return cleaned;
}

function sanitizeSessions(raw: unknown, fallbackTagId: string): FocusSession[] {
  if (!Array.isArray(raw)) return [];
  const validStatuses = new Set(['completed', 'partial', 'abandoned']);
  const validReasons = new Set(['interrupted', 'fatigue', 'finished_early', 'switched_task', 'other']);
  const cleaned: FocusSession[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string') continue;
    const mode = obj.mode === 'stopwatch' ? 'stopwatch' : 'pomodoro';
    const status = validStatuses.has(String(obj.status))
      ? (obj.status as FocusSession['status'])
      : 'completed';
    const startedAt = typeof obj.startedAt === 'number' && Number.isFinite(obj.startedAt) ? obj.startedAt : 0;
    const endedAt = typeof obj.endedAt === 'number' && Number.isFinite(obj.endedAt) ? obj.endedAt : 0;
    if (startedAt <= 0 || endedAt <= 0) continue;
    const elapsedSeconds = clampInt(obj.elapsedSeconds, 0, 86400, Math.max(0, Math.round((endedAt - startedAt) / 1000)));
    const recordedSeconds =
      status === 'abandoned'
        ? 0
        : clampInt(obj.recordedSeconds, 0, 86400, elapsedSeconds);
    cleaned.push({
      id: obj.id,
      mode,
      status,
      startedAt,
      endedAt,
      plannedSeconds: clampInt(obj.plannedSeconds, 0, 86400, mode === 'pomodoro' ? 1500 : 0),
      elapsedSeconds,
      recordedSeconds,
      tagId: typeof obj.tagId === 'string' && obj.tagId ? obj.tagId : fallbackTagId,
      taskId: typeof obj.taskId === 'string' ? obj.taskId : undefined,
      taskTitleSnapshot: typeof obj.taskTitleSnapshot === 'string' ? obj.taskTitleSnapshot : undefined,
      interruptReason:
        typeof obj.interruptReason === 'string' && validReasons.has(obj.interruptReason)
          ? (obj.interruptReason as FocusSession['interruptReason'])
          : undefined,
    });
  }
  return cleaned.sort((a, b) => b.endedAt - a.endedAt);
}

export function loadAppState(): AppDataState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const tags = sanitizeTags(parsed.tags);
    const fallbackTagId = tags[0].id;
    return {
      version: DATA_VERSION,
      settings: sanitizeSettings(parsed.settings),
      tags,
      tasks: sanitizeTasks(parsed.tasks, fallbackTagId),
      sessions: sanitizeSessions(parsed.sessions, fallbackTagId),
      seenAchievementIds: Array.isArray(parsed.seenAchievementIds)
        ? parsed.seenAchievementIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return createEmptyState();
  }
}

export function saveAppState(state: AppDataState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private-mode errors cleanly
  }
}

export function parseImportedState(jsonText: string): { ok: true; state: AppDataState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '备份文件格式无效，根节点应为 JSON 对象' };
    }
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.sessions) && !obj.settings && !Array.isArray(obj.tags)) {
      return { ok: false, error: '未检测到有效的番茄钟备份字段' };
    }
    const tags = sanitizeTags(obj.tags);
    const fallbackTagId = tags[0].id;
    const state: AppDataState = {
      version: DATA_VERSION,
      settings: sanitizeSettings(obj.settings),
      tags,
      tasks: sanitizeTasks(obj.tasks, fallbackTagId),
      sessions: sanitizeSessions(obj.sessions, fallbackTagId),
      seenAchievementIds: Array.isArray(obj.seenAchievementIds)
        ? obj.seenAchievementIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
    return { ok: true, state };
  } catch {
    return { ok: false, error: 'JSON 解析失败，请确认文件完整无损坏' };
  }
}

export function loadActiveTimer(defaultDurationMinutes: number, defaultTagId: string): ActiveTimerSnapshot {
  const fallback: ActiveTimerSnapshot = {
    mode: 'pomodoro',
    isRunning: false,
    endTimestamp: null,
    remainingMs: defaultDurationMinutes * 60 * 1000,
    plannedSeconds: defaultDurationMinutes * 60,
    accumulatedMs: 0,
    legStartedAt: null,
    sessionStartedAt: null,
    completedInCycle: 0,
    selectedTagId: defaultTagId,
    selectedTaskId: null,
  };
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return fallback;
    const obj = JSON.parse(raw) as Partial<ActiveTimerSnapshot>;
    const validModes = new Set(['pomodoro', 'shortBreak', 'longBreak', 'stopwatch']);
    if (!obj.mode || !validModes.has(obj.mode)) return fallback;
    return {
      mode: obj.mode,
      isRunning: Boolean(obj.isRunning),
      endTimestamp: typeof obj.endTimestamp === 'number' ? obj.endTimestamp : null,
      remainingMs: typeof obj.remainingMs === 'number' && obj.remainingMs >= 0 ? obj.remainingMs : fallback.remainingMs,
      plannedSeconds:
        typeof obj.plannedSeconds === 'number' && obj.plannedSeconds > 0
          ? obj.plannedSeconds
          : fallback.plannedSeconds,
      accumulatedMs: typeof obj.accumulatedMs === 'number' && obj.accumulatedMs >= 0 ? obj.accumulatedMs : 0,
      legStartedAt: typeof obj.legStartedAt === 'number' ? obj.legStartedAt : null,
      sessionStartedAt: typeof obj.sessionStartedAt === 'number' ? obj.sessionStartedAt : null,
      completedInCycle: typeof obj.completedInCycle === 'number' && obj.completedInCycle >= 0 ? obj.completedInCycle : 0,
      selectedTagId: typeof obj.selectedTagId === 'string' && obj.selectedTagId ? obj.selectedTagId : defaultTagId,
      selectedTaskId: typeof obj.selectedTaskId === 'string' ? obj.selectedTaskId : null,
    };
  } catch {
    return fallback;
  }
}

export function saveActiveTimer(snapshot: ActiveTimerSnapshot): void {
  try {
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage errors
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
