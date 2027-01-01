import type { FocusSession, InterruptReason, Tag } from '../types';

export function toLocalDateKey(input: number | Date): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(date: Date, delta: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

export function formatMinutesCompact(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 60) return `${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分`;
}

export function formatDurationShort(totalSeconds: number): string {
  const mins = Math.max(0, Math.round(totalSeconds / 60));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface DailyBucket {
  dateKey: string;
  label: string;
  fullLabel: string;
  completedMinutes: number;
  partialAndFlowMinutes: number;
  totalMinutes: number;
  completedPomodoros: number;
  goalMinutes: number;
}

export interface HeatmapCell {
  dateKey: string;
  minutes: number;
  completedPomodoros: number;
  level: 0 | 1 | 2 | 3 | 4;
  dayOfWeek: number; // 0 = Mon .. 6 = Sun
  weekIndex: number;
  isFuture: boolean;
}

export interface TagStat {
  tagId: string;
  name: string;
  tone: number;
  minutes: number;
  completedPomodoros: number;
  sessionCount: number;
  sharePercent: number;
}

export interface HourBucket {
  hour: number;
  label: string;
  minutes: number;
  sessions: number;
}

export interface InterruptionStats {
  totalCountdownAttempts: number;
  completedCount: number;
  partialCount: number;
  abandonedCount: number;
  earlyStopTotal: number;
  completionRate: number | null;
  avgElapsedMinutesBeforeStop: number | null;
  reasonBreakdown: Array<{
    key: InterruptReason | 'unspecified';
    label: string;
    count: number;
    percent: number;
  }>;
}

export interface OverviewKpis {
  todayMinutes: number;
  todayPomodoros: number;
  todayGoalPercent: number;
  weekMinutes: number;
  prevWeekMinutes: number;
  weekDeltaPercent: number | null;
  totalMinutes: number;
  totalCompletedPomodoros: number;
  completionRate: number | null;
  currentStreak: number;
  bestStreak: number;
}

export function computeStreaks(sessions: FocusSession[], now: Date = new Date()): { current: number; best: number } {
  const qualifyingDates = new Set<string>();
  for (const s of sessions) {
    if (s.mode === 'pomodoro' && s.status === 'completed') {
      qualifyingDates.add(toLocalDateKey(s.endedAt));
    }
  }
  if (qualifyingDates.size === 0) return { current: 0, best: 0 };

  const sortedKeys = Array.from(qualifyingDates).sort();

  let best = 1;
  let run = 1;
  for (let i = 1; i < sortedKeys.length; i++) {
    const prev = parseLocalDateKey(sortedKeys[i - 1]);
    const curr = parseLocalDateKey(sortedKeys[i]);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      run += 1;
      if (run > best) best = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }

  const todayKey = toLocalDateKey(now);
  const yesterdayKey = toLocalDateKey(addDays(now, -1));
  let cursor: Date | null = null;
  if (qualifyingDates.has(todayKey)) {
    cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (qualifyingDates.has(yesterdayKey)) {
    cursor = addDays(now, -1);
  }

  let current = 0;
  while (cursor && qualifyingDates.has(toLocalDateKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  return { current, best };
}

export function computeOverviewKpis(
  sessions: FocusSession[],
  dailyGoalMinutes: number,
  now: Date = new Date()
): OverviewKpis {
  const todayKey = toLocalDateKey(now);

  const dayOfWeek = (now.getDay() + 6) % 7; // Mon=0..Sun=6
  const weekStart = addDays(now, -dayOfWeek);
  const prevWeekStart = addDays(weekStart, -7);
  const weekStartMs = weekStart.getTime();
  const prevWeekStartMs = prevWeekStart.getTime();

  let todaySeconds = 0;
  let todayPomodoros = 0;
  let weekSeconds = 0;
  let prevWeekSeconds = 0;
  let totalSeconds = 0;
  let totalCompletedPomodoros = 0;

  let countdownAttempts = 0;
  let countdownCompleted = 0;

  for (const s of sessions) {
    totalSeconds += s.recordedSeconds;
    if (s.mode === 'pomodoro') {
      countdownAttempts += 1;
      if (s.status === 'completed') {
        countdownCompleted += 1;
        totalCompletedPomodoros += 1;
      }
    }

    const key = toLocalDateKey(s.endedAt);
    if (key === todayKey) {
      todaySeconds += s.recordedSeconds;
      if (s.mode === 'pomodoro' && s.status === 'completed') {
        todayPomodoros += 1;
      }
    }

    if (s.endedAt >= weekStartMs) {
      weekSeconds += s.recordedSeconds;
    } else if (s.endedAt >= prevWeekStartMs && s.endedAt < weekStartMs) {
      prevWeekSeconds += s.recordedSeconds;
    }
  }

  const todayMinutes = Math.round(todaySeconds / 60);
  const weekMinutes = Math.round(weekSeconds / 60);
  const prevWeekMinutes = Math.round(prevWeekSeconds / 60);
  const totalMinutes = Math.round(totalSeconds / 60);

  const todayGoalPercent = dailyGoalMinutes > 0 ? Math.min(999, Math.round((todayMinutes / dailyGoalMinutes) * 100)) : 0;
  const weekDeltaPercent =
    prevWeekMinutes > 0 ? Number((((weekMinutes - prevWeekMinutes) / prevWeekMinutes) * 100).toFixed(1)) : null;
  const completionRate =
    countdownAttempts > 0 ? Number(((countdownCompleted / countdownAttempts) * 100).toFixed(1)) : null;

  const streaks = computeStreaks(sessions, now);

  return {
    todayMinutes,
    todayPomodoros,
    todayGoalPercent,
    weekMinutes,
    prevWeekMinutes,
    weekDeltaPercent,
    totalMinutes,
    totalCompletedPomodoros,
    completionRate,
    currentStreak: streaks.current,
    bestStreak: streaks.best,
  };
}

export function computeDailySeries(
  sessions: FocusSession[],
  days: number,
  dailyGoalMinutes: number,
  now: Date = new Date()
): DailyBucket[] {
  const byDay = new Map<string, { completedSec: number; otherSec: number; pomos: number }>();

  for (const s of sessions) {
    if (s.recordedSeconds <= 0) continue;
    const key = toLocalDateKey(s.endedAt);
    const entry = byDay.get(key) || { completedSec: 0, otherSec: 0, pomos: 0 };
    if (s.mode === 'pomodoro' && s.status === 'completed') {
      entry.completedSec += s.recordedSeconds;
      entry.pomos += 1;
    } else {
      entry.otherSec += s.recordedSeconds;
    }
    byDay.set(key, entry);
  }

  const weekdayNames = ['日', '一', '二', '三', '四', '五', '六'];
  const result: DailyBucket[] = [];

  for (let offset = days - 1; offset >= 0; offset--) {
    const d = addDays(now, -offset);
    const key = toLocalDateKey(d);
    const entry = byDay.get(key);
    const completedMinutes = entry ? Math.round(entry.completedSec / 60) : 0;
    const partialAndFlowMinutes = entry ? Math.round(entry.otherSec / 60) : 0;
    const label =
      days <= 7 ? `周${weekdayNames[d.getDay()]}` : `${d.getMonth() + 1}/${d.getDate()}`;
    result.push({
      dateKey: key,
      label,
      fullLabel: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} 周${weekdayNames[d.getDay()]}`,
      completedMinutes,
      partialAndFlowMinutes,
      totalMinutes: completedMinutes + partialAndFlowMinutes,
      completedPomodoros: entry ? entry.pomos : 0,
      goalMinutes: dailyGoalMinutes,
    });
  }

  return result;
}

export function computeYearlyHeatmap(
  sessions: FocusSession[],
  dailyGoalMinutes: number,
  weeks: number = 52,
  now: Date = new Date()
): { cells: HeatmapCell[]; monthMarkers: Array<{ weekIndex: number; label: string }> } {
  const byDay = new Map<string, { sec: number; pomos: number }>();
  for (const s of sessions) {
    if (s.recordedSeconds <= 0) continue;
    const key = toLocalDateKey(s.endedAt);
    const entry = byDay.get(key) || { sec: 0, pomos: 0 };
    entry.sec += s.recordedSeconds;
    if (s.mode === 'pomodoro' && s.status === 'completed') {
      entry.pomos += 1;
    }
    byDay.set(key, entry);
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayDowMon = (today.getDay() + 6) % 7;
  const endOfThisWeek = addDays(today, 6 - todayDowMon);
  const startDate = addDays(endOfThisWeek, -(weeks * 7 - 1));

  const cells: HeatmapCell[] = [];
  const monthMarkers: Array<{ weekIndex: number; label: string }> = [];
  let lastMarkedMonth = -1;

  for (let w = 0; w < weeks; w++) {
    for (let dow = 0; dow < 7; dow++) {
      const date = addDays(startDate, w * 7 + dow);
      const dateKey = toLocalDateKey(date);
      const isFuture = date.getTime() > today.getTime();
      const entry = byDay.get(dateKey);
      const minutes = entry ? Math.round(entry.sec / 60) : 0;

      if (dow === 0) {
        const m = date.getMonth();
        if (m !== lastMarkedMonth) {
          monthMarkers.push({ weekIndex: w, label: `${m + 1}月` });
          lastMarkedMonth = m;
        }
      }

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (!isFuture && minutes > 0) {
        const ratio = dailyGoalMinutes > 0 ? minutes / dailyGoalMinutes : minutes / 120;
        if (ratio >= 1.15) level = 4;
        else if (ratio >= 0.75) level = 3;
        else if (ratio >= 0.35) level = 2;
        else level = 1;
      }

      cells.push({
        dateKey,
        minutes,
        completedPomodoros: entry ? entry.pomos : 0,
        level,
        dayOfWeek: dow,
        weekIndex: w,
        isFuture,
      });
    }
  }

  return { cells, monthMarkers };
}

export function computeTagStats(sessions: FocusSession[], tags: Tag[]): TagStat[] {
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const acc = new Map<string, { sec: number; pomos: number; count: number }>();

  let totalSec = 0;
  for (const s of sessions) {
    if (s.recordedSeconds <= 0) continue;
    totalSec += s.recordedSeconds;
    const prev = acc.get(s.tagId) || { sec: 0, pomos: 0, count: 0 };
    prev.sec += s.recordedSeconds;
    prev.count += 1;
    if (s.mode === 'pomodoro' && s.status === 'completed') {
      prev.pomos += 1;
    }
    acc.set(s.tagId, prev);
  }

  const list: TagStat[] = [];
  for (const [tagId, data] of acc.entries()) {
    const tag = tagMap.get(tagId);
    list.push({
      tagId,
      name: tag ? tag.name : '已归档标签',
      tone: tag ? tag.tone : 5,
      minutes: Math.round(data.sec / 60),
      completedPomodoros: data.pomos,
      sessionCount: data.count,
      sharePercent: totalSec > 0 ? Number(((data.sec / totalSec) * 100).toFixed(1)) : 0,
    });
  }

  return list.sort((a, b) => b.minutes - a.minutes);
}

/**
 * Distributes recorded focus time across exact wall-clock hours (0..23).
 */
export function computeHourlyDistribution(sessions: FocusSession[]): HourBucket[] {
  const secByHour = new Array<number>(24).fill(0);
  const countByHour = new Array<number>(24).fill(0);

  for (const s of sessions) {
    if (s.recordedSeconds <= 0) continue;
    const startMs = s.startedAt;
    const effectiveEndMs = Math.min(s.endedAt, startMs + s.recordedSeconds * 1000);
    if (effectiveEndMs <= startMs) {
      const h = new Date(startMs).getHours();
      secByHour[h] += s.recordedSeconds;
      countByHour[h] += 1;
      continue;
    }

    const touchedHours = new Set<number>();
    let cursor = startMs;
    while (cursor < effectiveEndMs) {
      const d = new Date(cursor);
      const hour = d.getHours();
      const nextHourStart = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate(),
        hour + 1,
        0,
        0,
        0
      ).getTime();
      const sliceEnd = Math.min(effectiveEndMs, nextHourStart);
      secByHour[hour] += (sliceEnd - cursor) / 1000;
      touchedHours.add(hour);
      cursor = sliceEnd;
    }
    for (const h of touchedHours) {
      countByHour[h] += 1;
    }
  }

  return secByHour.map((sec, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    minutes: Math.round(sec / 60),
    sessions: countByHour[hour],
  }));
}

export function computeInterruptionStats(sessions: FocusSession[]): InterruptionStats {
  const countdowns = sessions.filter((s) => s.mode === 'pomodoro');
  let completedCount = 0;
  let partialCount = 0;
  let abandonedCount = 0;
  let earlyElapsedTotalSec = 0;

  const reasonCounts = new Map<InterruptReason | 'unspecified', number>();

  for (const s of countdowns) {
    if (s.status === 'completed') {
      completedCount += 1;
    } else {
      if (s.status === 'partial') partialCount += 1;
      else abandonedCount += 1;
      earlyElapsedTotalSec += s.elapsedSeconds;
      const rKey: InterruptReason | 'unspecified' = s.interruptReason || 'unspecified';
      reasonCounts.set(rKey, (reasonCounts.get(rKey) || 0) + 1);
    }
  }

  const totalCountdownAttempts = countdowns.length;
  const earlyStopTotal = partialCount + abandonedCount;
  const completionRate =
    totalCountdownAttempts > 0 ? Number(((completedCount / totalCountdownAttempts) * 100).toFixed(1)) : null;
  const avgElapsedMinutesBeforeStop =
    earlyStopTotal > 0 ? Number((earlyElapsedTotalSec / earlyStopTotal / 60).toFixed(1)) : null;

  const labels: Record<InterruptReason | 'unspecified', string> = {
    interrupted: '外界打断',
    fatigue: '精力下降',
    finished_early: '提前完工',
    switched_task: '临时切题',
    other: '其他原因',
    unspecified: '未标注原因',
  };

  const reasonBreakdown = Array.from(reasonCounts.entries())
    .map(([key, count]) => ({
      key,
      label: labels[key],
      count,
      percent: earlyStopTotal > 0 ? Number(((count / earlyStopTotal) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalCountdownAttempts,
    completedCount,
    partialCount,
    abandonedCount,
    earlyStopTotal,
    completionRate,
    avgElapsedMinutesBeforeStop,
    reasonBreakdown,
  };
}
