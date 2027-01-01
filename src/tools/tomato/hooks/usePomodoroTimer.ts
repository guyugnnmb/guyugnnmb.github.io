import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveTimerSnapshot,
  FocusSession,
  InterruptReason,
  Settings,
  TaskItem,
  TimerMode,
} from '../types';
import { playChime, sendDesktopNotification } from '../utils/audio';
import { formatClock } from '../utils/stats';
import { generateId, loadActiveTimer, saveActiveTimer } from '../utils/storage';

interface UsePomodoroTimerParams {
  settings: Settings;
  defaultTagId: string;
  validTagIds: Set<string>;
  tasks: TaskItem[];
  onRecordSession: (session: FocusSession) => void;
}

export interface EarlyStopContext {
  elapsedSeconds: number;
  plannedSeconds: number;
  startedAt: number;
  wasRunning: boolean;
}

const SITE_BASE_TITLE = 'guyugnnmb';

export function usePomodoroTimer({
  settings,
  defaultTagId,
  validTagIds,
  tasks,
  onRecordSession,
}: UsePomodoroTimerParams) {
  const [snapshot, setSnapshot] = useState<ActiveTimerSnapshot>(() =>
    loadActiveTimer(settings.pomodoroMinutes, defaultTagId)
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [earlyStopModal, setEarlyStopModal] = useState<EarlyStopContext | null>(null);

  const onRecordRef = useRef(onRecordSession);
  onRecordRef.current = onRecordSession;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  const handledEndTsRef = useRef<number | null>(null);

  // Keep selectedTagId valid if a tag gets deleted
  useEffect(() => {
    if (!validTagIds.has(snapshot.selectedTagId)) {
      setSnapshot((prev) => ({ ...prev, selectedTagId: defaultTagId }));
    }
  }, [validTagIds, defaultTagId, snapshot.selectedTagId]);

  // Keep selectedTaskId valid if task gets deleted
  useEffect(() => {
    if (snapshot.selectedTaskId && !tasks.some((t) => t.id === snapshot.selectedTaskId)) {
      setSnapshot((prev) => ({ ...prev, selectedTaskId: null }));
    }
  }, [tasks, snapshot.selectedTaskId]);

  // Persist active timer snapshot cleanly
  useEffect(() => {
    saveActiveTimer(snapshot);
  }, [snapshot]);

  const getModeDurationSeconds = useCallback((mode: TimerMode, s: Settings): number => {
    if (mode === 'pomodoro') return s.pomodoroMinutes * 60;
    if (mode === 'shortBreak') return s.shortBreakMinutes * 60;
    if (mode === 'longBreak') return s.longBreakMinutes * 60;
    return 0;
  }, []);

  // Sync idle duration when settings change
  useEffect(() => {
    setSnapshot((prev) => {
      if (prev.isRunning || prev.sessionStartedAt !== null || prev.mode === 'stopwatch') {
        return prev;
      }
      const nextSeconds = getModeDurationSeconds(prev.mode, settings);
      if (prev.plannedSeconds === nextSeconds && prev.remainingMs === nextSeconds * 1000) {
        return prev;
      }
      return {
        ...prev,
        plannedSeconds: nextSeconds,
        remainingMs: nextSeconds * 1000,
      };
    });
  }, [
    settings.pomodoroMinutes,
    settings.shortBreakMinutes,
    settings.longBreakMinutes,
    getModeDurationSeconds,
  ]);

  const completeCountdown = useCallback(
    (snap: ActiveTimerSnapshot, finishedAt: number) => {
      if (handledEndTsRef.current === finishedAt) return;
      handledEndTsRef.current = finishedAt;
      const s = settingsRef.current;

      if (snap.mode === 'pomodoro') {
        if (s.soundEnabled) playChime('focusDone');
        if (s.notificationEnabled) {
          sendDesktopNotification(
            '番茄钟已完成',
            `已完成 ${Math.round(snap.plannedSeconds / 60)} 分钟专注，可以进入休息`
          );
        }

        const task = snap.selectedTaskId
          ? tasksRef.current.find((t) => t.id === snap.selectedTaskId)
          : undefined;

        const startedAt = snap.sessionStartedAt ?? finishedAt - snap.plannedSeconds * 1000;
        const session: FocusSession = {
          id: generateId('ses'),
          mode: 'pomodoro',
          status: 'completed',
          startedAt,
          endedAt: finishedAt,
          plannedSeconds: snap.plannedSeconds,
          elapsedSeconds: snap.plannedSeconds,
          recordedSeconds: snap.plannedSeconds,
          tagId: snap.selectedTagId,
          taskId: task?.id,
          taskTitleSnapshot: task?.title,
        };
        onRecordRef.current(session);

        const nextCompletedInCycle = snap.completedInCycle + 1;
        const shouldLongBreak = nextCompletedInCycle >= s.longBreakInterval;
        const nextMode: TimerMode = shouldLongBreak ? 'longBreak' : 'shortBreak';
        const nextDurationSec = getModeDurationSeconds(nextMode, s);
        const autoStart = s.autoStartBreak;
        const startNow = Date.now();

        setSnapshot({
          ...snap,
          mode: nextMode,
          isRunning: autoStart,
          endTimestamp: autoStart ? startNow + nextDurationSec * 1000 : null,
          remainingMs: nextDurationSec * 1000,
          plannedSeconds: nextDurationSec,
          accumulatedMs: 0,
          legStartedAt: null,
          sessionStartedAt: autoStart ? startNow : null,
          completedInCycle: shouldLongBreak ? 0 : nextCompletedInCycle,
        });
      } else {
        if (s.soundEnabled) playChime('breakDone');
        if (s.notificationEnabled) {
          sendDesktopNotification('休息结束', '可以开始下一段专注');
        }

        const nextDurationSec = getModeDurationSeconds('pomodoro', s);
        const autoStart = s.autoStartNextFocus;
        const startNow = Date.now();

        setSnapshot({
          ...snap,
          mode: 'pomodoro',
          isRunning: autoStart,
          endTimestamp: autoStart ? startNow + nextDurationSec * 1000 : null,
          remainingMs: nextDurationSec * 1000,
          plannedSeconds: nextDurationSec,
          accumulatedMs: 0,
          legStartedAt: null,
          sessionStartedAt: autoStart ? startNow : null,
        });
      }
    },
    [getModeDurationSeconds]
  );

  // Wall-clock accurate tick loop
  useEffect(() => {
    if (!snapshot.isRunning) return;

    const checkTick = () => {
      const now = Date.now();
      setNowMs(now);
      if (snapshot.mode !== 'stopwatch' && snapshot.endTimestamp !== null && now >= snapshot.endTimestamp) {
        completeCountdown(snapshot, snapshot.endTimestamp);
      }
    };

    checkTick();
    const id = window.setInterval(checkTick, 200);
    return () => window.clearInterval(id);
  }, [snapshot, completeCountdown]);

  const remainingMs =
    snapshot.mode === 'stopwatch'
      ? 0
      : snapshot.isRunning && snapshot.endTimestamp !== null
        ? Math.max(0, snapshot.endTimestamp - nowMs)
        : snapshot.remainingMs;

  const stopwatchElapsedMs =
    snapshot.mode === 'stopwatch'
      ? snapshot.accumulatedMs +
        (snapshot.isRunning && snapshot.legStartedAt !== null ? Math.max(0, nowMs - snapshot.legStartedAt) : 0)
      : 0;

  const displaySeconds =
    snapshot.mode === 'stopwatch'
      ? Math.floor(stopwatchElapsedMs / 1000)
      : Math.ceil(remainingMs / 1000);

  const countdownElapsedSeconds =
    snapshot.mode !== 'stopwatch'
      ? Math.max(0, Math.round((snapshot.plannedSeconds * 1000 - remainingMs) / 1000))
      : Math.floor(stopwatchElapsedMs / 1000);

  const progressRatio =
    snapshot.mode === 'stopwatch'
      ? Math.min(1, ((stopwatchElapsedMs / 1000) % 3600) / 3600)
      : snapshot.plannedSeconds > 0
        ? Math.min(1, Math.max(0, 1 - remainingMs / (snapshot.plannedSeconds * 1000)))
        : 0;

  const isInProgressFocus =
    (snapshot.mode === 'pomodoro' && (snapshot.isRunning || countdownElapsedSeconds > 0)) ||
    (snapshot.mode === 'stopwatch' && (snapshot.isRunning || stopwatchElapsedMs >= 1000));

  // Browser tab title sync: only updates while actively running; restores 'guyugnnmb' when idle or unmounted
  useEffect(() => {
    if (!settings.tabTitleEnabled || !snapshot.isRunning) {
      document.title = SITE_BASE_TITLE;
      return () => {
        document.title = SITE_BASE_TITLE;
      };
    }

    const modeText =
      snapshot.mode === 'pomodoro'
        ? '专注'
        : snapshot.mode === 'stopwatch'
          ? '正计时'
          : snapshot.mode === 'shortBreak'
            ? '短休息'
            : '长休息';

    document.title = `${formatClock(displaySeconds)} · ${modeText} — ${SITE_BASE_TITLE}`;

    return () => {
      document.title = SITE_BASE_TITLE;
    };
  }, [settings.tabTitleEnabled, snapshot.isRunning, snapshot.mode, displaySeconds]);

  const startOrResume = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setSnapshot((prev) => {
      if (prev.isRunning) return prev;
      if (prev.mode === 'stopwatch') {
        return {
          ...prev,
          isRunning: true,
          legStartedAt: now,
          sessionStartedAt: prev.sessionStartedAt ?? now,
        };
      }
      const rem = prev.remainingMs > 0 ? prev.remainingMs : prev.plannedSeconds * 1000;
      return {
        ...prev,
        isRunning: true,
        endTimestamp: now + rem,
        remainingMs: rem,
        sessionStartedAt: prev.sessionStartedAt ?? now,
      };
    });
  }, []);

  const pause = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setSnapshot((prev) => {
      if (!prev.isRunning) return prev;
      if (prev.mode === 'stopwatch') {
        const added = prev.legStartedAt !== null ? Math.max(0, now - prev.legStartedAt) : 0;
        return {
          ...prev,
          isRunning: false,
          accumulatedMs: prev.accumulatedMs + added,
          legStartedAt: null,
        };
      }
      const rem = prev.endTimestamp !== null ? Math.max(0, prev.endTimestamp - now) : prev.remainingMs;
      return {
        ...prev,
        isRunning: false,
        endTimestamp: null,
        remainingMs: rem,
      };
    });
  }, []);

  const resetIdleForMode = useCallback(
    (mode: TimerMode) => {
      const dur = getModeDurationSeconds(mode, settingsRef.current);
      setSnapshot((prev) => ({
        ...prev,
        mode,
        isRunning: false,
        endTimestamp: null,
        remainingMs: dur * 1000,
        plannedSeconds: dur,
        accumulatedMs: 0,
        legStartedAt: null,
        sessionStartedAt: null,
      }));
    },
    [getModeDurationSeconds]
  );

  const requestStop = useCallback(() => {
    const now = Date.now();
    setNowMs(now);

    if (snapshot.mode === 'shortBreak' || snapshot.mode === 'longBreak') {
      resetIdleForMode('pomodoro');
      return;
    }

    if (snapshot.mode === 'stopwatch') {
      const totalMs =
        snapshot.accumulatedMs +
        (snapshot.isRunning && snapshot.legStartedAt !== null ? Math.max(0, now - snapshot.legStartedAt) : 0);
      const elapsedSec = Math.floor(totalMs / 1000);
      if (elapsedSec >= 60) {
        const task = snapshot.selectedTaskId
          ? tasksRef.current.find((t) => t.id === snapshot.selectedTaskId)
          : undefined;
        const session: FocusSession = {
          id: generateId('ses'),
          mode: 'stopwatch',
          status: 'completed',
          startedAt: snapshot.sessionStartedAt ?? now - elapsedSec * 1000,
          endedAt: now,
          plannedSeconds: 0,
          elapsedSeconds: elapsedSec,
          recordedSeconds: elapsedSec,
          tagId: snapshot.selectedTagId,
          taskId: task?.id,
          taskTitleSnapshot: task?.title,
        };
        onRecordRef.current(session);
        if (settingsRef.current.soundEnabled) playChime('focusDone');
      }
      resetIdleForMode('stopwatch');
      return;
    }

    // Pomodoro early stop
    const rem =
      snapshot.isRunning && snapshot.endTimestamp !== null
        ? Math.max(0, snapshot.endTimestamp - now)
        : snapshot.remainingMs;
    const elapsedSec = Math.max(0, Math.round((snapshot.plannedSeconds * 1000 - rem) / 1000));

    if (elapsedSec < 5) {
      resetIdleForMode('pomodoro');
      return;
    }

    const wasRunning = snapshot.isRunning;
    if (wasRunning) {
      setSnapshot((prev) => ({
        ...prev,
        isRunning: false,
        endTimestamp: null,
        remainingMs: rem,
      }));
    }

    setEarlyStopModal({
      elapsedSeconds: elapsedSec,
      plannedSeconds: snapshot.plannedSeconds,
      startedAt: snapshot.sessionStartedAt ?? now - elapsedSec * 1000,
      wasRunning,
    });
  }, [snapshot, resetIdleForMode]);

  const confirmEarlyStop = useCallback(
    (action: 'partial' | 'abandoned', reason?: InterruptReason) => {
      if (!earlyStopModal) return;
      const now = Date.now();
      const shouldLog = earlyStopModal.elapsedSeconds >= 60;

      if (shouldLog) {
        const task = snapshot.selectedTaskId
          ? tasksRef.current.find((t) => t.id === snapshot.selectedTaskId)
          : undefined;
        const session: FocusSession = {
          id: generateId('ses'),
          mode: 'pomodoro',
          status: action,
          startedAt: earlyStopModal.startedAt,
          endedAt: now,
          plannedSeconds: earlyStopModal.plannedSeconds,
          elapsedSeconds: earlyStopModal.elapsedSeconds,
          recordedSeconds: action === 'partial' ? earlyStopModal.elapsedSeconds : 0,
          tagId: snapshot.selectedTagId,
          taskId: task?.id,
          taskTitleSnapshot: task?.title,
          interruptReason: reason,
        };
        onRecordRef.current(session);
      }

      setEarlyStopModal(null);
      resetIdleForMode('pomodoro');
    },
    [earlyStopModal, snapshot.selectedTagId, snapshot.selectedTaskId, resetIdleForMode]
  );

  const cancelEarlyStop = useCallback(() => {
    if (!earlyStopModal) return;
    const resume = earlyStopModal.wasRunning;
    setEarlyStopModal(null);
    if (resume) {
      startOrResume();
    }
  }, [earlyStopModal, startOrResume]);

  const switchMode = useCallback(
    (nextMode: TimerMode) => {
      if (nextMode === snapshot.mode) return;
      if (isInProgressFocus) {
        requestStop();
        return;
      }
      resetIdleForMode(nextMode);
    },
    [snapshot.mode, isInProgressFocus, requestStop, resetIdleForMode]
  );

  const setSelectedTagId = useCallback((tagId: string) => {
    setSnapshot((prev) => ({ ...prev, selectedTagId: tagId }));
  }, []);

  const setSelectedTaskId = useCallback((taskId: string | null, taskTagId?: string) => {
    setSnapshot((prev) => ({
      ...prev,
      selectedTaskId: taskId,
      selectedTagId: taskTagId || prev.selectedTagId,
    }));
  }, []);

  return {
    snapshot,
    displaySeconds,
    countdownElapsedSeconds,
    progressRatio,
    isInProgressFocus,
    earlyStopModal,
    startOrResume,
    pause,
    requestStop,
    confirmEarlyStop,
    cancelEarlyStop,
    switchMode,
    setSelectedTagId,
    setSelectedTaskId,
  };
}
