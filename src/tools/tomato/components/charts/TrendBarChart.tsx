import { useState } from 'react';
import { formatMinutesCompact, type DailyBucket } from '../../utils/stats';

interface TrendBarChartProps {
  data: DailyBucket[];
  dailyGoalMinutes: number;
}

export function TrendBarChart({ data, dailyGoalMinutes }: TrendBarChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxVal = Math.max(dailyGoalMinutes * 1.15, ...data.map((d) => d.totalMinutes), 60);
  const yMax = Math.ceil(maxVal / 30) * 30;
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const svgWidth = 880;
  const svgHeight = 236;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 30;

  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const count = data.length;
  const slotW = plotW / Math.max(1, count);
  const barW = Math.min(34, Math.max(8, slotW * (count <= 7 ? 0.42 : 0.62)));

  const toY = (val: number) => padTop + plotH - (Math.max(0, val) / yMax) * plotH;
  const goalY = toY(dailyGoalMinutes);

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;
  const hoverXPercent =
    hoverIdx !== null ? ((padLeft + (hoverIdx + 0.5) * slotW) / svgWidth) * 100 : 50;

  return (
    <div className="tomato-chart-wrap">
      <div className="tomato-chart-legend">
        <span className="tomato-legend-item">
          <span className="tomato-dot" style={{ backgroundColor: 'var(--accent)' }} />
          <span>完整番茄</span>
        </span>
        <span className="tomato-legend-item">
          <span className="tomato-dot" style={{ backgroundColor: 'var(--accent)', opacity: 0.35 }} />
          <span>部分与正计时</span>
        </span>
        <span className="tomato-legend-item">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <defs>
              <pattern
                id="tomatoLegendHatch"
                width="4"
                height="4"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="4"
                  stroke="var(--text-muted)"
                  strokeWidth="1.2"
                  strokeOpacity="0.55"
                />
              </pattern>
            </defs>
            <rect
              width="10"
              height="10"
              rx="2"
              fill="url(#tomatoLegendHatch)"
              stroke="var(--border-strong)"
              strokeWidth="0.7"
            />
          </svg>
          <span className="tomato-num">日目标余量 ({dailyGoalMinutes} 分)</span>
        </span>
      </div>

      <div className="tomato-chart-stage">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="tomato-svg"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <pattern
              id="tomatoTrendGoalHatch"
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="7"
                stroke="var(--text-muted)"
                strokeWidth="1.6"
                strokeOpacity="0.28"
              />
            </pattern>
          </defs>

          {yTicks.map((tick) => {
            const y = toY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={svgWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  className="tomato-num"
                >
                  {tick}m
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            x2={svgWidth - padRight}
            y1={goalY}
            y2={goalY}
            stroke="var(--accent)"
            strokeOpacity="0.38"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {data.map((item, idx) => {
            const cx = padLeft + (idx + 0.5) * slotW;
            const x = cx - barW / 2;
            const baseY = padTop + plotH;

            const completedH = (item.completedMinutes / yMax) * plotH;
            const otherH = (item.partialAndFlowMinutes / yMax) * plotH;
            const totalH = completedH + otherH;
            const goalH = (item.goalMinutes / yMax) * plotH;
            const gapH = Math.max(0, goalH - totalH);

            const isHovered = hoverIdx === idx;
            const showLabel = count <= 7 || idx === 0 || idx === count - 1 || idx % 5 === 0;

            return (
              <g
                key={item.dateKey}
                onMouseEnter={() => setHoverIdx(idx)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill={isHovered ? 'var(--bg-elevated)' : 'transparent'}
                  fillOpacity={isHovered ? 0.5 : 0}
                  rx="6"
                />

                {gapH > 1 && (count <= 7 || item.totalMinutes > 0) ? (
                  <rect
                    x={x}
                    y={baseY - goalH}
                    width={barW}
                    height={Math.max(0, gapH - (totalH > 0 ? 2 : 0))}
                    rx="4"
                    fill="url(#tomatoTrendGoalHatch)"
                  />
                ) : null}

                {otherH > 0 ? (
                  <rect
                    x={x}
                    y={baseY - totalH}
                    width={barW}
                    height={Math.max(2, otherH - (completedH > 0 ? 1.5 : 0))}
                    rx="4"
                    fill="var(--accent)"
                    fillOpacity={isHovered ? 0.52 : 0.35}
                  />
                ) : null}

                {completedH > 0 ? (
                  <rect
                    x={x}
                    y={baseY - completedH}
                    width={barW}
                    height={Math.max(2, completedH)}
                    rx="4"
                    fill="var(--accent)"
                    fillOpacity={isHovered ? 1 : 0.88}
                  />
                ) : null}

                {showLabel ? (
                  <text
                    x={cx}
                    y={svgHeight - 8}
                    textAnchor="middle"
                    fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                    fontWeight={isHovered ? 600 : 400}
                    fontSize="11"
                    className="tomato-num"
                  >
                    {item.label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        {hovered ? (
          <div
            className="tomato-tooltip tomato-tooltip-trend"
            style={{ left: `${Math.min(84, Math.max(16, hoverXPercent))}%` }}
          >
            <div className="tomato-tooltip-date tomato-num">{hovered.fullLabel}</div>
            <div className="tomato-tooltip-headline">
              <span>有效专注</span>
              <strong className="tomato-num">{formatMinutesCompact(hovered.totalMinutes)}</strong>
            </div>
            <div className="tomato-tooltip-details">
              <div className="tomato-tooltip-row">
                <span className="tomato-legend-item">
                  <span className="tomato-dot" style={{ backgroundColor: 'var(--accent)' }} />
                  <span>完整番茄</span>
                </span>
                <span className="tomato-num">
                  {hovered.completedMinutes} 分钟 · {hovered.completedPomodoros} 番茄
                </span>
              </div>
              {hovered.partialAndFlowMinutes > 0 ? (
                <div className="tomato-tooltip-row">
                  <span className="tomato-legend-item">
                    <span className="tomato-dot" style={{ backgroundColor: 'var(--accent)', opacity: 0.35 }} />
                    <span>部分/正计时</span>
                  </span>
                  <span className="tomato-num">{hovered.partialAndFlowMinutes} 分钟</span>
                </div>
              ) : null}
              <div className="tomato-tooltip-row tomato-muted">
                <span>目标完成</span>
                <span className="tomato-num">
                  {hovered.goalMinutes > 0
                    ? `${Math.round((hovered.totalMinutes / hovered.goalMinutes) * 100)}%`
                    : '--'}
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
