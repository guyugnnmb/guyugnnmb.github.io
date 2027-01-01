export interface QuantParams {
  initialCapital: number;
  winRatePct: number;       // 0 - 100
  avgWinPct: number;        // e.g. 4.5 means +4.5%
  avgLossPct: number;       // e.g. 2.5 means -2.5%
  feeRoundTripPct: number;  // e.g. 0.15 means 0.15% round-trip cost per trade
  positionPct: number;      // 0 - 100
  trades: number;           // e.g. 80
  seed: number;             // deterministic simulation seed
}

export interface EquityPoint {
  step: number;
  expectedNet: number;
  expectedGross: number;
  simNet: number;
  p25: number;
  p75: number;
  drawdownPct: number;
}

export interface QuantResult {
  expectancyGrossPct: number;
  expectancyNetPct: number;
  breakEvenWinRatePct: number;
  profitFactor: number;
  kellyFullPct: number;
  kellyHalfPct: number;
  finalExpectedGross: number;
  finalExpectedNet: number;
  feeDragCapital: number;
  simFinalNet: number;
  simMaxDrawdownPct: number;
  curve: EquityPoint[];
}

export interface DrawdownRow {
  drawdownPct: number;
  recoveryPct: number;
  note?: string;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function computeRecoveryPct(drawdownPct: number): number {
  if (!Number.isFinite(drawdownPct)) return 0;
  const clamped = Math.max(0, Math.min(99.5, drawdownPct));
  const d = clamped / 100;
  return (d / (1 - d)) * 100;
}

export const DRAWDOWN_BENCHMARKS: DrawdownRow[] = [
  { drawdownPct: 10, recoveryPct: computeRecoveryPct(10) },
  { drawdownPct: 13.4, recoveryPct: computeRecoveryPct(13.4), note: '双阈值风控回撤线' },
  { drawdownPct: 17.7, recoveryPct: computeRecoveryPct(17.7), note: 'ETF 动量轮动回撤' },
  { drawdownPct: 25, recoveryPct: computeRecoveryPct(25) },
  { drawdownPct: 37.9, recoveryPct: computeRecoveryPct(37.9), note: '沪深 300 死拿回撤' },
  { drawdownPct: 50, recoveryPct: computeRecoveryPct(50), note: '腰斩需翻倍回本' },
  { drawdownPct: 70, recoveryPct: computeRecoveryPct(70) },
];

export function simulateQuant(params: QuantParams): QuantResult {
  const capital = Math.max(100, Math.min(1e9, safeFinite(params.initialCapital, 10000)));
  const p = Math.max(0, Math.min(1, safeFinite(params.winRatePct, 50) / 100));
  const q = 1 - p;
  const wGross = Math.max(0.0001, Math.min(5, safeFinite(params.avgWinPct, 2) / 100));
  const lGross = Math.max(0.0001, Math.min(0.99, safeFinite(params.avgLossPct, 2) / 100));
  const fee = Math.max(0, Math.min(0.2, safeFinite(params.feeRoundTripPct, 0) / 100));
  const pos = Math.max(0.01, Math.min(1, safeFinite(params.positionPct, 50) / 100));
  const trades = Math.max(5, Math.min(400, Math.round(safeFinite(params.trades, 80))));
  const baseSeed = Math.floor(safeFinite(params.seed, 2026));

  const wNet = wGross - fee;
  const lNet = lGross + fee;

  const expectancyGrossPct = (p * wGross - q * lGross) * 100;
  const expectancyNetPct = (p * wNet - q * lNet) * 100;

  const denom = wNet + lNet;
  const breakEvenWinRatePct = denom > 0 ? Math.max(0, Math.min(100, (lNet / denom) * 100)) : 100;
  const profitFactor = q * lNet > 0 ? (p * Math.max(0, wNet)) / (q * lNet) : p > 0 ? 99 : 0;

  // Generalized Kelly fraction for asymmetric net win/loss
  const kellyRaw = wNet > 0 && lNet > 0 ? p / lNet - q / wNet : 0;
  const kellyFullPct = Math.max(0, Math.min(100, kellyRaw * 100));
  const kellyHalfPct = kellyFullPct / 2;

  // Geometric mean multiplier per trade
  const winFactorNet = Math.max(0.01, 1 + pos * wNet);
  const lossFactorNet = Math.max(0.01, 1 - pos * lNet);
  const geoStepNet = Math.pow(winFactorNet, p) * Math.pow(lossFactorNet, q);

  const winFactorGross = Math.max(0.01, 1 + pos * wGross);
  const lossFactorGross = Math.max(0.01, 1 - pos * lGross);
  const geoStepGross = Math.pow(winFactorGross, p) * Math.pow(lossFactorGross, q);

  // Monte Carlo ensemble (48 deterministic paths for p25/p75 band + primary path)
  const pathsCount = 48;
  const paths: number[][] = [];
  for (let k = 0; k < pathsCount; k++) {
    const rng = mulberry32(baseSeed + k * 7919);
    const series = new Array<number>(trades + 1);
    series[0] = capital;
    for (let t = 1; t <= trades; t++) {
      const won = rng() < p;
      const mult = won ? winFactorNet : lossFactorNet;
      series[t] = series[t - 1] * mult;
    }
    paths.push(series);
  }

  const primary = paths[0];
  let peak = capital;
  let simMaxDrawdownPct = 0;

  const curve: EquityPoint[] = [];
  let expNet = capital;
  let expGross = capital;

  for (let step = 0; step <= trades; step++) {
    if (step > 0) {
      expNet *= geoStepNet;
      expGross *= geoStepGross;
    }
    const simVal = primary[step];
    if (simVal > peak) peak = simVal;
    const dd = peak > 0 ? ((peak - simVal) / peak) * 100 : 0;
    if (dd > simMaxDrawdownPct) simMaxDrawdownPct = dd;

    const slice = paths.map((arr) => arr[step]).sort((a, b) => a - b);
    const p25 = slice[Math.floor(pathsCount * 0.25)];
    const p75 = slice[Math.floor(pathsCount * 0.75)];

    curve.push({
      step,
      expectedNet: expNet,
      expectedGross: expGross,
      simNet: simVal,
      p25,
      p75,
      drawdownPct: dd,
    });
  }

  const last = curve[curve.length - 1];
  return {
    expectancyGrossPct,
    expectancyNetPct,
    breakEvenWinRatePct,
    profitFactor,
    kellyFullPct,
    kellyHalfPct,
    finalExpectedGross: last.expectedGross,
    finalExpectedNet: last.expectedNet,
    feeDragCapital: Math.max(0, last.expectedGross - last.expectedNet),
    simFinalNet: last.simNet,
    simMaxDrawdownPct,
    curve,
  };
}
