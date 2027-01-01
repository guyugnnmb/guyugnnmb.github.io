import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, BarChart3, Clock, SlidersHorizontal, Timer } from 'lucide-react';
import './tomato.css';
import { AchievementToast } from './components/AchievementToast';
import { AchievementsView } from './components/AchievementsView';
import { EarlyStopModal } from './components/EarlyStopModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { StatsView } from './components/StatsView';
import { TimerView } from './components/TimerView';
import { usePomodoroTimer } from './hooks/usePomodoroTimer';
import type { AppDataState, FocusSession, Settings, TaskItem } from './types';
import { evaluateAchievements, type AchievementStatus } from './utils/achievements';
import { computeOverviewKpis } from './utils/stats';
import { createEmptyState, generateId, loadAppState, saveAppState } from './utils/storage';

type TomatoSubTab = 'timer' | 'stats' | 'achievements';

export function TomatoLab() {
  const [state, setState] = useState<AppDataState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TomatoSubTab>('timer');
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [toastQueue, setToastQueue] = useState<AchievementStatus[]>([]);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const kpis = useMemo(
    () => computeOverviewKpis(state.sessions, state.settings.dailyGoalMinutes),
    [state.sessions, state.settings.dailyGoalMinutes]
  );

  const achievements = useMemo(
    () =>
      evaluateAchievements(
        state.sessions,
        state.tasks,
        state.settings.dailyGoalMinutes
      ),
    [state.sessions, state.tasks, state.settings.dailyGoalMinutes]
  );

  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements]
  );

  // Track newly unlocked badges without firing on initial mount
  const prevUnlockedSetRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const currentUnlocked = new Set(achievements.filter((a) => a.unlocked).map((a) => a.id));
    if (prevUnlockedSetRef.current === null) {
      prevUnlockedSetRef.current = currentUnlocked;
      return;
    }
    const newlyUnlocked = achievements.filter(
      (a) => a.unlocked && !prevUnlockedSetRef.current!.has(a.id)
    );
    prevUnlockedSetRef.current = currentUnlocked;
    if (newlyUnlocked.length > 0) {
      setToastQueue((prev) => [...prev, ...newlyUnlocked]);
    }
  }, [achievements]);

  const currentToast = toastQueue[0] || null;
  useEffect(() => {
    if (!currentToast) return;
    const id = window.setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 5200);
    return () => window.clearTimeout(id);
  }, [currentToast]);

  const handleRecordSession = useCallback((session: FocusSession) => {
    setState((prev) => {
      const nextTasks =
        session.mode === 'pomodoro' && session.status === 'completed' && session.taskId
          ? prev.tasks.map((t) =>
              t.id === session.taskId
                ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
                : t
            )
          : prev.tasks;
      return {
        ...prev,
        sessions: [session, ...prev.sessions],
        tasks: nextTasks,
      };
    });
  }, []);

  const validTagIds = useMemo(
    () => new Set(state.tags.map((t) => t.id)),
    [state.tags]
  );

  const timer = usePomodoroTimer({
    settings: state.settings,
    defaultTagId: state.tags[0]?.id || 'tag-algo',
    validTagIds,
    tasks: state.tasks,
    onRecordSession: handleRecordSession,
  });

  // Space shortcut on Focus view when no modal/dialog/editable control is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'timer' || settingsOpen || timer.earlyStopModal) return;
      if (e.isComposing || e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      if (timer.snapshot.isRunning) {
        timer.pause();
      } else {
        timer.startOrResume();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, settingsOpen, timer]);

  const handleUpdateSettings = useCallback((patch: Partial<Settings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleApplyPreset = useCallback(
    (focusMinutes: number, shortBreakMinutes: number, longBreakMinutes: number) => {
      handleUpdateSettings({
        pomodoroMinutes: focusMinutes,
        shortBreakMinutes,
        longBreakMinutes,
      });
    },
    [handleUpdateSettings]
  );

  const handleAddTask = useCallback(
    (title: string, tagId: string, estimatedPomodoros: number) => {
      const task: TaskItem = {
        id: generateId('tsk'),
        title,
        tagId,
        estimatedPomodoros,
        completedPomodoros: 0,
        done: false,
        createdAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        tasks: [task, ...prev.tasks],
      }));
    },
    []
  );

  const handleToggleTaskDone = useCallback(
    (taskId: string) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                done: !t.done,
                completedAt: !t.done ? Date.now() : undefined,
              }
            : t
        ),
      }));
      if (timer.snapshot.selectedTaskId === taskId) {
        timer.setSelectedTaskId(null);
      }
    },
    [timer]
  );

  const handleDeleteTask = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  }, []);

  const handleAddTag = useCallback((name: string, tone: number) => {
    setState((prev) => ({
      ...prev,
      tags: [...prev.tags, { id: generateId('tag'), name, tone }],
    }));
  }, []);

  const handleDeleteTag = useCallback((tagId: string) => {
    setState((prev) => {
      if (prev.tags.length <= 1) return prev;
      return {
        ...prev,
        tags: prev.tags.filter((t) => t.id !== tagId),
      };
    });
  }, []);

  const handleDeleteSession = useCallback((sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
  }, []);

  const handleImportState = useCallback((imported: AppDataState) => {
    prevUnlockedSetRef.current = null;
    setState(imported);
  }, []);

  const handleResetData = useCallback(() => {
    prevUnlockedSetRef.current = null;
    setState(createEmptyState());
  }, []);

  const navItems: Array<{ id: TomatoSubTab; label: string; icon: typeof Clock; meta?: string }> = [
    { id: 'timer', label: '专注', icon: Clock },
    { id: 'stats', label: '统计', icon: BarChart3 },
    {
      id: 'achievements',
      label: '成就',
      icon: Award,
      meta: `${unlockedCount}/${achievements.length}`,
    },
  ];

  return (
    <div className="tomato-root">
      {/* Compact Tool Sub-Navigation Bar */}
      <div className="tomato-subbar">
        <div className="tomato-subbar-brand">
          <span className="tomato-brand-icon" aria-hidden="true">
            <Timer size={15} strokeWidth={1.5} />
          </span>
          <h1 className="tomato-brand-title">番茄专注钟</h1>
        </div>

        <div className="tomato-subbar-left">
          <div className="tomato-segmented" role="tablist" aria-label="番茄专注钟视图切换">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(item.id)}
                  className={`tomato-seg-btn${active ? ' is-active' : ''}`}
                >
                  <Icon size={15} strokeWidth={1.5} className="tomato-seg-icon" />
                  <span>{item.label}</span>
                  {item.meta ? (
                    <span className="tomato-seg-meta tomato-num">{item.meta}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="tomato-subbar-right">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="tomato-btn tomato-btn-secondary tomato-btn-sm"
            aria-label="打开番茄钟设置"
          >
            <SlidersHorizontal size={14} strokeWidth={1.5} />
            <span>设置</span>
          </button>
        </div>
      </div>

      {/* Active Sub-View */}
      {activeTab === 'timer' ? (
        <TimerView
          snapshot={timer.snapshot}
          displaySeconds={timer.displaySeconds}
          countdownElapsedSeconds={timer.countdownElapsedSeconds}
          progressRatio={timer.progressRatio}
          isInProgressFocus={timer.isInProgressFocus}
          settings={state.settings}
          tags={state.tags}
          tasks={state.tasks}
          kpis={kpis}
          onStartOrResume={timer.startOrResume}
          onPause={timer.pause}
          onRequestStop={timer.requestStop}
          onSwitchMode={timer.switchMode}
          onSelectTag={timer.setSelectedTagId}
          onSelectTask={timer.setSelectedTaskId}
          onApplyPreset={handleApplyPreset}
          onAddTask={handleAddTask}
          onToggleTaskDone={handleToggleTaskDone}
          onDeleteTask={handleDeleteTask}
        />
      ) : activeTab === 'stats' ? (
        <StatsView
          sessions={state.sessions}
          tags={state.tags}
          settings={state.settings}
          onDeleteSession={handleDeleteSession}
        />
      ) : (
        <AchievementsView achievements={achievements} />
      )}

      {timer.earlyStopModal ? (
        <EarlyStopModal
          context={timer.earlyStopModal}
          onConfirm={timer.confirmEarlyStop}
          onCancel={timer.cancelEarlyStop}
        />
      ) : null}

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={state.settings}
        tags={state.tags}
        appState={state}
        onUpdateSettings={handleUpdateSettings}
        onAddTag={handleAddTag}
        onDeleteTag={handleDeleteTag}
        onImportState={handleImportState}
        onResetData={handleResetData}
      />

      <AchievementToast
        badge={currentToast}
        onDismiss={() => setToastQueue((prev) => prev.slice(1))}
        onViewAchievements={() => setActiveTab('achievements')}
      />
    </div>
  );
}
