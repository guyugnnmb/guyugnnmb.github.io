import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Trash2 } from 'lucide-react';
import {
  INTERRUPT_REASON_LABELS,
  type FocusSession,
  type Settings,
  type Tag,
} from '../types';
import { getTagColor } from '../utils/palette';
import {
  computeDailySeries,
  computeHourlyDistribution,
  computeInterruptionStats,
  computeOverviewKpis,
  computeTagStats,
  computeYearlyHeatmap,
  formatDurationShort,
  formatMinutesCompact,
} from '../utils/stats';
import { HourlyDistributionChart } from './charts/HourlyDistributionChart';
import { TrendBarChart } from './charts/TrendBarChart';
import { YearlyHeatmap } from './charts/YearlyHeatmap';

interface StatsViewProps {
  sessions: FocusSession[];
  tags: Tag[];
  settings: Settings;
  onDeleteSession: (sessionId: string) => void;
}

export function StatsView({
  sessions,
  tags,
  settings,
  onDeleteSession,
}: StatsViewProps) {
  const [trendRange, setTrendRange] = useState<7 | 30>(7);
  const [historyTagFilter, setHistoryTagFilter] = useState<string>('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    'all' | 'completed' | 'partial' | 'abandoned'
  >('all');
  const [historyLimit, setHistoryLimit] = useState<number>(12);

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const kpis = useMemo(
    () => computeOverviewKpis(sessions, settings.dailyGoalMinutes),
    [sessions, settings.dailyGoalMinutes]
  );
  const dailySeries = useMemo(
    () => computeDailySeries(sessions, trendRange, settings.dailyGoalMinutes),
    [sessions, trendRange, settings.dailyGoalMinutes]
  );
  const heatmap = useMemo(
    () => computeYearlyHeatmap(sessions, settings.dailyGoalMinutes, 52),
    [sessions, settings.dailyGoalMinutes]
  );
  const tagStats = useMemo(() => computeTagStats(sessions, tags), [sessions, tags]);
  const hourly = useMemo(() => computeHourlyDistribution(sessions), [sessions]);
  const interruption = useMemo(() => computeInterruptionStats(sessions), [sessions]);

  const peakHour = useMemo(() => {
    const best = hourly.reduce((acc, item) => (item.minutes > acc.minutes ? item : acc), hourly[0]);
    return best && best.minutes > 0 ? best : null;
  }, [hourly]);

  const activeHeatmapDays = useMemo(
    () => heatmap.cells.filter((c) => !c.isFuture && c.minutes > 0).length,
    [heatmap.cells]
  );

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (historyTagFilter !== 'all' && s.tagId !== historyTagFilter) return false;
      if (historyStatusFilter !== 'all' && s.status !== historyStatusFilter) return false;
      return true;
    });
  }, [sessions, historyTagFilter, historyStatusFilter]);

  const visibleHistory = filteredSessions.slice(0, historyLimit);

  const formatDateTime = (ts: number) => {
    const d = new Date(ts);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${min}`;
  };

  return (
    <div className="tomato-stack">
      {sessions.length === 0 ? (
        <div className="tomato-card-sm tomato-empty-hint">
          <div className="tomato-empty-hint-text">
            当前暂无专注记录。完成第一次专注后，这里会自动生成统计趋势、年度热力图与时段分析。
          </div>
        </div>
      ) : null}

      {/* Row 1: 4 Equal-Width Core KPIs */}
      <section className="tomato-kpi-grid" aria-label="核心专注指标">
        <div className="tomato-card-sm">
          <div className="tomato-kpi-label">今日专注</div>
          <div className="tomato-kpi-val tomato-num">{formatMinutesCompact(kpis.todayMinutes)}</div>
          <div className="tomato-kpi-sub tomato-num">
            <span>{kpis.todayPomodoros} 完整番茄</span>
            <span className="tomato-sep">·</span>
            <span>目标 {kpis.todayGoalPercent}%</span>
          </div>
        </div>

        <div className="tomato-card-sm">
          <div className="tomato-kpi-label">本周累计</div>
          <div className="tomato-kpi-val tomato-num">{formatMinutesCompact(kpis.weekMinutes)}</div>
          <div className="tomato-kpi-sub tomato-num">
            {kpis.weekDeltaPercent !== null ? (
              <>
                <span
                  className={
                    kpis.weekDeltaPercent >= 0 ? 'tomato-delta-up' : 'tomato-delta-down'
                  }
                >
                  {kpis.weekDeltaPercent >= 0 ? (
                    <ArrowUpRight size={13} strokeWidth={1.75} />
                  ) : (
                    <ArrowDownRight size={13} strokeWidth={1.75} />
                  )}
                  {kpis.weekDeltaPercent >= 0 ? '+' : ''}
                  {kpis.weekDeltaPercent}%
                </span>
                <span className="tomato-muted">较上周</span>
              </>
            ) : (
              <span className="tomato-muted">累计 {formatMinutesCompact(kpis.totalMinutes)}</span>
            )}
          </div>
        </div>

        <div className="tomato-card-sm">
          <div className="tomato-kpi-label">番茄完成率</div>
          <div className="tomato-kpi-val tomato-num">
            {kpis.completionRate !== null ? `${kpis.completionRate}%` : '--'}
          </div>
          <div className="tomato-kpi-sub tomato-num">
            完整 {kpis.totalCompletedPomodoros} / 尝试 {interruption.totalCountdownAttempts} 次
          </div>
        </div>

        <div className="tomato-card-sm">
          <div className="tomato-kpi-label">连续打卡</div>
          <div className="tomato-kpi-val tomato-num">{kpis.currentStreak} 天</div>
          <div className="tomato-kpi-sub tomato-num">历史最长 {kpis.bestStreak} 天</div>
        </div>
      </section>

      {/* Row 2: 7 / 30 Day Stacked Trend */}
      <section className="tomato-card" aria-label="每日专注趋势">
        <div className="tomato-chart-head">
          <div>
            <h2 className="tomato-panel-title">每日专注趋势</h2>
            <p className="tomato-panel-sub">
              实心柱为完整番茄，浅色段为部分与正计时，斜线区为距离每日目标的余量
            </p>
          </div>
          <div className="tomato-pill-tabs">
            <button
              type="button"
              onClick={() => setTrendRange(7)}
              className={`tomato-pill-tab${trendRange === 7 ? ' is-active' : ''}`}
            >
              近 7 天
            </button>
            <button
              type="button"
              onClick={() => setTrendRange(30)}
              className={`tomato-pill-tab${trendRange === 30 ? ' is-active' : ''}`}
            >
              近 30 天
            </button>
          </div>
        </div>

        <TrendBarChart data={dailySeries} dailyGoalMinutes={settings.dailyGoalMinutes} />
      </section>

      {/* Row 3: Monochrome Yearly Heatmap */}
      <section className="tomato-card" aria-label="年度专注热力图">
        <div className="tomato-chart-head">
          <div>
            <h2 className="tomato-panel-title">年度专注热力图</h2>
            <p className="tomato-panel-sub">近 52 周单日有效专注强度，按每日目标比例分档</p>
          </div>
          <div className="tomato-num tomato-chart-meta">
            活跃 {activeHeatmapDays} 天 · 累计 {formatMinutesCompact(kpis.totalMinutes)}
          </div>
        </div>

        <YearlyHeatmap
          cells={heatmap.cells}
          monthMarkers={heatmap.monthMarkers}
          dailyGoalMinutes={settings.dailyGoalMinutes}
        />
      </section>

      {/* Row 4: 24h Distribution & Tag Breakdown */}
      <section className="tomato-stats-2col">
        <div className="tomato-card">
          <div className="tomato-chart-head">
            <div>
              <h2 className="tomato-panel-title">24 小时专注分布</h2>
              <p className="tomato-panel-sub">按实际跨小时分钟拆分的各时段累计投入</p>
            </div>
            <span className="tomato-num tomato-accent-text">
              {peakHour
                ? `峰值 ${String(peakHour.hour).padStart(2, '0')}:00 (${formatMinutesCompact(peakHour.minutes)})`
                : '暂无峰值'}
            </span>
          </div>
          <HourlyDistributionChart data={hourly} />
        </div>

        <div className="tomato-card">
          <div className="tomato-chart-head">
            <div>
              <h2 className="tomato-panel-title">标签时长分布</h2>
              <p className="tomato-panel-sub">各专注分类的累计有效时长与占比</p>
            </div>
            <span className="tomato-num tomato-muted">{tagStats.length} 个活跃标签</span>
          </div>

          {tagStats.length === 0 ? (
            <div className="tomato-empty-box tomato-empty-box-tall">
              <p className="tomato-empty-sub">暂无标签时长数据</p>
            </div>
          ) : (
            <div className="tomato-bar-list">
              {tagStats.map((item) => (
                <div key={item.tagId} className="tomato-bar-item">
                  <div className="tomato-bar-row">
                    <div className="tomato-bar-left">
                      <span
                        className="tomato-dot"
                        style={{ backgroundColor: getTagColor(item.tone) }}
                      />
                      <span className="tomato-bar-name">{item.name}</span>
                      <span className="tomato-bar-pomo tomato-num">
                        {item.completedPomodoros} 番茄
                      </span>
                    </div>
                    <div className="tomato-bar-right tomato-num">
                      <span className="tomato-secondary">{formatMinutesCompact(item.minutes)}</span>
                      <span className="tomato-bar-pct">{item.sharePercent.toFixed(1)}%</span>
                    </div>
                  </div>
                  <div className="tomato-progress-track tomato-progress-track-md">
                    <div
                      className="tomato-progress-fill"
                      style={{
                        width: `${Math.max(2, item.sharePercent)}%`,
                        backgroundColor: getTagColor(item.tone),
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Row 5: Interruption Review + Session History */}
      <section className="tomato-stats-bottom">
        <div className="tomato-card">
          <h2 className="tomato-panel-title">提前结束复盘</h2>
          <p className="tomato-panel-sub">统计番茄倒计时的完整执行率与中途停止原因</p>

          <div className="tomato-outcome-section">
            <div className="tomato-outcome-bar">
              {interruption.totalCountdownAttempts > 0 ? (
                <>
                  <div
                    className="tomato-outcome-seg"
                    style={{
                      width: `${(interruption.completedCount / interruption.totalCountdownAttempts) * 100}%`,
                      backgroundColor: 'var(--accent)',
                    }}
                  />
                  <div
                    className="tomato-outcome-seg"
                    style={{
                      width: `${(interruption.partialCount / interruption.totalCountdownAttempts) * 100}%`,
                      backgroundColor: 'var(--accent)',
                      opacity: 0.35,
                    }}
                  />
                  <div
                    className="tomato-outcome-seg"
                    style={{
                      width: `${(interruption.abandonedCount / interruption.totalCountdownAttempts) * 100}%`,
                      backgroundColor: 'var(--text-muted)',
                      opacity: 0.45,
                    }}
                  />
                </>
              ) : null}
            </div>

            <div className="tomato-outcome-tiles tomato-num">
              <div className="tomato-mini-tile">
                <div className="tomato-mini-label">
                  <span className="tomato-dot tomato-dot-sm" style={{ backgroundColor: 'var(--accent)' }} />
                  <span>完整完成</span>
                </div>
                <div className="tomato-mini-val">{interruption.completedCount}</div>
              </div>
              <div className="tomato-mini-tile">
                <div className="tomato-mini-label">
                  <span
                    className="tomato-dot tomato-dot-sm"
                    style={{ backgroundColor: 'var(--accent)', opacity: 0.4 }}
                  />
                  <span>记入时长</span>
                </div>
                <div className="tomato-mini-val">{interruption.partialCount}</div>
              </div>
              <div className="tomato-mini-tile">
                <div className="tomato-mini-label">
                  <span
                    className="tomato-dot tomato-dot-sm"
                    style={{ backgroundColor: 'var(--text-muted)' }}
                  />
                  <span>已作废</span>
                </div>
                <div className="tomato-mini-val">{interruption.abandonedCount}</div>
              </div>
            </div>
          </div>

          <div className="tomato-stat-divider-row">
            <span className="tomato-secondary">中断前平均坚持时长</span>
            <span className="tomato-num tomato-strong">
              {interruption.avgElapsedMinutesBeforeStop !== null
                ? `${interruption.avgElapsedMinutesBeforeStop} 分钟`
                : '--'}
            </span>
          </div>

          <div className="tomato-reason-review">
            <div className="tomato-field-label" style={{ marginBottom: 10 }}>
              原因拆解
            </div>
            {interruption.reasonBreakdown.length === 0 ? (
              <div className="tomato-empty-box tomato-empty-box-compact">
                <p className="tomato-empty-sub">暂无提前结束记录</p>
              </div>
            ) : (
              <div className="tomato-reason-bars">
                {interruption.reasonBreakdown.map((item) => (
                  <div key={item.key} className="tomato-bar-item">
                    <div className="tomato-bar-row tomato-num">
                      <span style={{ color: 'var(--text-primary)' }}>{item.label}</span>
                      <span className="tomato-secondary">
                        {item.count} 次 ({item.percent.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="tomato-progress-track">
                      <div
                        className="tomato-progress-fill is-muted"
                        style={{ width: `${Math.max(4, item.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Session History Table */}
        <div className="tomato-card">
          <div className="tomato-chart-head">
            <div>
              <h2 className="tomato-panel-title">专注明细</h2>
              <p className="tomato-panel-sub tomato-num">共 {filteredSessions.length} 条记录</p>
            </div>

            <div className="tomato-history-filters">
              <select
                value={historyTagFilter}
                onChange={(e) => {
                  setHistoryTagFilter(e.target.value);
                  setHistoryLimit(12);
                }}
                aria-label="按标签筛选"
                className="tomato-select"
              >
                <option value="all">全部标签</option>
                {tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <select
                value={historyStatusFilter}
                onChange={(e) => {
                  setHistoryStatusFilter(
                    e.target.value as 'all' | 'completed' | 'partial' | 'abandoned'
                  );
                  setHistoryLimit(12);
                }}
                aria-label="按状态筛选"
                className="tomato-select"
              >
                <option value="all">全部状态</option>
                <option value="completed">已完成</option>
                <option value="partial">记入时长</option>
                <option value="abandoned">已作废</option>
              </select>
            </div>
          </div>

          {visibleHistory.length === 0 ? (
            <div className="tomato-empty-box tomato-empty-box-tall">
              <p className="tomato-empty-sub">当前筛选条件下暂无记录</p>
            </div>
          ) : (
            <div className="tomato-table-scroll">
              <table className="tomato-table">
                <thead>
                  <tr>
                    <th>结束时间</th>
                    <th>标签与事项</th>
                    <th>状态</th>
                    <th className="tomato-th-right">计入时长</th>
                    <th style={{ width: 32 }} />
                  </tr>
                </thead>
                <tbody>
                  {visibleHistory.map((s) => {
                    const tag = tagMap.get(s.tagId);
                    const badgeClass =
                      s.status === 'completed'
                        ? 'tomato-badge-ok'
                        : s.status === 'partial'
                          ? 'tomato-badge-warn'
                          : 'tomato-badge-err';
                    const badgeLabel =
                      s.status === 'completed'
                        ? s.mode === 'stopwatch'
                          ? '正计时'
                          : '已完成'
                        : s.status === 'partial'
                          ? '记入时长'
                          : '已作废';

                    return (
                      <tr key={s.id} className="tomato-table-row">
                        <td className="tomato-num tomato-nowrap tomato-secondary">
                          {formatDateTime(s.endedAt)}
                        </td>
                        <td>
                          <div className="tomato-table-tag-line">
                            <span
                              className="tomato-dot tomato-dot-sm"
                              style={{ backgroundColor: getTagColor(tag?.tone ?? 5) }}
                            />
                            <span className="tomato-strong">{tag?.name ?? '已归档'}</span>
                            {s.taskTitleSnapshot ? (
                              <span className="tomato-table-task tomato-muted">
                                · {s.taskTitleSnapshot}
                              </span>
                            ) : null}
                          </div>
                          {s.interruptReason ? (
                            <div className="tomato-table-reason">
                              原因：{INTERRUPT_REASON_LABELS[s.interruptReason]}
                            </div>
                          ) : null}
                        </td>
                        <td className="tomato-nowrap">
                          <span className={`tomato-badge ${badgeClass}`}>{badgeLabel}</span>
                        </td>
                        <td className="tomato-num tomato-nowrap tomato-td-right tomato-strong">
                          {s.status === 'abandoned'
                            ? `0m (行 ${formatDurationShort(s.elapsedSeconds)})`
                            : formatDurationShort(s.recordedSeconds)}
                        </td>
                        <td className="tomato-td-right">
                          <button
                            type="button"
                            onClick={() => onDeleteSession(s.id)}
                            aria-label="删除此条记录"
                            className="tomato-row-del-btn"
                          >
                            <Trash2 size={13} strokeWidth={1.5} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredSessions.length > historyLimit ? (
                <div className="tomato-table-more">
                  <button
                    type="button"
                    onClick={() => setHistoryLimit((v) => v + 15)}
                    className="tomato-btn tomato-btn-secondary tomato-btn-sm tomato-num"
                  >
                    展开更多（剩余 {filteredSessions.length - historyLimit} 条）
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
