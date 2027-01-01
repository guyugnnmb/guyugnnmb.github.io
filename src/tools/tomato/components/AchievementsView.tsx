import { useMemo, useState } from 'react';
import {
  Anchor,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Crosshair,
  Flame,
  Grid,
  Infinity as InfinityIcon,
  Layers,
  ListChecks,
  Lock,
  Moon,
  Mountain,
  Shield,
  Sparkles,
  Sun,
  Sunrise,
  Target,
  Zap,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATEGORIES,
  type AchievementCategory,
  type AchievementIconKey,
  type AchievementStatus,
} from '../utils/achievements';
import { toLocalDateKey } from '../utils/stats';

export function renderAchievementIcon(icon: AchievementIconKey, size = 18) {
  const props = { size, strokeWidth: 1.5 };
  switch (icon) {
    case 'target':
      return <Target {...props} />;
    case 'clock':
      return <Clock {...props} />;
    case 'layers':
      return <Layers {...props} />;
    case 'award':
      return <Award {...props} />;
    case 'flame':
      return <Flame {...props} />;
    case 'calendar':
      return <Calendar {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'shield':
      return <Shield {...props} />;
    case 'check-circle':
      return <CheckCircle2 {...props} />;
    case 'zap':
      return <Zap {...props} />;
    case 'mountain':
      return <Mountain {...props} />;
    case 'anchor':
      return <Anchor {...props} />;
    case 'sunrise':
      return <Sunrise {...props} />;
    case 'moon':
      return <Moon {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'sun':
      return <Sun {...props} />;
    case 'crosshair':
      return <Crosshair {...props} />;
    case 'list-checks':
      return <ListChecks {...props} />;
    case 'grid':
      return <Grid {...props} />;
    case 'infinity':
      return <InfinityIcon {...props} />;
  }
}

interface AchievementsViewProps {
  achievements: AchievementStatus[];
}

export function AchievementsView({ achievements }: AchievementsViewProps) {
  const [category, setCategory] = useState<AchievementCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const unlockedList = useMemo(
    () =>
      achievements
        .filter((a) => a.unlocked)
        .sort((a, b) => (b.unlockedAt || 0) - (a.unlockedAt || 0)),
    [achievements]
  );

  const unlockedCount = unlockedList.length;
  const totalCount = achievements.length;
  const overallPercent = totalCount > 0 ? Number(((unlockedCount / totalCount) * 100).toFixed(1)) : 0;
  const hiddenUnlockedCount = achievements.filter((a) => a.hidden && a.unlocked).length;
  const hiddenTotalCount = achievements.filter((a) => a.hidden).length;

  const filtered = useMemo(() => {
    return achievements.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (statusFilter === 'unlocked' && !item.unlocked) return false;
      if (statusFilter === 'locked' && item.unlocked) return false;
      return true;
    });
  }, [achievements, category, statusFilter]);

  const recentThree = unlockedList.slice(0, 3);

  return (
    <div className="tomato-stack">
      <section className="tomato-card tomato-ach-banner">
        <div className="tomato-ach-summary">
          <div className="tomato-ach-summary-top">
            <div>
              <div className="tomato-kpi-label">成就解锁总览</div>
              <div className="tomato-ach-count tomato-num">
                <span className="tomato-ach-count-big">{unlockedCount}</span>
                <span className="tomato-ach-count-total">/ {totalCount} 枚</span>
                <span className="tomato-ach-count-pct">{overallPercent}%</span>
              </div>
            </div>
            <div className="tomato-ach-hidden-meta tomato-num">
              隐藏彩蛋 {hiddenUnlockedCount} / {hiddenTotalCount}
            </div>
          </div>

          <div className="tomato-progress-track tomato-progress-track-md">
            <div className="tomato-progress-fill" style={{ width: `${overallPercent}%` }} />
          </div>
        </div>

        <div className="tomato-ach-recent">
          <div className="tomato-kpi-label">最近达成</div>
          {recentThree.length === 0 ? (
            <div className="tomato-ach-recent-empty">
              <p>完成第一个完整倒计时番茄即可解锁首枚徽章。</p>
            </div>
          ) : (
            <div className="tomato-ach-recent-list">
              {recentThree.map((item) => (
                <div key={item.id} className="tomato-ach-recent-row">
                  <div className="tomato-ach-recent-left">
                    <span className="tomato-ach-mini-icon">
                      {renderAchievementIcon(item.icon, 13)}
                    </span>
                    <span className="tomato-ach-recent-title">{item.title}</span>
                  </div>
                  <span className="tomato-ach-recent-date tomato-num">
                    {item.unlockedAt ? toLocalDateKey(item.unlockedAt) : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="tomato-ach-filters">
        <div className="tomato-cat-bar">
          {ACHIEVEMENT_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`tomato-cat-btn${active ? ' is-active' : ''}`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="tomato-pill-tabs">
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'unlocked', label: '已解锁' },
              { id: 'locked', label: '进行中' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`tomato-pill-tab${statusFilter === tab.id ? ' is-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="tomato-card tomato-empty-card">当前筛选条件下暂无成就徽章</div>
      ) : (
        <section className="tomato-ach-grid">
          {filtered.map((badge) => {
            const isHiddenLocked = Boolean(badge.hidden && !badge.unlocked);
            const pct = Math.round(badge.progress * 100);

            return (
              <article
                key={badge.id}
                className={`tomato-card-sm tomato-ach-card${badge.unlocked ? '' : ' is-locked'}`}
              >
                <div>
                  <div className="tomato-ach-card-top">
                    <div className={`tomato-ach-icon-box${badge.unlocked ? ' is-unlocked' : ''}`}>
                      {isHiddenLocked ? (
                        <Lock size={17} strokeWidth={1.5} />
                      ) : (
                        renderAchievementIcon(badge.icon, 18)
                      )}
                    </div>

                    {badge.unlocked ? (
                      <span className="tomato-badge tomato-badge-ok">已达成</span>
                    ) : badge.hidden ? (
                      <span className="tomato-badge tomato-badge-muted">隐藏彩蛋</span>
                    ) : (
                      <span className="tomato-ach-pct tomato-num">{pct}%</span>
                    )}
                  </div>

                  <h3 className="tomato-ach-title">{isHiddenLocked ? '未揭晓彩蛋' : badge.title}</h3>
                  <p className="tomato-ach-desc">
                    {isHiddenLocked ? '在特定专注时机或模式下自然触发后解锁' : badge.description}
                  </p>
                </div>

                <div className="tomato-ach-foot">
                  <div className="tomato-ach-foot-row">
                    <span className="tomato-num">
                      {isHiddenLocked ? '条件保密' : badge.progressLabel}
                    </span>
                    <span className="tomato-muted tomato-num">
                      {badge.unlocked && badge.unlockedAt
                        ? `解锁于 ${toLocalDateKey(badge.unlockedAt)}`
                        : isHiddenLocked
                          ? '待发现'
                          : '进行中'}
                    </span>
                  </div>
                  <div className="tomato-progress-track">
                    <div
                      className={`tomato-progress-fill${badge.unlocked ? '' : ' is-muted'}`}
                      style={{ width: `${isHiddenLocked ? 0 : pct}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
