import type { FocusSession, TaskItem } from '../types';
import { parseLocalDateKey, toLocalDateKey } from './stats';

export type AchievementCategory = 'milestone' | 'streak' | 'intensity' | 'time' | 'discipline';

export type AchievementIconKey =
  | 'target'
  | 'clock'
  | 'layers'
  | 'award'
  | 'flame'
  | 'calendar'
  | 'compass'
  | 'shield'
  | 'check-circle'
  | 'zap'
  | 'mountain'
  | 'anchor'
  | 'sunrise'
  | 'moon'
  | 'sparkles'
  | 'sun'
  | 'crosshair'
  | 'list-checks'
  | 'grid'
  | 'infinity';

export interface AchievementDefinition {
  id: string;
  category: AchievementCategory;
  title: string;
  description: string;
  icon: AchievementIconKey;
  hidden?: boolean;
}

export interface AchievementStatus extends AchievementDefinition {
  unlocked: boolean;
  unlockedAt: number | null;
  progress: number; // 0..1
  progressLabel: string;
}

export const ACHIEVEMENT_CATEGORIES: Array<{ id: AchievementCategory | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'milestone', label: '累计里程碑' },
  { id: 'streak', label: '连续打卡' },
  { id: 'intensity', label: '单日与单次' },
  { id: 'time', label: '时段彩蛋' },
  { id: 'discipline', label: '专注纪律' },
];

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  // Milestones (4)
  {
    id: 'first_pomodoro',
    category: 'milestone',
    title: '初次成钟',
    description: '完成第 1 个完整倒计时番茄钟',
    icon: 'target',
  },
  {
    id: 'total_10h',
    category: 'milestone',
    title: '十小时沉淀',
    description: '累计有效专注时长达到 10 小时',
    icon: 'clock',
  },
  {
    id: 'total_50h',
    category: 'milestone',
    title: '五十小时工坊',
    description: '累计有效专注时长达到 50 小时',
    icon: 'layers',
  },
  {
    id: 'total_100h',
    category: 'milestone',
    title: '百小时常青',
    description: '累计有效专注时长达到 100 小时',
    icon: 'award',
  },

  // Streaks (4)
  {
    id: 'streak_3',
    category: 'streak',
    title: '三日成习',
    description: '连续 3 天每天至少完成 1 个完整番茄',
    icon: 'calendar',
  },
  {
    id: 'streak_7',
    category: 'streak',
    title: '一周节律',
    description: '连续 7 天每天至少完成 1 个完整番茄',
    icon: 'compass',
  },
  {
    id: 'streak_14',
    category: 'streak',
    title: '双周续航',
    description: '连续 14 天每天至少完成 1 个完整番茄',
    icon: 'shield',
  },
  {
    id: 'streak_30',
    category: 'streak',
    title: '月度恒心',
    description: '连续 30 天每天至少完成 1 个完整番茄',
    icon: 'flame',
  },

  // Intensity (4)
  {
    id: 'daily_goal_first',
    category: 'intensity',
    title: '今日达标',
    description: '单日有效专注首次达到设定的每日目标',
    icon: 'check-circle',
  },
  {
    id: 'daily_4_pomos',
    category: 'intensity',
    title: '四钟半日',
    description: '单日累计完成 4 个完整番茄钟',
    icon: 'zap',
  },
  {
    id: 'daily_8_pomos',
    category: 'intensity',
    title: '八钟满载',
    description: '单日累计完成 8 个完整番茄钟',
    icon: 'mountain',
  },
  {
    id: 'deep_block_45',
    category: 'intensity',
    title: '长时潜航',
    description: '单次完整专注时长达到 45 分钟及以上',
    icon: 'anchor',
  },

  // Time Easter Eggs (4, 2 hidden)
  {
    id: 'early_bird',
    category: 'time',
    title: '晨光起手',
    description: '在 05:00-07:59 期间完成 1 次有效专注',
    icon: 'sunrise',
  },
  {
    id: 'night_owl',
    category: 'time',
    title: '静夜收尾',
    description: '在 22:00-23:59 期间完成 1 次有效专注',
    icon: 'moon',
  },
  {
    id: 'midnight_watcher',
    category: 'time',
    title: '子夜守钟',
    description: '在 00:00-04:59 期间完成 1 次有效专注',
    icon: 'sparkles',
    hidden: true,
  },
  {
    id: 'weekend_craft',
    category: 'time',
    title: '周末不辍',
    description: '同一周末的周六与周日均有完整番茄记录',
    icon: 'sun',
    hidden: true,
  },

  // Discipline (4, 1 hidden)
  {
    id: 'clean_streak_5',
    category: 'discipline',
    title: '零中断五连',
    description: '连续完成 5 个完整番茄且中间无中途停止',
    icon: 'crosshair',
  },
  {
    id: 'task_finisher_5',
    category: 'discipline',
    title: '清单一角',
    description: '累计勾选完成 5 项专注任务',
    icon: 'list-checks',
  },
  {
    id: 'multi_tag_3',
    category: 'discipline',
    title: '多线并行',
    description: '在至少 3 个不同标签下各有完整番茄记录',
    icon: 'grid',
  },
  {
    id: 'flow_explorer',
    category: 'discipline',
    title: '心流模式',
    description: '使用自由正计时完成 1 次 20 分钟及以上专注',
    icon: 'infinity',
    hidden: true,
  },
];

export function evaluateAchievements(
  sessions: FocusSession[],
  tasks: TaskItem[],
  dailyGoalMinutes: number
): AchievementStatus[] {
  const chronological = [...sessions].sort((a, b) => a.endedAt - b.endedAt);

  let totalCompletedPomos = 0;
  let firstPomoAt: number | null = null;

  let cumulativeSeconds = 0;
  let first10hAt: number | null = null;
  let first50hAt: number | null = null;
  let first100hAt: number | null = null;

  const dailyMinutesMap = new Map<string, number>();
  const dailyPomosMap = new Map<string, number>();
  let maxDailyPomos = 0;
  let dailyGoalFirstAt: number | null = null;
  let daily4At: number | null = null;
  let daily8At: number | null = null;

  let maxSingleCompletedMinutes = 0;
  let deepBlock45At: number | null = null;

  let earlyBirdAt: number | null = null;
  let nightOwlAt: number | null = null;
  let midnightWatcherAt: number | null = null;

  let currentCleanChain = 0;
  let maxCleanChain = 0;
  let cleanStreak5At: number | null = null;

  const completedTags = new Set<string>();
  let multiTag3At: number | null = null;

  let maxStopwatchMinutes = 0;
  let flowExplorerAt: number | null = null;

  const completedPomoDayFirstTs = new Map<string, number>();

  for (const s of chronological) {
    const dayKey = toLocalDateKey(s.endedAt);
    const isCompletedPomo = s.mode === 'pomodoro' && s.status === 'completed';
    const isEffectiveCompleted = s.status === 'completed' && s.recordedSeconds > 0;

    if (s.recordedSeconds > 0) {
      cumulativeSeconds += s.recordedSeconds;
      if (first10hAt === null && cumulativeSeconds >= 600 * 60) first10hAt = s.endedAt;
      if (first50hAt === null && cumulativeSeconds >= 3000 * 60) first50hAt = s.endedAt;
      if (first100hAt === null && cumulativeSeconds >= 6000 * 60) first100hAt = s.endedAt;

      const prevDayMin = dailyMinutesMap.get(dayKey) || 0;
      const nextDayMin = prevDayMin + s.recordedSeconds / 60;
      dailyMinutesMap.set(dayKey, nextDayMin);
      if (dailyGoalFirstAt === null && dailyGoalMinutes > 0 && nextDayMin >= dailyGoalMinutes) {
        dailyGoalFirstAt = s.endedAt;
      }
    }

    if (isEffectiveCompleted) {
      const mins = Math.floor(s.recordedSeconds / 60);
      if (mins > maxSingleCompletedMinutes) maxSingleCompletedMinutes = mins;
      if (deepBlock45At === null && mins >= 45) deepBlock45At = s.endedAt;

      const startHour = new Date(s.startedAt).getHours();
      const endHour = new Date(s.endedAt).getHours();
      if (earlyBirdAt === null && ((startHour >= 5 && startHour <= 7) || (endHour >= 5 && endHour <= 7))) {
        earlyBirdAt = s.endedAt;
      }
      if (nightOwlAt === null && (endHour === 22 || endHour === 23)) {
        nightOwlAt = s.endedAt;
      }
      if (midnightWatcherAt === null && (endHour >= 0 && endHour <= 4)) {
        midnightWatcherAt = s.endedAt;
      }
    }

    if (s.mode === 'stopwatch' && s.status === 'completed') {
      const mins = Math.floor(s.recordedSeconds / 60);
      if (mins > maxStopwatchMinutes) maxStopwatchMinutes = mins;
      if (flowExplorerAt === null && mins >= 20) flowExplorerAt = s.endedAt;
    }

    if (s.mode === 'pomodoro') {
      if (isCompletedPomo) {
        totalCompletedPomos += 1;
        if (firstPomoAt === null) firstPomoAt = s.endedAt;

        if (!completedPomoDayFirstTs.has(dayKey)) {
          completedPomoDayFirstTs.set(dayKey, s.endedAt);
        }

        const nextDayPomos = (dailyPomosMap.get(dayKey) || 0) + 1;
        dailyPomosMap.set(dayKey, nextDayPomos);
        if (nextDayPomos > maxDailyPomos) maxDailyPomos = nextDayPomos;
        if (daily4At === null && nextDayPomos >= 4) daily4At = s.endedAt;
        if (daily8At === null && nextDayPomos >= 8) daily8At = s.endedAt;

        currentCleanChain += 1;
        if (currentCleanChain > maxCleanChain) maxCleanChain = currentCleanChain;
        if (cleanStreak5At === null && currentCleanChain >= 5) cleanStreak5At = s.endedAt;

        completedTags.add(s.tagId);
        if (multiTag3At === null && completedTags.size >= 3) multiTag3At = s.endedAt;
      } else {
        currentCleanChain = 0;
      }
    }
  }

  const sortedPomoDays = Array.from(completedPomoDayFirstTs.keys()).sort();
  let bestStreak = 0;
  let streakRun = 0;
  let streak3At: number | null = null;
  let streak7At: number | null = null;
  let streak14At: number | null = null;
  let streak30At: number | null = null;
  let weekendCraftAt: number | null = null;

  for (let i = 0; i < sortedPomoDays.length; i++) {
    const key = sortedPomoDays[i];
    const curr = parseLocalDateKey(key);
    const ts = completedPomoDayFirstTs.get(key) || null;
    if (i === 0) {
      streakRun = 1;
    } else {
      const prev = parseLocalDateKey(sortedPomoDays[i - 1]);
      const diff = Math.round((curr.getTime() - prev.getTime()) / 86400000);
      if (diff === 1) {
        streakRun += 1;
        if (weekendCraftAt === null && prev.getDay() === 6 && curr.getDay() === 0) {
          weekendCraftAt = ts;
        }
      } else {
        streakRun = 1;
      }
    }
    if (streakRun > bestStreak) bestStreak = streakRun;
    if (streak3At === null && streakRun >= 3) streak3At = ts;
    if (streak7At === null && streakRun >= 7) streak7At = ts;
    if (streak14At === null && streakRun >= 14) streak14At = ts;
    if (streak30At === null && streakRun >= 30) streak30At = ts;
  }

  const doneTasks = tasks
    .filter((t) => t.done)
    .sort((a, b) => (a.completedAt || a.createdAt) - (b.completedAt || b.createdAt));
  const doneTaskCount = doneTasks.length;
  const taskFinisher5At =
    doneTaskCount >= 5 ? doneTasks[4].completedAt || doneTasks[4].createdAt : null;

  const totalHours = Number((cumulativeSeconds / 3600).toFixed(1));
  const maxDailyMin = dailyMinutesMap.size > 0 ? Math.round(Math.max(...dailyMinutesMap.values())) : 0;

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  return ACHIEVEMENT_DEFINITIONS.map((def): AchievementStatus => {
    switch (def.id) {
      case 'first_pomodoro':
        return {
          ...def,
          unlocked: firstPomoAt !== null,
          unlockedAt: firstPomoAt,
          progress: clamp01(totalCompletedPomos / 1),
          progressLabel: `${Math.min(totalCompletedPomos, 1)} / 1 番茄`,
        };
      case 'total_10h':
        return {
          ...def,
          unlocked: first10hAt !== null,
          unlockedAt: first10hAt,
          progress: clamp01(cumulativeSeconds / (10 * 3600)),
          progressLabel: `${Math.min(totalHours, 10).toFixed(1)} / 10.0 小时`,
        };
      case 'total_50h':
        return {
          ...def,
          unlocked: first50hAt !== null,
          unlockedAt: first50hAt,
          progress: clamp01(cumulativeSeconds / (50 * 3600)),
          progressLabel: `${Math.min(totalHours, 50).toFixed(1)} / 50.0 小时`,
        };
      case 'total_100h':
        return {
          ...def,
          unlocked: first100hAt !== null,
          unlockedAt: first100hAt,
          progress: clamp01(cumulativeSeconds / (100 * 3600)),
          progressLabel: `${Math.min(totalHours, 100).toFixed(1)} / 100.0 小时`,
        };
      case 'streak_3':
        return {
          ...def,
          unlocked: streak3At !== null,
          unlockedAt: streak3At,
          progress: clamp01(bestStreak / 3),
          progressLabel: `${Math.min(bestStreak, 3)} / 3 天`,
        };
      case 'streak_7':
        return {
          ...def,
          unlocked: streak7At !== null,
          unlockedAt: streak7At,
          progress: clamp01(bestStreak / 7),
          progressLabel: `${Math.min(bestStreak, 7)} / 7 天`,
        };
      case 'streak_14':
        return {
          ...def,
          unlocked: streak14At !== null,
          unlockedAt: streak14At,
          progress: clamp01(bestStreak / 14),
          progressLabel: `${Math.min(bestStreak, 14)} / 14 天`,
        };
      case 'streak_30':
        return {
          ...def,
          unlocked: streak30At !== null,
          unlockedAt: streak30At,
          progress: clamp01(bestStreak / 30),
          progressLabel: `${Math.min(bestStreak, 30)} / 30 天`,
        };
      case 'daily_goal_first':
        return {
          ...def,
          unlocked: dailyGoalFirstAt !== null,
          unlockedAt: dailyGoalFirstAt,
          progress: clamp01(dailyGoalMinutes > 0 ? maxDailyMin / dailyGoalMinutes : 0),
          progressLabel:
            dailyGoalFirstAt !== null
              ? '已达成'
              : `${Math.min(maxDailyMin, dailyGoalMinutes)} / ${dailyGoalMinutes} 分钟`,
        };
      case 'daily_4_pomos':
        return {
          ...def,
          unlocked: daily4At !== null,
          unlockedAt: daily4At,
          progress: clamp01(maxDailyPomos / 4),
          progressLabel: `${Math.min(maxDailyPomos, 4)} / 4 番茄`,
        };
      case 'daily_8_pomos':
        return {
          ...def,
          unlocked: daily8At !== null,
          unlockedAt: daily8At,
          progress: clamp01(maxDailyPomos / 8),
          progressLabel: `${Math.min(maxDailyPomos, 8)} / 8 番茄`,
        };
      case 'deep_block_45':
        return {
          ...def,
          unlocked: deepBlock45At !== null,
          unlockedAt: deepBlock45At,
          progress: clamp01(maxSingleCompletedMinutes / 45),
          progressLabel: `${Math.min(maxSingleCompletedMinutes, 45)} / 45 分钟`,
        };
      case 'early_bird':
        return {
          ...def,
          unlocked: earlyBirdAt !== null,
          unlockedAt: earlyBirdAt,
          progress: earlyBirdAt !== null ? 1 : 0,
          progressLabel: earlyBirdAt !== null ? '1 / 1 次' : '0 / 1 次',
        };
      case 'night_owl':
        return {
          ...def,
          unlocked: nightOwlAt !== null,
          unlockedAt: nightOwlAt,
          progress: nightOwlAt !== null ? 1 : 0,
          progressLabel: nightOwlAt !== null ? '1 / 1 次' : '0 / 1 次',
        };
      case 'midnight_watcher':
        return {
          ...def,
          unlocked: midnightWatcherAt !== null,
          unlockedAt: midnightWatcherAt,
          progress: midnightWatcherAt !== null ? 1 : 0,
          progressLabel: midnightWatcherAt !== null ? '1 / 1 次' : '0 / 1 次',
        };
      case 'weekend_craft':
        return {
          ...def,
          unlocked: weekendCraftAt !== null,
          unlockedAt: weekendCraftAt,
          progress: weekendCraftAt !== null ? 1 : 0,
          progressLabel: weekendCraftAt !== null ? '已达成' : '未触发',
        };
      case 'clean_streak_5':
        return {
          ...def,
          unlocked: cleanStreak5At !== null,
          unlockedAt: cleanStreak5At,
          progress: clamp01(maxCleanChain / 5),
          progressLabel: `${Math.min(maxCleanChain, 5)} / 5 连`,
        };
      case 'task_finisher_5':
        return {
          ...def,
          unlocked: taskFinisher5At !== null,
          unlockedAt: taskFinisher5At,
          progress: clamp01(doneTaskCount / 5),
          progressLabel: `${Math.min(doneTaskCount, 5)} / 5 项`,
        };
      case 'multi_tag_3':
        return {
          ...def,
          unlocked: multiTag3At !== null,
          unlockedAt: multiTag3At,
          progress: clamp01(completedTags.size / 3),
          progressLabel: `${Math.min(completedTags.size, 3)} / 3 标签`,
        };
      case 'flow_explorer':
        return {
          ...def,
          unlocked: flowExplorerAt !== null,
          unlockedAt: flowExplorerAt,
          progress: clamp01(maxStopwatchMinutes / 20),
          progressLabel: `${Math.min(maxStopwatchMinutes, 20)} / 20 分钟`,
        };
      default:
        return {
          ...def,
          unlocked: false,
          unlockedAt: null,
          progress: 0,
          progressLabel: '0 / 1',
        };
    }
  });
}
