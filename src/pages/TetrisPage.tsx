import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Music2,
  Palette,
  Pause,
  Play,
  RefreshCw,
  Repeat2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ALL_TETROMINOES,
  BOARD_COLS,
  BUFFER_ROWS,
  LOCK_DELAY_MS,
  NEXT_PREVIEW_COUNT,
  PIECE_SHAPES,
  TOTAL_ROWS,
  VISIBLE_ROWS,
  computeTetrioB2BBonus,
  createInitialGame,
  getGhostY,
  getGravityMs,
  getPieceCells,
  hardDrop,
  holdPiece,
  isPieceGrounded,
  movePiece,
  rotatePiece,
  softDrop,
  sonicDrop,
  stepGravity,
  tickLockDelay,
  togglePause,
  type Board,
  type ClearCallout,
  type RotationDirection,
  type TetrisState,
  type TetrominoType,
} from '../easter/tetrisEngine';
import {
  HANDLING_PRESETS,
  SDF_INFINITY,
  SOUND_PACKS,
  loadHandlingConfig,
  playTetrisSfx,
  preloadSoundPack,
  previewSoundPack,
  saveHandlingConfig,
  type PlaySfxOptions,
  type TetrisHandlingConfig,
  type TetrisSfxKind,
} from '../easter/tetrisHandling';
import {
  BLOCK_SKINS,
  FX_PRESETS,
  getBlockSkin,
  loadVisualConfig,
  saveVisualConfig,
  type BlockSkinDefinition,
  type FxIntensity,
  type GhostStyle,
  type TetrisVisualConfig,
} from '../easter/tetrisSkins';
import { TetrisFxEngine } from '../easter/tetrisFxCanvas';
import {
  FLOW_MAX_TIER,
  FLOW_TIER_PROTECT_MS,
  FLOW_TIERS,
  computeFlowTierProgress,
  computeMomentumClearScore,
  computeRollingPace,
  evaluateFlowTier,
  getFlowPassiveScoreRate,
  getFlowTierDefinition,
  type FlowPreviewOverride,
  type FlowTierLevel,
  type RollingPaceSample,
} from '../easter/tetrisFlow';
import {
  TECHNIQUE_DEFINITIONS,
  applyEventToTechniqueCounts,
  getEventTechniqueKeys,
  loadLifetimeTechniqueCounts,
  resetLifetimeTechniqueCounts,
  saveLifetimeTechniqueCounts,
  sumAllSpinCounts,
  sumTSpinCounts,
  sumTechniqueCounts,
  type TechniqueCounts,
  type TechniqueKey,
} from '../easter/tetrisStats';
import { recordTetrisProgress, useEasterState } from '../easter/easterStore';

interface TetrisPageProps {
  suspended?: boolean;
}

type SettingsTab = 'skins' | 'audio' | 'fx' | 'handling';

interface DropTrail {
  id: number;
  type: TetrominoType;
  cols: Array<{ x: number; fromRow: number; toRow: number }>;
}

interface SpikePopup {
  id: number;
  total: number;
  lastHit: number;
  accent: string;
  leftPct: number;
  topPct: number;
  tiltDeg: number;
}

const PEEK_ROWS = 2;
const START_ROW = BUFFER_ROWS - PEEK_ROWS;
const RENDER_ROWS = VISIBLE_ROWS + PEEK_ROWS;
const CELL_SIZE = 32;
const BOARD_W = BOARD_COLS * CELL_SIZE;
const BOARD_H = RENDER_ROWS * CELL_SIZE;
const SKYLINE_Y = PEEK_ROWS * CELL_SIZE;
const SPIKE_CHAIN_WINDOW_MS = 2200;
const INPUT_BUFFER_MS = 60;
const ARR0_MAX_STEPS_PER_FRAME = 3;
const CALLOUT_DURATION_MS = 3300;
const BOARD_TECH_DURATION_MS = 2700;

const CROSSHAIR_GRID_PATH = (() => {
  const parts: string[] = [];
  const arm = 2.4;
  for (let r = 1; r < VISIBLE_ROWS; r++) {
    const y = SKYLINE_Y + r * CELL_SIZE;
    for (let c = 1; c < BOARD_COLS; c++) {
      const x = c * CELL_SIZE;
      parts.push(`M${x - arm} ${y}H${x + arm}M${x} ${y - arm}V${y + arm}`);
    }
  }
  return parts.join('');
})();

function buildExposedPerimeterPath(cells: Array<{ x: number; y: number }>, startRow: number): string {
  const key = (x: number, y: number) => `${x},${y}`;
  const set = new Set(cells.map((c) => key(c.x, c.y)));
  const parts: string[] = [];
  for (const c of cells) {
    const px = c.x * CELL_SIZE;
    const py = (c.y - startRow) * CELL_SIZE;
    if (!set.has(key(c.x, c.y - 1))) parts.push(`M${px} ${py + 0.7}H${px + CELL_SIZE}`);
    if (!set.has(key(c.x, c.y + 1))) parts.push(`M${px} ${py + CELL_SIZE - 0.7}H${px + CELL_SIZE}`);
    if (!set.has(key(c.x - 1, c.y))) parts.push(`M${px + 0.7} ${py}V${py + CELL_SIZE}`);
    if (!set.has(key(c.x + 1, c.y))) parts.push(`M${px + CELL_SIZE - 0.7} ${py}V${py + CELL_SIZE}`);
  }
  return parts.join('');
}

function isTechniqueEvent(event: ClearCallout): boolean {
  return event.spin !== 'none' || event.lines === 4 || event.allClear || (event.chargeBurst ?? 0) > 0;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((totalSec * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatMsAsFrames(ms: number): string {
  const frames = (ms / 16.6667).toFixed(1);
  return `${ms}ms (${frames}F)`;
}

/**
 * Zero-gap flush block cell renderer — adjacent blocks touch seamlessly edge-to-edge.
 */
function StyledBlockCell({
  x,
  y,
  size,
  type,
  skin,
  muted = false,
  opacity = 1,
}: {
  x: number;
  y: number;
  size: number;
  type: TetrominoType;
  skin: BlockSkinDefinition;
  muted?: boolean;
  opacity?: number;
}) {
  // Slight 0.35px bleed eliminates hairline subpixel seams between flush SVG rects on HiDPI screens
  const bleed = 0.35;

  if (muted) {
    return (
      <rect
        x={x}
        y={y}
        width={size + bleed}
        height={size + bleed}
        fill="var(--text-muted)"
        fillOpacity={0.42}
      />
    );
  }

  const c = skin.palette[type];

  if (skin.renderMode === 'obsidian') {
    const sw = size >= 24 ? 1.5 : 1.1;
    const dot = Math.max(2.5, size * 0.18);
    return (
      <g opacity={opacity}>
        <rect
          x={x + sw / 2}
          y={y + sw / 2}
          width={size - sw}
          height={size - sw}
          fill={c.base}
          stroke={c.edge}
          strokeWidth={sw}
        />
        {size >= 16 && (
          <rect
            x={x + (size - dot) / 2}
            y={y + (size - dot) / 2}
            width={dot}
            height={dot}
            fill={c.highlight}
            fillOpacity={0.55}
          />
        )}
      </g>
    );
  }

  if (skin.renderMode === 'matte') {
    return (
      <g opacity={opacity}>
        <rect
          x={x}
          y={y}
          width={size + bleed}
          height={size + bleed}
          fill={c.base}
        />
        <rect
          x={x + 0.45}
          y={y + 0.45}
          width={size - 0.9}
          height={size - 0.9}
          fill="none"
          stroke={c.edge}
          strokeWidth={0.9}
        />
        <line
          x1={x + 1}
          y1={y + 1.2}
          x2={x + size - 1}
          y2={y + 1.2}
          stroke={c.highlight}
          strokeWidth={1}
        />
      </g>
    );
  }

  if (skin.renderMode === 'frost') {
    return (
      <g opacity={opacity}>
        <rect
          x={x}
          y={y}
          width={size + bleed}
          height={size + bleed}
          fill={c.base}
          fillOpacity={0.84}
        />
        <rect
          x={x + 0.5}
          y={y + 0.5}
          width={size - 1}
          height={size - 1}
          fill="none"
          stroke={c.edge}
          strokeWidth={1}
        />
      </g>
    );
  }

  // 'flat' (Pure Seamless Solid — default) & 'site' (Site Theme Seamless Solid)
  return (
    <rect
      x={x}
      y={y}
      width={size + bleed}
      height={size + bleed}
      fill={c.base}
      opacity={opacity}
    />
  );
}

const PiecePreview = memo(function PiecePreview({
  type,
  skin,
  size = 'md',
  muted = false,
}: {
  type: TetrominoType | null;
  skin: BlockSkinDefinition;
  size?: 'lg' | 'md' | 'sm';
  muted?: boolean;
}) {
  if (!type) {
    return <div className={`tetris-preview-empty tetris-preview-${size}`}>--</div>;
  }
  const cells = PIECE_SHAPES[type][0];
  let minX = 4;
  let maxX = 0;
  let minY = 4;
  let maxY = 0;
  for (const [dx, dy] of cells) {
    if (dx < minX) minX = dx;
    if (dx > maxX) maxX = dx;
    if (dy < minY) minY = dy;
    if (dy > maxY) maxY = dy;
  }
  const cellPx = size === 'lg' ? 19 : size === 'md' ? 16 : 14;
  const viewW = 4 * cellPx + 8;
  const viewH = 2.4 * cellPx + 8;
  const pieceW = (maxX - minX + 1) * cellPx;
  const pieceH = (maxY - minY + 1) * cellPx;
  const offsetX = (viewW - pieceW) / 2 - minX * cellPx;
  const offsetY = (viewH - pieceH) / 2 - minY * cellPx;

  return (
    <svg
      className={`tetris-mini-svg tetris-mini-${size}${muted ? ' is-muted' : ''}`}
      viewBox={`0 0 ${viewW} ${viewH}`}
      aria-label={`${type} 方块`}
    >
      {cells.map(([dx, dy], idx) => (
        <StyledBlockCell
          key={idx}
          x={offsetX + dx * cellPx}
          y={offsetY + dy * cellPx}
          size={cellPx}
          type={type}
          skin={skin}
          muted={muted}
        />
      ))}
    </svg>
  );
});

const LockedBoardLayer = memo(function LockedBoardLayer({
  board,
  skin,
  showGrid,
}: {
  board: Board;
  skin: BlockSkinDefinition;
  showGrid: boolean;
}) {
  const topSheen: string[] = [];
  const botShadow: string[] = [];
  const leftRim: string[] = [];
  const rightRim: string[] = [];
  const isObsidian = skin.renderMode === 'obsidian';

  for (let rIdx = 0; rIdx < RENDER_ROWS; rIdx++) {
    const br = START_ROW + rIdx;
    const row = board[br];
    if (!row) continue;
    for (let cIdx = 0; cIdx < BOARD_COLS; cIdx++) {
      if (!row[cIdx]) continue;
      const x = cIdx * CELL_SIZE;
      const y = rIdx * CELL_SIZE;
      if (br === 0 || !board[br - 1][cIdx]) {
        topSheen.push(`M${x} ${y + 0.9}H${x + CELL_SIZE}`);
      }
      if (br === TOTAL_ROWS - 1 || !board[br + 1]?.[cIdx]) {
        botShadow.push(`M${x} ${y + CELL_SIZE - 0.9}H${x + CELL_SIZE}`);
      }
      if (cIdx === 0 || !row[cIdx - 1]) {
        leftRim.push(`M${x + 0.6} ${y}V${y + CELL_SIZE}`);
      }
      if (cIdx === BOARD_COLS - 1 || !row[cIdx + 1]) {
        rightRim.push(`M${x + CELL_SIZE - 0.6} ${y}V${y + CELL_SIZE}`);
      }
    }
  }

  return (
    <>
      {/* Subtle architectural crosshair vertex ticks (zero spreadsheet grid noise) */}
      {showGrid && (
        <path
          d={CROSSHAIR_GRID_PATH}
          stroke="var(--tetris-crosshair)"
          strokeWidth="1"
          fill="none"
        />
      )}

      {/* Subtle skyline horizon line + flanking wall ticks */}
      <line
        x1={0}
        y1={SKYLINE_Y}
        x2={BOARD_W}
        y2={SKYLINE_Y}
        stroke="var(--tetris-skyline)"
        strokeWidth="1"
      />
      <line x1={0} y1={SKYLINE_Y} x2={7} y2={SKYLINE_Y} stroke="var(--tetris-wall)" strokeWidth="2" />
      <line
        x1={BOARD_W - 7}
        y1={SKYLINE_Y}
        x2={BOARD_W}
        y2={SKYLINE_Y}
        stroke="var(--tetris-wall)"
        strokeWidth="2"
      />

      {/* Settled locked stack cells */}
      <g opacity={isObsidian ? 0.96 : 0.88}>
        {board.slice(START_ROW).map((row, rIdx) =>
          row.map((cell, cIdx) => {
            if (!cell) return null;
            return (
              <StyledBlockCell
                key={`b-${rIdx}-${cIdx}`}
                x={cIdx * CELL_SIZE}
                y={rIdx * CELL_SIZE}
                size={CELL_SIZE}
                type={cell}
                skin={skin}
              />
            );
          }),
        )}
      </g>

      {/* Connected-mino sculpted exposed-edge lighting (keeps zero-gap solid interiors) */}
      {!isObsidian && topSheen.length > 0 && (
        <path d={topSheen.join('')} stroke="rgba(255,255,255,0.34)" strokeWidth="1.8" fill="none" />
      )}
      {!isObsidian && botShadow.length > 0 && (
        <path d={botShadow.join('')} stroke="rgba(0,0,0,0.4)" strokeWidth="1.8" fill="none" />
      )}
      {!isObsidian && leftRim.length > 0 && (
        <path d={leftRim.join('')} stroke="rgba(255,255,255,0.13)" strokeWidth="1.1" fill="none" />
      )}
      {!isObsidian && rightRim.length > 0 && (
        <path d={rightRim.join('')} stroke="rgba(0,0,0,0.22)" strokeWidth="1.1" fill="none" />
      )}
    </>
  );
});

function SkinSwatchRow({ skin }: { skin: BlockSkinDefinition }) {
  const cell = 18;
  const gap = 3;
  const totalW = ALL_TETROMINOES.length * (cell + gap) - gap + 4;
  return (
    <svg className="tetris-skin-swatch-svg" viewBox={`0 0 ${totalW} ${cell + 4}`} aria-hidden="true">
      {ALL_TETROMINOES.map((t, idx) => (
        <StyledBlockCell
          key={t}
          x={2 + idx * (cell + gap)}
          y={2}
          size={cell}
          type={t}
          skin={skin}
        />
      ))}
    </svg>
  );
}

interface ScorePopItem {
  id: number;
  amount: number;
  big: boolean;
  side: 'left' | 'right';
  offsetY: number;
}

/**
 * 10-tier angular wing-thruster geometry with a centered angular cradle notch for the score.
 * Right half in x >= 0 coords (mirrored left). Tier 0 is a single crisp bent horizon line
 * dipping under the centered score; tiers 1..9 unfold parallel faceted wings progressively
 * from 216px all the way to full 358px playfield span.
 */
const THRUSTER_HALF_SPAN: readonly number[] = [108, 118, 128, 138, 146, 154, 162, 169, 174, 179];

const THRUSTER_TIER_PATHS: readonly (readonly string[])[] = [
  // Tier 0 (BASE): single precision bent line dipping neatly around the centered score
  [
    'M 0,26 L 43,26 L 57,10 L 104,10 L 108,11.5 L 104,13 L 58.5,13 L 44.5,29 L 0,29 Z',
  ],
  // Tier 1 (SPARK): first outer spine tip extension
  [
    'M 107.5,10 L 118,10 L 114,13 L 107.5,13 L 110,11.5 Z',
  ],
  // Tier 2 (FLOW): second spine tip + minimal center keel anchor
  [
    'M 118,10 L 128,10 L 124,13 L 118,13 L 120.5,11.5 Z',
    'M 0,31.5 L 14,31.5 L 0,35.5 Z',
  ],
  // Tier 3 (PULSE): first parallel bent primary swept wing
  [
    'M 50,29 L 62,16.5 L 129,16.5 L 138,13.5 L 131,20 L 64,20 L 54,31.5 Z',
  ],
  // Tier 4 (SURGE): swept primary wingtip extension blade
  [
    'M 140.5,12.5 L 146,10.5 L 140,19.5 L 134,20 Z',
  ],
  // Tier 5 (HEAT): second parallel stepped wing + outer secondary flick
  [
    'M 33,34 L 56,34 L 66,23.5 L 118,23.5 L 110,27 L 68,27 L 58,37.5 L 36.5,37.5 Z',
    'M 148,10 L 154,8 L 147.5,18.5 L 142.5,19 Z',
  ],
  // Tier 6 (BLAZE): tapered third tail wing + lower keel + sharp outer spear
  [
    'M 22,41 L 86,41 L 78,44 L 26,44 Z',
    'M 0,38 L 13,38 L 6,44.5 L 0,47 Z',
    'M 156,7.5 L 162,6 L 155,16.5 L 150,17 Z',
  ],
  // Tier 7 (OVERDRIVE): floating slender outer wing frame
  [
    'M 164,5.5 L 169,4 L 156,24.5 L 122,27.5 L 114,27.5 L 151,22 Z',
  ],
  // Tier 8 (NOVA): sleek top crown rail (clear of score cradle) + outer needle winglet
  [
    'M 68,4 L 156,4 L 161,6 L 71,6 Z',
    'M 170.5,4 L 174,3 L 166.5,15 L 162.5,15.5 Z',
  ],
  // Tier 9 (APEX): full-span 358px outer zenith blade + prism core spire
  [
    'M 175.5,3.5 L 179,2.5 L 171.5,17.5 L 167.5,18 Z',
    'M 0,49.5 L 9,49.5 L 0,55 Z',
  ],
];

function computeThrusterClip(fillVal: number, tier: FlowTierLevel): {
  points: string;
  gradEnd: number;
} {
  const c = Math.max(0, Math.min(1, fillVal));
  if (c <= 0.002) {
    return { points: '0,0 0,0 0,0', gradEnd: 18 };
  }
  const halfSpan = THRUSTER_HALF_SPAN[tier] ?? 118;
  const xMid = c * halfSpan;
  const xTop = xMid + Math.min(5, xMid * 0.5);
  const xBot = Math.max(0, xMid - 18);
  return {
    points: `0,0 ${xTop.toFixed(2)},0 ${xBot.toFixed(2)},56 0,56`,
    gradEnd: Math.max(18, xMid),
  };
}

const DriveWingGauge = memo(function DriveWingGauge({
  fill,
  tier,
  live,
  score,
  multiplier,
  scorePops,
}: {
  fill: number;
  tier: FlowTierLevel;
  live: boolean;
  score: number;
  multiplier: number;
  scorePops: readonly ScorePopItem[];
}) {
  const clamped = Math.max(0, Math.min(1, fill));
  const uid = useId().replace(/:/g, '');
  const gradId = `wingFillGrad-${uid}`;
  const clipId = `wingClip-${uid}`;

  const clipPolyRef = useRef<SVGPolygonElement | null>(null);
  const gradRef = useRef<SVGLinearGradientElement | null>(null);

  // Target & 60/120fps damped animation state (mutates SVG attributes directly, zero React re-renders)
  const targetRef = useRef({ fill: clamped, tier, live });
  targetRef.current = { fill: clamped, tier, live };

  const animRef = useRef({
    fill: clamped,
    tier,
    rafId: 0,
    lastTs: 0,
  });

  // Frozen mount snapshot so React re-renders never clobber the live rAF-driven SVG attributes
  const initialClipRef = useRef<{ points: string; gradEnd: number } | null>(null);
  if (initialClipRef.current === null) {
    initialClipRef.current = computeThrusterClip(clamped, tier);
  }
  const initialClip = initialClipRef.current;

  const applyFillToDom = useCallback((val: number, tierLevel: FlowTierLevel) => {
    const { points, gradEnd } = computeThrusterClip(val, tierLevel);
    clipPolyRef.current?.setAttribute('points', points);
    gradRef.current?.setAttribute('x2', gradEnd.toFixed(2));
  }, []);

  useEffect(() => {
    const anim = animRef.current;
    const prevTier = anim.tier;
    if (tier !== prevTier) {
      if (!live && clamped <= 0.002) {
        anim.fill = 0;
      } else if (tier > prevTier) {
        anim.fill = 0;
      } else {
        anim.fill = live ? 1 : clamped;
      }
      anim.tier = tier;
      applyFillToDom(anim.fill, tier);
    } else if (!live && clamped <= 0.002) {
      if (anim.rafId) {
        cancelAnimationFrame(anim.rafId);
        anim.rafId = 0;
      }
      anim.fill = 0;
      applyFillToDom(0, tier);
      return;
    }

    if (Math.abs(clamped - anim.fill) < 0.001) {
      anim.fill = clamped;
      applyFillToDom(clamped, tier);
      return;
    }

    if (anim.rafId) return;
    anim.lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - anim.lastTs) / 1000));
      anim.lastTs = now;
      const curTarget = targetRef.current;
      const diff = curTarget.fill - anim.fill;
      const rate = diff >= 0 ? 5.6 : 2.6;
      const alpha = 1 - Math.exp(-dt * rate);
      anim.fill += diff * alpha;

      if (Math.abs(curTarget.fill - anim.fill) < 0.001) {
        anim.fill = curTarget.fill;
        applyFillToDom(anim.fill, curTarget.tier);
        anim.rafId = 0;
        return;
      }

      applyFillToDom(anim.fill, curTarget.tier);
      anim.rafId = requestAnimationFrame(step);
    };

    anim.rafId = requestAnimationFrame(step);
  }, [clamped, tier, live, applyFillToDom]);

  useEffect(() => {
    const anim = animRef.current;
    return () => {
      if (anim.rafId) {
        cancelAnimationFrame(anim.rafId);
        anim.rafId = 0;
      }
    };
  }, []);

  const renderTierGroups = (prefix: string) =>
    THRUSTER_TIER_PATHS.map((paths, level) => (
      <g
        key={`${prefix}-t${level}`}
        className={`tetris-wing-tier tetris-wing-tier-${level}${tier >= level ? ' is-unlocked' : ''}`}
      >
        {paths.map((d, idx) => (
          <path key={`${prefix}-t${level}-p${idx}`} d={d} />
        ))}
      </g>
    ));

  const renderHalf = (prefix: string, mirrored: boolean) => (
    <g transform={mirrored ? 'scale(-1 1)' : undefined}>
      <g className="tetris-wing-base">{renderTierGroups(`${prefix}-base`)}</g>
      <g clipPath={`url(#${clipId})`}>
        <g className="tetris-wing-fill" fill={`url(#${gradId})`}>
          {renderTierGroups(`${prefix}-fill`)}
        </g>
      </g>
      <g className="tetris-wing-seams">{renderTierGroups(`${prefix}-seam`)}</g>
    </g>
  );

  const multLabel = Number.isInteger(multiplier) ? `${multiplier}` : multiplier.toFixed(1);

  return (
    <div
      className={`tetris-wing-gauge flow-tier-${tier}${live ? ' is-live' : ' is-idle'}`}
      role="progressbar"
      aria-label="Drive thruster tier charge"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
    >
      {/* Centered momentum score cradled inside the bent thruster bar */}
      <div className="tetris-wing-score-box">
        <span className="tetris-wing-score-num mono num">
          {score.toLocaleString('en-US')}
        </span>
        <span className="tetris-wing-score-mult mono num">×{multLabel}</span>
      </div>

      {/* Zero-footprint floating +x clear score pops beside the thruster */}
      <div className="tetris-score-pops" aria-hidden="true">
        {scorePops.map((pop) => (
          <span
            key={pop.id}
            className={`tetris-score-pop is-${pop.side}${pop.big ? ' is-big' : ''} mono num`}
            style={{ top: `${pop.offsetY}px` }}
          >
            +{pop.amount.toLocaleString('en-US')}
          </span>
        ))}
      </div>

      <svg
        className="tetris-wing-svg"
        viewBox="0 0 360 56"
        preserveAspectRatio="xMidYMin meet"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            ref={gradRef}
            id={gradId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="14"
            x2={initialClip.gradEnd.toFixed(2)}
            y2="20"
          >
            <stop offset="0%" style={{ stopColor: 'var(--wing-fill-deep, var(--flow-accent, #38bdf8))' }} />
            <stop offset="68%" style={{ stopColor: 'var(--wing-fill-edge, var(--flow-accent, #38bdf8))' }} />
            <stop offset="100%" style={{ stopColor: 'var(--wing-fill-core, var(--flow-secondary, #ffffff))' }} />
          </linearGradient>
          <clipPath id={clipId}>
            <polygon ref={clipPolyRef} points={initialClip.points} />
          </clipPath>
        </defs>
        <g transform="translate(180 0)">
          <line className="tetris-wing-axis" x1="-178" y1="11.5" x2="-64" y2="11.5" />
          <line className="tetris-wing-axis" x1="64" y1="11.5" x2="178" y2="11.5" />
          {renderHalf('r', false)}
          {renderHalf('l', true)}
        </g>
      </svg>
      <div className="tetris-wing-flares" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
    </div>
  );
});

/**
 * Dynamic full-viewport architectural backdrop evolving across Flow Tiers 0..6.
 * Pure GPU transform/opacity motion, zero CSS filter:blur, zero animated box-shadow.
 */
const TetrisArenaBackdrop = memo(function TetrisArenaBackdrop({
  tier,
  active,
  enabled,
  isSurge,
  isDanger,
  accent,
  secondary,
}: {
  tier: FlowTierLevel;
  active: boolean;
  enabled: boolean;
  isSurge: boolean;
  isDanger: boolean;
  accent: string;
  secondary: string;
}) {
  return (
    <div
      className={`tetris-arena-backdrop flow-tier-${tier}${active ? ' is-active' : ' is-idle'}${enabled ? '' : ' is-off'}${isSurge ? ' is-surge' : ''}${isDanger ? ' is-danger' : ''}`}
      style={
        {
          '--bg-dark-accent': accent,
          '--bg-dark-secondary': secondary,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {/* Layer 1: Atmospheric angular wash & subtle diagonal beam */}
      <div className="tetris-bg-wash" />

      {/* Layer 2: Moving perspective horizon grid + horizon laser line */}
      <div className="tetris-bg-horizon">
        <div className="tetris-bg-horizon-line" />
        <div className="tetris-bg-grid-viewport">
          <div className="tetris-bg-grid-plane" />
        </div>
      </div>

      {/* Layer 3: Precision architectural vector telemetry rings & wing frames */}
      <svg
        className="tetris-bg-vectors"
        viewBox="0 0 1200 760"
        preserveAspectRatio="xMidYMid slice"
      >
        <g transform="translate(600 370)">
          {/* Tier 0+: Minimalist crosshair datum & subtle horizon ticks */}
          <g className="tetris-bg-v-tier tetris-bg-v-t0 is-unlocked">
            <line x1="-540" y1="0" x2="-210" y2="0" />
            <line x1="210" y1="0" x2="540" y2="0" />
            <line x1="0" y1="-340" x2="0" y2="-230" />
            <line x1="0" y1="250" x2="0" y2="340" />
            <path d="M -460,-6 L -460,6 M -340,-4 L -340,4 M 340,-4 L 340,4 M 460,-6 L 460,6" />
          </g>

          {/* Tier 2+ (FLOW): Slow rotating inner octagonal reticle */}
          <g className={`tetris-bg-v-tier tetris-bg-v-t1${tier >= 2 ? ' is-unlocked' : ''}`}>
            <g className="tetris-bg-spin-cw">
              <polygon points="-165,-275 165,-275 275,-165 275,165 165,275 -165,275 -275,165 -275,-165" />
              <path d="M -292,0 L -275,0 M 275,0 L 292,0 M 0,-292 L 0,-275 M 0,275 L 0,292" />
            </g>
          </g>

          {/* Tier 3+ (PULSE): Swept architectural wing vectors framing both sides */}
          <g className={`tetris-bg-v-tier tetris-bg-v-t2${tier >= 3 ? ' is-unlocked' : ''}`}>
            <path d="M -260,-150 L -390,-220 L -520,-220 M -260,150 L -390,220 L -520,220" />
            <path d="M 260,-150 L 390,-220 L 520,-220 M 260,150 L 390,220 L 520,220" />
            <path d="M -310,-80 L -430,-140 L -430,140 L -310,80" />
            <path d="M 310,-80 L 430,-140 L 430,140 L 310,80" />
          </g>

          {/* Tier 5+ (HEAT): Counter-rotating outer calibration arc ring */}
          <g className={`tetris-bg-v-tier tetris-bg-v-t3${tier >= 5 ? ' is-unlocked' : ''}`}>
            <g className="tetris-bg-spin-ccw">
              <circle r="358" strokeDasharray="44 18 8 18" />
              <circle r="376" strokeDasharray="120 42" opacity="0.5" />
            </g>
          </g>

          {/* Tier 6+ (BLAZE): Broad angular energy chevrons flanking the arena */}
          <g className={`tetris-bg-v-tier tetris-bg-v-t4${tier >= 6 ? ' is-unlocked' : ''}`}>
            <path d="M -470,-280 L -360,-170 L -360,170 L -470,280" />
            <path d="M 470,-280 L 360,-170 L 360,170 L 470,280" />
            <path d="M -530,-230 L -445,-145 L -445,145 L -530,230" opacity="0.58" />
            <path d="M 530,-230 L 445,-145 L 445,145 L 530,230" opacity="0.58" />
          </g>

          {/* Tier 7+ (OVERDRIVE): Wide diamond prism frame */}
          <g className={`tetris-bg-v-tier tetris-bg-v-t5${tier >= 7 ? ' is-unlocked' : ''}`}>
            <polygon points="0,-430 430,0 0,430 -430,0" />
            <polygon points="0,-465 465,0 0,465 -465,0" opacity="0.45" />
          </g>

          {/* Tier 9 (APEX): Full radial zenith spears & outer frame */}
          <g className={`tetris-bg-v-tier tetris-bg-v-t6${tier >= 9 ? ' is-unlocked' : ''}`}>
            <line x1="-580" y1="-340" x2="-220" y2="-130" />
            <line x1="580" y1="-340" x2="220" y2="-130" />
            <line x1="-580" y1="340" x2="-220" y2="130" />
            <line x1="580" y1="340" x2="220" y2="130" />
            <polygon points="-555,-290 555,-290 585,-260 585,260 555,290 -555,290 -585,260 -585,-260" opacity="0.42" />
          </g>
        </g>
      </svg>

      {/* Layer 4: Diagonal hard-edge kinetic light bands (BLAZE+) */}
      <div className="tetris-bg-beams" />

      {/* Layer 5: Lateral ascending thruster slipstream needles (kept strictly outside playfield) */}
      <div className="tetris-bg-streams">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      {/* Center focus vignette so the board always reads crisp above the backdrop */}
      <div className="tetris-bg-focus-mask" />
    </div>
  );
});

export function TetrisPage({ suspended = false }: TetrisPageProps) {
  const easter = useEasterState();
  const [game, setGame] = useState<TetrisState>(() => createInitialGame(Math.random, 'idle'));
  const [handling, setHandling] = useState<TetrisHandlingConfig>(() => loadHandlingConfig());
  const [visual, setVisual] = useState<TetrisVisualConfig>(() => loadVisualConfig());
  const [drawerTab, setDrawerTab] = useState<SettingsTab | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [momentumScore, setMomentumScore] = useState(0);
  const [scorePops, setScorePops] = useState<ScorePopItem[]>([]);
  const [dropTrail, setDropTrail] = useState<DropTrail | null>(null);
  const [boardFxColor, setBoardFxColor] = useState<string>('var(--accent)');
  const [activeCallout, setActiveCallout] = useState<ClearCallout | null>(null);
  const [activeBoardTech, setActiveBoardTech] = useState<ClearCallout | null>(null);
  const [spikePopups, setSpikePopups] = useState<SpikePopup[]>([]);
  const [b2bBrokenAt, setB2bBrokenAt] = useState<number>(0);
  const [lifetimeTech, setLifetimeTech] = useState<TechniqueCounts>(() =>
    loadLifetimeTechniqueCounts(),
  );
  const [lastHitTech, setLastHitTech] = useState<{ seq: number; keys: TechniqueKey[] }>({
    seq: 0,
    keys: [],
  });
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [flowPreview, setFlowPreview] = useState<FlowPreviewOverride>('auto');

  const skin = useMemo(() => getBlockSkin(visual.skinId), [visual.skinId]);
  const activeSoundPack = useMemo(
    () => SOUND_PACKS.find((p) => p.id === handling.soundPack) ?? SOUND_PACKS[0],
    [handling.soundPack],
  );

  const gameRef = useRef<TetrisState>(game);
  const handlingRef = useRef<TetrisHandlingConfig>(handling);
  const visualRef = useRef<TetrisVisualConfig>(visual);
  const skinRef = useRef<BlockSkinDefinition>(skin);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardFrameRef = useRef<HTMLDivElement | null>(null);
  const boardFxColorRef = useRef('var(--accent)');
  const fxEngineRef = useRef<TetrisFxEngine | null>(null);

  const prevScoreRef = useRef(0);
  const momentumScoreRef = useRef(0);
  const lastUiScoreRef = useRef(0);
  const lastScoreFlushRef = useRef(0);
  const scorePopSeqRef = useRef(0);
  const scorePopTimersRef = useRef<Set<number>>(new Set());
  const prevLinesRef = useRef(0);
  const prevB2BRef = useRef(-1);
  const prevSuperChargeRef = useRef(0);
  const prevFlowTierRef = useRef<FlowTierLevel>(0);
  const prevFlowModeRef = useRef<FlowTierLevel | null>(null);
  const flowTierRef = useRef<FlowTierLevel>(0);
  const tierProtectUntilRef = useRef(0);
  const paceSamplesRef = useRef<RollingPaceSample[]>([]);
  const trailSeqRef = useRef(0);
  const spikeChainRef = useRef({ total: 0, lastTs: 0, seq: 0, lastX: 50, lastY: 46 });
  const spikeActiveRef = useRef<Array<{ id: number; x: number; y: number }>>([]);
  const demoIndexRef = useRef(0);
  const trailTimerRef = useRef<number | null>(null);
  const calloutTimerRef = useRef<number | null>(null);
  const boardTechTimerRef = useRef<number | null>(null);
  const spikeTimersRef = useRef<Set<number>>(new Set());
  const b2bBrokenTimerRef = useRef<number | null>(null);
  const resetConfirmTimerRef = useRef<number | null>(null);

  const inputRef = useRef({
    left: false,
    right: false,
    down: false,
    activeDir: 0 as -1 | 0 | 1,
    dasTimer: 0,
    arrTimer: 0,
    dcdTimer: 0,
    gravityAcc: 0,
    elapsedAcc: 0,
    lastUiElapsed: 0,
    lastUiLockTimer: 0,
    wallBouncedDir: 0 as -1 | 0 | 1,
    // zero-lag input buffer: actions pressed just before a lock are replayed on the newly spawned piece
    pendingDir: 0 as -1 | 0 | 1,
    pendingDirAt: 0,
    pendingRotate: 0 as -1 | 0 | 1 | 2,
    pendingRotateAt: 0,
  });

  useEffect(() => {
    handlingRef.current = handling;
    saveHandlingConfig(handling);
    if (handling.sfxEnabled) {
      preloadSoundPack(handling.soundPack);
    }
  }, [handling]);

  useEffect(() => {
    visualRef.current = visual;
    skinRef.current = skin;
    saveVisualConfig(visual);
  }, [visual, skin]);

  useEffect(() => {
    const engine = new TetrisFxEngine();
    fxEngineRef.current = engine;
    engine.attach(fxCanvasRef.current, BOARD_W, BOARD_H, CELL_SIZE, START_ROW, visualRef.current.fxIntensity);
    engine.attachBoardElement(boardFrameRef.current);
    return () => {
      engine.destroy();
      fxEngineRef.current = null;
    };
  }, []);

  // Re-size the bleed canvas when FX intensity changes (caps devicePixelRatio on low-spec)
  useEffect(() => {
    fxEngineRef.current?.attach(fxCanvasRef.current, BOARD_W, BOARD_H, CELL_SIZE, START_ROW, visual.fxIntensity);
    fxEngineRef.current?.attachBoardElement(boardFrameRef.current);
  }, [visual.fxIntensity]);

  const playSfx = useCallback(
    (kind: TetrisSfxKind, extra?: Omit<PlaySfxOptions, 'pack' | 'volume'>) => {
      const cfg = handlingRef.current;
      if (cfg.sfxEnabled && cfg.sfxVolume > 0) {
        playTetrisSfx(kind, {
          pack: cfg.soundPack,
          volume: cfg.sfxVolume / 100,
          ...extra,
        });
      }
    },
    [],
  );

  const triggerPulse = useCallback((kind: 'drop' | 'clear' | 'special' | 'heavy') => {
    const vis = visualRef.current;
    if (vis.fxIntensity === 'off' || !vis.boardShake || kind === 'drop') return;
    // Canvas additive wall glow (no CSS box-shadow animation on the playfield)
    const color = boardFxColorRef.current;
    const strength = kind === 'heavy' ? 1.2 : kind === 'special' ? 0.95 : 0.7;
    fxEngineRef.current?.emitFramePulse(color, strength, kind === 'heavy' ? 300 : 220);
  }, []);

  const triggerSpikePopup = useCallback((attack: number, accent: string) => {
    if (attack <= 0 || !visualRef.current.specialFx || visualRef.current.fxIntensity === 'off') return;
    const now = performance.now();
    const chain = spikeChainRef.current;
    if (now - chain.lastTs <= SPIKE_CHAIN_WINDOW_MS) {
      chain.total += attack;
    } else {
      chain.total = attack;
    }
    chain.lastTs = now;
    chain.seq += 1;

    // Sample a dynamic position across the playfield, avoiding every popup still on screen
    const occupied = spikeActiveRef.current;
    let leftPct = 22 + Math.random() * 56;
    let topPct = 24 + Math.random() * 38;
    let bestScore = -1;
    for (let attempt = 0; attempt < 10; attempt++) {
      const candX = 20 + Math.random() * 60;
      const candY = 22 + Math.random() * 40;
      let minDist = Math.hypot(candX - chain.lastX, candY - chain.lastY);
      for (const p of occupied) {
        minDist = Math.min(minDist, Math.hypot(candX - p.x, candY - p.y));
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        leftPct = candX;
        topPct = candY;
      }
      if (minDist >= 30) break;
    }
    chain.lastX = leftPct;
    chain.lastY = topPct;

    const tiltDeg = Number(((Math.random() - 0.5) * 12).toFixed(1));
    const popupId = chain.seq;
    const nextPopup: SpikePopup = {
      id: popupId,
      total: chain.total,
      lastHit: attack,
      accent,
      leftPct,
      topPct,
      tiltDeg,
    };

    spikeActiveRef.current = [...occupied.slice(-2), { id: popupId, x: leftPct, y: topPct }];
    setSpikePopups((prev) => [...prev.slice(-2), nextPopup]);

    const timerId = window.setTimeout(() => {
      spikeTimersRef.current.delete(timerId);
      spikeActiveRef.current = spikeActiveRef.current.filter((p) => p.id !== popupId);
      setSpikePopups((prev) => prev.filter((item) => item.id !== popupId));
    }, 1450);
    spikeTimersRef.current.add(timerId);
  }, []);

  const showCallout = useCallback((event: ClearCallout) => {
    setActiveCallout(event);
    if (calloutTimerRef.current !== null) window.clearTimeout(calloutTimerRef.current);
    calloutTimerRef.current = window.setTimeout(() => {
      setActiveCallout(null);
      calloutTimerRef.current = null;
    }, CALLOUT_DURATION_MS);

    if (isTechniqueEvent(event)) {
      setActiveBoardTech(event);
      if (boardTechTimerRef.current !== null) window.clearTimeout(boardTechTimerRef.current);
      boardTechTimerRef.current = window.setTimeout(() => {
        setActiveBoardTech(null);
        boardTechTimerRef.current = null;
      }, BOARD_TECH_DURATION_MS);
    }
  }, []);

  const pushScorePop = useCallback((amount: number, big: boolean) => {
    if (amount <= 0) return;
    scorePopSeqRef.current += 1;
    const id = scorePopSeqRef.current;
    const side: 'left' | 'right' = id % 3 === 0 ? 'left' : 'right';
    const offsetY = 2 + ((id * 7) % 14);
    const pop: ScorePopItem = { id, amount, big, side, offsetY };
    setScorePops((prev) => [...prev.slice(-4), pop]);
    const tid = window.setTimeout(() => {
      scorePopTimersRef.current.delete(tid);
      setScorePops((prev) => prev.filter((p) => p.id !== id));
    }, 880);
    scorePopTimersRef.current.add(tid);
  }, []);

  const handleLockFeedback = useCallback(
    (event: ClearCallout | null, nextStatus: TetrisState['status'], isHardDrop: boolean) => {
      if (handlingRef.current.dcdMs > 0) {
        inputRef.current.dcdTimer = handlingRef.current.dcdMs;
      }
      inputRef.current.gravityAcc = 0;

      // Record piece-lock timestamp & attack for rolling 12s + short surge APM/PPS Flow evaluation
      const nowGameMs = inputRef.current.elapsedAcc;
      const samples = paceSamplesRef.current;
      samples.push({ atMs: nowGameMs, attack: event?.attack ?? 0 });
      const pruneBefore = nowGameMs - 14_000;
      while (samples.length > 0 && samples[0].atMs < pruneBefore) {
        samples.shift();
      }
      // Flush elapsedMs immediately on attack/surge events so APM & Flow tier jump with zero delay
      if (event && event.attack > 0) {
        inputRef.current.lastUiElapsed = nowGameMs;
        setElapsedMs(nowGameMs);
      }

      if (nextStatus === 'gameover') {
        playSfx('gameover');
      } else if (event) {
        const pieceColor = skinRef.current.palette[event.pieceType].glow;
        const burstCharge = event.chargeBurst ?? 0;

        // Momentum score: damage * thruster multiplier (projecting immediate tier jump on surges)
        const curGame = gameRef.current;
        const elapsedS = nowGameMs / 1000;
        const livePps = elapsedS >= 0.2 ? curGame.piecesPlaced / elapsedS : 0;
        const liveApm = elapsedS >= 0.5 ? (curGame.totalAttack / elapsedS) * 60 : 0;
        const projectedPace = computeRollingPace(samples, nowGameMs);
        const projectedFlow = evaluateFlowTier({
          piecesPlaced: curGame.piecesPlaced,
          overallApm: liveApm,
          overallPps: livePps,
          burstApm: projectedPace.burstApm,
          burstPps: projectedPace.burstPps,
          b2bCount: Math.max(curGame.b2bCount, curGame.superCharge),
          combo: curGame.combo,
          prevTier: prevFlowTierRef.current,
          tierLocked: nowGameMs < tierProtectUntilRef.current,
        });
        const scoringTier: FlowTierLevel =
          flowTierRef.current > projectedFlow.tier ? flowTierRef.current : projectedFlow.tier;
        const gainedScore = computeMomentumClearScore({
          attack: event.attack,
          lines: event.lines,
          spin: event.spin !== 'none',
          tier: scoringTier,
        });
        if (gainedScore > 0) {
          momentumScoreRef.current += gainedScore;
          const nextInt = Math.floor(momentumScoreRef.current);
          lastUiScoreRef.current = nextInt;
          lastScoreFlushRef.current = nowGameMs;
          setMomentumScore(nextInt);
          pushScorePop(gainedScore, gainedScore >= 40 || burstCharge > 0);
        }

        setBoardFxColorSafe(pieceColor);
        showCallout(gainedScore > 0 ? { ...event, points: gainedScore } : event);
        fxEngineRef.current?.emitEvent(
          event,
          skinRef.current,
          visualRef.current,
          flowTierRef.current,
        );

        // Record real-game lifetime technique counts (never polluted by FX preview button)
        const hitKeys = getEventTechniqueKeys(event);
        if (hitKeys.length > 0) {
          setLifetimeTech((prev) => {
            const next = applyEventToTechniqueCounts(prev, event);
            saveLifetimeTechniqueCounts(next);
            return next;
          });
          setLastHitTech({ seq: event.id, keys: hitKeys });
        }

        if (event.attack > 0) {
          triggerSpikePopup(event.attack, burstCharge > 0 ? '#fde047' : pieceColor);
        }

        if (burstCharge > 0) {
          const flowDef = getFlowTierDefinition(flowTierRef.current);
          const burstColor = flowTierRef.current >= 1 ? flowDef.accent : '#fbbf24';
          const burstAlt = flowTierRef.current >= 1 ? flowDef.secondary : '#fef08a';
          const dir = event.id % 2 === 0 ? 1 : -1;
          setB2bBrokenAt(Date.now());
          if (b2bBrokenTimerRef.current !== null) window.clearTimeout(b2bBrokenTimerRef.current);
          b2bBrokenTimerRef.current = window.setTimeout(() => {
            setB2bBrokenAt(0);
            b2bBrokenTimerRef.current = null;
          }, 1250);
          playSfx('b2bBreak', { charge: burstCharge });
          fxEngineRef.current?.emitBreakBurst(
            Math.min(12, burstCharge),
            burstColor,
            burstAlt,
            visualRef.current,
          );
          fxEngineRef.current?.impulseBoard(
            dir * 95,
            210 + Math.min(140, burstCharge * 16),
            dir * 16,
            visualRef.current,
          );
          fxEngineRef.current?.shakeBoard(
            8 + Math.min(9, burstCharge * 1.1),
            340 + Math.min(220, burstCharge * 22),
            visualRef.current,
          );
          triggerPulse('heavy');
        } else if (event.allClear) {
          playSfx('allClear', {
            combo: event.combo,
            b2b: event.b2b,
            lines: event.lines,
            isSpin: event.spin !== 'none',
            pieceX: event.lockCenter.x,
          });
          fxEngineRef.current?.impulseBoard(0, 220, (event.id % 2 === 0 ? 1 : -1) * 14, visualRef.current);
          fxEngineRef.current?.shakeBoard(7.5, 260, visualRef.current);
          triggerPulse('heavy');
        } else if (event.spin !== 'none' || event.lines === 4 || event.attack >= 4) {
          playSfx('specialClear', {
            combo: event.combo,
            b2b: event.b2b,
            lines: event.lines,
            isSpin: event.spin !== 'none',
            pieceX: event.lockCenter.x,
          });
          fxEngineRef.current?.impulseBoard(0, 175, (event.id % 2 === 0 ? 1 : -1) * 11, visualRef.current);
          fxEngineRef.current?.shakeBoard(5.2, 180, visualRef.current);
          triggerPulse('heavy');
        } else if (event.b2b >= 1) {
          playSfx('specialClear', {
            combo: event.combo,
            b2b: event.b2b,
            lines: event.lines,
            isSpin: event.spin !== 'none',
            pieceX: event.lockCenter.x,
          });
          fxEngineRef.current?.impulseBoard(0, 130, 0, visualRef.current);
          fxEngineRef.current?.shakeBoard(3.6, 130, visualRef.current);
          triggerPulse('special');
        } else if (event.lines > 0) {
          playSfx('clear', {
            combo: event.combo,
            b2b: event.b2b,
            lines: event.lines,
            isSpin: false,
            pieceX: event.lockCenter.x,
          });
          fxEngineRef.current?.impulseBoard(0, 105, 0, visualRef.current);
          triggerPulse('clear');
        }
      } else if (isHardDrop) {
        playSfx('hardDrop', { pieceX: gameRef.current.active.x + 1.5 });
        triggerPulse('drop');
      } else {
        playSfx('lock', { pieceX: gameRef.current.active.x + 1.5 });
      }
    },
    [playSfx, pushScorePop, showCallout, triggerPulse, triggerSpikePopup],
  );

  // Live preview button inside FX tab (cycles all 9 signature per-technique FX + directional spring bounce)
  const triggerFxPreview = useCallback(() => {
    const sampleRow = BUFFER_ROWS + 12;
    const demoTypes: TetrominoType[] = ['I', 'J', 'L', 'T', 'T', 'T', 'S', 'Z', 'O', 'I'];
    const presets: Array<
      Pick<ClearCallout, 'pieceType' | 'lines' | 'spin' | 'label' | 'subLabel' | 'allClear' | 'attack' | 'points' | 'b2b' | 'b2bBonus' | 'combo'>
    > = [
      {
        pieceType: 'T',
        lines: 2,
        spin: 't-spin',
        label: 'T-SPIN DOUBLE',
        subLabel: 'T旋双消',
        allClear: false,
        attack: 6,
        points: 1950,
        b2b: 2,
        b2bBonus: 1,
        combo: 2,
      },
      {
        pieceType: 'I',
        lines: 4,
        spin: 'none',
        label: 'QUAD',
        subLabel: '四连消',
        allClear: false,
        attack: 6,
        points: 1600,
        b2b: 3,
        b2bBonus: 2,
        combo: 1,
      },
      {
        pieceType: 'S',
        lines: 1,
        spin: 'all-spin',
        label: 'S-SPIN SINGLE',
        subLabel: 'S旋单消',
        allClear: false,
        attack: 4,
        points: 1200,
        b2b: 4,
        b2bBonus: 2,
        combo: 3,
      },
      {
        pieceType: 'J',
        lines: 2,
        spin: 'all-spin',
        label: 'J-SPIN DOUBLE',
        subLabel: 'J旋双消',
        allClear: false,
        attack: 5,
        points: 1800,
        b2b: 1,
        b2bBonus: 1,
        combo: 2,
      },
      {
        pieceType: 'L',
        lines: 3,
        spin: 'all-spin',
        label: 'L-SPIN TRIPLE',
        subLabel: 'L旋三消',
        allClear: false,
        attack: 8,
        points: 2400,
        b2b: 5,
        b2bBonus: 2,
        combo: 4,
      },
      {
        pieceType: 'Z',
        lines: 2,
        spin: 'all-spin',
        label: 'Z-SPIN DOUBLE',
        subLabel: 'Z旋双消',
        allClear: false,
        attack: 6,
        points: 1900,
        b2b: 2,
        b2bBonus: 1,
        combo: 2,
      },
      {
        pieceType: 'I',
        lines: 1,
        spin: 'all-spin',
        label: 'I-SPIN SINGLE',
        subLabel: 'I旋单消',
        allClear: false,
        attack: 3,
        points: 1100,
        b2b: 3,
        b2bBonus: 1,
        combo: 1,
      },
      {
        pieceType: 'T',
        lines: 1,
        spin: 't-spin-mini',
        label: 'T-SPIN MINI SINGLE',
        subLabel: '迷你T旋单消',
        allClear: false,
        attack: 2,
        points: 600,
        b2b: 1,
        b2bBonus: 1,
        combo: 1,
      },
      {
        pieceType: 'T',
        lines: 2,
        spin: 't-spin',
        label: 'T-SPIN DOUBLE',
        subLabel: 'T旋双消',
        allClear: true,
        attack: 11,
        points: 3600,
        b2b: 6,
        b2bBonus: 2,
        combo: 4,
      },
    ];
    const picked = presets[demoIndexRef.current % presets.length];
    demoIndexRef.current += 1;

    const clearedRows = Array.from({ length: picked.lines }, (_, i) => ({
      row: sampleRow + i,
      cells: i % 2 === 0 ? demoTypes : [...demoTypes].reverse(),
    }));
    const demoEvent: ClearCallout = {
      id: Date.now() + demoIndexRef.current,
      ...picked,
      clearedRows,
      lockCenter: { x: 5, y: sampleRow + 0.5 },
    };
    const pieceColor = skinRef.current.palette[demoEvent.pieceType].glow;
    setBoardFxColorSafe(pieceColor);
    showCallout(demoEvent);
    fxEngineRef.current?.emitEvent(
      demoEvent,
      skinRef.current,
      visualRef.current,
      flowTierRef.current,
    );
    fxEngineRef.current?.impulseBoard(
      0,
      demoEvent.allClear ? 145 : 115,
      (demoIndexRef.current % 2 === 0 ? 1 : -1) * 7.5,
      visualRef.current,
    );
    triggerSpikePopup(demoEvent.attack, pieceColor);
    playSfx(demoEvent.allClear ? 'allClear' : 'specialClear', {
      lines: demoEvent.lines,
      isSpin: demoEvent.spin !== 'none',
      combo: demoEvent.combo,
      b2b: demoEvent.b2b,
    });
    triggerPulse('heavy');
  }, [playSfx, showCallout, triggerPulse, triggerSpikePopup]);

  const setBoardFxColorSafe = useCallback((color: string) => {
    boardFxColorRef.current = color;
    setBoardFxColor(color);
  }, []);

  const commitState = useCallback((next: TetrisState) => {
    gameRef.current = next;
    setGame(next);
  }, []);

  const clearHeldInputs = useCallback(() => {
    const inp = inputRef.current;
    inp.left = false;
    inp.right = false;
    inp.down = false;
    inp.activeDir = 0;
    inp.dasTimer = 0;
    inp.arrTimer = 0;
    inp.dcdTimer = 0;
    inp.pendingDir = 0;
    inp.pendingRotate = 0;
  }, []);

  useEffect(() => {
    const spikeTimers = spikeTimersRef.current;
    const scorePopTimers = scorePopTimersRef.current;
    return () => {
      if (trailTimerRef.current !== null) window.clearTimeout(trailTimerRef.current);
      if (calloutTimerRef.current !== null) window.clearTimeout(calloutTimerRef.current);
      if (boardTechTimerRef.current !== null) window.clearTimeout(boardTechTimerRef.current);
      for (const tid of spikeTimers) window.clearTimeout(tid);
      spikeTimers.clear();
      for (const tid of scorePopTimers) window.clearTimeout(tid);
      scorePopTimers.clear();
      if (b2bBrokenTimerRef.current !== null) window.clearTimeout(b2bBrokenTimerRef.current);
      if (resetConfirmTimerRef.current !== null) window.clearTimeout(resetConfirmTimerRef.current);
    };
  }, []);

  // Keep B2B refs synced and clear broken badge once a new chain starts
  // (actual break SFX, burst FX, and board quake fire synchronously in handleLockFeedback)
  useEffect(() => {
    if (game.b2bCount >= 0) {
      setB2bBrokenAt(0);
    }
    prevB2BRef.current = game.b2bCount;
    prevSuperChargeRef.current = game.superCharge;
  }, [game.b2bCount, game.superCharge]);

  useEffect(() => {
    const linesDelta = Math.max(0, game.lines - prevLinesRef.current);
    const scoreDelta = momentumScore - prevScoreRef.current;
    const shouldPersist =
      linesDelta > 0 ||
      game.status === 'gameover' ||
      scoreDelta >= 10 ||
      (momentumScore > easter.tetris.highScore && scoreDelta >= 4);
    if (shouldPersist) {
      recordTetrisProgress({
        score: momentumScore,
        linesDelta,
        level: game.level,
        tetrisClear: game.lastClearCount === 4,
      });
      prevScoreRef.current = momentumScore;
      prevLinesRef.current = game.lines;
    }
  }, [momentumScore, game.lines, game.level, game.lastClearCount, game.status, easter.tetris.highScore]);

  useEffect(() => {
    if (suspended) {
      clearHeldInputs();
      if (gameRef.current.status === 'playing') {
        commitState({ ...gameRef.current, status: 'paused' });
      }
    }
  }, [suspended, clearHeldInputs, commitState]);

  useEffect(() => {
    const pauseIfPlaying = () => {
      clearHeldInputs();
      if (gameRef.current.status === 'playing') {
        commitState({ ...gameRef.current, status: 'paused' });
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) pauseIfPlaying();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', pauseIfPlaying);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', pauseIfPlaying);
    };
  }, [clearHeldInputs, commitState]);

  const startFreshRun = useCallback(() => {
    clearHeldInputs();
    inputRef.current.gravityAcc = 0;
    inputRef.current.elapsedAcc = 0;
    inputRef.current.lastUiElapsed = 0;
    inputRef.current.lastUiLockTimer = 0;
    prevScoreRef.current = 0;
    momentumScoreRef.current = 0;
    lastUiScoreRef.current = 0;
    lastScoreFlushRef.current = 0;
    prevLinesRef.current = 0;
    prevB2BRef.current = -1;
    prevSuperChargeRef.current = 0;
    prevFlowTierRef.current = 0;
    prevFlowModeRef.current = null;
    tierProtectUntilRef.current = 0;
    spikeActiveRef.current = [];
    paceSamplesRef.current = [];
    spikeChainRef.current = { total: 0, lastTs: 0, seq: 0, lastX: 50, lastY: 46 };
    if (calloutTimerRef.current !== null) {
      window.clearTimeout(calloutTimerRef.current);
      calloutTimerRef.current = null;
    }
    if (boardTechTimerRef.current !== null) {
      window.clearTimeout(boardTechTimerRef.current);
      boardTechTimerRef.current = null;
    }
    for (const tid of spikeTimersRef.current) window.clearTimeout(tid);
    spikeTimersRef.current.clear();
    for (const tid of scorePopTimersRef.current) window.clearTimeout(tid);
    scorePopTimersRef.current.clear();
    setElapsedMs(0);
    setMomentumScore(0);
    setScorePops([]);
    setActiveCallout(null);
    setActiveBoardTech(null);
    setSpikePopups([]);
    setB2bBrokenAt(0);
    setLastHitTech({ seq: 0, keys: [] });
    setDropTrail(null);
    fxEngineRef.current?.clear();
    const fresh = createInitialGame(Math.random, 'idle');
    commitState(fresh);
    if (document.activeElement instanceof HTMLElement && !isEditableElement(document.activeElement)) {
      document.activeElement.blur();
    }
    recordTetrisProgress({ score: 0, incrementGame: true });
  }, [clearHeldInputs, commitState]);

  const startRunIfIdle = useCallback(() => {
    const cur = gameRef.current;
    if (cur.status !== 'idle') return;
    commitState({ ...cur, status: 'playing' });
  }, [commitState]);

  const handleTogglePause = useCallback(() => {
    const cur = gameRef.current;
    if (cur.status === 'idle') {
      startRunIfIdle();
      return;
    }
    if (cur.status === 'gameover') return;
    clearHeldInputs();
    if (document.activeElement instanceof HTMLElement && !isEditableElement(document.activeElement)) {
      document.activeElement.blur();
    }
    commitState(togglePause(cur));
  }, [clearHeldInputs, commitState, startFreshRun, startRunIfIdle]);

  const performHorizontalMove = useCallback(
    (dir: -1 | 1): boolean => {
      const res = movePiece(gameRef.current, dir, 0);
      if (res.moved) {
        inputRef.current.wallBouncedDir = 0;
        inputRef.current.pendingDir = 0;
        commitState(res.state);
        playSfx('move', { pieceX: res.state.active.x + 1.5 });
        return true;
      }
      // If the current piece is grounded, remember the nudge so it applies to the next piece on lock
      if (isPieceGrounded(gameRef.current.board, gameRef.current.active)) {
        inputRef.current.pendingDir = dir;
        inputRef.current.pendingDirAt = performance.now();
      }
      // Tactile directional Board Bounce when nudging against wall / stack
      fxEngineRef.current?.impulseBoard(dir * 68, 0, dir * 1.4, visualRef.current);
      inputRef.current.wallBouncedDir = dir;
      return false;
    },
    [commitState, playSfx],
  );

  const performRotate = useCallback(
    (dir: RotationDirection) => {
      const res = rotatePiece(gameRef.current, dir);
      if (!res.rotated && isPieceGrounded(gameRef.current.board, gameRef.current.active)) {
        inputRef.current.pendingRotate = dir;
        inputRef.current.pendingRotateAt = performance.now();
      }
      if (res.rotated) {
        inputRef.current.pendingRotate = 0;
        commitState(res.state);
        const torqueSign = dir === 2 ? 0 : dir;
        if (torqueSign !== 0) {
          fxEngineRef.current?.impulseBoard(
            0,
            0,
            torqueSign * (res.kickIndex > 0 ? 5.2 : 2.1),
            visualRef.current,
          );
        }
        const px = res.state.active.x + 1.5;
        if (res.spinPreview !== 'none') {
          playSfx('spin', { pieceX: px });
        } else if (res.kickIndex > 0) {
          playSfx('rotateKick', { pieceX: px });
        } else {
          playSfx('rotate', { pieceX: px });
        }
      }
    },
    [commitState, playSfx],
  );

  const performHold = useCallback(() => {
    const inp = inputRef.current;
    // Always cancel any active soft-drop / sonic-drop and reset gravity so Hold NEVER drops the current or swapped piece
    inp.down = false;
    inp.gravityAcc = 0;
    inp.lastUiLockTimer = 0;
    inp.wallBouncedDir = 0;

    const res = holdPiece(gameRef.current);
    if (res.held) {
      commitState(res.state);
      playSfx('hold', { pieceX: 1 });
    }
  }, [commitState, playSfx]);

  const performHardDrop = useCallback(() => {
    const cur = gameRef.current;
    if (cur.status !== 'playing') return;

    const originCells = getPieceCells(cur.active);
    const ghostY = getGhostY(cur.board, cur.active);
    const droppedRows = Math.max(0, ghostY - cur.active.y);
    const landedCells = originCells.map((cell) => ({ x: cell.x, y: cell.y + droppedRows }));

    if (droppedRows > 0 && visualRef.current.dropTrail && visualRef.current.fxIntensity !== 'off') {
      const colMap = new Map<number, { fromRow: number; toRow: number }>();
      for (const cell of originCells) {
        const destRow = cell.y + droppedRows;
        const prev = colMap.get(cell.x);
        if (!prev) {
          colMap.set(cell.x, { fromRow: cell.y, toRow: destRow });
        } else {
          colMap.set(cell.x, {
            fromRow: Math.min(prev.fromRow, cell.y),
            toRow: Math.max(prev.toRow, destRow),
          });
        }
      }
      const cols = Array.from(colMap.entries()).map(([x, range]) => ({
        x,
        fromRow: Math.max(START_ROW, range.fromRow),
        toRow: range.toRow,
      }));
      trailSeqRef.current++;
      setDropTrail({ id: trailSeqRef.current, type: cur.active.type, cols });
      fxEngineRef.current?.emitHardDrop(
        cols,
        cur.active.type,
        skinRef.current,
        visualRef.current,
        flowTierRef.current,
      );
      if (trailTimerRef.current !== null) window.clearTimeout(trailTimerRef.current);
      trailTimerRef.current = window.setTimeout(() => {
        setDropTrail(null);
        trailTimerRef.current = null;
      }, 150);
    }

    // Mechanical Lock Flash + crisp downward spring-damper slam on every Hard Drop
    fxEngineRef.current?.emitLockFlash(landedCells, cur.active.type, skinRef.current, visualRef.current);
    fxEngineRef.current?.impulseBoard(0, 145 + Math.min(85, droppedRows * 4.5), 0, visualRef.current);

    const res = hardDrop(cur);
    commitState(res.state);
    handleLockFeedback(res.event, res.state.status, true);
  }, [commitState, handleLockFeedback]);

  const performSoftDropTap = useCallback(() => {
    const cur = gameRef.current;
    if (cur.status !== 'playing') return;
    if (handlingRef.current.sdf >= SDF_INFINITY) {
      const res = sonicDrop(cur);
      if (res.droppedRows > 0) commitState(res.state);
    } else {
      const res = softDrop(cur);
      if (res.moved) commitState(res.state);
    }
  }, [commitState]);

  // 60fps+ requestAnimationFrame simulation & DAS/ARR/SDF/LockDelay engine
  useEffect(() => {
    if (suspended || game.status !== 'playing') return;

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(50, Math.max(0, now - lastTs));
      lastTs = now;

      let cur = gameRef.current;
      if (cur.status !== 'playing') return;

      const cfg = handlingRef.current;
      const inp = inputRef.current;
      let dirty = false;

      inp.elapsedAcc += dt;
      if (inp.elapsedAcc - inp.lastUiElapsed >= 250) {
        inp.lastUiElapsed = inp.elapsedAcc;
        setElapsedMs(inp.elapsedAcc);
      }

      // Passive thruster momentum score tick (scales with active tier, throttled to <= 12.5Hz)
      momentumScoreRef.current += getFlowPassiveScoreRate(flowTierRef.current) * (dt / 1000);
      if (inp.elapsedAcc - lastScoreFlushRef.current >= 80) {
        const nextInt = Math.floor(momentumScoreRef.current);
        if (nextInt !== lastUiScoreRef.current) {
          lastUiScoreRef.current = nextInt;
          lastScoreFlushRef.current = inp.elapsedAcc;
          setMomentumScore(nextInt);
        }
      }

      if (inp.dcdTimer > 0) {
        inp.dcdTimer = Math.max(0, inp.dcdTimer - dt);
      }

      if (inp.activeDir !== 0 && inp.dcdTimer === 0) {
        inp.dasTimer += dt;
        if (inp.dasTimer >= cfg.dasMs) {
          if (cfg.arrMs === 0) {
            let movedAny = false;
            let steps = 0;
            const beforeCells = getPieceCells(cur.active);
            while (steps < ARR0_MAX_STEPS_PER_FRAME) {
              const res = movePiece(cur, inp.activeDir, 0);
              if (!res.moved) break;
              cur = res.state;
              movedAny = true;
              steps++;
            }
            if (movedAny) {
              dirty = true;
              if (steps > 1) {
                fxEngineRef.current?.emitSlideSmear(
                  beforeCells,
                  getPieceCells(cur.active),
                  cur.active.type,
                  skinRef.current,
                  visualRef.current,
                );
              }
              playSfx('move', { pieceX: cur.active.x + 1.5 });
              fxEngineRef.current?.impulseBoard(inp.activeDir * 58, 0, inp.activeDir * 1.1, visualRef.current);
              inp.wallBouncedDir = inp.activeDir;
            } else if (inp.wallBouncedDir !== inp.activeDir) {
              fxEngineRef.current?.impulseBoard(inp.activeDir * 58, 0, inp.activeDir * 1.1, visualRef.current);
              inp.wallBouncedDir = inp.activeDir;
            }
          } else {
            inp.arrTimer += dt;
            let movedAny = false;
            let hitWall = false;
            while (inp.arrTimer >= cfg.arrMs) {
              inp.arrTimer -= cfg.arrMs;
              const res = movePiece(cur, inp.activeDir, 0);
              if (!res.moved) {
                inp.arrTimer = 0;
                hitWall = true;
                break;
              }
              cur = res.state;
              movedAny = true;
            }
            if (movedAny) {
              dirty = true;
              inp.wallBouncedDir = 0;
              playSfx('move', { pieceX: cur.active.x + 1.5 });
            }
            if (hitWall && inp.wallBouncedDir !== inp.activeDir) {
              fxEngineRef.current?.impulseBoard(inp.activeDir * 52, 0, inp.activeDir * 1.0, visualRef.current);
              inp.wallBouncedDir = inp.activeDir;
            }
          }
        }
      } else {
        inp.wallBouncedDir = 0;
      }

      if (inp.down && cfg.sdf >= SDF_INFINITY) {
        const res = sonicDrop(cur);
        if (res.droppedRows > 0) {
          cur = res.state;
          dirty = true;
        }
        // Keep accumulated gravity time intact so releasing soft drop resumes falling immediately
      } else {
        const baseInterval = getGravityMs(cur.level);
        const effInterval = inp.down ? Math.max(8, baseInterval / cfg.sdf) : baseInterval;
        inp.gravityAcc += dt;
        let safety = 0;
        while (inp.gravityAcc >= effInterval && safety < VISIBLE_ROWS) {
          inp.gravityAcc -= effInterval;
          safety++;
          if (inp.down) {
            const res = softDrop(cur);
            if (!res.moved) {
              inp.gravityAcc = 0;
              break;
            }
            cur = res.state;
            dirty = true;
          } else {
            const res = stepGravity(cur);
            if (!res.moved) {
              inp.gravityAcc = 0;
              break;
            }
            cur = res.state;
            dirty = true;
          }
        }
      }

      const preLockPiece = cur.active;
      const lockTick = tickLockDelay(cur, dt);
      if (lockTick.state !== cur) {
        cur = lockTick.state;
        if (lockTick.locked) {
          dirty = true;
          inp.lastUiLockTimer = 0;
          fxEngineRef.current?.emitLockFlash(
            getPieceCells(preLockPiece),
            preLockPiece.type,
            skinRef.current,
            visualRef.current,
          );
          fxEngineRef.current?.impulseBoard(0, 56, 0, visualRef.current);
        } else {
          // Keep exact millisecond precision in gameRef, throttle idle grounded UI bar updates to ~20Hz
          gameRef.current = cur;
          if (Math.abs(cur.lockTimerMs - inp.lastUiLockTimer) >= 48 || cur.lockTimerMs === 0) {
            inp.lastUiLockTimer = cur.lockTimerMs;
            dirty = true;
          }
        }
      }

      if (dirty) {
        commitState(cur);
      }

      if (lockTick.locked) {
        handleLockFeedback(lockTick.event, cur.status, false);
        // Replay a direction / rotate pressed within the last 60ms on the freshly spawned piece
        if (gameRef.current.status === 'playing') {
          const nowMs = performance.now();
          const fresh = gameRef.current;
          if (inp.pendingDir !== 0 && nowMs - inp.pendingDirAt <= INPUT_BUFFER_MS) {
            const dir = inp.pendingDir;
            inp.pendingDir = 0;
            const res = movePiece(fresh, dir, 0);
            if (res.moved) {
              gameRef.current = res.state;
              cur = res.state;
              inputRef.current.wallBouncedDir = 0;
              commitState(res.state);
              playSfx('move', { pieceX: res.state.active.x + 1.5 });
            }
          }
          if (inp.pendingRotate !== 0 && nowMs - inp.pendingRotateAt <= INPUT_BUFFER_MS) {
            const dir = inp.pendingRotate;
            inp.pendingRotate = 0;
            const res = rotatePiece(gameRef.current, dir);
            if (res.rotated) {
              cur = res.state;
              commitState(res.state);
              const px = res.state.active.x + 1.5;
              if (res.spinPreview !== 'none') playSfx('spin', { pieceX: px });
              else if (res.kickIndex > 0) playSfx('rotateKick', { pieceX: px });
              else playSfx('rotate', { pieceX: px });
            }
          }
        }
      }

      if (gameRef.current.status === 'playing') {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [suspended, game.status, commitState, handleLockFeedback, playSfx]);

  // Zero-lag TETR.IO keyboard bindings
  useEffect(() => {
    if (suspended) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;

      // Dispatch strictly by physical hardware e.code so macOS Chinese IME never swallows Hold (C/Shift) or Rotate keys
      const code = e.code;
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowDown' ||
        code === 'ArrowUp' ||
        code === 'Space' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'KeyC' ||
        code === 'KeyZ' ||
        code === 'KeyX' ||
        code === 'KeyA'
      ) {
        e.preventDefault();
      }

      if (e.repeat) return;

      if (code === 'KeyR') {
        e.preventDefault();
        startFreshRun();
        return;
      }

      if (code === 'KeyP' || code === 'Escape') {
        e.preventDefault();
        handleTogglePause();
        return;
      }

      const status = gameRef.current.status;
      if (status === 'gameover') {
        if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          startFreshRun();
        }
        return;
      }
      if (status === 'idle') {
        // Idle: clock stopped, board frozen; the very first gameplay key starts the run and applies itself
        if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          startRunIfIdle();
          return;
        }
        const startsRun =
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'ArrowDown' ||
          code === 'ArrowUp' ||
          code === 'KeyX' ||
          code === 'KeyZ' ||
          code === 'KeyA' ||
          code === 'ShiftLeft' ||
          code === 'ShiftRight' ||
          code === 'KeyC';
        if (!startsRun) return;
        startRunIfIdle();
      }

      if (status === 'paused') {
        if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (document.activeElement instanceof HTMLElement && !isEditableElement(document.activeElement)) {
        document.activeElement.blur();
      }

      const inp = inputRef.current;

      if (code === 'ArrowLeft') {
        inp.left = true;
        inp.activeDir = -1;
        inp.dasTimer = 0;
        inp.arrTimer = 0;
        performHorizontalMove(-1);
      } else if (code === 'ArrowRight') {
        inp.right = true;
        inp.activeDir = 1;
        inp.dasTimer = 0;
        inp.arrTimer = 0;
        performHorizontalMove(1);
      } else if (code === 'ArrowDown') {
        inp.down = true;
        inp.gravityAcc = 0;
        performSoftDropTap();
      } else if (code === 'ArrowUp' || code === 'KeyX') {
        performRotate(1);
      } else if (code === 'KeyZ') {
        performRotate(-1);
      } else if (code === 'KeyA') {
        performRotate(2);
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyC') {
        performHold();
      } else if (code === 'Space') {
        performHardDrop();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const inp = inputRef.current;
      if (code === 'ArrowLeft') {
        inp.left = false;
        if (inp.right) {
          inp.activeDir = 1;
          inp.dasTimer = 0;
          inp.arrTimer = 0;
        } else {
          inp.activeDir = 0;
          inp.dasTimer = 0;
          inp.arrTimer = 0;
        }
      } else if (code === 'ArrowRight') {
        inp.right = false;
        if (inp.left) {
          inp.activeDir = -1;
          inp.dasTimer = 0;
          inp.arrTimer = 0;
        } else {
          inp.activeDir = 0;
          inp.dasTimer = 0;
          inp.arrTimer = 0;
        }
      } else if (code === 'ArrowDown') {
        inp.down = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    suspended,
    startFreshRun,
    startRunIfIdle,
    handleTogglePause,
    performHorizontalMove,
    performSoftDropTap,
    performRotate,
    performHold,
    performHardDrop,
  ]);

  const ghostCells = useMemo(() => {
    if (visual.ghostStyle === 'off' || game.status === 'gameover') return [];
    const ghostY = getGhostY(game.board, game.active);
    if (ghostY === game.active.y) return [];
    return getPieceCells({ ...game.active, y: ghostY }).filter((c) => c.y >= START_ROW);
  }, [game.board, game.active, game.status, visual.ghostStyle]);

  const activeCells = useMemo(() => {
    if (game.status === 'gameover') return [];
    return getPieceCells(game.active).filter((c) => c.y >= START_ROW);
  }, [game.active, game.status]);

  const nextFive = useMemo(() => game.queue.slice(0, NEXT_PREVIEW_COUNT), [game.queue]);
  const grounded = game.status === 'playing' && isPieceGrounded(game.board, game.active);
  const lockRatio = grounded ? Math.min(1, game.lockTimerMs / LOCK_DELAY_MS) : 0;
  const displayBest = Math.max(easter.tetris.highScore, momentumScore);
  const isPlaying = game.status === 'playing';

  const elapsedSec = elapsedMs / 1000;
  const ppsNum = elapsedSec >= 0.2 ? game.piecesPlaced / elapsedSec : 0;
  const apmNum = elapsedSec >= 0.5 ? (game.totalAttack / elapsedSec) * 60 : 0;
  const pps = ppsNum.toFixed(2);
  const apm = apmNum.toFixed(1);
  const app = game.piecesPlaced > 0 ? (game.totalAttack / game.piecesPlaced).toFixed(2) : '0.00';

  const rollingPace = computeRollingPace(paceSamplesRef.current, elapsedMs);
  const prevAutoTier = prevFlowTierRef.current;
  const tierLocked = game.status === 'playing' && elapsedMs < tierProtectUntilRef.current;
  const liveFlow = evaluateFlowTier({
    piecesPlaced: game.piecesPlaced,
    overallApm: apmNum,
    overallPps: ppsNum,
    burstApm: rollingPace.burstApm,
    burstPps: rollingPace.burstPps,
    b2bCount: Math.max(game.b2bCount, game.superCharge),
    combo: game.combo,
    prevTier: prevAutoTier,
    tierLocked,
  });

  const activeFlowTier: FlowTierLevel = flowPreview === 'auto' ? liveFlow.tier : flowPreview;
  const activeFlowDef = getFlowTierDefinition(activeFlowTier);
  const threadDrive =
    flowPreview === 'auto'
      ? liveFlow.drive
      : activeFlowTier > 0
        ? activeFlowDef.minDrive + 6
        : 0;
  const threadDriveQ = Math.max(0, Math.min(100, threadDrive));
  const thrusterFill =
    flowPreview === 'auto'
      ? game.status === 'idle'
        ? 0
        : liveFlow.progress
      : computeFlowTierProgress(
          activeFlowTier,
          activeFlowTier === 0
            ? 6
            : activeFlowTier === FLOW_MAX_TIER
              ? 96
              : activeFlowDef.minDrive + 6,
        );
  flowTierRef.current = activeFlowTier;
  if (flowPreview === 'auto') {
    if (liveFlow.tier > prevAutoTier && game.status === 'playing') {
      tierProtectUntilRef.current = elapsedMs + FLOW_TIER_PROTECT_MS;
    }
    prevFlowTierRef.current = liveFlow.tier;
  }

  // Flow ascension feedback: ONLY a real in-game climb fires (never previews, never downgrades, never restarts)
  useEffect(() => {
    const prevMode = prevFlowModeRef.current;
    if (flowPreview !== 'auto') {
      // Preview mode: silently track and reset, so returning to AUTO never fires a spurious shift
      prevFlowModeRef.current = null;
      return;
    }
    const prev = prevMode;
    prevFlowModeRef.current = activeFlowTier;
    if (prev !== null && activeFlowTier > prev && game.status === 'playing') {
      const def = getFlowTierDefinition(activeFlowTier);
      fxEngineRef.current?.emitTierShift(activeFlowTier, def.accent, def.secondary, visualRef.current);
      playSfx('tierUp', { tier: activeFlowTier });
    }
  }, [activeFlowTier, flowPreview, game.status, playSfx]);

  // Ambient thruster wake on the U-wall: scales with DRIVE while in a real run (preview shows the tier's idle thruster)
  const ambientDrive =
    game.status === 'playing'
      ? flowPreview === 'auto'
        ? liveFlow.drive
        : activeFlowTier > 0
          ? activeFlowDef.minDrive + 8
          : 0
      : 0;
  // Quantize to 1-point steps so ambient thruster intensity updates ~a few times per second, not every frame
  const ambientDriveQ = Math.round(ambientDrive);
  useEffect(() => {
    fxEngineRef.current?.setFlowAmbient(
      ambientDriveQ,
      activeFlowTier,
      activeFlowDef.accent,
      activeFlowDef.secondary,
    );
  }, [ambientDriveQ, activeFlowTier, activeFlowDef.accent, activeFlowDef.secondary]);

  const activeHandlingPresetId = useMemo(() => {
    const found = HANDLING_PRESETS.find(
      (p) =>
        p.config.dasMs === handling.dasMs &&
        p.config.arrMs === handling.arrMs &&
        p.config.sdf === handling.sdf &&
        p.config.dcdMs === handling.dcdMs,
    );
    return found?.id ?? 'custom';
  }, [handling]);

  const activeFxPresetId = useMemo(() => {
    const found = FX_PRESETS.find(
      (p) =>
        p.config.fxIntensity === visual.fxIntensity &&
        p.config.clearParticles === visual.clearParticles &&
        p.config.clearSweep === visual.clearSweep &&
        p.config.specialFx === visual.specialFx &&
        p.config.boardShake === visual.boardShake &&
        p.config.dropTrail === visual.dropTrail &&
        p.config.b2bAura === visual.b2bAura &&
        p.config.ghostStyle === visual.ghostStyle,
    );
    return found?.id ?? 'custom';
  }, [visual]);

  const toggleDrawerTab = (tab: SettingsTab) => {
    setDrawerTab((prev) => (prev === tab ? null : tab));
  };

  const calloutAccent = activeCallout
    ? skin.palette[activeCallout.pieceType].glow
    : 'var(--accent)';

  const boardTechColor = activeBoardTech
    ? skin.palette[activeBoardTech.pieceType].glow
    : 'var(--accent)';

  const holdPieceColor = game.hold ? skin.palette[game.hold].glow : 'var(--border-strong)';
  const nextFirstColor = nextFive[0] ? skin.palette[nextFive[0]].glow : 'var(--accent)';

  const runTSpin = sumTSpinCounts(game.techniques);
  const runAllSpin = sumAllSpinCounts(game.techniques);
  const runTechTotal = sumTechniqueCounts(game.techniques);
  const lifeTSpin = sumTSpinCounts(lifetimeTech);
  const lifeAllSpin = sumAllSpinCounts(lifetimeTech);
  const lifeTechTotal = sumTechniqueCounts(lifetimeTech);

  const handleResetLifetimeStats = () => {
    if (!confirmResetStats) {
      setConfirmResetStats(true);
      if (resetConfirmTimerRef.current !== null) window.clearTimeout(resetConfirmTimerRef.current);
      resetConfirmTimerRef.current = window.setTimeout(() => {
        setConfirmResetStats(false);
        resetConfirmTimerRef.current = null;
      }, 3200);
      return;
    }
    if (resetConfirmTimerRef.current !== null) {
      window.clearTimeout(resetConfirmTimerRef.current);
      resetConfirmTimerRef.current = null;
    }
    setConfirmResetStats(false);
    setLifetimeTech(resetLifetimeTechniqueCounts());
  };

  const displayB2B =
    game.b2bCount >= 0
      ? game.b2bCount
      : activeCallout && activeCallout.b2b >= 1
        ? activeCallout.b2b
        : -1;
  const displayCombo =
    game.combo >= 1
      ? game.combo
      : activeCallout && activeCallout.combo >= 1
        ? activeCallout.combo
        : 0;

  // Stack danger detection: highest occupied visible row within 3 rows of the ceiling
  let topOccupiedRow = TOTAL_ROWS;
  for (let r = 0; r < TOTAL_ROWS; r++) {
    if (game.board[r]?.some((cell) => cell !== null)) {
      topOccupiedRow = r;
      break;
    }
  }
  const isDanger =
    isPlaying && topOccupiedRow <= START_ROW + 2 && game.piecesPlaced > 6;

  const b2bAuraClass =
    visual.b2bAura && visual.fxIntensity !== 'off' && displayB2B >= 1
      ? displayB2B >= 3
        ? ' has-b2b-surge'
        : ' has-b2b-aura'
      : '';

  const arenaEnergyColor = activeBoardTech
    ? boardTechColor
    : activeFlowTier >= 1
      ? activeFlowDef.accent
      : displayB2B >= 3
        ? '#f5b841'
        : displayB2B >= 1
          ? 'var(--status-warn)'
          : skin.palette[game.active.type].glow;

  const activePieceColor =
    skin.renderMode === 'obsidian'
      ? skin.palette[game.active.type].edge
      : skin.palette[game.active.type].base;

  const activePerimeterPath =
    activeCells.length > 0 ? buildExposedPerimeterPath(activeCells, START_ROW) : '';

  return (
    <div
      className={`page-stack page-stack-compact tetris-arena-page${isPlaying ? ' is-playing' : ''}${drawerTab !== null ? ' has-drawer' : ''}`}
    >
      <TetrisArenaBackdrop
        tier={activeFlowTier}
        active={isPlaying || flowPreview !== 'auto'}
        enabled={visual.fxIntensity !== 'off'}
        isSurge={displayB2B >= 3}
        isDanger={isDanger}
        accent={activeFlowDef.accent}
        secondary={activeFlowDef.secondary}
      />

      {/* Top Bar */}
      <div className="section-head section-head-tight tetris-arena-head">
        <div>
          <h1 className="page-title">俄罗斯方块</h1>
        </div>

        <div className="tetris-head-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleTogglePause}
            disabled={game.status === 'gameover'}
          >
            {isPlaying ? (
              <>
                <Pause size={14} strokeWidth={1.5} />
                <span>暂停 (P)</span>
              </>
            ) : (
              <>
                <Play size={14} strokeWidth={1.5} />
                <span>{game.status === 'idle' ? '开始' : '继续 (P)'}</span>
              </>
            )}
          </button>

          <button type="button" className="btn btn-sm" onClick={startFreshRun}>
            <RotateCcw size={14} strokeWidth={1.5} />
            <span>重开 (R)</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm${drawerTab === 'skins' ? ' btn-primary' : ''}`}
            onClick={() => toggleDrawerTab('skins')}
            aria-expanded={drawerTab === 'skins'}
          >
            <Palette size={14} strokeWidth={1.5} />
            <span>皮肤 · {skin.name}</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm${drawerTab === 'audio' ? ' btn-primary' : ''}`}
            onClick={() => toggleDrawerTab('audio')}
            aria-expanded={drawerTab === 'audio'}
          >
            <Music2 size={14} strokeWidth={1.5} />
            <span>音效 · {activeSoundPack.name}</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm${drawerTab === 'fx' ? ' btn-primary' : ''}`}
            onClick={() => toggleDrawerTab('fx')}
            aria-expanded={drawerTab === 'fx'}
          >
            <Sparkles size={14} strokeWidth={1.5} />
            <span>动效</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm${drawerTab === 'handling' ? ' btn-primary' : ''}`}
            onClick={() => toggleDrawerTab('handling')}
            aria-expanded={drawerTab === 'handling'}
          >
            <SlidersHorizontal size={14} strokeWidth={1.5} />
            <span>手感</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setHandling((prev) => ({ ...prev, sfxEnabled: !prev.sfxEnabled }))}
            title={handling.sfxEnabled ? '关闭音效' : '开启音效'}
            aria-label={handling.sfxEnabled ? '关闭音效' : '开启音效'}
          >
            {handling.sfxEnabled ? (
              <Volume2 size={15} strokeWidth={1.5} />
            ) : (
              <VolumeX size={15} strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible 4-Tab Settings Drawer (Skins / Audio / FX / Handling) */}
      {drawerTab !== null && (
        <section className="surface tetris-settings-drawer" aria-label="皮肤、音效、动效与手感设置">
          <div className="tetris-drawer-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'skins'}
              className={`filter-tab${drawerTab === 'skins' ? ' active' : ''}`}
              onClick={() => setDrawerTab('skins')}
            >
              方块皮肤 (6)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'audio'}
              className={`filter-tab${drawerTab === 'audio' ? ' active' : ''}`}
              onClick={() => setDrawerTab('audio')}
            >
              竞技音效包 (5)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'fx'}
              className={`filter-tab${drawerTab === 'fx' ? ' active' : ''}`}
              onClick={() => setDrawerTab('fx')}
            >
              消行与特技动效
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'handling'}
              className={`filter-tab${drawerTab === 'handling' ? ' active' : ''}`}
              onClick={() => setDrawerTab('handling')}
            >
              手感参数 (DAS/ARR/SDF)
            </button>
          </div>

          {drawerTab === 'skins' && (
            <div className="tetris-skin-grid" role="radiogroup" aria-label="选择方块皮肤">
              {BLOCK_SKINS.map((item) => {
                const selected = item.id === visual.skinId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`tetris-skin-card${selected ? ' active' : ''}`}
                    onClick={() => setVisual((prev) => ({ ...prev, skinId: item.id }))}
                  >
                    <div className="tetris-skin-card-head">
                      <span className="tetris-skin-name">{item.name}</span>
                      {selected && <span className="tetris-skin-badge">使用中</span>}
                    </div>
                    <SkinSwatchRow skin={item} />
                    <span className="tetris-skin-tagline">{item.tagline}</span>
                  </button>
                );
              })}
            </div>
          )}

          {drawerTab === 'audio' && (
            <div className="tetris-fx-panel">
              <div className="tetris-audio-top">
                <label className="field tetris-vol-field">
                  <div className="field-row">
                    <span className="field-label">主音量</span>
                    <span className="mono num tetris-param-val">
                      {handling.sfxEnabled ? `${handling.sfxVolume}%` : '已静音'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={handling.sfxVolume}
                    onChange={(e) => {
                      const nextVol = Number(e.target.value);
                      setHandling((prev) => ({
                        ...prev,
                        sfxVolume: nextVol,
                        sfxEnabled: nextVol > 0,
                      }));
                    }}
                  />
                </label>

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    previewSoundPack(
                      handling.soundPack,
                      Math.max(0.25, handling.sfxVolume / 100),
                    )
                  }
                >
                  <Volume2 size={13} strokeWidth={1.5} />
                  <span>试听当前音效</span>
                </button>
              </div>

              <div className="tetris-audio-grid" role="radiogroup" aria-label="选择竞技音效包">
                {SOUND_PACKS.map((pack) => {
                  const selected = pack.id === handling.soundPack;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`tetris-skin-card${selected ? ' active' : ''}`}
                      onClick={() => {
                        setHandling((prev) => ({
                          ...prev,
                          soundPack: pack.id,
                          sfxEnabled: true,
                        }));
                        previewSoundPack(pack.id, Math.max(0.25, handling.sfxVolume / 100));
                      }}
                    >
                      <div className="tetris-skin-card-head">
                        <span className="tetris-skin-name">{pack.name}</span>
                        {selected && <span className="tetris-skin-badge">使用中</span>}
                      </div>
                      <span className="tetris-pack-source mono">{pack.sourceLabel}</span>
                      <span className="tetris-skin-tagline">{pack.tagline}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {drawerTab === 'fx' && (
            <div className="tetris-fx-panel">
              <div className="tetris-handling-head">
                <div className="filter-bar">
                  {FX_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`filter-tab${activeFxPresetId === preset.id ? ' active' : ''}`}
                      onClick={() =>
                        setVisual((prev) => ({
                          ...prev,
                          ...preset.config,
                        }))
                      }
                    >
                      {preset.name} · {preset.desc}
                    </button>
                  ))}
                </div>

                <button type="button" className="btn btn-sm" onClick={triggerFxPreview}>
                  <Sparkles size={13} strokeWidth={1.5} />
                  <span>预览消行与爆发弹出</span>
                </button>
              </div>

              <div className="tetris-fx-rows">
                <div className="tetris-fx-group">
                  <span className="field-label">动效强度</span>
                  <div className="filter-bar">
                    {(
                      [
                        ['off', '关闭'],
                        ['low', '克制'],
                        ['standard', '标准'],
                        ['max', '强反馈'],
                      ] as Array<[FxIntensity, string]>
                    ).map(([val, text]) => (
                      <button
                        key={val}
                        type="button"
                        className={`filter-tab${visual.fxIntensity === val ? ' active' : ''}`}
                        onClick={() => setVisual((prev) => ({ ...prev, fxIntensity: val }))}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tetris-fx-group">
                  <span className="field-label">幽灵块样式</span>
                  <div className="filter-bar">
                    {(
                      [
                        ['tinted', '半透填充'],
                        ['outline', '极简线框'],
                        ['off', '隐藏'],
                      ] as Array<[GhostStyle, string]>
                    ).map(([val, text]) => (
                      <button
                        key={val}
                        type="button"
                        className={`filter-tab${visual.ghostStyle === val ? ' active' : ''}`}
                        onClick={() => setVisual((prev) => ({ ...prev, ghostStyle: val }))}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="tetris-fx-group">
                  <span className="field-label">能量阶段试看（按 APM / PPS 自动进化外框与特效）</span>
                  <div className="filter-bar">
                    <button
                      type="button"
                      className={`filter-tab${flowPreview === 'auto' ? ' active' : ''}`}
                      onClick={() => setFlowPreview('auto')}
                    >
                      自动实时
                    </button>
                    {FLOW_TIERS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`filter-tab${flowPreview === t.level ? ' active' : ''}`}
                        onClick={() => setFlowPreview(t.level)}
                        title={t.tagline}
                      >
                        {t.name}
                        
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="tetris-fx-toggles">
                {(
                  [
                    ['clearSweep', '消行压缩光刃'],
                    ['clearParticles', '发散粒子与流光'],
                    ['specialFx', '特技定格框 & 爆发计数'],
                    ['boardShake', '硬降回弹 & 重击微震'],
                    ['dropTrail', '硬降光轨'],
                    ['b2bAura', 'B2B 边框辉光'],
                    ['showGrid', '显示格线'],
                  ] as const
                ).map(([key, label]) => {
                  const on = visual[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`tetris-toggle-chip${on ? ' active' : ''}`}
                      onClick={() => setVisual((prev) => ({ ...prev, [key]: !prev[key] }))}
                      aria-pressed={on}
                    >
                      <span className="tetris-toggle-dot" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {drawerTab === 'handling' && (
            <>
              <div className="tetris-handling-head">
                <div>
                  <div className="micro-heading" style={{ marginBottom: 2 }}>
                    HANDLING · 竞技手感参数（实时生效并自动保存）
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    低 DAS + 0ms ARR 实现贴墙瞬移，SDF 设 ∞ 瞬落不锁方便接 T-Spin / All-Spin
                  </div>
                </div>

                <div className="filter-bar">
                  {HANDLING_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`filter-tab${activeHandlingPresetId === preset.id ? ' active' : ''}`}
                      onClick={() =>
                        setHandling((prev) => ({
                          ...prev,
                          ...preset.config,
                        }))
                      }
                    >
                      {preset.name} ({preset.desc})
                    </button>
                  ))}
                </div>
              </div>

              <div className="tetris-handling-grid">
                <label className="field">
                  <div className="field-row">
                    <span className="field-label">DAS 首次蓄力延迟</span>
                    <span className="mono num tetris-param-val">{formatMsAsFrames(handling.dasMs)}</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={250}
                    step={1}
                    value={handling.dasMs}
                    onChange={(e) => setHandling((prev) => ({ ...prev, dasMs: Number(e.target.value) }))}
                  />
                </label>

                <label className="field">
                  <div className="field-row">
                    <span className="field-label">ARR 连发间隔</span>
                    <span className="mono num tetris-param-val">
                      {handling.arrMs === 0 ? '0ms (瞬移)' : formatMsAsFrames(handling.arrMs)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={1}
                    value={handling.arrMs}
                    onChange={(e) => setHandling((prev) => ({ ...prev, arrMs: Number(e.target.value) }))}
                  />
                </label>

                <label className="field">
                  <div className="field-row">
                    <span className="field-label">SDF 软降倍率</span>
                    <span className="mono num tetris-param-val">
                      {handling.sdf >= SDF_INFINITY ? '∞ (瞬落不锁)' : `${handling.sdf}×`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={SDF_INFINITY}
                    step={1}
                    value={handling.sdf}
                    onChange={(e) => setHandling((prev) => ({ ...prev, sdf: Number(e.target.value) }))}
                  />
                </label>

                <label className="field">
                  <div className="field-row">
                    <span className="field-label">DCD 落块切蓄延迟</span>
                    <span className="mono num tetris-param-val">{handling.dcdMs}ms</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={1}
                    value={handling.dcdMs}
                    onChange={(e) => setHandling((prev) => ({ ...prev, dcdMs: Number(e.target.value) }))}
                  />
                </label>
              </div>
            </>
          )}
        </section>
      )}

      {/* Main 3-Column High-Tension Esports Arena */}
      <div
        className={`tetris-stage-shell flow-tier-${activeFlowTier}${displayB2B >= 3 ? ' is-surge' : ''}${activeBoardTech ? ' has-tech-flash' : ''}${isDanger ? ' is-danger' : ''}`}
        style={
          {
            '--arena-energy-color': arenaEnergyColor,
            '--flow-accent': activeFlowDef.accent,
            '--flow-secondary': activeFlowDef.secondary,
            '--flow-wall': activeFlowDef.wallColor,
          } as React.CSSProperties
        }
      >
        <div className="tetris-stage">
          {/* Left Rail: Angled HOLD Shoulder Dock + Open Callout Stage + Cockpit Telemetry */}
          <aside className="tetris-rail tetris-rail-left" aria-label="暂存、判定与统计">
            <div
              className={`tetris-hold-dock${!game.canHold ? ' is-used' : ''}`}
              style={{ '--hold-color': holdPieceColor } as React.CSSProperties}
            >
              <div className="tetris-dock-head">
                <span className="tetris-dock-label mono">HOLD</span>
                <span className="tetris-dock-key mono">SHIFT / C</span>
              </div>
              <div className="tetris-hold-stage">
                <PiecePreview type={game.hold} skin={skin} size="lg" muted={!game.canHold} />
              </div>
            </div>

            {/* DRIVE side readout: replaces the old vertical block gauge */}
            <div
              className={`tetris-drive-readout flow-tier-${activeFlowTier}`}
              title={FLOW_TIERS.slice(1)
                .map((t) => `${t.name} ${t.minDrive}`)
                .join(' · ')}
            >
              <span className="tetris-drive-tier">{activeFlowDef.name}</span>
              <span className="tetris-drive-value mono num">
                {flowPreview !== 'auto' ? 'PREVIEW' : Math.round(threadDriveQ)}
              </span>
            </div>

            {/* Open Frameless Callout Stage (Fixed-height slots keep left rail stationary) */}
            <div className="tetris-callout-zone" aria-live="polite">
              <div className="tetris-callout-slot tetris-callout-slot-b2b">
                {displayB2B >= 1 && (
                  <div
                    key={`b2b-${displayB2B}`}
                    className={`tetris-b2b-banner${displayB2B >= 3 ? ' is-surge' : ''}`}
                  >
                    <div className="tetris-b2b-inner">
                      <div className="tetris-b2b-head">
                        <span className="tetris-b2b-label mono">BACK-TO-BACK</span>
                        <span className="tetris-b2b-bonus mono num">
                          +{computeTetrioB2BBonus(displayB2B)}
                        </span>
                      </div>
                      <div className="tetris-b2b-body">
                        <span className="tetris-b2b-count mono num">×{displayB2B}</span>
                        <span className="tetris-b2b-tier mono">
                          {displayB2B >= 8 ? 'OVERDRIVE' : displayB2B >= 3 ? 'SURGE' : 'CHAIN'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {displayB2B === 0 && (
                  <div className="tetris-b2b-ready mono">
                    <span>B2B READY</span>
                    <span className="tetris-b2b-ready-hint">SPIN / QUAD</span>
                  </div>
                )}

                {b2bBrokenAt > 0 && displayB2B === -1 && (
                  <div key={b2bBrokenAt} className="tetris-b2b-broken mono">
                    B2B BROKEN
                  </div>
                )}
              </div>

              <div className="tetris-callout-slot tetris-callout-slot-combo">
                {displayCombo >= 1 && (
                  <div key={`combo-${displayCombo}`} className="tetris-combo-banner">
                    <div className="tetris-combo-row">
                      <span className="tetris-combo-label mono">COMBO</span>
                      <span className="tetris-combo-count mono num">×{displayCombo}</span>
                    </div>
                    <div className="tetris-combo-meter" aria-hidden="true">
                      <div
                        className="tetris-combo-meter-fill"
                        style={{ width: `${Math.min(100, 22 + displayCombo * 14)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="tetris-callout-slot tetris-callout-slot-clear">
                {activeCallout && (
                  <div
                    key={activeCallout.id}
                    className={`tetris-callout-float${isTechniqueEvent(activeCallout) ? ' is-big' : ''}`}
                    style={{ '--callout-color': calloutAccent } as React.CSSProperties}
                  >
                    {(activeCallout.b2b >= 1 || (activeCallout.chargeBurst ?? 0) > 0 || activeCallout.attack > 0) && (
                      <div className="tetris-callout-top mono num">
                        {(activeCallout.chargeBurst ?? 0) > 0 ? (
                          <span className="tetris-callout-b2b">
                            SURGE ×{activeCallout.chargeBurst}
                          </span>
                        ) : (
                          activeCallout.b2b >= 1 && (
                            <span className="tetris-callout-b2b">
                              B2B ×{activeCallout.b2b}
                              {activeCallout.b2bBonus > 0 ? ` (+${activeCallout.b2bBonus})` : ''}
                            </span>
                          )
                        )}
                        {activeCallout.attack > 0 && (
                          <span className="tetris-callout-atk">+{activeCallout.attack} ATK</span>
                        )}
                      </div>
                    )}

                    <div className="tetris-callout-title">
                      {activeCallout.allClear &&
                      activeCallout.spin === 'none' &&
                      activeCallout.lines < 4
                        ? 'ALL CLEAR'
                        : activeCallout.label}
                    </div>

                    <div className="tetris-callout-rule" aria-hidden="true" />

                    <div className="tetris-callout-meta mono num">
                      {activeCallout.allClear && (
                        <span className="tetris-callout-pc">ALL CLEAR · +5</span>
                      )}
                      <span>+{activeCallout.points.toLocaleString('en-US')}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Open Cockpit Telemetry HUD (No Boxy Card Chrome) */}
            <div className="tetris-telemetry-hud">
              <div className="tetris-kpi-pair">
                <div className="tetris-kpi-cell">
                  <div className="tetris-hud-cap mono">APM</div>
                  <div className="mono num tetris-kpi-hero is-accent">{apm}</div>
                </div>
                <div className="tetris-kpi-sep" aria-hidden="true" />
                <div className="tetris-kpi-cell">
                  <div className="tetris-hud-cap mono">PPS</div>
                  <div className="mono num tetris-kpi-hero">{pps}</div>
                </div>
              </div>

              <div className="tetris-kpi-trio">
                <div>
                  <div className="tetris-hud-cap mono">ATK</div>
                  <div className="mono num tetris-metric-md">{game.totalAttack}</div>
                </div>
                <div>
                  <div className="tetris-hud-cap mono">APP</div>
                  <div className="mono num tetris-metric-md">{app}</div>
                </div>
                <div>
                  <div className="tetris-hud-cap mono">SPIKE</div>
                  <div className="mono num tetris-metric-md">+{game.maxAttack}</div>
                </div>
              </div>

              <div className="tetris-metric-divider" />

              <div className="tetris-metric-row">
                <span className="tetris-hud-cap mono">SCORE</span>
                <span className="mono num tetris-metric-md">
                  {momentumScore.toLocaleString('en-US')}
                </span>
              </div>
              <div className="tetris-metric-row">
                <span className="tetris-hud-cap mono">BEST</span>
                <span className="mono num tetris-metric-accent">
                  {displayBest.toLocaleString('en-US')}
                </span>
              </div>

              <div className="tetris-kpi-trio">
                <div>
                  <div className="tetris-hud-cap mono">LINES</div>
                  <div className="mono num tetris-metric-sm">{game.lines}</div>
                </div>
                <div>
                  <div className="tetris-hud-cap mono">LV</div>
                  <div className="mono num tetris-metric-sm">{game.level}</div>
                </div>
                <div>
                  <div className="tetris-hud-cap mono">TIME</div>
                  <div className="mono num tetris-metric-sm">{formatElapsed(elapsedMs)}</div>
                </div>
              </div>

              <div className="tetris-metric-divider" />

              <div className="tetris-breakdown-head">
                <span className="tetris-hud-cap mono">TECH</span>
                <span className="tetris-breakdown-colhint mono">本局 / 总计</span>
              </div>

              <div className="tetris-breakdown-grid mono num">
                <span>
                  T-Spin{' '}
                  <b>
                    {runTSpin}
                    <i className="tetris-breakdown-life">/{lifeTSpin}</i>
                  </b>
                </span>
                <span>
                  All-Spin{' '}
                  <b>
                    {runAllSpin}
                    <i className="tetris-breakdown-life">/{lifeAllSpin}</i>
                  </b>
                </span>
                <span>
                  Quad{' '}
                  <b>
                    {game.techniques.quad}
                    <i className="tetris-breakdown-life">/{lifetimeTech.quad}</i>
                  </b>
                </span>
                <span>
                  PC{' '}
                  <b>
                    {game.techniques.allClear}
                    <i className="tetris-breakdown-life">/{lifetimeTech.allClear}</i>
                  </b>
                </span>
                <span>Max B2B <b>{game.maxB2B}</b></span>
                <span>Charge <b>{game.superCharge}</b></span>
                <span>Max REN <b>{game.maxCombo}</b></span>
              </div>
            </div>
          </aside>

          {/* Center: Illuminated Monolith Playfield + Kinetic Backdrop + Optical Canvas FX */}
          <section className="tetris-center-col" aria-label="游戏棋盘">
            <div
              ref={boardFrameRef}
              className={`tetris-board-frame flow-tier-${activeFlowTier}${b2bAuraClass}${activeBoardTech ? ' has-tech-ring' : ''}`}
              style={{ '--board-fx-color': boardFxColor } as React.CSSProperties}
            >
              <span className="tetris-corner-bracket tl" aria-hidden="true" />
              <span className="tetris-corner-bracket tr" aria-hidden="true" />
              <span className="tetris-corner-bracket bl" aria-hidden="true" />
              <span className="tetris-corner-bracket br" aria-hidden="true" />
              {activeFlowTier >= 7 && (
                <span className="tetris-overdrive-badge" aria-hidden="true">
                  {activeFlowDef.name}
                </span>
              )}

              <div
                className={`tetris-arena-board${b2bAuraClass}${isDanger ? ' is-danger' : ''}`}
                style={{ '--board-fx-color': boardFxColor } as React.CSSProperties}
              >
                {/* Clean perimeter-only piece-colored edge aura on techniques (zero center-board text blocking sightlines) */}
                {activeBoardTech && visual.fxIntensity !== 'off' && visual.specialFx && (
                  <div
                    key={activeBoardTech.id}
                    className={`tetris-board-tech-aura${activeBoardTech.allClear ? ' is-allclear' : ''}`}
                    style={{ '--tech-color': boardTechColor } as React.CSSProperties}
                    aria-hidden="true"
                  />
                )}

                <svg
                  className="tetris-svg"
                  viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
                  role="img"
                  aria-label={`当前得分 ${momentumScore}，总攻击 ${game.totalAttack}，APM ${apm}`}
                >
                  <LockedBoardLayer board={game.board} skin={skin} showGrid={visual.showGrid} />

                  {/* Hard drop beam trail */}
                  {dropTrail && (
                    <g key={dropTrail.id} className="tetris-drop-trail">
                      <defs>
                        <linearGradient id="tetrisTrailGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={skin.palette[dropTrail.type].glow} stopOpacity="0" />
                          <stop offset="100%" stopColor={skin.palette[dropTrail.type].glow} stopOpacity="0.3" />
                        </linearGradient>
                      </defs>
                      {dropTrail.cols.map((col) => {
                        const y1 = (col.fromRow - START_ROW) * CELL_SIZE;
                        const y2 = (col.toRow - START_ROW + 1) * CELL_SIZE;
                        return (
                          <rect
                            key={col.x}
                            x={col.x * CELL_SIZE + 1}
                            y={y1}
                            width={CELL_SIZE - 2}
                            height={Math.max(0, y2 - y1)}
                            fill="url(#tetrisTrailGrad)"
                          />
                        );
                      })}
                    </g>
                  )}

                  {/* Precision corner-tick Ghost landing piece (zero clunky dashed wireframe) */}
                  {ghostCells.map((c, idx) => {
                    const x = c.x * CELL_SIZE;
                    const y = (c.y - START_ROW) * CELL_SIZE;
                    const tick = 5.5;
                    const cornerPath = [
                      `M${x + 1} ${y + 1 + tick}V${y + 1}H${x + 1 + tick}`,
                      `M${x + CELL_SIZE - 1 - tick} ${y + 1}H${x + CELL_SIZE - 1}V${y + 1 + tick}`,
                      `M${x + CELL_SIZE - 1} ${y + CELL_SIZE - 1 - tick}V${y + CELL_SIZE - 1}H${x + CELL_SIZE - 1 - tick}`,
                      `M${x + 1 + tick} ${y + CELL_SIZE - 1}H${x + 1}V${y + CELL_SIZE - 1 - tick}`,
                    ].join('');
                    return (
                      <g key={`g-${idx}`}>
                        {visual.ghostStyle === 'tinted' && (
                          <rect
                            x={x + 0.5}
                            y={y + 0.5}
                            width={CELL_SIZE - 1}
                            height={CELL_SIZE - 1}
                            fill={activePieceColor}
                            fillOpacity={0.11}
                          />
                        )}
                        <path
                          d={cornerPath}
                          fill="none"
                          stroke={activePieceColor}
                          strokeOpacity={visual.ghostStyle === 'outline' ? 0.82 : 0.58}
                          strokeWidth="1.4"
                        />
                      </g>
                    );
                  })}

                  {/* Active falling piece (brighter luminance + crisp outer silhouette) */}
                  {activeCells.map((c, idx) => (
                    <StyledBlockCell
                      key={`a-${idx}`}
                      x={c.x * CELL_SIZE}
                      y={(c.y - START_ROW) * CELL_SIZE}
                      size={CELL_SIZE}
                      type={game.active.type}
                      skin={skin}
                      opacity={grounded ? 1 - lockRatio * 0.24 : 1}
                    />
                  ))}
                  {activePerimeterPath && (
                    <path
                      d={activePerimeterPath}
                      fill="none"
                      stroke="rgba(255,255,255,0.44)"
                      strokeWidth="1.2"
                      opacity={grounded ? 1 - lockRatio * 0.45 : 0.9}
                    />
                  )}
                </svg>

                {/* 60fps Optical Luminous Canvas Layer */}
                <canvas ref={fxCanvasRef} className="tetris-fx-canvas" aria-hidden="true" />

                {/* Raw Massive Kinetic Spike Damage Numbers (No Pill Tag) */}
                {spikePopups.map((sp) => {
                  const tier = sp.total >= 9 ? 'xl' : sp.total >= 4 ? 'lg' : 'md';
                  const numColor =
                    sp.total >= 9 ? '#f5cf6b' : sp.total >= 4 ? sp.accent : '#ffffff';
                  return (
                    <div
                      key={sp.id}
                      className={`tetris-spike-popup tier-${tier}`}
                      style={
                        {
                          left: `${sp.leftPct}%`,
                          top: `${sp.topPct}%`,
                          '--spike-tilt': `${sp.tiltDeg}deg`,
                          '--spike-glow': numColor,
                        } as React.CSSProperties
                      }
                      aria-hidden="true"
                    >
                      <span className="tetris-spike-num mono num" style={{ color: numColor }}>
                        {sp.total}
                      </span>
                    </div>
                  );
                })}

                {/* Paused / Game Over Overlay */}
                {!isPlaying && game.status !== 'idle' && (
                  <div className="tetris-overlay">
                    <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)' }}>
                      {game.status === 'paused' ? '已暂停' : '本局结束'}
                    </div>
                    {game.status === 'gameover' && (
                      <div className="mono num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        APM {apm} · PPS {pps} · ATK {game.totalAttack} · 得分 {momentumScore.toLocaleString('en-US')}
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={game.status === 'paused' ? handleTogglePause : startFreshRun}
                    >
                      {game.status === 'paused' ? (
                        <>
                          <Play size={14} strokeWidth={1.5} />
                          <span>继续</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw size={14} strokeWidth={1.5} />
                          <span>再来一局 (R)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Wing Thruster Gauge with centered bent score cradle & floating +x pops */}
            <DriveWingGauge
              fill={thrusterFill}
              tier={activeFlowTier}
              live={game.status === 'playing'}
              score={momentumScore}
              multiplier={activeFlowDef.scoreMultiplier}
              scorePops={scorePops}
            />
          </section>

          {/* Right Rail: Angled NEXT-1 Hero Dock + Open NEXT 2-5 Cascade + Quiet Keymap */}
          <aside className="tetris-rail tetris-rail-right" aria-label="后续方块与键位说明">
            <div
              className="tetris-next-hero"
              style={{ '--next-color': nextFirstColor } as React.CSSProperties}
            >
              <div className="tetris-dock-head">
                <span className="tetris-dock-label mono">NEXT</span>
                <span className="tetris-dock-key mono">7-BAG</span>
              </div>
              <div className="tetris-next-hero-stage">
                {nextFive[0] && <PiecePreview type={nextFive[0]} skin={skin} size="lg" />}
              </div>
            </div>

            <div className="tetris-next-cascade">
              {nextFive.slice(1).map((type, idx) => (
                <div key={`${idx + 1}-${type}`} className="tetris-next-row">
                  <span className="mono tetris-next-idx">0{idx + 2}</span>
                  <PiecePreview type={type} skin={skin} size="sm" />
                </div>
              ))}
            </div>

            {/* Quiet Frameless Keybindings Legend */}
            <div className="tetris-keymap-hud">
              <div className="tetris-hud-cap mono" style={{ marginBottom: 8 }}>
                CONTROLS
              </div>
              <div className="tetris-keymap-list">
                <div className="tetris-key-row">
                  <span>左右移动</span>
                  <span className="kbd">← →</span>
                </div>
                <div className="tetris-key-row">
                  <span>软降 (SDF)</span>
                  <span className="kbd">↓</span>
                </div>
                <div className="tetris-key-row">
                  <span>硬降落锁</span>
                  <span className="kbd">Space</span>
                </div>
                <div className="tetris-key-row">
                  <span>顺时针旋转</span>
                  <span className="kbd">↑ / X</span>
                </div>
                <div className="tetris-key-row">
                  <span>逆时针旋转</span>
                  <span className="kbd">Z</span>
                </div>
                <div className="tetris-key-row">
                  <span>180° 翻转</span>
                  <span className="kbd">A</span>
                </div>
                <div className="tetris-key-row">
                  <span>暂存 (Hold)</span>
                  <span className="kbd">Shift / C</span>
                </div>
                <div className="tetris-key-row">
                  <span>重开 / 暂停</span>
                  <span className="kbd">R / P</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Per-Run & Lifetime Technique Statistics */}
      <section className="surface tetris-tech-stats-card" aria-label="技巧统计">
        <div className="tetris-tech-stats-head">
          <div className="tetris-tech-stats-title-wrap">
            <span className="micro-heading" style={{ marginBottom: 0 }}>
              技巧统计 · TECHNIQUE STATS
            </span>
            <div className="tetris-tech-totals mono num">
              <span className="tetris-tech-total-pill is-run">
                本局合计 <b>{runTechTotal}</b>
              </span>
              <span className="tetris-tech-total-pill">
                历史总计 <b>{lifeTechTotal}</b>
              </span>
            </div>
          </div>

          <button
            type="button"
            className={`btn btn-sm tetris-tech-reset-btn${confirmResetStats ? ' is-confirm' : ''}`}
            onClick={handleResetLifetimeStats}
            disabled={lifeTechTotal === 0 && !confirmResetStats}
          >
            {confirmResetStats ? '确认清空历史总计？' : '清空历史总计'}
          </button>
        </div>

        <div className="tetris-tech-grid">
          {TECHNIQUE_DEFINITIONS.map((def) => {
            const runVal = game.techniques[def.key];
            const totalVal = lifetimeTech[def.key];
            const itemColor = def.pieceType ? skin.palette[def.pieceType].glow : '#f5cf6b';
            const justHit = lastHitTech.keys.includes(def.key);
            return (
              <div
                key={justHit ? `${def.key}-${lastHitTech.seq}` : def.key}
                className={`tetris-tech-item${runVal > 0 ? ' has-run' : ''}${justHit ? ' is-hit' : ''}`}
                style={{ '--item-color': itemColor } as React.CSSProperties}
              >
                <div className="tetris-tech-item-info">
                  <span className="tetris-tech-swatch" aria-hidden="true" />
                  <div className="tetris-tech-names">
                    <span className="tetris-tech-label mono">{def.label}</span>
                    <span className="tetris-tech-zh">{def.zhLabel}</span>
                  </div>
                </div>

                <div className="tetris-tech-counts mono num">
                  <div className="tetris-tech-count-col">
                    <span className="tetris-tech-count-cap">本局</span>
                    <strong className="tetris-tech-count-run">{runVal}</strong>
                  </div>
                  <span className="tetris-tech-count-sep" aria-hidden="true">
                    /
                  </span>
                  <div className="tetris-tech-count-col">
                    <span className="tetris-tech-count-cap">总计</span>
                    <span className="tetris-tech-count-life">{totalVal}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Compact Touch Gamepad (Mobile / Narrow Viewports) */}
      <div className="tetris-touch-pad tetris-touch-arena" aria-label="触控操作键">
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={() => performHorizontalMove(-1)}
          disabled={!isPlaying}
          aria-label="左移"
        >
          <ArrowLeft size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={() => performHorizontalMove(1)}
          disabled={!isPlaying}
          aria-label="右移"
        >
          <ArrowRight size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={performSoftDropTap}
          disabled={!isPlaying}
          aria-label="软降"
        >
          <ArrowDown size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={performHardDrop}
          disabled={!isPlaying}
          aria-label="硬降"
        >
          <ArrowDownToLine size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={() => performRotate(-1)}
          disabled={!isPlaying}
          aria-label="逆时针旋转"
        >
          <RotateCcw size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={() => performRotate(1)}
          disabled={!isPlaying}
          aria-label="顺时针旋转"
        >
          <RotateCw size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={() => performRotate(2)}
          disabled={!isPlaying}
          aria-label="180度旋转"
        >
          <RefreshCw size={15} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="tetris-touch-btn"
          onClick={performHold}
          disabled={!isPlaying || !game.canHold}
          aria-label="暂存方块"
        >
          <Repeat2 size={16} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
