import { useState } from 'react';
import { formatMinutesCompact, type HourBucket } from '../../utils/stats';

interface HourlyDistributionChartProps {
  data: HourBucket[];
}

function buildMonotonePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const n = points.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    d.push(dx !== 0 ? (points[i + 1].y - points[i].y) / dx : 0);
  }

  const m: number[] = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (d[i - 1] + d[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const s = a * a + b * b;
      if (s > 9) {
        const tau = 3 / Math.sqrt(s);
        m[i] = tau * a * d[i];
        m[i + 1] = tau * b * d[i];
      }
    }
  }

  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dx = (p1.x - p0.x) / 3;
    const cp1x = p0.x + dx;
    const cp1y = p0.y + m[i] * dx;
    const cp2x = p1.x - dx;
    const cp2y = p1.y - m[i + 1] * dx;
    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return path;
}

export function HourlyDistributionChart({ data }: HourlyDistributionChartProps) {
  const [hoverHour, setHoverHour] = useState<number | null>(null);

  const maxMin = Math.max(...data.map((d) => d.minutes), 30);
  const yMax = Math.ceil(maxMin / 30) * 30;
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const svgW = 460;
  const svgH = 200;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const points = data.map((bucket, idx) => ({
    x: padL + (idx / 23) * plotW,
    y: padT + plotH - (bucket.minutes / yMax) * plotH,
    bucket,
  }));

  const linePath = buildMonotonePath(points);
  const baseY = padT + plotH;
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${baseY.toFixed(2)} L ${points[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`
      : '';

  const activePoint = hoverHour !== null ? points[hoverHour] : null;
  const xLabels = [0, 4, 8, 12, 16, 20, 23];

  return (
    <div className="tomato-chart-stage">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="tomato-svg"
        onMouseLeave={() => setHoverHour(null)}
      >
        <defs>
          <linearGradient id="tomatoHourlyAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = padT + plotH - (tick / yMax) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={svgW - padR}
                y1={y}
                y2={y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="10"
                fontFamily="var(--font-mono)"
                className="tomato-num"
              >
                {tick}m
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#tomatoHourlyAreaGrad)" />

        <path
          d={linePath}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.75"
          strokeLinecap="round"
        />

        {activePoint ? (
          <g>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={padT}
              y2={baseY}
              stroke="var(--text-muted)"
              strokeOpacity="0.45"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4.5"
              fill="var(--bg-surface)"
              stroke="var(--accent)"
              strokeWidth="2"
            />
          </g>
        ) : null}

        {points.map((pt, idx) => {
          const slotW = plotW / 23;
          return (
            <rect
              key={idx}
              x={pt.x - slotW / 2}
              y={padT}
              width={slotW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverHour(idx)}
              style={{ cursor: 'pointer' }}
            />
          );
        })}

        {xLabels.map((h) => {
          const x = padL + (h / 23) * plotW;
          return (
            <text
              key={h}
              x={x}
              y={svgH - 6}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
              className="tomato-num"
            >
              {String(h).padStart(2, '0')}h
            </text>
          );
        })}
      </svg>

      {activePoint ? (
        <div
          className="tomato-tooltip tomato-tooltip-hourly"
          style={{ left: `${Math.min(80, Math.max(20, (activePoint.x / svgW) * 100))}%` }}
        >
          <div className="tomato-tooltip-date tomato-num">
            {String(activePoint.bucket.hour).padStart(2, '0')}:00 - {String(activePoint.bucket.hour).padStart(2, '0')}:59
          </div>
          <div className="tomato-tooltip-hourly-val tomato-num">
            <span className="tomato-dot" style={{ backgroundColor: 'var(--accent)' }} />
            <strong>{formatMinutesCompact(activePoint.bucket.minutes)}</strong>
            <span className="tomato-muted">({activePoint.bucket.sessions} 次)</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
