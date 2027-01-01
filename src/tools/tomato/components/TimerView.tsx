import { useState, type FormEvent } from 'react';
import {
  Check,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
  Trash2,
} from 'lucide-react';
import {
  TIMER_PRESETS,
  type ActiveTimerSnapshot,
  type Settings,
  type Tag,
  type TaskItem,
  type TimerMode,
} from '../types';
import { getTagColor } from '../utils/palette';
import { formatClock, formatMinutesCompact, type OverviewKpis } from '../utils/stats';

interface TimerViewProps {
  snapshot: ActiveTimerSnapshot;
  displaySeconds: number;
  countdownElapsedSeconds: number;
  progressRatio: number;
  isInProgressFocus: boolean;
  settings: Settings;
  tags: Tag[];
  tasks: TaskItem[];
  kpis: OverviewKpis;
  onStartOrResume: () => void;
  onPause: () => void;
  onRequestStop: () => void;
  onSwitchMode: (mode: TimerMode) => void;
  onSelectTag: (tagId: string) => void;
  onSelectTask: (taskId: string | null, taskTagId?: string) => void;
  onApplyPreset: (focusMin: number, shortBreakMin: number, longBreakMin: number) => void;
  onAddTask: (title: string, tagId: string, estimatedPomodoros: number) => void;
  onToggleTaskDone: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
}

const MODE_TABS: Array<{ id: TimerMode; label: string }> = [
  { id: 'pomodoro', label: '番茄倒计时' },
  { id: 'shortBreak', label: '短休息' },
  { id: 'longBreak', label: '长休息' },
  { id: 'stopwatch', label: '自由正计时' },
];

export function TimerView({
  snapshot,
  displaySeconds,
  countdownElapsedSeconds,
  progressRatio,
  isInProgressFocus,
  settings,
  tags,
  tasks,
  kpis,
  onStartOrResume,
  onPause,
  onRequestStop,
  onSwitchMode,
  onSelectTag,
  onSelectTask,
  onApplyPreset,
  onAddTask,
  onToggleTaskDone,
  onDeleteTask,
}: TimerViewProps) {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskEstimate, setNewTaskEstimate] = useState(2);
  const [taskFilter, setTaskFilter] = useState<'todo' | 'done'>('todo');

  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const selectedTag = tagMap.get(snapshot.selectedTagId) || tags[0];
  const selectedTask = snapshot.selectedTaskId
    ? tasks.find((t) => t.id === snapshot.selectedTaskId) || null
    : null;

  const isBreak = snapshot.mode === 'shortBreak' || snapshot.mode === 'longBreak';
  const isStopwatch = snapshot.mode === 'stopwatch';

  const todoTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);
  const visibleTasks = taskFilter === 'todo' ? todoTasks : doneTasks;

  const handleTaskSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    onAddTask(trimmed, snapshot.selectedTagId, newTaskEstimate);
    setNewTaskTitle('');
    setNewTaskEstimate(2);
    setTaskFilter('todo');
  };

  const ringSize = 264;
  const strokeWidth = 3;
  const radius = (ringSize - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  const cycleDots = Array.from({ length: settings.longBreakInterval }, (_, idx) => idx);
  const todayGoalClamped = Math.min(100, kpis.todayGoalPercent);

  const activePresetId = TIMER_PRESETS.find(
    (p) =>
      p.focusMinutes === settings.pomodoroMinutes &&
      p.shortBreakMinutes === settings.shortBreakMinutes &&
      p.longBreakMinutes === settings.longBreakMinutes
  )?.id;

  return (
    <div className="tomato-timer-grid">
      {/* Main Timer Surface */}
      <section className="tomato-card tomato-timer-panel" aria-label="番茄计时面板">
        <div className="tomato-timer-head">
          <div className="tomato-pill-tabs" role="tablist" aria-label="计时模式">
            {MODE_TABS.map((m) => {
              const active = snapshot.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSwitchMode(m.id)}
                  className={`tomato-pill-tab${active ? ' is-active' : ''}`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {snapshot.mode === 'pomodoro' && !isInProgressFocus ? (
            <div className="tomato-presets" aria-label="时长预设">
              {TIMER_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onApplyPreset(preset.focusMinutes, preset.shortBreakMinutes, preset.longBreakMinutes)
                    }
                    className={`tomato-preset-btn tomato-num${isActive ? ' is-active' : ''}`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Center Dial */}
        <div className="tomato-dial-stage">
          <div className="tomato-dial-wrap">
            <svg
              width={ringSize}
              height={ringSize}
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              className="tomato-dial-svg"
              aria-hidden="true"
            >
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="var(--bg-elevated)"
                strokeWidth={strokeWidth}
              />
              {progressRatio > 0 ? (
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke={isBreak ? 'var(--text-secondary)' : 'var(--accent)'}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="tomato-dial-ring-progress"
                />
              ) : null}
            </svg>

            <div className="tomato-dial-center">
              <span className="tomato-dial-status">
                {snapshot.mode === 'pomodoro'
                  ? snapshot.isRunning
                    ? '专注进行中'
                    : countdownElapsedSeconds > 0
                      ? '专注已暂停'
                      : '准备专注'
                  : snapshot.mode === 'stopwatch'
                    ? snapshot.isRunning
                      ? '正计时进行中'
                      : displaySeconds > 0
                        ? '正计时已暂停'
                        : '自由正计时'
                    : snapshot.mode === 'shortBreak'
                      ? '短休息'
                      : '长休息'}
              </span>

              <div className="tomato-dial-clock tomato-num">{formatClock(displaySeconds)}</div>

              {!isStopwatch ? (
                <div
                  className="tomato-cycle-dots"
                  title={`每 ${settings.longBreakInterval} 轮触发长休息`}
                >
                  {cycleDots.map((idx) => (
                    <span
                      key={idx}
                      className={`tomato-cycle-dot${idx < snapshot.completedInCycle ? ' is-filled' : ''}`}
                    />
                  ))}
                </div>
              ) : (
                <span className="tomato-dial-sub">满 1 分钟后结束可记入专注时长</span>
              )}
            </div>
          </div>

          {!isBreak ? (
            <div className="tomato-context-row">
              <span className="tomato-context-chip">
                <span
                  className="tomato-dot"
                  style={{ backgroundColor: getTagColor(selectedTag?.tone ?? 0) }}
                />
                <span>{selectedTag?.name ?? '未分类'}</span>
              </span>
              {selectedTask ? (
                <span className="tomato-context-chip tomato-context-task">
                  <span className="tomato-truncate">{selectedTask.title}</span>
                  <button
                    type="button"
                    onClick={() => onSelectTask(null)}
                    className="tomato-clear-x"
                    title="取消关联任务"
                    aria-label="取消关联任务"
                  >
                    ×
                  </button>
                </span>
              ) : (
                <span className="tomato-muted">未关联任务，按标签记录</span>
              )}
            </div>
          ) : null}

          <div className="tomato-controls">
            {snapshot.isRunning ? (
              <button
                type="button"
                onClick={onPause}
                className="tomato-btn tomato-btn-secondary tomato-btn-lg"
              >
                <Pause size={16} strokeWidth={1.5} />
                <span>暂停</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartOrResume}
                className="tomato-btn tomato-btn-primary tomato-btn-lg"
              >
                <Play size={16} strokeWidth={1.5} />
                <span>
                  {isInProgressFocus
                    ? '继续'
                    : isBreak
                      ? '开始休息'
                      : isStopwatch
                        ? '开始正计时'
                        : '开始专注'}
                </span>
              </button>
            )}

            {isBreak ? (
              <button
                type="button"
                onClick={onRequestStop}
                className="tomato-btn tomato-btn-secondary tomato-btn-lg-side"
              >
                <SkipForward size={15} strokeWidth={1.5} />
                <span>跳过休息</span>
              </button>
            ) : isInProgressFocus ? (
              <button
                type="button"
                onClick={onRequestStop}
                className="tomato-btn tomato-btn-secondary tomato-btn-lg-side"
              >
                {isStopwatch ? (
                  displaySeconds >= 60 ? (
                    <>
                      <Square size={14} strokeWidth={1.5} />
                      <span>结束并记录</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw size={14} strokeWidth={1.5} />
                      <span>重置</span>
                    </>
                  )
                ) : (
                  <>
                    <Square size={14} strokeWidth={1.5} />
                    <span>提前结束</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>

        {/* Tag Selector & Today Progress */}
        <div className="tomato-timer-footer">
          <div className="tomato-tag-bar">
            <span className="tomato-field-label">专注标签</span>
            <div className="tomato-tag-list">
              {tags.map((tag) => {
                const active = tag.id === snapshot.selectedTagId;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => onSelectTag(tag.id)}
                    className={`tomato-tag-chip${active ? ' is-active' : ''}`}
                  >
                    <span
                      className="tomato-dot tomato-dot-sm"
                      style={{ backgroundColor: getTagColor(tag.tone) }}
                    />
                    <span>{tag.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="tomato-goal-wrap">
            <div className="tomato-goal-meta">
              <div className="tomato-goal-left">
                <span>
                  今日专注{' '}
                  <strong className="tomato-num tomato-strong">
                    {formatMinutesCompact(kpis.todayMinutes)}
                  </strong>
                </span>
                <span className="tomato-sep">/</span>
                <span>
                  完成 <strong className="tomato-num tomato-strong">{kpis.todayPomodoros}</strong> 番茄
                </span>
              </div>
              <span className="tomato-num tomato-muted">
                日目标 {kpis.todayMinutes} / {settings.dailyGoalMinutes} 分 ({kpis.todayGoalPercent}%)
              </span>
            </div>
            <div className="tomato-progress-track">
              {todayGoalClamped > 0 ? (
                <div className="tomato-progress-fill" style={{ width: `${todayGoalClamped}%` }} />
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Task Checklist */}
      <aside className="tomato-card tomato-tasks-panel" aria-label="专注清单">
        <div className="tomato-tasks-head">
          <div className="tomato-tasks-head-row">
            <h2 className="tomato-panel-title">专注清单</h2>
            <div className="tomato-pill-tabs">
              <button
                type="button"
                onClick={() => setTaskFilter('todo')}
                className={`tomato-pill-tab tomato-num${taskFilter === 'todo' ? ' is-active' : ''}`}
              >
                待办 {todoTasks.length}
              </button>
              <button
                type="button"
                onClick={() => setTaskFilter('done')}
                className={`tomato-pill-tab tomato-num${taskFilter === 'done' ? ' is-active' : ''}`}
              >
                已完成 {doneTasks.length}
              </button>
            </div>
          </div>
          <p className="tomato-panel-sub">点击条目绑定当前专注，不选也可直接按标签计时</p>
        </div>

        <form onSubmit={handleTaskSubmit} className="tomato-task-form">
          <div className="tomato-task-input-row">
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="输入当前要做的具体事项..."
              maxLength={80}
              className="tomato-input"
            />
            <button
              type="submit"
              disabled={!newTaskTitle.trim()}
              aria-label="添加任务"
              className="tomato-btn tomato-btn-primary tomato-btn-square"
            >
              <Plus size={16} strokeWidth={1.5} />
            </button>
          </div>
          <div className="tomato-task-meta-row">
            <span>归属标签：{selectedTag?.name ?? '未分类'}</span>
            <div className="tomato-stepper">
              <span>预计番茄</span>
              <button
                type="button"
                onClick={() => setNewTaskEstimate((v) => Math.max(1, v - 1))}
                className="tomato-step-btn"
                aria-label="减少预计番茄数"
              >
                <Minus size={12} strokeWidth={1.5} />
              </button>
              <span className="tomato-step-val tomato-num">{newTaskEstimate}</span>
              <button
                type="button"
                onClick={() => setNewTaskEstimate((v) => Math.min(12, v + 1))}
                className="tomato-step-btn"
                aria-label="增加预计番茄数"
              >
                <Plus size={12} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </form>

        <div className="tomato-task-list">
          {visibleTasks.length === 0 ? (
            <div className="tomato-empty-box">
              <p className="tomato-empty-title">
                {taskFilter === 'todo' ? '暂无待办事项' : '暂无已完成事项'}
              </p>
              <p className="tomato-empty-sub">
                {taskFilter === 'todo'
                  ? '可以在上方添加任务，或直接按标签启动番茄钟'
                  : '完成待办并勾选后会归档到这里'}
              </p>
            </div>
          ) : (
            visibleTasks.map((task) => {
              const isSelected = snapshot.selectedTaskId === task.id;
              const tag = tagMap.get(task.tagId);
              return (
                <div
                  key={task.id}
                  onClick={() => {
                    if (task.done) return;
                    onSelectTask(isSelected ? null : task.id, task.tagId);
                  }}
                  className={`tomato-task-item${task.done ? ' is-done' : ''}${isSelected && !task.done ? ' is-selected' : ''}`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleTaskDone(task.id);
                    }}
                    aria-label={task.done ? '取消完成' : '标记完成'}
                    className={`tomato-checkbox${task.done ? ' is-checked' : ''}`}
                  >
                    <Check size={12} strokeWidth={2} />
                  </button>

                  <div className="tomato-task-body">
                    <div className="tomato-task-top">
                      <span className={`tomato-task-title${task.done ? ' is-done' : ''}`}>
                        {task.title}
                      </span>
                      <span className="tomato-task-pomo tomato-num">
                        {task.completedPomodoros}/{task.estimatedPomodoros}
                      </span>
                    </div>
                    <div className="tomato-task-bottom">
                      <span className="tomato-task-tag">
                        <span
                          className="tomato-dot tomato-dot-sm"
                          style={{ backgroundColor: getTagColor(tag?.tone ?? 5) }}
                        />
                        <span>{tag?.name ?? '未分类'}</span>
                        {isSelected && !task.done ? (
                          <span className="tomato-bound-badge">当前绑定</span>
                        ) : null}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTask(task.id);
                        }}
                        aria-label="删除任务"
                        className="tomato-row-del-btn"
                      >
                        <Trash2 size={13} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
