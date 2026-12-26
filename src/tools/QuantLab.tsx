import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  DRAWDOWN_BENCHMARKS,
  computeRecoveryPct,
  simulateQuant,
  type QuantParams,
} from './logic/quantMath';

const QUANT_PRESETS: Array<{ label: string; patch: Partial<QuantParams> }> = [
  {
    label: '稳健双阈值策略',
    patch: { winRatePct: 52, avgWinPct: 4.2, avgLossPct: 2.6, feeRoundTripPct: 0.12, positionPct: 60, trades: 80 },
  },
  {
    label: '高频换手反面教材',
    patch: { winRatePct: 51, avgWinPct: 1.6, avgLossPct: 1.5, feeRoundTripPct: 0.25, positionPct: 100, trades: 150 },
  },
  {
    label: '高盈亏比趋势',
    patch: { winRatePct: 42, avgWinPct: 7.5, avgLossPct: 3.0, feeRoundTripPct: 0.15, positionPct: 45, trades: 90 },
  },
];

function fmtMoney(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const mx = (prev.x + curr.x) / 2;
    const my = (prev.y + curr.y) / 2;
    d += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function QuantLab() {
  const [params, setParams] = useState<QuantParams>({
    initialCapital: 10000,
    winRatePct: 52,
    avgWinPct: 4.2,
    avgLossPct: 2.6,
    feeRoundTripPct: 0.12,
    positionPct: 60,
    trades: 80,
    seed: 2026,
  });

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [customDD, setCustomDD] = useState(25);

  const result = useMemo(() => simulateQuant(params), [params]);

  // SVG chart coordinate system
  const width = 680;
  const height = 270;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { minY, maxY, toX, toY, netPath, grossPath, simPath, bandPath, areaPath } = useMemo(() => {
    const vals: number[] = [params.initialCapital];
    for (const pt of result.curve) {
      vals.push(pt.expectedNet, pt.expectedGross, pt.simNet, pt.p25, pt.p75);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(rawMax - rawMin, params.initialCapital * 0.1);
    const lo = Math.max(0, rawMin - span * 0.08);
    const hi = rawMax + span * 0.08;

    const mapX = (step: number) => padL + (step / params.trades) * innerW;
    const mapY = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * innerH;

    const netPts = result.curve.map((p) => ({ x: mapX(p.step), y: mapY(p.expectedNet) }));
    const grossPts = result.curve.map((p) => ({ x: mapX(p.step), y: mapY(p.expectedGross) }));
    const simPts = result.curve.map((p) => ({ x: mapX(p.step), y: mapY(p.simNet) }));

    const upperBand = result.curve.map((p) => `${mapX(p.step).toFixed(1)},${mapY(p.p75).toFixed(1)}`);
    const lowerBand = [...result.curve]
      .reverse()
      .map((p) => `${mapX(p.step).toFixed(1)},${mapY(p.p25).toFixed(1)}`);
    const band = `M ${upperBand.join(' L ')} L ${lowerBand.join(' L ')} Z`;

    const netLine = buildSmoothPath(netPts);
    const baseY = (padT + innerH).toFixed(1);
    const area = `${netLine} L ${mapX(params.trades).toFixed(1)} ${baseY} L ${mapX(0).toFixed(1)} ${baseY} Z`;

    return {
      minY: lo,
      maxY: hi,
      toX: mapX,
      toY: mapY,
      netPath: netLine,
      grossPath: buildSmoothPath(grossPts),
      simPath: buildSmoothPath(simPts),
      bandPath: band,
      areaPath: area,
    };
  }, [result.curve, params.initialCapital, params.trades, innerH, innerW]);

  const activePoint = hoverIdx !== null ? result.curve[hoverIdx] : result.curve[result.curve.length - 1];
  const recoveryNeeded = computeRecoveryPct(customDD);

  const update = <K extends keyof QuantParams>(k: K, v: QuantParams[K]) => {
    setParams((prev) => ({ ...prev, [k]: v }));
  };

  return (
    <div className="page-stack" style={{ gap: 24 }}>
      <div className="workbench-grid-wide">
        {/* Left Controls */}
        <section className="surface" aria-label="策略参数控制">
          <div className="section-head" style={{ marginBottom: 14 }}>
            <div>
              <h2 className="section-title">策略参数</h2>
              <p className="section-sub">拖动滑块实时观察期望与手续费拖累</p>
            </div>
          </div>

          <div className="filter-bar" style={{ marginBottom: 16 }}>
            {QUANT_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="filter-tab"
                onClick={() => setParams((prev) => ({ ...prev, ...p.patch }))}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="list-stack" style={{ gap: 12 }}>
            <label className="field">
              <div className="field-row">
                <span className="field-label">初始本金</span>
                <span className="mono num" style={{ fontSize: 13 }}>{fmtMoney(params.initialCapital)}</span>
              </div>
              <input
                type="range"
                min={1000}
                max={100000}
                step={1000}
                value={params.initialCapital}
                onChange={(e) => update('initialCapital', Number(e.target.value))}
              />
            </label>

            <label className="field">
              <div className="field-row">
                <span className="field-label">单笔胜率</span>
                <span className="mono num" style={{ fontSize: 13 }}>{params.winRatePct.toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={80}
                step={1}
                value={params.winRatePct}
                onChange={(e) => update('winRatePct', Number(e.target.value))}
              />
            </label>

            <label className="field">
              <div className="field-row">
                <span className="field-label">平均盈利幅度</span>
                <span className="mono num" style={{ fontSize: 13 }}>+{params.avgWinPct.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.1}
                value={params.avgWinPct}
                onChange={(e) => update('avgWinPct', Number(e.target.value))}
              />
            </label>

            <label className="field">
              <div className="field-row">
                <span className="field-label">平均亏损幅度</span>
                <span className="mono num" style={{ fontSize: 13 }}>-{params.avgLossPct.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={12}
                step={0.1}
                value={params.avgLossPct}
                onChange={(e) => update('avgLossPct', Number(e.target.value))}
              />
            </label>

            <label className="field">
              <div className="field-row">
                <span className="field-label">双边手续费 + 滑点</span>
                <span className="mono num" style={{ fontSize: 13 }}>{params.feeRoundTripPct.toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.02}
                value={params.feeRoundTripPct}
                onChange={(e) => update('feeRoundTripPct', Number(e.target.value))}
              />
            </label>

            <label className="field">
              <div className="field-row">
                <span className="field-label">单笔投入仓位</span>
                <span className="mono num" style={{ fontSize: 13 }}>{params.positionPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={params.positionPct}
                onChange={(e) => update('positionPct', Number(e.target.value))}
              />
            </label>

            <label className="field">
              <div className="field-row">
                <span className="field-label">模拟交易次数</span>
                <span className="mono num" style={{ fontSize: 13 }}>{params.trades} 笔</span>
              </div>
              <input
                type="range"
                min={20}
                max={240}
                step={10}
                value={params.trades}
                onChange={(e) => update('trades', Number(e.target.value))}
              />
            </label>

            <button
              type="button"
              className="btn"
              onClick={() => update('seed', params.seed + 137)}
            >
              <RefreshCw size={14} strokeWidth={1.5} />
              <span>重掷随机样本路径</span>
            </button>
          </div>
        </section>

        {/* Right Visualization & Metrics */}
        <section className="surface" aria-label="净值曲线与核心指标">
          <div className="kpi-grid" style={{ marginBottom: 16 }}>
            <div className="kpi-tile">
              <div className="kpi-label">单笔扣费期望</div>
              <div
                className="kpi-value num"
                style={{ color: result.expectancyNetPct >= 0 ? 'var(--status-ok)' : 'var(--status-err)' }}
              >
                {result.expectancyNetPct >= 0 ? '+' : ''}
                {result.expectancyNetPct.toFixed(2)}%
              </div>
              <div className="kpi-sub num">盈亏比因子 {result.profitFactor.toFixed(2)}</div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-label">盈亏平衡胜率</div>
              <div className="kpi-value num">{result.breakEvenWinRatePct.toFixed(1)}%</div>
              <div className="kpi-sub num">当前胜率 {params.winRatePct}%</div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-label">半凯利参考仓位</div>
              <div className="kpi-value num">{result.kellyHalfPct.toFixed(1)}%</div>
              <div className="kpi-sub num">全凯利 {result.kellyFullPct.toFixed(1)}%</div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-label">手续费净值拖累</div>
              <div className="kpi-value num" style={{ color: 'var(--status-warn)' }}>
                -{fmtMoney(result.feeDragCapital)}
              </div>
              <div className="kpi-sub num">样本最大回撤 -{result.simMaxDrawdownPct.toFixed(1)}%</div>
            </div>
          </div>

          {/* Legend & Hover Readout */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 10,
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="status-dot" style={{ background: 'var(--accent)' }} />
                扣费后期望净值
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="status-dot" style={{ background: 'var(--status-ok)' }} />
                随机样本路径
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="status-dot" style={{ background: 'var(--text-muted)' }} />
                扣费前理论曲线（虚线）
              </span>
            </div>

            <div className="mono num" style={{ color: 'var(--text-secondary)' }}>
              第 {activePoint.step} 笔 · 扣费后 {fmtMoney(activePoint.expectedNet)} · 样本 {fmtMoney(activePoint.simNet)}
            </div>
          </div>

          {/* Smooth SVG Equity Curve */}
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              style={{ width: '100%', height: 'auto', display: 'block' }}
              onMouseLeave={() => setHoverIdx(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * width;
                const ratio = Math.max(0, Math.min(1, (relX - padL) / innerW));
                setHoverIdx(Math.round(ratio * params.trades));
              }}
            >
              <defs>
                <linearGradient id="quantNetGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + t * innerH;
                const val = maxY - t * (maxY - minY);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={width - padR}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeDasharray="3 4"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="var(--text-muted)"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                    >
                      {fmtMoney(val)}
                    </text>
                  </g>
                );
              })}

              {/* Initial Capital Baseline */}
              <line
                x1={padL}
                y1={toY(params.initialCapital)}
                x2={width - padR}
                y2={toY(params.initialCapital)}
                stroke="var(--border-strong)"
                strokeDasharray="4 4"
              />

              {/* P25 - P75 Confidence Band */}
              <path d={bandPath} fill="var(--accent)" opacity="0.08" />

              {/* Subtle Area Under Net Expected Curve */}
              <path d={areaPath} fill="url(#quantNetGrad)" />

              {/* Gross Expected Curve (Dashed) */}
              <path
                d={grossPath}
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth="1.4"
                strokeDasharray="5 4"
              />

              {/* Net Expected Curve */}
              <path d={netPath} fill="none" stroke="var(--accent)" strokeWidth="2.2" />

              {/* Seeded Sample Path */}
              <path d={simPath} fill="none" stroke="var(--status-ok)" strokeWidth="1.6" opacity="0.9" />

              {/* Crosshair */}
              {hoverIdx !== null && (
                <g>
                  <line
                    x1={toX(activePoint.step)}
                    y1={padT}
                    x2={toX(activePoint.step)}
                    y2={padT + innerH}
                    stroke="var(--border-strong)"
                    strokeWidth="1"
                  />
                  <circle
                    cx={toX(activePoint.step)}
                    cy={toY(activePoint.expectedNet)}
                    r="3.5"
                    fill="var(--accent)"
                  />
                  <circle
                    cx={toX(activePoint.step)}
                    cy={toY(activePoint.simNet)}
                    r="3.5"
                    fill="var(--status-ok)"
                  />
                </g>
              )}

              {/* X Axis Labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const step = Math.round(t * params.trades);
                return (
                  <text
                    key={t}
                    x={toX(step)}
                    y={height - 8}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                  >
                    {step}
                  </text>
                );
              })}
            </svg>
          </div>
        </section>
      </div>

      {/* Drawdown vs Recovery Calculator */}
      <section className="surface" aria-label="回撤与回本涨幅对照">
        <div className="section-head">
          <div>
            <h2 className="section-title">回撤与回本涨幅换算</h2>
            <p className="section-sub">净值下跌 d 后，需要上涨 d / (1 - d) 才能回到本金线</p>
          </div>
        </div>

        <div className="workbench-grid" style={{ alignItems: 'start' }}>
          <div>
            <label className="field" style={{ marginBottom: 16 }}>
              <div className="field-row">
                <span className="field-label">当前最大回撤幅度</span>
                <span className="mono num" style={{ fontSize: 15, fontWeight: 600, color: 'var(--status-err)' }}>
                  -{customDD.toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={85}
                step={0.5}
                value={customDD}
                onChange={(e) => setCustomDD(Number(e.target.value))}
              />
            </label>

            <div className="grid-2">
              <div className="kpi-tile">
                <div className="kpi-label">回本所需涨幅</div>
                <div className="kpi-value num" style={{ color: 'var(--accent)' }}>
                  +{recoveryNeeded.toFixed(1)}%
                </div>
                <div className="kpi-sub">本金剩 {(100 - customDD).toFixed(1)}%</div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">每跌 1% 对应回本难度</div>
                <div className="kpi-value num">{(recoveryNeeded / customDD).toFixed(2)}×</div>
                <div className="kpi-sub">跌幅越深，回本呈非线性陡增</div>
              </div>
            </div>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>回撤幅度</th>
                <th>需上涨回本</th>
                <th>参考坐标</th>
              </tr>
            </thead>
            <tbody>
              {DRAWDOWN_BENCHMARKS.map((row) => (
                <tr key={row.drawdownPct}>
                  <td className="mono num" style={{ color: 'var(--status-err)' }}>
                    -{row.drawdownPct.toFixed(1)}%
                  </td>
                  <td className="mono num" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    +{row.recoveryPct.toFixed(1)}%
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{row.note ?? '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
