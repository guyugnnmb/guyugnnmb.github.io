import { useState } from 'react';
import { formatMinutesCompact, type HeatmapCell } from '../../utils/stats';

interface YearlyHeatmapProps {
  cells: HeatmapCell[];
  monthMarkers: Array<{ weekIndex: number; label: string }>;
  dailyGoalMinutes: number;
}

const LEVEL_OPACITY: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0,
  1: 0.22,
  2: 0.45,
  3: 0.72,
  4: 1,
};

export function YearlyHeatmap({ cells, monthMarkers, dailyGoalMinutes }: YearlyHeatmapProps) {
  const [hovered, setHovered] = useState<HeatmapCell | null>(null);

  const weeks = cells.length > 0 ? Math.max(...cells.map((c) => c.weekIndex)) + 1 : 52;
  const cellSize = 12;
  const gap = 4;
  const step = cellSize + gap;
  const padLeft = 26;
  const padTop = 20;

  const svgWidth = padLeft + weeks * step + 4;
  const svgHeight = padTop + 7 * step + 4;

  const weekdayLabels: Array<{ row: number; label: string }> = [
    { row: 0, label: '一' },
    { row: 2, label: '三' },
    { row: 4, label: '五' },
    { row: 6, label: '日' },
  ];

  const t1 = Math.max(1, Math.round(dailyGoalMinutes * 0.35));
  const t2 = Math.max(t1 + 1, Math.round(dailyGoalMinutes * 0.75));
  const t3 = Math.max(t2 + 1, Math.round(dailyGoalMinutes * 1.15));

  return (
    <div className="tomato-heatmap-wrap">
      <div className="tomato-heatmap-scroll">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="tomato-heatmap-svg"
          onMouseLeave={() => setHovered(null)}
        >
          {monthMarkers.map((m, i) => (
            <text
              key={`${m.weekIndex}-${i}`}
              x={padLeft + m.weekIndex * step}
              y={12}
              fill="var(--text-muted)"
              fontSize="10"
            >
              {m.label}
            </text>
          ))}

          {weekdayLabels.map((w) => (
            <text
              key={w.row}
              x={0}
              y={padTop + w.row * step + 10}
              fill="var(--text-muted)"
              fontSize="10"
            >
              {w.label}
            </text>
          ))}

          {cells.map((cell) => {
            if (cell.isFuture) return null;
            const x = padLeft + cell.weekIndex * step;
            const y = padTop + cell.dayOfWeek * step;
            const isHovered = hovered?.dateKey === cell.dateKey;
            const isFilled = cell.level > 0;

            return (
              <rect
                key={cell.dateKey}
                x={x}
                y={y}
                width={cellSize}
                height={cellSize}
                rx="3.5"
                fill={isFilled ? 'var(--accent)' : 'var(--bg-elevated)'}
                fillOpacity={isFilled ? LEVEL_OPACITY[cell.level] : 1}
                stroke={isHovered ? 'var(--text-primary)' : 'none'}
                strokeWidth={isHovered ? 1.25 : 0}
                onMouseEnter={() => setHovered(cell)}
                style={{ cursor: 'pointer' }}
              />
            );
          })}
        </svg>
      </div>

      <div className="tomato-heatmap-foot">
        <div className="tomato-num tomato-heatmap-status">
          {hovered ? (
            <span>
              <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{hovered.dateKey}</strong>
              <span className="tomato-sep">·</span>
              {hovered.minutes > 0
                ? `${formatMinutesCompact(hovered.minutes)} (${hovered.completedPomodoros} 番茄)`
                : '无专注记录'}
            </span>
          ) : (
            <span className="tomato-muted">悬停方格查看单日专注详情</span>
          )}
        </div>

        <div className="tomato-heatmap-legend tomato-num">
          <span className="tomato-legend-item">
            <span className="tomato-heat-swatch" style={{ backgroundColor: 'var(--bg-elevated)' }} />
            <span>0</span>
          </span>
          <span className="tomato-legend-item">
            <span className="tomato-heat-swatch" style={{ backgroundColor: 'var(--accent)', opacity: 0.22 }} />
            <span>1-{t1}m</span>
          </span>
          <span className="tomato-legend-item">
            <span className="tomato-heat-swatch" style={{ backgroundColor: 'var(--accent)', opacity: 0.45 }} />
            <span>{t1}+m</span>
          </span>
          <span className="tomato-legend-item">
            <span className="tomato-heat-swatch" style={{ backgroundColor: 'var(--accent)', opacity: 0.72 }} />
            <span>{t2}+m</span>
          </span>
          <span className="tomato-legend-item">
            <span className="tomato-heat-swatch" style={{ backgroundColor: 'var(--accent)' }} />
            <span>{t3}+m</span>
          </span>
        </div>
      </div>
    </div>
  );
}
