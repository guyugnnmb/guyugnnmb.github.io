export type TimerMode = 'pomodoro' | 'shortBreak' | 'longBreak' | 'stopwatch';

export type FocusSessionMode = 'pomodoro' | 'stopwatch';

export type SessionStatus = 'completed' | 'partial' | 'abandoned';

export type InterruptReason =
  | 'interrupted'
  | 'fatigue'
  | 'finished_early'
  | 'switched_task'
  | 'other';

export interface Tag {
  id: string;
  name: string;
  /** Shade index 0..5 mapped to site-theme CSS variable tokens */
  tone: number;
}

export interface TaskItem {
  id: string;
  title: string;
  tagId: string;
  estimatedPomodoros: number;
  completedPomodoros: number;
  done: boolean;
  createdAt: number;
  completedAt?: number;
}

export interface FocusSession {
  id: string;
  mode: FocusSessionMode;
  status: SessionStatus;
  startedAt: number;
  endedAt: number;
  /** Target duration in seconds; 0 for stopwatch */
  plannedSeconds: number;
  /** Actual elapsed seconds before finishing or stopping */
  elapsedSeconds: number;
  /** Seconds counted toward total focus duration (0 if abandoned) */
  recordedSeconds: number;
  tagId: string;
  taskId?: string;
  taskTitleSnapshot?: string;
  interruptReason?: InterruptReason;
}

export interface Settings {
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  dailyGoalMinutes: number;
  autoStartBreak: boolean;
  autoStartNextFocus: boolean;
  soundEnabled: boolean;
  notificationEnabled: boolean;
  tabTitleEnabled: boolean;
}

export interface ActiveTimerSnapshot {
  mode: TimerMode;
  isRunning: boolean;
  /** Countdown: target epoch ms when running */
  endTimestamp: number | null;
  /** Countdown: remaining ms when paused or idle */
  remainingMs: number;
  /** Countdown: planned duration in seconds for this active run */
  plannedSeconds: number;
  /** Stopwatch: accumulated ms before current running leg */
  accumulatedMs: number;
  /** Stopwatch: epoch ms when current running leg started */
  legStartedAt: number | null;
  /** Wall-clock start of the active session */
  sessionStartedAt: number | null;
  /** Completed focus rounds since last long break */
  completedInCycle: number;
  selectedTagId: string;
  selectedTaskId: string | null;
}

export interface AppDataState {
  version: number;
  settings: Settings;
  tags: Tag[];
  tasks: TaskItem[];
  sessions: FocusSession[];
  seenAchievementIds: string[];
}

export interface TimerPreset {
  id: string;
  label: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
}

export const TIMER_PRESETS: TimerPreset[] = [
  { id: 'classic', label: '25 / 5', focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15 },
  { id: 'deep', label: '45 / 10', focusMinutes: 45, shortBreakMinutes: 10, longBreakMinutes: 20 },
  { id: 'block', label: '50 / 10', focusMinutes: 50, shortBreakMinutes: 10, longBreakMinutes: 20 },
  { id: 'sprint', label: '15 / 3', focusMinutes: 15, shortBreakMinutes: 3, longBreakMinutes: 10 },
];

export const INTERRUPT_REASON_LABELS: Record<InterruptReason, string> = {
  interrupted: '外界打断',
  fatigue: '精力下降',
  finished_early: '提前完工',
  switched_task: '临时切题',
  other: '其他原因',
};
