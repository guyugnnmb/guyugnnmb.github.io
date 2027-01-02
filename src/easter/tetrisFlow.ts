export const FLOW_MAX_TIER = 9 as const;
export type FlowTierLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type FlowPreviewOverride = 'auto' | FlowTierLevel;

export interface FlowTierDefinition {
  level: FlowTierLevel;
  id:
    | 'base'
    | 'spark'
    | 'flow'
    | 'pulse'
    | 'surge'
    | 'heat'
    | 'blaze'
    | 'overdrive'
    | 'nova'
    | 'apex';
  name: string;
  zhName: string;
  /** Minimum DRIVE (0-100 continuous thruster momentum score) to enter this tier */
  minDrive: number;
  /** Multiplier applied to (damage * base unit) on every clear */
  scoreMultiplier: number;
  /** Passive score gained per second while playing in this tier */
  passiveScorePerSec: number;
  accent: string;
  secondary: string;
  wallColor: string;
  tagline: string;
}

export const FLOW_SCORE_ATTACK_UNIT = 4;

export const FLOW_TIERS: readonly FlowTierDefinition[] = [
  {
    level: 0,
    id: 'base',
    name: 'BASE',
    zhName: '常态',
    minDrive: 0,
    scoreMultiplier: 1.0,
    passiveScorePerSec: 0.2,
    accent: '#94a3b8',
    secondary: '#e2e8f0',
    wallColor: 'rgba(244, 246, 255, 0.74)',
    tagline: '极简基准折线与沉静空间',
  },
  {
    level: 1,
    id: 'spark',
    name: 'SPARK',
    zhName: '微澜',
    minDrive: 10,
    scoreMultiplier: 1.2,
    passiveScorePerSec: 0.5,
    accent: '#60a5fa',
    secondary: '#bfdbfe',
    wallColor: '#93c5fd',
    tagline: '静蓝初燃 · 翼尖延展启动',
  },
  {
    level: 2,
    id: 'flow',
    name: 'FLOW',
    zhName: '入流',
    minDrive: 18,
    scoreMultiplier: 1.4,
    passiveScorePerSec: 1.0,
    accent: '#38bdf8',
    secondary: '#bae6fd',
    wallColor: '#56ccf2',
    tagline: '冰青流光 · 空间校准环开启',
  },
  {
    level: 3,
    id: 'pulse',
    name: 'PULSE',
    zhName: '脉冲',
    minDrive: 27,
    scoreMultiplier: 1.6,
    passiveScorePerSec: 1.6,
    accent: '#2dd4bf',
    secondary: '#99f6e4',
    wallColor: '#5eead4',
    tagline: '苍碧脉冲 · 首层折角主翼展开',
  },
  {
    level: 4,
    id: 'surge',
    name: 'SURGE',
    zhName: '涌动',
    minDrive: 37,
    scoreMultiplier: 1.9,
    passiveScorePerSec: 2.4,
    accent: '#4ade80',
    secondary: '#bbf7d0',
    wallColor: '#86efac',
    tagline: '极光翠涌 · 侧翼矢量与流光加速',
  },
  {
    level: 5,
    id: 'heat',
    name: 'HEAT',
    zhName: '升温',
    minDrive: 47,
    scoreMultiplier: 2.2,
    passiveScorePerSec: 3.4,
    accent: '#a855f7',
    secondary: '#e879f9',
    wallColor: '#c084fc',
    tagline: '电光紫双轨 · 二层折翼与谐波冲击',
  },
  {
    level: 6,
    id: 'blaze',
    name: 'BLAZE',
    zhName: '灼热',
    minDrive: 57,
    scoreMultiplier: 2.6,
    passiveScorePerSec: 4.6,
    accent: '#f59e0b',
    secondary: '#fde047',
    wallColor: '#fbbf24',
    tagline: '熔金三翼 · 侧翼光带与炽焰星芒',
  },
  {
    level: 7,
    id: 'overdrive',
    name: 'OVERDRIVE',
    zhName: '超载',
    minDrive: 68,
    scoreMultiplier: 3.0,
    passiveScorePerSec: 6.0,
    accent: '#fb7185',
    secondary: '#fecdd3',
    wallColor: '#fda4af',
    tagline: '绯红超载外翼廓 · 色散双刃斩',
  },
  {
    level: 8,
    id: 'nova',
    name: 'NOVA',
    zhName: '新星',
    minDrive: 80,
    scoreMultiplier: 3.5,
    passiveScorePerSec: 7.8,
    accent: '#f43f5e',
    secondary: '#fde047',
    wallColor: '#fff1f2',
    tagline: '赤金新星冠刃 · 极速流光空间',
  },
  {
    level: 9,
    id: 'apex',
    name: 'APEX',
    zhName: '极境',
    minDrive: 93,
    scoreMultiplier: 4.0,
    passiveScorePerSec: 10.0,
    accent: '#f8fafc',
    secondary: '#fef08a',
    wallColor: '#ffffff',
    tagline: '炽白星金全翼满幅 · 终极空间共鸣',
  },
];

export const FLOW_ROLLING_WINDOW_MS = 12_000;
/** Samples stay at full weight until this age, then fade linearly out to the 12s window edge. */
export const FLOW_FADE_START_MS = 6_000;
export const FLOW_MIN_PIECES_WARMUP = 6;
/** Hysteresis band (drive points) before a tier is allowed to step down. */
export const FLOW_DOWN_HYSTERESIS = 4;
/** Grace period (ms) after climbing into a new tier during which the thruster cannot drop out of it. */
export const FLOW_TIER_PROTECT_MS = 3_000;

export interface RollingPaceSample {
  atMs: number;
  attack: number;
}

export interface FlowEvaluation {
  tier: FlowTierLevel;
  definition: FlowTierDefinition;
  /** Continuous 0-100 momentum ("DRIVE") driving tier and thruster intensity */
  drive: number;
  effectiveApm: number;
  effectivePps: number;
  /** 0..1 progress within the current tier (empties at down-tier floor, fills at next tier or 100 at OVERDRIVE) */
  progress: number;
}

export function getFlowTierDefinition(level: FlowTierLevel): FlowTierDefinition {
  return FLOW_TIERS[level] ?? FLOW_TIERS[0];
}

export function getFlowPassiveScoreRate(level: FlowTierLevel): number {
  return getFlowTierDefinition(level).passiveScorePerSec;
}

/**
 * Compute thruster-multiplied momentum score for a clear or spin action:
 * damage * FLOW_SCORE_ATTACK_UNIT * tier.scoreMultiplier
 * (0-ATK clears such as a non-combo Single still award a 0.5-damage floor so every clear pops +x).
 */
export function computeMomentumClearScore(params: {
  attack: number;
  lines: number;
  spin: boolean;
  tier: FlowTierLevel;
}): number {
  const { attack, lines, spin, tier } = params;
  if (attack <= 0 && lines <= 0 && !spin) return 0;
  const effectiveDamage = attack > 0 ? attack : lines > 0 ? Math.max(0.5, lines * 0.5) : 0.5;
  const mult = getFlowTierDefinition(tier).scoreMultiplier;
  return Math.round(effectiveDamage * FLOW_SCORE_ATTACK_UNIT * mult);
}

/**
 * Compute 0..1 progress strictly within the active Flow tier:
 * - Empties to 0 right at the tier's down-shift floor (so hitting empty immediately drops a tier).
 * - Fills to 1 right at the next tier's entry threshold (or 100 at OVERDRIVE).
 */
export function computeFlowTierProgress(tier: FlowTierLevel, drive: number): number {
  const floor =
    tier === 0 ? 0 : Math.max(0, FLOW_TIERS[tier].minDrive - FLOW_DOWN_HYSTERESIS);
  const ceil = tier < FLOW_MAX_TIER ? FLOW_TIERS[tier + 1].minDrive : 100;
  const span = Math.max(1, ceil - floor);
  return Math.max(0, Math.min(1, (drive - floor) / span));
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Weighted rolling pace over the last 12 seconds, paired with a short 5.5s surge window
 * so sudden massive spikes (such as releasing a stacked SuperCharge burst) immediately drive
 * burst APM upward and promote the thruster across multiple tiers before smoothly decaying.
 */
export function computeRollingPace(
  samples: readonly RollingPaceSample[],
  nowMs: number,
  windowMs = FLOW_ROLLING_WINDOW_MS,
): { burstApm: number; burstPps: number; count: number } {
  const fadeStart = Math.min(FLOW_FADE_START_MS, windowMs * 0.5);
  const fadeSpan = Math.max(1, windowMs - fadeStart);
  const shortWindowMs = Math.min(5_500, windowMs);
  const shortFadeStart = Math.min(2_800, shortWindowMs * 0.5);
  const shortFadeSpan = Math.max(1, shortWindowMs - shortFadeStart);

  let count = 0;
  let attackSum = 0;
  let shortAttackSum = 0;
  let rawCount = 0;
  let oldest = nowMs;

  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i];
    const age = nowMs - s.atMs;
    if (age > windowMs) break;
    oldest = s.atMs;
    rawCount++;
    const w = age <= fadeStart ? 1 : 1 - smoothstep((age - fadeStart) / fadeSpan);
    count += w;
    attackSum += s.attack * w;
    if (age <= shortWindowMs) {
      const sw =
        age <= shortFadeStart ? 1 : 1 - smoothstep((age - shortFadeStart) / shortFadeSpan);
      shortAttackSum += s.attack * sw;
    }
  }

  if (rawCount < FLOW_MIN_PIECES_WARMUP || count < 0.5) {
    return { burstApm: 0, burstPps: 0, count };
  }

  const spanSec = Math.max(4.5, Math.min(windowMs, Math.max(0, nowMs - oldest)) / 1000);
  const burstPps = count / spanSec;
  const longApm = (attackSum / spanSec) * 60;
  const shortApm = (shortAttackSum / 4.5) * 60;
  const burstApm = Math.max(longApm, shortApm);
  return { burstApm, burstPps, count };
}

/**
 * Evaluate the continuous DRIVE score (0-100) blending attack rate (APM, primary),
 * speed (PPS) and streak (B2B / Combo), then map it onto the 10 Flow tiers with
 * down-hysteresis and optional 3s post-promotion drop protection.
 */
export function evaluateFlowTier(params: {
  piecesPlaced: number;
  overallApm: number;
  overallPps: number;
  burstApm: number;
  burstPps: number;
  b2bCount: number;
  combo: number;
  prevTier?: FlowTierLevel;
  /** When true (within 3s of climbing into prevTier), prevents dropping below prevTier */
  tierLocked?: boolean;
}): FlowEvaluation {
  const {
    piecesPlaced,
    overallApm,
    overallPps,
    burstApm,
    burstPps,
    b2bCount,
    combo,
    prevTier,
    tierLocked,
  } = params;
  const firstThreshold = FLOW_TIERS[1].minDrive;

  if (piecesPlaced < FLOW_MIN_PIECES_WARMUP) {
    const ramp = piecesPlaced / FLOW_MIN_PIECES_WARMUP;
    const drive = ramp * (firstThreshold - 2);
    return {
      tier: 0,
      definition: FLOW_TIERS[0],
      drive,
      effectiveApm: 0,
      effectivePps: 0,
      progress: Math.min(0.85, drive / firstThreshold),
    };
  }

  const effectiveApm = Math.max(overallApm, burstApm);
  const effectivePps = Math.max(overallPps, burstPps);

  // Tuned so active competitive play cruises around Tiers 7-8 (OVERDRIVE / NOVA)
  // while Tier 9 (APEX, 93+) still demands sustained peak APM + speed + streak or huge bursts.
  const apmScore = Math.max(0, Math.min(1, effectiveApm / 135));
  const ppsScore = Math.max(0, Math.min(1, effectivePps / 2.3));
  const streak = Math.max(0, Math.min(1, (Math.max(0, b2bCount) * 2 + Math.max(0, combo) * 1) / 18));
  const drive = Math.max(0, Math.min(100, 66 * apmScore + 26 * ppsScore + 8 * streak));

  let tier: FlowTierLevel = 0;
  for (let i = FLOW_TIERS.length - 1; i >= 1; i--) {
    if (drive >= FLOW_TIERS[i].minDrive) {
      tier = FLOW_TIERS[i].level;
      break;
    }
  }
  if (prevTier !== undefined && tier < prevTier) {
    if (tierLocked) {
      tier = prevTier;
    } else {
      const floor = FLOW_TIERS[prevTier].minDrive - FLOW_DOWN_HYSTERESIS;
      if (drive >= floor) tier = prevTier;
    }
  }

  const progress = computeFlowTierProgress(tier, drive);

  return {
    tier,
    definition: FLOW_TIERS[tier],
    drive,
    effectiveApm,
    effectivePps,
    progress,
  };
}
