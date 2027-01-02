import type { ClearCallout, TetrominoType } from './tetrisEngine';
import { getFlowTierDefinition, type FlowTierLevel } from './tetrisFlow';
import {
  resolvePieceCanvasColor,
  type BlockSkinDefinition,
  type TetrisVisualConfig,
} from './tetrisSkins';

interface LockFlashFx {
  cells: Array<{ x: number; y: number }>;
  color: string;
  age: number;
  life: number;
}

interface RowCleaveFx {
  y: number;
  height: number;
  accentColor: string;
  cellColors: Array<string | null>;
  age: number;
  delay: number;
  life: number;
  strong: boolean;
  centerX: number;
}

interface LightRibbon {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  thickness: number;
  color: string;
  age: number;
  life: number;
  whiteCore: boolean;
}

/** High-tension outward-radiating kinetic light spear oriented strictly along its 2D velocity vector. */
interface RadialSpear {
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: number;
  baseLen: number;
  velStretch: number;
  thickness: number;
  color: string;
  age: number;
  life: number;
  whiteCore: boolean;
}

/** Outward-shattering spinning angular energy shard with zero gravity droop. */
interface RadialShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: number;
  size: number;
  aspect: number;
  angle: number;
  vAngle: number;
  color: string;
  age: number;
  life: number;
  hollow: boolean;
}

interface GlintMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  life: number;
  phase: number;
}

interface ShockwaveFx {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  age: number;
  delay: number;
  life: number;
  heavy: boolean;
  rotation: number;
  shape: 'diamond' | 'rect' | 'octagon';
}

interface SpinSlashFx {
  x: number;
  y: number;
  baseSize: number;
  color: string;
  age: number;
  life: number;
  heavy: boolean;
  angle: number;
  cross: boolean;
  chromaticSplit?: boolean;
}

interface StarFlareFx {
  x: number;
  y: number;
  maxLen: number;
  color: string;
  age: number;
  life: number;
  spokes: number;
  spinSpeed: number;
}

interface VerticalPillarFx {
  x: number;
  width: number;
  bottomY: number;
  color: string;
  age: number;
  life: number;
}

interface ZigzagBoltFx {
  x: number;
  y: number;
  polarity: 1 | -1; // 1 = S-stepped, -1 = Z-stepped
  color: string;
  age: number;
  life: number;
}

interface HookBeamFx {
  x: number;
  y: number;
  dir: 1 | -1; // 1 = L-right hook, -1 = J-left hook
  color: string;
  age: number;
  life: number;
}

interface RailgunFx {
  x: number;
  y: number;
  color: string;
  age: number;
  life: number;
}

interface EdgeRailFlash {
  y: number;
  height: number;
  color: string;
  age: number;
  life: number;
  fullWall: boolean;
  /** 0 = generic clear surge, 1 = Flow tier ascend (energy climbs the U-wall, no outward burst) */
  tierTrace?: number;
}

/** Rising Chevron Wake — soft V chevrons climbing the playfield on a Flow tier ascension. */
interface TierChevron {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  color: string;
  age: number;
  life: number;
}

/** Horizontal smear left behind by an instant ARR-0 wall shift. */
interface SlideSmear {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  age: number;
  life: number;
}

/** Additive U-wall pulse replacing the old animated CSS box-shadow on clears. */
interface FramePulse {
  color: string;
  strength: number; // 0..1.3
  age: number;
  life: number;
}

/** Directional piece-colored board illumination burst. */
interface BoardFlashFx {
  color: string;
  peakAlpha: number;
  age: number;
  life: number;
  originY: number;
}

/** All-clear dual plasma curtain sweep. */
interface ScanlineWipe {
  color: string;
  age: number;
  life: number;
}

/** Landing-seam glint at the bottom of a hard-dropped piece. */
interface HardDropGlint {
  x: number;
  y: number;
  width: number;
  color: string;
  age: number;
  life: number;
}

/** Thruster exhaust spark ejected outward from the U-wall; intensity follows DRIVE. */
interface ThrusterSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: number;
  size: number;
  color: string;
  age: number;
  life: number;
  whiteCore: boolean;
}

type RadialAngleMode = 'full' | 'horizontal-fan' | 'upward-fan' | 'x-bias' | 'hook-dir';

export interface HardDropColumnRange {
  x: number;
  fromRow: number;
  toRow: number;
}

function drawTaperedBlade(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  halfThick: number,
): void {
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const nx = (-dy / len) * halfThick;
  const ny = (dx / len) * halfThick;
  ctx.beginPath();
  ctx.moveTo(-dx, -dy);
  ctx.lineTo(nx, ny);
  ctx.lineTo(dx, dy);
  ctx.lineTo(-nx, -ny);
  ctx.closePath();
  ctx.fill();
}

/**
 * Zero-shadowBlur 60fps Canvas 2D FX engine + shared 2D Spring-Damper board physics.
 * Renders an expanded bleed arena around the playfield so outward-radiating spears,
 * shards, shockwaves, and slash tips burst past the U-wall while interior row/lock FX
 * remain crisply clipped inside the matrix.
 */
export class TetrisFxEngine {
  private ctx: CanvasRenderingContext2D | null = null;
  private boardEl: HTMLElement | null = null;
  private width = 320;
  private height = 704;
  private bleedX = 160;
  private bleedY = 88;
  private cellSize = 32;
  private startRow = 2;

  // Shared 2D spring-damper physics state for tactile directional Board Bounce
  private spX = 0;
  private spY = 0;
  private spRot = 0;
  private spVx = 0;
  private spVy = 0;
  private spVRot = 0;
  private springActive = false;

  // High-frequency trauma shake layered over spring recoil (pure GPU transform)
  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeTimeLeft = 0;
  private shakePhase = 0;

  private lockFlashes: LockFlashFx[] = [];
  private cleaves: RowCleaveFx[] = [];
  private ribbons: LightRibbon[] = [];
  private radialSpears: RadialSpear[] = [];
  private radialShards: RadialShard[] = [];
  private motes: GlintMote[] = [];
  private shockwaves: ShockwaveFx[] = [];
  private slashes: SpinSlashFx[] = [];
  private starFlares: StarFlareFx[] = [];
  private pillars: VerticalPillarFx[] = [];
  private zigzags: ZigzagBoltFx[] = [];
  private hooks: HookBeamFx[] = [];
  private railguns: RailgunFx[] = [];
  private railFlashes: EdgeRailFlash[] = [];
  private boardFlashes: BoardFlashFx[] = [];
  private scanlines: ScanlineWipe[] = [];
  private dropGlints: HardDropGlint[] = [];
  private tierChevrons: TierChevron[] = [];
  private thrusterSparks: ThrusterSpark[] = [];
  private slideSmears: SlideSmear[] = [];
  private framePulses: FramePulse[] = [];
  private ambientTier: FlowTierLevel = 0;
  private ambientColors: [string, string] = ['#38bdf8', '#7dd3fc'];
  private ambientDrive = 0;
  private thrusterAccum = 0;
  private wallFlowPhase = 0;

  private rafId = 0;
  private lastTs = 0;

  attach(
    canvas: HTMLCanvasElement | null,
    boardWidth: number,
    boardHeight: number,
    cellSize: number,
    startRow: number,
    quality: 'low' | 'standard' | 'max' | 'off' = 'standard',
  ): void {
    this.width = boardWidth;
    this.height = boardHeight;
    // Matches CSS .tetris-fx-canvas { left: -50%; width: 200%; top: -12.5%; height: 125%; }
    this.bleedX = Math.round(boardWidth * 0.5);
    this.bleedY = Math.round(boardHeight * 0.125);
    this.cellSize = cellSize;
    this.startRow = startRow;

    if (!canvas) {
      this.ctx = null;
      this.stop();
      return;
    }

    const totalW = boardWidth + this.bleedX * 2;
    const totalH = boardHeight + this.bleedY * 2;
    const dprCap = quality === 'low' || quality === 'off' ? 1 : quality === 'max' ? 2 : 1.5;
    const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
    canvas.width = Math.round(totalW * dpr);
    canvas.height = Math.round(totalH * dpr);
    const ctx = canvas.getContext('2d', { alpha: true });
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, this.bleedX * dpr, this.bleedY * dpr);
    }
    this.ctx = ctx;
  }

  attachBoardElement(el: HTMLElement | null): void {
    this.boardEl = el;
    if (!el) {
      this.resetSpring();
    }
  }

  impulseBoard(
    vx: number,
    vy: number,
    vRot: number,
    visual: TetrisVisualConfig,
  ): void {
    if (!this.boardEl || !visual.boardShake || visual.fxIntensity === 'off') return;
    const scale =
      visual.fxIntensity === 'low' ? 0.55 : visual.fxIntensity === 'max' ? 1.35 : 1;
    this.spVx += vx * scale;
    this.spVy += vy * scale;
    this.spVRot += vRot * scale;
    this.springActive = true;
    this.ensureRunning();
  }

  /** Short high-frequency decaying tremor layered over spring recoil (pure transform). */
  shakeBoard(
    intensity: number,
    durationMs: number,
    visual: TetrisVisualConfig,
  ): void {
    if (!this.boardEl || !visual.boardShake || visual.fxIntensity === 'off' || intensity <= 0) return;
    const scale =
      visual.fxIntensity === 'low' ? 0.55 : visual.fxIntensity === 'max' ? 1.35 : 1;
    const scaled = intensity * scale;
    this.shakeIntensity = Math.max(this.shakeIntensity * 0.7, scaled);
    this.shakeDuration = Math.max(this.shakeTimeLeft, durationMs);
    this.shakeTimeLeft = this.shakeDuration;
    this.springActive = true;
    this.ensureRunning();
  }

  private resetSpring(): void {
    this.spX = 0;
    this.spY = 0;
    this.spRot = 0;
    this.spVx = 0;
    this.spVy = 0;
    this.spVRot = 0;
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    this.shakeTimeLeft = 0;
    this.springActive = false;
    if (this.boardEl) {
      this.boardEl.style.transform = '';
    }
  }

  clear(): void {
    this.lockFlashes = [];
    this.cleaves = [];
    this.ribbons = [];
    this.radialSpears = [];
    this.radialShards = [];
    this.motes = [];
    this.shockwaves = [];
    this.slashes = [];
    this.starFlares = [];
    this.pillars = [];
    this.zigzags = [];
    this.hooks = [];
    this.railguns = [];
    this.railFlashes = [];
    this.boardFlashes = [];
    this.scanlines = [];
    this.dropGlints = [];
    this.tierChevrons = [];
    this.thrusterSparks = [];
    this.slideSmears = [];
    this.framePulses = [];
    this.resetSpring();
    if (this.ctx) {
      this.ctx.clearRect(
        -this.bleedX,
        -this.bleedY,
        this.width + this.bleedX * 2,
        this.height + this.bleedY * 2,
      );
    }
    this.stop();
  }

  destroy(): void {
    this.clear();
    this.ctx = null;
    this.boardEl = null;
  }

  /** Softly fades particles approaching the outer bleed canvas boundary to prevent any hard edge cutoff. */
  private edgeFade(x: number, y: number): number {
    const padX = 34;
    const padY = 24;
    const dLeft = x + this.bleedX;
    const dRight = this.width + this.bleedX - x;
    const dTop = y + this.bleedY;
    const dBottom = this.height + this.bleedY - y;
    const fx = Math.min(1, Math.max(0, Math.min(dLeft, dRight) / padX));
    const fy = Math.min(1, Math.max(0, Math.min(dTop, dBottom) / padY));
    return fx * fy;
  }

  /**
   * Stratified outward radial emitter for high-tension velocity spears & spinning shards.
   * Uses stratified angular distribution to avoid clumping and deliver explosive outward geometry.
   */
  private spawnRadialBurst(opts: {
    originX: number;
    originY: number;
    spearCount: number;
    shardCount: number;
    minSpeed: number;
    maxSpeed: number;
    baseLen: number;
    thickness: number;
    color: string;
    altColor?: string | null;
    angleMode: RadialAngleMode;
    dirSign?: 1 | -1;
    lifeMin?: number;
    lifeMax?: number;
    drag?: number;
  }): void {
    const {
      originX,
      originY,
      spearCount,
      shardCount,
      minSpeed,
      maxSpeed,
      baseLen,
      thickness,
      color,
      altColor = null,
      angleMode,
      dirSign = 1,
      lifeMin = 290,
      lifeMax = 520,
      drag = 4.6,
    } = opts;

    const pickAngle = (idx: number, total: number): number => {
      const u = (idx + 0.15 + Math.random() * 0.7) / Math.max(1, total);
      if (angleMode === 'horizontal-fan') {
        // Split cleanly into dramatic left & right outward cones (-46deg..+46deg & 134deg..226deg)
        const goRight = idx % 2 === 0;
        const spread = ((idx / Math.max(1, total)) * 2 - 1) * 0.82 + (Math.random() - 0.5) * 0.24;
        return goRight ? spread : Math.PI - spread;
      }
      if (angleMode === 'upward-fan') {
        // Erupt outward sideways & upward past the open top U-wall
        return -Math.PI * 0.08 - u * Math.PI * 0.84 + (Math.random() - 0.5) * 0.16;
      }
      if (angleMode === 'x-bias') {
        // Alternate full 360-degree burst with intensified diagonal X-slash rays
        if (idx % 3 === 0) {
          const quad = Math.floor(idx / 3) % 4;
          const diagBase = [0.46, Math.PI - 0.46, -0.46, -Math.PI + 0.46][quad];
          return diagBase + (Math.random() - 0.5) * 0.24;
        }
        return u * Math.PI * 2;
      }
      if (angleMode === 'hook-dir') {
        // Sweeping outward arc biased toward hook direction (left/right) and upward
        const base = dirSign > 0 ? -0.35 : Math.PI + 0.35;
        return base + (u - 0.5) * Math.PI * 1.35;
      }
      return u * Math.PI * 2;
    };

    for (let i = 0; i < spearCount; i++) {
      const angle = pickAngle(i, spearCount);
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      const spawnOffset = 6 + Math.random() * 18;
      const useAlt = altColor !== null && i % 3 === 1;
      const isHero = i % 4 === 0;
      this.radialSpears.push({
        x: originX + Math.cos(angle) * spawnOffset,
        y: originY + Math.sin(angle) * spawnOffset,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        drag: drag * (0.85 + Math.random() * 0.35),
        baseLen: baseLen * (isHero ? 1.35 : 0.78 + Math.random() * 0.48),
        velStretch: isHero ? 0.088 : 0.068,
        thickness: thickness * (isHero ? 1.35 : 0.8 + Math.random() * 0.45),
        color: useAlt ? altColor : color,
        age: 0,
        life: lifeMin + Math.random() * (lifeMax - lifeMin),
        whiteCore: isHero || i % 3 === 0,
      });
    }

    for (let i = 0; i < shardCount; i++) {
      const angle = pickAngle(i, shardCount) + (Math.random() - 0.5) * 0.22;
      const speed = (minSpeed * 0.72 + Math.random() * (maxSpeed - minSpeed) * 0.92);
      const spawnOffset = 8 + Math.random() * 20;
      const useAlt = altColor !== null && i % 3 === 2;
      this.radialShards.push({
        x: originX + Math.cos(angle) * spawnOffset,
        y: originY + Math.sin(angle) * spawnOffset,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        drag: drag * 0.78 * (0.85 + Math.random() * 0.35),
        size: 2.6 + Math.random() * 3.4,
        aspect: 1.7 + Math.random() * 1.6,
        angle: angle + (Math.random() - 0.5) * 0.8,
        vAngle: (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 11),
        color: useAlt ? altColor : i % 4 === 0 ? '#ffffff' : color,
        age: 0,
        life: lifeMin * 1.08 + Math.random() * (lifeMax - lifeMin) * 1.15,
        hollow: i % 4 === 3,
      });
    }
  }

  /** Snappy 85ms mechanical Lock Flash over the exact 4 cells where a piece just snapped in. */
  emitLockFlash(
    cells: Array<{ x: number; y: number }>,
    pieceType: TetrominoType,
    skin: BlockSkinDefinition,
    visual: TetrisVisualConfig,
  ): void {
    if (visual.fxIntensity === 'off' || !this.ctx || cells.length === 0) return;
    const color = resolvePieceCanvasColor(skin, pieceType);
    this.lockFlashes.push({
      cells: cells.map((c) => ({ x: c.x, y: c.y })),
      color,
      age: 0,
      life: 92,
    });
    if (this.lockFlashes.length > 6) {
      this.lockFlashes.splice(0, this.lockFlashes.length - 6);
    }
    this.ensureRunning();
  }

  /** Additive glow hugging the U-wall (replaces per-clear CSS box-shadow animation). */
  emitFramePulse(color: string, strength = 1, life = 260): void {
    if (!this.ctx) return;
    this.framePulses.push({ color, strength, age: 0, life });
    if (this.framePulses.length > 4) {
      this.framePulses.splice(0, this.framePulses.length - 4);
    }
    this.ensureRunning();
  }

  /**
   * Break Flash: catastrophic discharge when a B2B / SuperCharge chain snaps and
   * unleashes its accumulated damage. Every charge delivers unmistakable shatter FX,
   * scaling even wilder on high stacks.
   */
  emitBreakBurst(charge: number, color: string, altColor: string, visual: TetrisVisualConfig): void {
    if (visual.fxIntensity === 'off' || !this.ctx || charge <= 0) return;
    const baseScale = visual.fxIntensity === 'low' ? 0.62 : visual.fxIntensity === 'max' ? 1.38 : 1;
    const power = Math.min(2.0, 0.92 + charge * 0.12);
    const k = baseScale * power;
    const cx = this.width * 0.5;
    const cy = this.height * 0.52;

    // 1. High-energy radial spears + shards bursting well past the U-wall
    this.spawnRadialBurst({
      originX: cx,
      originY: cy,
      spearCount: Math.round((16 + charge * 2.6) * baseScale),
      shardCount: Math.round((12 + charge * 2.2) * baseScale),
      minSpeed: 320 + charge * 28,
      maxSpeed: 740 + charge * 62,
      baseLen: 24 + charge * 2.0,
      thickness: 2.8 + Math.min(2.0, charge * 0.16),
      color,
      altColor,
      angleMode: 'full',
      lifeMin: 280,
      lifeMax: 480 + charge * 18,
      drag: 3.4,
    });

    // 2. Multi-ring geometric shockwaves tearing outward
    this.shockwaves.push(
      {
        x: cx,
        y: cy,
        maxRadius: (135 + charge * 16) * k,
        color: '#ffffff',
        age: 0,
        delay: 0,
        life: 360 + charge * 10,
        heavy: true,
        rotation: Math.PI / 4,
        shape: 'diamond',
      },
      {
        x: cx,
        y: cy,
        maxRadius: (175 + charge * 18) * k,
        color,
        age: 0,
        delay: 48,
        life: 420 + charge * 12,
        heavy: true,
        rotation: Math.PI / 8,
        shape: 'octagon',
      },
    );
    if (charge >= 4) {
      this.shockwaves.push({
        x: cx,
        y: cy,
        maxRadius: (210 + charge * 18) * k,
        color: altColor,
        age: 0,
        delay: 105,
        life: 440 + charge * 10,
        heavy: false,
        rotation: 0,
        shape: 'rect',
      });
    }

    // 3. Large 8-spoke star flare at rupture core
    this.starFlares.push({
      x: cx,
      y: cy,
      maxLen: (125 + charge * 14) * k,
      color: altColor,
      age: 0,
      life: 360 + charge * 12,
      spokes: 8,
      spinSpeed: 2.5 + charge * 0.16,
    });

    // 4. Full-height sky pillar beam on every charge discharge
    this.pillars.push({
      x: cx,
      width: 54 + charge * 5,
      bottomY: this.height,
      color: altColor,
      age: 0,
      life: 380 + charge * 14,
    });

    // 5. Cross-slash rupture on medium+ charges
    if (charge >= 3) {
      this.slashes.push({
        x: cx,
        y: cy,
        baseSize: this.cellSize * Math.min(5.2, 3.6 + charge * 0.16),
        color,
        age: 0,
        life: 420,
        heavy: true,
        angle: -0.44,
        cross: true,
        chromaticSplit: true,
      });
    }

    // 6. Full board flash illumination
    this.boardFlashes.push({
      color,
      peakAlpha: Math.min(0.42, 0.16 + charge * 0.024) * baseScale,
      age: 0,
      life: 280 + charge * 10,
      originY: cy,
    });

    // 7. Intense U-wall surge pulse
    this.framePulses.push({
      color: altColor,
      strength: Math.min(1.8, 1.15 + charge * 0.08),
      age: 0,
      life: 360 + charge * 14,
    });
    if (this.framePulses.length > 4) {
      this.framePulses.splice(0, this.framePulses.length - 4);
    }

    if (charge >= 7) {
      for (let i = 0; i < 2; i++) {
        this.shockwaves.push({
          x: cx,
          y: cy,
          maxRadius: (230 + i * 40 + charge * 12) * k,
          color: i === 0 ? '#ffffff' : color,
          age: 0,
          delay: 145 + 65 * i,
          life: 360,
          heavy: false,
          rotation: (i * Math.PI) / 6,
          shape: 'diamond',
        });
      }
    }

    this.trimBuffers();
    this.ensureRunning();
  }

  /** Soft motion smear spanning the cells an instant (ARR 0) horizontal shift skipped over. */
  emitSlideSmear(
    cellsFrom: Array<{ x: number; y: number }>,
    cellsTo: Array<{ x: number; y: number }>,
    pieceType: TetrominoType,
    skin: BlockSkinDefinition,
    visual: TetrisVisualConfig,
  ): void {
    if (visual.fxIntensity === 'off' || !this.ctx || cellsFrom.length === 0) return;
    const color = resolvePieceCanvasColor(skin, pieceType);
    const n = Math.min(cellsFrom.length, cellsTo.length);
    for (let i = 0; i < n; i++) {
      const from = cellsFrom[i];
      const to = cellsTo[i];
      const dx = to.x - from.x;
      if (dx === 0 || to.y < this.startRow) continue;
      const left = Math.min(from.x, to.x) * this.cellSize;
      const right = (Math.max(from.x, to.x) + 1) * this.cellSize;
      const y = (to.y - this.startRow) * this.cellSize;
      this.slideSmears.push({
        x: left,
        y,
        w: right - left,
        h: this.cellSize,
        color,
        age: 0,
        life: 130,
      });
    }
    if (this.slideSmears.length > 28) {
      this.slideSmears.splice(0, this.slideSmears.length - 28);
    }
    this.ensureRunning();
  }

  /**
   * Flow tier ascension feedback — restrained and readable:
   * the U-wall energy climbs from bottom to top, chevron wakes lift inside the playfield,
   * and NO outward radial spears/shards fire (those are reserved for clears / techniques).
   */
  emitTierShift(
    tier: FlowTierLevel,
    accentColor: string,
    secondaryColor: string,
    visual: TetrisVisualConfig,
  ): void {
    if (visual.fxIntensity === 'off' || !this.ctx || tier <= 0) return;
    this.railFlashes.push(
      {
        y: 0,
        height: this.height,
        color: accentColor,
        age: 0,
        life: 520 + tier * 45,
        fullWall: true,
        tierTrace: 1,
      },
      {
        y: 0,
        height: this.height,
        color: secondaryColor,
        age: -70,
        life: 560 + tier * 45,
        fullWall: true,
        tierTrace: 1,
      },
    );
    this.boardFlashes.push({
      color: accentColor,
      peakAlpha: 0.045 + Math.min(9, tier) * 0.009,
      age: 0,
      life: 300,
      originY: this.height * 0.55,
    });
    if (tier >= 5 && visual.clearParticles) {
      const count = tier >= 7 ? 9 : 6;
      for (let i = 0; i < count; i++) {
        const left = i % 2 === 0;
        const x = left ? 6 + Math.random() * 16 : this.width - 6 - Math.random() * 16;
        this.tierChevrons.push({
          x,
          y: this.height * (0.62 + Math.random() * 0.3),
          vx: (left ? 1 : -1) * (4 + Math.random() * 8),
          vy: -(120 + Math.random() * 80),
          width: 14 + Math.random() * 10,
          color: i % 3 === 0 ? secondaryColor : accentColor,
          age: 0,
          life: 520 + Math.random() * 260,
        });
      }
    }
    this.trimBuffers();
    this.ensureRunning();
  }

  /**
   * Constant thruster wake on the U-wall. drive (0-100) continuously scales both
   * the outline energy and outward spark emission; works for every tier (faint at BASE).
   */
  setFlowAmbient(
    drive: number,
    tier: FlowTierLevel,
    accentColor: string,
    secondaryColor: string,
  ): void {
    const nextDrive = Math.max(0, Math.min(100, drive));
    const active = nextDrive > 0.5;
    this.ambientDrive = nextDrive;
    this.ambientTier = active ? tier : 0;
    this.ambientColors = [accentColor, secondaryColor];
    if (!active) {
      this.thrusterSparks = [];
    } else {
      this.ensureRunning();
    }
  }

  emitHardDrop(
    cols: HardDropColumnRange[],
    pieceType: TetrominoType,
    skin: BlockSkinDefinition,
    visual: TetrisVisualConfig,
    flowTier: FlowTierLevel = 0,
  ): void {
    if (!visual.dropTrail || visual.fxIntensity === 'off' || !this.ctx || cols.length === 0) return;

    const color = resolvePieceCanvasColor(skin, pieceType);
    const baseScale =
      visual.fxIntensity === 'low' ? 0.55 : visual.fxIntensity === 'max' ? 1.3 : 1;
    const normTier = Math.min(4, flowTier * (4 / 9));
    const tierBoost = 1 + normTier * 0.16;
    for (const col of cols) {
      const py = (col.toRow - this.startRow + 1) * this.cellSize;
      if (py < 0 || py > this.height + this.cellSize) continue;
      this.dropGlints.push({
        x: col.x * this.cellSize,
        y: Math.min(this.height - 1, py),
        width: this.cellSize,
        color,
        age: 0,
        life: Math.round(185 * tierBoost),
      });
    }

    const minCol = Math.min(...cols.map((c) => c.x));
    const maxCol = Math.max(...cols.map((c) => c.x));
    const bottomRow = Math.max(...cols.map((c) => c.toRow));
    const seamY = Math.min(this.height - 2, (bottomRow - this.startRow + 1) * this.cellSize);
    const leftEdgeX = minCol * this.cellSize;
    const rightEdgeX = (maxCol + 1) * this.cellSize;
    const midX = (leftEdgeX + rightEdgeX) / 2;
    const tierSparkColor = flowTier >= 2 ? getFlowTierDefinition(flowTier).secondary : color;

    if (visual.clearParticles) {
      const spearCount = Math.max(2, Math.round((4 + normTier * 2) * baseScale));
      for (let i = 0; i < spearCount; i++) {
        const goRight = i % 2 === 0;
        const lift = -0.06 - Math.random() * 0.42;
        const angle = goRight ? lift : Math.PI - lift;
        const speed = (300 + Math.random() * 340) * tierBoost;
        this.radialSpears.push({
          x: goRight ? rightEdgeX : leftEdgeX,
          y: seamY - 2 - Math.random() * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 5.4,
          baseLen: (12 + Math.random() * 14) * tierBoost,
          velStretch: 0.055,
          thickness: i < 2 ? 2.4 : 1.7,
          color: i >= 2 ? tierSparkColor : color,
          age: 0,
          life: 165 + Math.random() * 95 + flowTier * 18,
          whiteCore: i < 2,
        });
      }

      const shardCount = Math.max(1, Math.round((2 + normTier) * baseScale));
      for (let i = 0; i < shardCount; i++) {
        const goRight = i % 2 === 0;
        const angle = goRight ? -0.15 - Math.random() * 0.5 : Math.PI + 0.15 + Math.random() * 0.5;
        const speed = (240 + Math.random() * 280) * tierBoost;
        this.radialShards.push({
          x: goRight ? rightEdgeX : leftEdgeX,
          y: seamY - 3,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 4.5,
          size: 2.1 + Math.random() * 1.7,
          aspect: 2.0,
          angle,
          vAngle: (goRight ? 1 : -1) * (8 + Math.random() * 8),
          color: i % 2 === 0 ? color : tierSparkColor,
          age: 0,
          life: 190 + Math.random() * 110 + flowTier * 15,
          hollow: false,
        });
      }
    }

    // High tiers (OVERDRIVE / NOVA / APEX): crisp micro floor shock-diamond on hard drop landing
    if (flowTier >= 7 && visual.specialFx) {
      this.shockwaves.push({
        x: midX,
        y: seamY - 4,
        maxRadius: flowTier >= 9 ? 64 : 54,
        color: getFlowTierDefinition(flowTier).secondary,
        age: 0,
        delay: 0,
        life: 210,
        heavy: false,
        rotation: Math.PI / 4,
        shape: 'diamond',
      });
    }

    this.trimBuffers();
    this.ensureRunning();
  }

  emitEvent(
    event: ClearCallout,
    skin: BlockSkinDefinition,
    visual: TetrisVisualConfig,
    flowTier: FlowTierLevel = 0,
  ): void {
    if (visual.fxIntensity === 'off' || !this.ctx) return;

    const baseScale =
      visual.fxIntensity === 'low' ? 0.58 : visual.fxIntensity === 'max' ? 1.38 : 1;
    const normTier = Math.min(4, flowTier * (4 / 9));
    const tierScale = 1 + normTier * 0.12;
    const intensityScale = baseScale * tierScale;
    const tierDef = flowTier >= 1 ? getFlowTierDefinition(flowTier) : null;
    const tierAccent = tierDef ? tierDef.accent : null;

    const pieceColor = resolvePieceCanvasColor(skin, event.pieceType);
    const isTSpin = event.spin === 't-spin';
    const isTSpinMini = event.spin === 't-spin-mini';
    const isAllSpin = event.spin === 'all-spin';
    const isQuad = event.lines === 4;
    const isAllClear = event.allClear;
    const isTechnique = isTSpin || isTSpinMini || isAllSpin || isQuad || isAllClear;
    const isHeavy = isTechnique || event.attack >= 4 || event.b2b >= 2;

    const centerX = Math.max(28, Math.min(this.width - 28, event.lockCenter.x * this.cellSize));
    const centerY = Math.max(
      this.cellSize * 2,
      Math.min(this.height - 28, (event.lockCenter.y - this.startRow) * this.cellSize),
    );

    const accentColor = pieceColor;

    // 1. Solid-to-shattering cleared row cleavage (staggered top-to-bottom waterfall on Quad / Triple)
    if (visual.clearSweep && event.clearedRows.length > 0) {
      const sortedRows = [...event.clearedRows].sort((a, b) => a.row - b.row);
      const staggerMs = isQuad ? 26 : event.lines === 3 ? 20 : 0;

      sortedRows.forEach((rowSnap, idx) => {
        const py = (rowSnap.row - this.startRow) * this.cellSize;
        if (py + this.cellSize < 0 || py > this.height) return;
        const cellColors = rowSnap.cells.map((c) => (c ? resolvePieceCanvasColor(skin, c) : null));
        this.cleaves.push({
          y: py,
          height: this.cellSize,
          accentColor,
          cellColors,
          age: 0,
          delay: idx * staggerMs,
          life: isHeavy ? 490 : event.lines >= 2 ? 390 : 320,
          strong: isHeavy || event.lines >= 2,
          centerX,
        });
      });
    }

    // 2. Dramatic Outward-Radiating Kinetic Ribbons, Radial Spears, Angular Shards & Spark Motes
    if (visual.clearParticles) {
      const clearMidY =
        event.clearedRows.length > 0
          ? event.clearedRows.reduce((sum, r) => sum + (r.row - this.startRow + 0.5) * this.cellSize, 0) /
            event.clearedRows.length
          : centerY;

      // (2a) Outward-fanning luminous ribbons erupting straight past left/right walls along cleared rows
      if (event.clearedRows.length > 0) {
        const ribbonsPerRow = Math.max(
          4,
          Math.round((isHeavy ? 9 : event.lines >= 2 ? 7 : 5) * baseScale),
        );
        const motesPerRow = Math.max(
          3,
          Math.round((isHeavy ? 6 : event.lines >= 2 ? 4 : 3) * baseScale),
        );

        for (const rowSnap of event.clearedRows) {
          const rowCenterY = (rowSnap.row - this.startRow + 0.5) * this.cellSize;

          for (let i = 0; i < ribbonsPerRow; i++) {
            const goRight = i % 2 === 0;
            // Launch outward from center/flanks so ribbons pierce clean past both U-walls
            const originX =
              isTSpin || isAllSpin
                ? centerX + (goRight ? 8 : -8) + (Math.random() - 0.5) * 24
                : goRight
                  ? this.width * (0.45 + Math.random() * 0.52)
                  : this.width * (0.55 - Math.random() * 0.52);
            const speed =
              (520 + Math.random() * 620) *
              (isAllSpin && event.pieceType === 'I' ? 1.45 : isHeavy ? 1.25 : 1.05) *
              (1 + flowTier * 0.09);
            const fanVy = ((rowCenterY - clearMidY) * 1.3 + (Math.random() - 0.5) * 220) * (isHeavy ? 1.2 : 0.85);
            const useHarmonicColor = flowTier >= 2 && i % 3 === 1 && tierAccent !== null;
            this.ribbons.push({
              x: originX,
              y: rowCenterY + (Math.random() - 0.5) * (this.cellSize * 0.8),
              vx: goRight ? speed : -speed,
              vy: fanVy,
              length:
                (44 + Math.random() * 76) *
                (isAllSpin && event.pieceType === 'I' ? 1.45 : isHeavy ? 1.2 : 1) *
                (1 + flowTier * 0.1),
              thickness: (i % 3 === 0 ? 4.0 : 2.3) * (isHeavy ? 1.18 : 1) * (flowTier >= 3 ? 1.15 : 1),
              color: useHarmonicColor ? tierAccent : accentColor,
              age: 0,
              life: 260 + Math.random() * 200 + flowTier * 22,
              whiteCore: i % 3 === 0,
            });
          }

          for (let m = 0; m < motesPerRow; m++) {
            const goRight = m % 2 === 0;
            const angle = goRight
              ? (Math.random() - 0.5) * 1.25
              : Math.PI + (Math.random() - 0.5) * 1.25;
            const mSpeed = (180 + Math.random() * 340) * (isHeavy ? 1.25 : 1);
            const moteColor =
              m % 3 === 0
                ? '#ffffff'
                : flowTier >= 2 && m % 2 === 1 && tierAccent
                  ? tierAccent
                  : accentColor;
            this.motes.push({
              x: goRight ? this.width * (0.55 + Math.random() * 0.45) : this.width * (Math.random() * 0.45),
              y: rowCenterY + (Math.random() - 0.5) * (this.cellSize * 1.1),
              vx: Math.cos(angle) * mSpeed,
              vy: Math.sin(angle) * mSpeed,
              size: (2.2 + Math.random() * 2.8) * (isHeavy ? 1.2 : 1) * (flowTier >= 3 ? 1.15 : 1),
              color: moteColor,
              age: 0,
              life: 400 + Math.random() * 290,
              phase: Math.random() * Math.PI * 2,
            });
          }
        }
      }

      // (2b) High-Tension Outward-Radiating Radial Spears & Spinning Shards Burst
      const burstOriginX = isAllClear ? this.width * 0.5 : isQuad ? this.width * 0.5 : centerX;
      const burstOriginY = isAllClear ? this.height * 0.5 : event.clearedRows.length > 0 ? clearMidY : centerY;
      const altBurstColor = isAllClear ? '#f5cf6b' : tierAccent ?? (event.b2b >= 2 ? '#f5cf6b' : null);

      if (isAllClear) {
        this.spawnRadialBurst({
          originX: this.width * 0.5,
          originY: this.height * 0.5,
          spearCount: Math.round(44 * intensityScale),
          shardCount: Math.round(30 * intensityScale),
          minSpeed: 540,
          maxSpeed: 1280,
          baseLen: 36,
          thickness: 4.2,
          color: accentColor,
          altColor: '#f5cf6b',
          angleMode: 'full',
          lifeMin: 400,
          lifeMax: 680,
          drag: 3.9,
        });
      } else if (isTSpin) {
        const heavyT = event.lines >= 2;
        this.spawnRadialBurst({
          originX: centerX,
          originY: centerY,
          spearCount: Math.round((event.lines >= 3 ? 38 : heavyT ? 30 : 22) * intensityScale),
          shardCount: Math.round((event.lines >= 3 ? 26 : heavyT ? 20 : 14) * intensityScale),
          minSpeed: heavyT ? 520 : 420,
          maxSpeed: event.lines >= 3 ? 1240 : heavyT ? 1080 : 880,
          baseLen: heavyT ? 32 : 24,
          thickness: heavyT ? 3.8 : 3.0,
          color: accentColor,
          altColor: altBurstColor,
          angleMode: 'x-bias',
          lifeMin: 320,
          lifeMax: 580,
          drag: 4.2,
        });
      } else if (isTSpinMini) {
        this.spawnRadialBurst({
          originX: centerX,
          originY: centerY,
          spearCount: Math.round(16 * intensityScale),
          shardCount: Math.round(11 * intensityScale),
          minSpeed: 380,
          maxSpeed: 820,
          baseLen: 22,
          thickness: 2.8,
          color: accentColor,
          altColor: altBurstColor,
          angleMode: 'full',
          lifeMin: 260,
          lifeMax: 440,
          drag: 4.8,
        });
      } else if (isQuad) {
        // Horizontal wall-shattering burst + upward open-top eruption
        this.spawnRadialBurst({
          originX: this.width * 0.5,
          originY: burstOriginY,
          spearCount: Math.round(28 * intensityScale),
          shardCount: Math.round(20 * intensityScale),
          minSpeed: 560,
          maxSpeed: 1220,
          baseLen: 34,
          thickness: 3.9,
          color: accentColor,
          altColor: altBurstColor,
          angleMode: 'horizontal-fan',
          lifeMin: 340,
          lifeMax: 600,
          drag: 4.1,
        });
        this.spawnRadialBurst({
          originX: centerX,
          originY: Math.max(this.cellSize * 2, burstOriginY - this.cellSize * 2),
          spearCount: Math.round(12 * intensityScale),
          shardCount: Math.round(8 * intensityScale),
          minSpeed: 520,
          maxSpeed: 1050,
          baseLen: 28,
          thickness: 3.2,
          color: '#ffffff',
          altColor: accentColor,
          angleMode: 'upward-fan',
          lifeMin: 320,
          lifeMax: 540,
          drag: 4.3,
        });
      } else if (isAllSpin) {
        const mode: RadialAngleMode =
          event.pieceType === 'I'
            ? 'horizontal-fan'
            : event.pieceType === 'J' || event.pieceType === 'L'
              ? 'hook-dir'
              : 'x-bias';
        this.spawnRadialBurst({
          originX: centerX,
          originY: centerY,
          spearCount: Math.round((event.pieceType === 'I' ? 28 : 24) * intensityScale),
          shardCount: Math.round(16 * intensityScale),
          minSpeed: event.pieceType === 'I' ? 660 : 460,
          maxSpeed: event.pieceType === 'I' ? 1320 : 980,
          baseLen: event.pieceType === 'I' ? 38 : 28,
          thickness: 3.4,
          color: accentColor,
          altColor: altBurstColor,
          angleMode: mode,
          dirSign: event.pieceType === 'L' ? 1 : -1,
          lifeMin: 300,
          lifeMax: 540,
          drag: 4.4,
        });
      } else if (event.clearedRows.length > 0) {
        // Normal Single / Double / Triple: crisp outward-fanning starburst piercing past walls
        const lines = event.lines;
        this.spawnRadialBurst({
          originX: burstOriginX,
          originY: burstOriginY,
          spearCount: Math.round((lines >= 3 ? 24 : lines === 2 ? 17 : 11) * intensityScale),
          shardCount: Math.round((lines >= 3 ? 16 : lines === 2 ? 11 : 7) * intensityScale),
          minSpeed: lines >= 2 ? 450 : 370,
          maxSpeed: lines >= 3 ? 1020 : lines === 2 ? 880 : 740,
          baseLen: lines >= 2 ? 26 : 20,
          thickness: lines >= 2 ? 3.2 : 2.5,
          color: accentColor,
          altColor: altBurstColor,
          angleMode: lines >= 3 ? 'full' : 'horizontal-fan',
          lifeMin: 250,
          lifeMax: lines >= 2 ? 480 : 380,
          drag: 4.8,
        });
      }
    }

    // 3. Signature Per-Technique Visual Identity (each technique has its own distinct geometry!)
    if (visual.specialFx) {
      if (isHeavy || event.lines >= 2 || event.b2b >= 1) {
        this.boardFlashes.push({
          color: accentColor,
          peakAlpha: isAllClear ? 0.3 : isTechnique ? 0.22 : 0.12,
          age: 0,
          life: isAllClear ? 340 : isTechnique ? 260 : 190,
          originY: centerY,
        });
      }

      // (A) T-SPIN (Single / Double / Triple): Twin Katana X-Slash + Diamond Shockwaves + Corner Reticle
      if (isTSpin) {
        const heavyT = event.lines >= 2;
        this.slashes.push({
          x: centerX,
          y: centerY,
          baseSize: this.cellSize * (event.lines >= 3 ? 4.2 : heavyT ? 3.6 : 2.9),
          color: accentColor,
          age: 0,
          life: event.lines >= 3 ? 500 : heavyT ? 440 : 370,
          heavy: heavyT || flowTier >= 6,
          angle: -0.46 + (Math.random() - 0.5) * 0.14,
          cross: heavyT || flowTier >= 7,
          chromaticSplit: flowTier >= 7,
        });

        this.shockwaves.push({
          x: centerX,
          y: centerY,
          maxRadius: (event.lines >= 3 ? 235 : heavyT ? 185 : 138) * intensityScale,
          color: accentColor,
          age: 0,
          delay: 0,
          life: 470,
          heavy: heavyT,
          rotation: Math.PI / 4,
          shape: 'diamond',
        });

        if (event.lines >= 2) {
          this.shockwaves.push({
            x: centerX,
            y: centerY,
            maxRadius: (event.lines >= 3 ? 285 : 230) * intensityScale,
            color: accentColor,
            age: 0,
            delay: 65,
            life: 530,
            heavy: false,
            rotation: 0,
            shape: 'diamond',
          });
        }
        if (event.lines >= 3) {
          this.starFlares.push({
            x: centerX,
            y: centerY,
            maxLen: 175 * intensityScale,
            color: accentColor,
            age: 0,
            life: 480,
            spokes: 4,
            spinSpeed: 2.2,
          });
        }
      }

      // (B) T-SPIN MINI: Nimble Spinning 4-Point Star Flare + Compact Razor Flick
      if (isTSpinMini) {
        this.starFlares.push({
          x: centerX,
          y: centerY,
          maxLen: 118 * intensityScale,
          color: accentColor,
          age: 0,
          life: 360,
          spokes: 4,
          spinSpeed: 3.4,
        });
        this.slashes.push({
          x: centerX,
          y: centerY,
          baseSize: this.cellSize * 2.5,
          color: accentColor,
          age: 0,
          life: 310,
          heavy: false,
          angle: -0.35,
          cross: false,
        });
      }

      // (C) QUAD (4-Line Clear): Full-Height Vertical Sky-Pillar + Expanding Tall Rectangular Shock-Frame
      if (isQuad) {
        const bottomRow =
          event.clearedRows.length > 0
            ? Math.max(...event.clearedRows.map((r) => r.row))
            : Math.floor(event.lockCenter.y);
        const bottomY = Math.min(this.height, (bottomRow - this.startRow + 1) * this.cellSize);

        this.pillars.push({
          x: centerX,
          width: this.cellSize * 3.8,
          bottomY,
          color: accentColor,
          age: 0,
          life: 540,
        });

        this.shockwaves.push({
          x: this.width * 0.5,
          y: Math.max(this.cellSize * 4, bottomY - this.cellSize * 2),
          maxRadius: 225 * intensityScale,
          color: accentColor,
          age: 0,
          delay: 25,
          life: 500,
          heavy: true,
          rotation: 0,
          shape: 'rect',
        });
      }

      // (D) ALL-SPIN: Piece-Geometry Specific Signature Effects!
      if (isAllSpin) {
        if (event.pieceType === 'S' || event.pieceType === 'Z') {
          this.zigzags.push({
            x: centerX,
            y: centerY,
            polarity: event.pieceType === 'S' ? 1 : -1,
            color: accentColor,
            age: 0,
            life: 440,
          });
          this.shockwaves.push({
            x: centerX,
            y: centerY,
            maxRadius: 150 * intensityScale,
            color: accentColor,
            age: 0,
            delay: 0,
            life: 410,
            heavy: event.lines >= 2,
            rotation: event.pieceType === 'S' ? -0.35 : 0.35,
            shape: 'diamond',
          });
        } else if (event.pieceType === 'J' || event.pieceType === 'L') {
          this.hooks.push({
            x: centerX,
            y: centerY,
            dir: event.pieceType === 'L' ? 1 : -1,
            color: accentColor,
            age: 0,
            life: 450,
          });
          this.shockwaves.push({
            x: centerX,
            y: centerY,
            maxRadius: 160 * intensityScale,
            color: accentColor,
            age: 0,
            delay: 40,
            life: 420,
            heavy: event.lines >= 2,
            rotation: 0,
            shape: 'rect',
          });
        } else if (event.pieceType === 'I') {
          this.railguns.push({
            x: centerX,
            y: centerY,
            color: accentColor,
            age: 0,
            life: 460,
          });
        }
      }

      // (E) ALL CLEAR (Perfect Clear): Dual Opposing Prism Curtains + 8-Spoke Starburst + Octagon Resonance
      if (isAllClear) {
        this.scanlines.push({
          color: accentColor,
          age: 0,
          life: 560,
        });
        this.starFlares.push({
          x: this.width * 0.5,
          y: this.height * 0.5,
          maxLen: 235 * intensityScale,
          color: '#f5cf6b',
          age: 0,
          life: 620,
          spokes: 8,
          spinSpeed: 1.1,
        });
        this.shockwaves.push(
          {
            x: this.width * 0.5,
            y: this.height * 0.5,
            maxRadius: 225,
            color: accentColor,
            age: 0,
            delay: 0,
            life: 560,
            heavy: true,
            rotation: 0,
            shape: 'octagon',
          },
          {
            x: this.width * 0.5,
            y: this.height * 0.5,
            maxRadius: 285,
            color: '#f5cf6b',
            age: 0,
            delay: 80,
            life: 620,
            heavy: true,
            rotation: Math.PI / 8,
            shape: 'octagon',
          },
        );
      }

      // (F) Flow Tier Stage Evolution Escalation (Tier 4 SURGE -> Tier 9 APEX)
      if (flowTier >= 4 && (isTechnique || event.lines >= 2) && tierAccent) {
        this.shockwaves.push({
          x: isQuad ? this.width * 0.5 : centerX,
          y: centerY,
          maxRadius: (flowTier >= 7 ? 265 : flowTier >= 6 ? 225 : 185) * baseScale,
          color: tierAccent,
          age: 0,
          delay: flowTier >= 7 ? 95 : 70,
          life: 520,
          heavy: flowTier >= 6,
          rotation: flowTier >= 7 ? Math.PI / 8 : Math.PI / 4,
          shape: flowTier >= 7 ? 'octagon' : 'diamond',
        });
      }

      if (flowTier >= 6 && (isTechnique || event.lines >= 2)) {
        this.starFlares.push({
          x: isQuad ? this.width * 0.5 : centerX,
          y: centerY,
          maxLen: (flowTier >= 9 ? 205 : flowTier >= 7 ? 180 : 140) * baseScale,
          color: tierDef ? tierDef.secondary : '#fbbf24',
          age: 0,
          life: flowTier >= 7 ? 480 : 390,
          spokes: flowTier >= 8 ? 6 : 4,
          spinSpeed: flowTier >= 7 ? 2.6 : 1.9,
        });
      }

      // (G) Wall-rail surge (evolves with Flow Tier + B2B!)
      if (event.clearedRows.length >= 1 || isTechnique || event.b2b >= 1) {
        const minRow =
          event.clearedRows.length > 0
            ? Math.min(...event.clearedRows.map((r) => r.row))
            : Math.floor(event.lockCenter.y);
        const maxRow =
          event.clearedRows.length > 0
            ? Math.max(...event.clearedRows.map((r) => r.row))
            : Math.floor(event.lockCenter.y);
        const railY = Math.max(0, (minRow - this.startRow) * this.cellSize);
        const railH = Math.max(this.cellSize * 2.4, (maxRow - minRow + 1) * this.cellSize);
        const fullWall =
          flowTier >= 7 ||
          (flowTier >= 6 && event.lines >= 2) ||
          isQuad ||
          isAllClear ||
          (isTSpin && event.lines >= 2) ||
          event.b2b >= 2;

        this.railFlashes.push({
          y: fullWall ? 0 : railY,
          height: fullWall ? this.height : railH,
          color: accentColor,
          age: 0,
          life: fullWall ? 470 : 320,
          fullWall,
        });

        if ((event.b2b >= 2 || flowTier >= 3) && !isAllClear) {
          this.railFlashes.push({
            y: 0,
            height: this.height,
            color: flowTier >= 4 ? '#fb7185' : '#f5cf6b',
            age: 0,
            life: 410,
            fullWall: true,
          });
        }
      }
    }

    this.trimBuffers();
    this.ensureRunning();
  }

  private trimBuffers(): void {
    if (this.radialSpears.length > 96) {
      this.radialSpears.splice(0, this.radialSpears.length - 96);
    }
    if (this.radialShards.length > 72) {
      this.radialShards.splice(0, this.radialShards.length - 72);
    }
    if (this.ribbons.length > 64) {
      this.ribbons.splice(0, this.ribbons.length - 64);
    }
    if (this.motes.length > 48) {
      this.motes.splice(0, this.motes.length - 48);
    }
    if (this.dropGlints.length > 16) {
      this.dropGlints.splice(0, this.dropGlints.length - 16);
    }
    if (this.tierChevrons.length > 24) {
      this.tierChevrons.splice(0, this.tierChevrons.length - 24);
    }
    if (this.thrusterSparks.length > 170) {
      this.thrusterSparks.splice(0, this.thrusterSparks.length - 170);
    }
  }

  private hasActiveVisuals(): boolean {
    return (
      this.springActive ||
      this.shakeTimeLeft > 0 ||
      this.lockFlashes.length > 0 ||
      this.cleaves.length > 0 ||
      this.ribbons.length > 0 ||
      this.radialSpears.length > 0 ||
      this.radialShards.length > 0 ||
      this.motes.length > 0 ||
      this.shockwaves.length > 0 ||
      this.slashes.length > 0 ||
      this.starFlares.length > 0 ||
      this.pillars.length > 0 ||
      this.zigzags.length > 0 ||
      this.hooks.length > 0 ||
      this.railguns.length > 0 ||
      this.railFlashes.length > 0 ||
      this.boardFlashes.length > 0 ||
      this.scanlines.length > 0 ||
      this.dropGlints.length > 0 ||
      this.tierChevrons.length > 0 ||
      this.thrusterSparks.length > 0 ||
      this.slideSmears.length > 0 ||
      this.framePulses.length > 0 ||
      this.ambientDrive > 0.5
    );
  }

  private ensureRunning(): void {
    if (this.rafId !== 0) return;
    this.lastTs = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(36, Math.max(1, now - this.lastTs));
      this.lastTs = now;
      this.stepSpring(dt / 1000);
      this.updateAndDraw(dt);

      if (this.hasActiveVisuals()) {
        this.rafId = requestAnimationFrame(loop);
      } else {
        this.rafId = 0;
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private stop(): void {
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private stepSpring(dtSec: number): void {
    if ((!this.springActive && this.shakeTimeLeft <= 0) || !this.boardEl) return;

    // Punchy damped harmonic oscillator (crisp tactile recoil without rubbery wobble)
    const kPos = 320;
    const cPos = 19;
    const kRot = 360;
    const cRot = 20;

    const ax = -kPos * this.spX - cPos * this.spVx;
    const ay = -kPos * this.spY - cPos * this.spVy;
    const aRot = -kRot * this.spRot - cRot * this.spVRot;

    this.spVx += ax * dtSec;
    this.spVy += ay * dtSec;
    this.spVRot += aRot * dtSec;

    this.spX = Math.max(-14, Math.min(14, this.spX + this.spVx * dtSec));
    this.spY = Math.max(-10, Math.min(18, this.spY + this.spVy * dtSec));
    this.spRot = Math.max(-3.2, Math.min(3.2, this.spRot + this.spVRot * dtSec));

    let shX = 0;
    let shY = 0;
    let shRot = 0;
    if (this.shakeTimeLeft > 0) {
      this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - dtSec * 1000);
      this.shakePhase += dtSec * 290;
      const env = Math.pow(this.shakeTimeLeft / Math.max(1, this.shakeDuration), 1.6);
      const amp = this.shakeIntensity * env;
      shX = Math.sin(this.shakePhase) * Math.cos(this.shakePhase * 0.63) * amp;
      shY = Math.cos(this.shakePhase * 1.17) * amp * 0.85;
      shRot = Math.sin(this.shakePhase * 0.82) * amp * 0.14;
      if (this.shakeTimeLeft <= 0) {
        this.shakeIntensity = 0;
      }
    }

    if (
      this.shakeTimeLeft <= 0 &&
      Math.abs(this.spX) < 0.04 &&
      Math.abs(this.spY) < 0.04 &&
      Math.abs(this.spRot) < 0.015 &&
      Math.abs(this.spVx) < 0.4 &&
      Math.abs(this.spVy) < 0.4 &&
      Math.abs(this.spVRot) < 0.12
    ) {
      this.resetSpring();
      return;
    }

    const tx = this.spX + shX;
    const ty = this.spY + shY;
    const rot = this.spRot + shRot;
    this.boardEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(3)}deg)`;
  }

  private updateAndDraw(dtMs: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const dtSec = dtMs / 1000;
    ctx.clearRect(
      -this.bleedX,
      -this.bleedY,
      this.width + this.bleedX * 2,
      this.height + this.bleedY * 2,
    );

    // =========================================================================
    // PASS 1: Matrix-Interior Effects (crisply clipped inside 0..width, 0..height)
    // =========================================================================
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, this.height);
    ctx.clip();

    // 1.0 Directional piece-colored impact illumination
    for (let i = this.boardFlashes.length - 1; i >= 0; i--) {
      const bf = this.boardFlashes[i];
      bf.age += dtMs;
      if (bf.age >= bf.life) {
        this.boardFlashes.splice(i, 1);
        continue;
      }
      const t = bf.age / bf.life;
      const alpha = (1 - t) * (1 - t) * bf.peakAlpha;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      const grad = ctx.createRadialGradient(
        this.width * 0.5,
        bf.originY,
        8,
        this.width * 0.5,
        bf.originY,
        this.height * 0.68,
      );
      grad.addColorStop(0, bf.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // 1.1 Quad vertical full-height sky-pillar beam
    if (this.pillars.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.pillars.length - 1; i >= 0; i--) {
        const p = this.pillars[i];
        p.age += dtMs;
        if (p.age >= p.life) {
          this.pillars.splice(i, 1);
          continue;
        }
        const t = p.age / p.life;
        const riseEase = 1 - Math.pow(1 - Math.min(1, t * 3.8), 2.5);
        const topY = p.bottomY * (1 - riseEase);
        const curH = Math.max(0, p.bottomY - topY);
        const w = p.width * (1.15 - t * 0.72);
        const alpha = Math.pow(1 - t, 1.5);

        const hGrad = ctx.createLinearGradient(p.x - w * 0.8, 0, p.x + w * 0.8, 0);
        hGrad.addColorStop(0, 'rgba(255,255,255,0)');
        hGrad.addColorStop(0.5, p.color);
        hGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = hGrad;
        ctx.fillRect(p.x - w * 0.8, topY, w * 1.6, curH);

        const coreW = Math.max(4, w * 0.24);
        ctx.globalAlpha = alpha * 0.82;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(p.x - coreW / 2, topY, coreW, curH);

        const railSpread = w * (0.45 + t * 0.55);
        ctx.globalAlpha = alpha * 0.65;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - railSpread, topY, 1.5, curH);
        ctx.fillRect(p.x + railSpread, topY, 1.5, curH);
      }
      ctx.restore();
    }

    // 1.2 Hard drop landing-seam optical glints
    if (this.dropGlints.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.dropGlints.length - 1; i >= 0; i--) {
        const g = this.dropGlints[i];
        g.age += dtMs;
        if (g.age >= g.life) {
          this.dropGlints.splice(i, 1);
          continue;
        }
        const t = g.age / g.life;
        const alpha = (1 - t) * (1 - t);
        const h = 14 + t * 8;

        ctx.globalAlpha = alpha * 0.26;
        ctx.fillStyle = g.color;
        ctx.fillRect(g.x, g.y - h, g.width, h);

        ctx.globalAlpha = alpha * 0.52;
        ctx.fillRect(g.x, g.y - 3.5, g.width, 3.5);

        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(g.x, g.y - 1.5, g.width, 1.8);
      }
      ctx.restore();
    }

    // 1.3 Mechanical 85ms Lock Flash over the 4 newly locked cells
    if (this.lockFlashes.length > 0) {
      ctx.save();
      for (let i = this.lockFlashes.length - 1; i >= 0; i--) {
        const lf = this.lockFlashes[i];
        lf.age += dtMs;
        if (lf.age >= lf.life) {
          this.lockFlashes.splice(i, 1);
          continue;
        }
        const t = lf.age / lf.life;
        const fade = (1 - t) * (1 - t);

        for (const cell of lf.cells) {
          const px = cell.x * this.cellSize;
          const py = (cell.y - this.startRow) * this.cellSize;
          if (py + this.cellSize < 0 || py > this.height) continue;

          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = fade * 0.72;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, py, this.cellSize + 0.35, this.cellSize + 0.35);

          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = fade * 0.65;
          ctx.strokeStyle = lf.color;
          ctx.lineWidth = 1.6;
          const expand = t * 2.5;
          ctx.strokeRect(
            px - expand,
            py - expand,
            this.cellSize + expand * 2,
            this.cellSize + expand * 2,
          );
        }
      }
      ctx.restore();
    }

    // 1.35 ARR-0 instant shift smear (strictly inside matrix)
    if (this.slideSmears.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.slideSmears.length - 1; i >= 0; i--) {
        const sm = this.slideSmears[i];
        sm.age += dtMs;
        if (sm.age >= sm.life) {
          this.slideSmears.splice(i, 1);
          continue;
        }
        const t = sm.age / sm.life;
        const alpha = (1 - t) * 0.34;
        const grad = ctx.createLinearGradient(sm.x, 0, sm.x + sm.w, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, sm.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.fillRect(sm.x, sm.y + 2, sm.w, sm.h - 4);
      }
      ctx.restore();
    }

    // 1.4 Solid-to-shattering cleared rows -> plasma laser cleavage + dual echo shear lines
    for (let i = this.cleaves.length - 1; i >= 0; i--) {
      const w = this.cleaves[i];
      if (w.delay > 0) {
        w.delay -= dtMs;
        ctx.save();
        for (let c = 0; c < w.cellColors.length; c++) {
          const col = w.cellColors[c];
          if (!col) continue;
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = col;
          ctx.fillRect(c * this.cellSize, w.y, this.cellSize + 0.35, w.height + 0.35);
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(c * this.cellSize, w.y, this.cellSize + 0.35, w.height + 0.35);
        }
        ctx.restore();
        continue;
      }

      w.age += dtMs;
      if (w.age >= w.life) {
        this.cleaves.splice(i, 1);
        continue;
      }
      const t = w.age / w.life;
      const centerY = w.y + w.height / 2;

      ctx.save();
      if (t < 0.24) {
        const ft = t / 0.24;
        const shrink = ft * 3.5;
        for (let c = 0; c < w.cellColors.length; c++) {
          const col = w.cellColors[c];
          if (!col) continue;
          const cx = c * this.cellSize;
          ctx.globalAlpha = (1 - ft * 0.28) * 0.94;
          ctx.fillStyle = col;
          ctx.fillRect(
            cx + shrink * 0.3,
            w.y + shrink,
            this.cellSize - shrink * 0.6 + 0.35,
            w.height - shrink * 2 + 0.35,
          );

          ctx.globalAlpha = (1 - ft * 0.4) * 0.6;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(
            cx + 1,
            w.y + shrink + 1,
            this.cellSize - 2,
            Math.max(2, w.height - shrink * 2 - 2),
          );
        }

        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - ft * 0.18) * (w.strong ? 0.28 : 0.16);
        ctx.fillStyle = w.accentColor;
        ctx.fillRect(0, w.y - 10, this.width, w.height + 20);

        ctx.globalAlpha = (1 - ft * 0.2) * (w.strong ? 0.78 : 0.64);
        ctx.fillRect(0, w.y + shrink, this.width, Math.max(2, w.height - shrink * 2));

        const coreH = w.height * 0.24;
        ctx.globalAlpha = (1 - ft * 0.22) * 0.92;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, centerY - coreH / 2, this.width, coreH);
      } else {
        const ct = (t - 0.24) / 0.76;
        const collapseEase = 1 - Math.pow(1 - ct, 2.5);
        const h = Math.max(2.4, w.height * (1 - collapseEase * 0.88));
        const alpha = (1 - ct * ct) * (w.strong ? 0.98 : 0.86);

        ctx.globalCompositeOperation = 'lighter';

        const bloomH = w.height * (1.85 - collapseEase * 0.8);
        ctx.globalAlpha = (1 - ct) * (w.strong ? 0.36 : 0.22);
        const vGrad = ctx.createLinearGradient(0, centerY - bloomH / 2, 0, centerY + bloomH / 2);
        vGrad.addColorStop(0, 'rgba(255,255,255,0)');
        vGrad.addColorStop(0.5, w.accentColor);
        vGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = vGrad;
        ctx.fillRect(0, centerY - bloomH / 2, this.width, bloomH);

        ctx.globalAlpha = alpha;
        const grad = ctx.createLinearGradient(0, centerY, this.width, centerY);
        const edgeFade = Math.min(0.24, collapseEase * 0.16);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(edgeFade, w.accentColor);
        grad.addColorStop(0.5, w.accentColor);
        grad.addColorStop(1 - edgeFade, w.accentColor);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, centerY - h / 2, this.width, h);

        ctx.globalAlpha = (1 - ct) * 0.82;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, centerY - 0.9, this.width, 1.8);

        const echoOffset = 4 + collapseEase * (w.strong ? 22 : 13);
        ctx.globalAlpha = (1 - ct) * (w.strong ? 0.58 : 0.35);
        ctx.fillStyle = w.accentColor;
        ctx.fillRect(0, centerY - echoOffset, this.width, 1.2);
        ctx.fillRect(0, centerY + echoOffset, this.width, 1.2);
      }
      ctx.restore();
    }

    // 1.5 Vertical wall-rail energy pillars + rising edge surge beams
    for (let i = this.railFlashes.length - 1; i >= 0; i--) {
      const f = this.railFlashes[i];
      if (f.age < 0) {
        f.age += dtMs;
        continue;
      }
      f.age += dtMs;
      if (f.age >= f.life) {
        this.railFlashes.splice(i, 1);
        continue;
      }
      const t = f.age / f.life;

      // Flow-tier trace: a comet of energy climbs the U-wall bottom -> top, then settles
      if (f.tierTrace) {
        const climb = 1 - Math.pow(1 - Math.min(1, t * 1.6), 2.4);
        const headY = this.height * climb;
        const alpha = (1 - Math.pow(t, 1.8)) * 0.9;
        const wallH = climb * this.height;
        const w = 2 + f.tierTrace * 1.4;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        const tailH = Math.min(190, wallH);
        const leftTail = ctx.createLinearGradient(0, headY - tailH, 0, headY);
        leftTail.addColorStop(0, 'rgba(255,255,255,0)');
        leftTail.addColorStop(0.72, f.color);
        leftTail.addColorStop(1, '#ffffff');
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = leftTail;
        ctx.fillRect(0, headY - tailH, w, tailH);
        ctx.fillRect(this.width - w, headY - tailH, w, tailH);

        // Comet head flare
        const headR = 6;
        ctx.globalAlpha = alpha * 0.95;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(w / 2, headY, headR * 0.55, 0, Math.PI * 2);
        ctx.arc(this.width - w / 2, headY, headR * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.35;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(w / 2, headY, headR * 1.7, 0, Math.PI * 2);
        ctx.arc(this.width - w / 2, headY, headR * 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      const alpha = (1 - t) * 0.95;
      const bleedW = f.fullWall ? 30 : 18;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.45;
      const leftGrad = ctx.createLinearGradient(0, 0, bleedW, 0);
      leftGrad.addColorStop(0, f.color);
      leftGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, f.y, bleedW, f.height);

      const rightGrad = ctx.createLinearGradient(this.width, 0, this.width - bleedW, 0);
      rightGrad.addColorStop(0, f.color);
      rightGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rightGrad;
      ctx.fillRect(this.width - bleedW, f.y, bleedW, f.height);

      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = f.color;
      ctx.fillRect(0, f.y, 4, f.height);
      ctx.fillRect(this.width - 4, f.y, 4, f.height);

      ctx.globalAlpha = alpha * 0.8;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, f.y, 1.5, f.height);
      ctx.fillRect(this.width - 1.5, f.y, 1.5, f.height);

      if (f.fullWall) {
        const pulseH = 100;
        const pulseY = (1 - Math.pow(t, 0.72)) * (this.height + pulseH) - pulseH;
        const pGrad = ctx.createLinearGradient(0, pulseY, 0, pulseY + pulseH);
        pGrad.addColorStop(0, 'rgba(255,255,255,0)');
        pGrad.addColorStop(0.5, '#ffffff');
        pGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = (1 - t) * 0.88;
        ctx.fillStyle = pGrad;
        ctx.fillRect(0, pulseY, 3, pulseH);
        ctx.fillRect(this.width - 3, pulseY, 3, pulseH);
      }
      ctx.restore();
    }

    // 1.55 Flow tier chevron wakes (inside the clipped matrix, climbing upward)
    if (this.tierChevrons.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.tierChevrons.length - 1; i >= 0; i--) {
        const c = this.tierChevrons[i];
        c.age += dtMs;
        if (c.age >= c.life) {
          this.tierChevrons.splice(i, 1);
          continue;
        }
        const t = c.age / c.life;
        c.x += c.vx * dtSec;
        c.y += c.vy * dtSec;
        const w = c.width * (1 - t * 0.4);
        const h = w * 0.55;
        const alpha = Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * Math.pow(1 - t, 1.3);
        ctx.globalAlpha = alpha * 0.75;
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 2.2 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.moveTo(c.x - w / 2, c.y + h);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(c.x + w / 2, c.y + h);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1.6 All Clear dual-opposing plasma curtain scanline sweep
    for (let i = this.scanlines.length - 1; i >= 0; i--) {
      const sc = this.scanlines[i];
      sc.age += dtMs;
      if (sc.age >= sc.life) {
        this.scanlines.splice(i, 1);
        continue;
      }
      const t = sc.age / sc.life;
      const ease = 1 - Math.pow(1 - t, 2.2);
      const yTop = ease * this.height;
      const yBot = (1 - ease) * this.height;
      const alpha = (1 - t) * 0.92;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.34;
      const topTrail = ctx.createLinearGradient(0, yTop - 44, 0, yTop);
      topTrail.addColorStop(0, 'rgba(255,255,255,0)');
      topTrail.addColorStop(1, sc.color);
      ctx.fillStyle = topTrail;
      ctx.fillRect(0, yTop - 44, this.width, 44);

      const botTrail = ctx.createLinearGradient(0, yBot, 0, yBot + 44);
      botTrail.addColorStop(0, sc.color);
      botTrail.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = botTrail;
      ctx.fillRect(0, yBot, this.width, 44);

      ctx.globalAlpha = alpha;
      ctx.fillStyle = sc.color;
      ctx.fillRect(0, yTop - 3, this.width, 6);
      ctx.fillRect(0, yBot - 3, this.width, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, yTop - 0.9, this.width, 1.8);
      ctx.fillRect(0, yBot - 0.9, this.width, 1.8);
      ctx.restore();
    }

    ctx.restore(); // End interior clip

    // =========================================================================
    // PASS 1.5: Continuous U-wall thruster — outline energy + outward exhaust
    // =========================================================================
    if (this.ambientDrive > 0.5) {
      const driveNorm = this.ambientDrive / 100;
      const tierBoost = 1 + this.ambientTier * 0.08;
      const [accent, secondary] = this.ambientColors;
      const w = this.width;
      const h = this.height;
      const r = 7;
      this.wallFlowPhase = (this.wallFlowPhase + dtMs * (0.05 + driveNorm * 0.16)) % 120;

      // (A) Outward exhaust sparks: emitted along left wall, right wall and bottom edge
      const fxScale = 1;
      const ratePerSec = (4 + 72 * Math.pow(driveNorm, 1.25)) * fxScale;
      this.thrusterAccum += (dtMs / 1000) * ratePerSec;
      while (this.thrusterAccum >= 1) {
        this.thrusterAccum -= 1;
        if (this.thrusterSparks.length >= 170) break;
        const lenL = h - r;
        const lenB = w - r * 2;
        const total = lenL * 2 + lenB;
        const pick = Math.random() * total;
        let px = 0;
        let py = 0;
        let nx = 0;
        let ny = 0;
        let side: 0 | 1 | 2;
        if (pick < lenL) {
          side = 0;
          const t = pick / lenL;
          px = 0;
          py = t * lenL;
          nx = -1;
          ny = 0;
        } else if (pick < lenL * 2) {
          side = 1;
          const t = (pick - lenL) / lenL;
          px = w;
          py = t * lenL;
          nx = 1;
          ny = 0;
        } else {
          side = 2;
          const t = (pick - lenL * 2) / lenB;
          px = r + t * lenB;
          py = h;
          nx = 0;
          ny = 1;
        }
        // Bias emission toward lower half slightly so plumes read like lift thrusters
        if (side !== 2 && py < h * 0.25 && Math.random() < 0.45) {
          py = h * (0.3 + Math.random() * 0.68);
        }
        const speed = (60 + 150 * driveNorm) * tierBoost * (0.55 + Math.random() * 0.9);
        // Slight downward drift along the wall for side thrusters
        const driftY = side === 2 ? (Math.random() - 0.5) * 0.35 : 0.35 + Math.random() * 0.35;
        const ang = Math.atan2(ny + driftY, nx);
        const roll = Math.random();
        const color = roll < 0.58 ? accent : roll < 0.86 ? secondary : '#ffffff';
        this.thrusterSparks.push({
          x: px + nx * (1 + Math.random() * 2.5),
          y: py + ny * (1 + Math.random() * 2.5),
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          drag: 1.6 + Math.random() * 1.4,
          size: (1.3 + Math.random() * 1.9) * (0.8 + driveNorm * 0.6) * (1 + this.ambientTier * 0.06),
          color,
          age: 0,
          life: 240 + Math.random() * (260 + driveNorm * 320),
          whiteCore: Math.random() < 0.4,
        });
      }

      // (B) Continuous U-wall outline glow (single path -> corners are always joined)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const uPath = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, h - r);
        ctx.quadraticCurveTo(0, h, r, h);
        ctx.lineTo(w - r, h);
        ctx.quadraticCurveTo(w, h, w, h - r);
        ctx.lineTo(w, 0);
      };

      const baseAlpha = 0.35 + driveNorm * 0.65;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, accent);
      grad.addColorStop(0.55, secondary);
      grad.addColorStop(1, accent);

      uPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = grad;
      ctx.globalAlpha = baseAlpha * 0.12;
      ctx.lineWidth = 18 + driveNorm * 12;
      ctx.stroke();
      ctx.globalAlpha = baseAlpha * 0.24;
      ctx.lineWidth = 8 + driveNorm * 5;
      ctx.stroke();
      ctx.globalAlpha = baseAlpha * 0.72;
      ctx.lineWidth = 2.2 + driveNorm * 1.2;
      ctx.stroke();

      // Flowing dash pulse travelling down the walls (movement = life)
      ctx.setLineDash([16 + driveNorm * 12, 84]);
      ctx.lineDashOffset = -this.wallFlowPhase;
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = baseAlpha * (0.35 + driveNorm * 0.6);
      ctx.lineWidth = 1.2 + driveNorm * 1.1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // (C) Exhaust sparks draw
      if (this.thrusterSparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = this.thrusterSparks.length - 1; i >= 0; i--) {
          const sp = this.thrusterSparks[i];
          sp.age += dtMs;
          if (sp.age >= sp.life) {
            this.thrusterSparks.splice(i, 1);
            continue;
          }
          sp.x += sp.vx * dtSec;
          sp.y += sp.vy * dtSec;
          const decay = Math.exp(-sp.drag * dtSec);
          sp.vx *= decay;
          sp.vy *= decay;
          const ef = this.edgeFade(sp.x, sp.y);
          if (ef <= 0.01) continue;
          const t = sp.age / sp.life;
          const alpha = Math.pow(1 - t, 1.25) * 0.92 * ef;
          const speed = Math.hypot(sp.vx, sp.vy);
          const ux = speed > 1 ? sp.vx / speed : 0;
          const uy = speed > 1 ? sp.vy / speed : 1;
          const len = sp.size * (2.4 + Math.min(26, speed * 0.045));
          const px = -uy;
          const py = ux;
          const hw = sp.size * 0.55 * (1 - t * 0.4);
          const tailX = sp.x - ux * len;
          const tailY = sp.y - uy * len;

          ctx.globalAlpha = alpha * 0.42;
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.moveTo(sp.x + ux * 1.5, sp.y + uy * 1.5);
          ctx.lineTo(sp.x - ux * len * 0.3 + px * hw * 1.8, sp.y - uy * len * 0.3 + py * hw * 1.8);
          ctx.lineTo(tailX, tailY);
          ctx.lineTo(sp.x - ux * len * 0.3 - px * hw * 1.8, sp.y - uy * len * 0.3 - py * hw * 1.8);
          ctx.closePath();
          ctx.fill();

          ctx.globalAlpha = alpha;
          ctx.fillStyle = sp.whiteCore ? '#ffffff' : sp.color;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - ux * len * 0.3 + px * hw, sp.y - uy * len * 0.3 + py * hw);
          ctx.lineTo(tailX, tailY);
          ctx.lineTo(sp.x - ux * len * 0.3 - px * hw, sp.y - uy * len * 0.3 - py * hw);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // =========================================================================
    // PASS 2: Unclipped Outward-Radiating Arena Effects (bursts freely past U-wall!)
    // =========================================================================

    // 2.0a Additive U-wall frame pulse (GPU-friendly canvas replacement for animated box-shadow)
    if (this.framePulses.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const layers: Array<[number, number]> = [
        [18, 0.1],
        [9, 0.16],
        [3, 0.5],
        [1.2, 0.82],
      ];
      for (let i = this.framePulses.length - 1; i >= 0; i--) {
        const fp = this.framePulses[i];
        fp.age += dtMs;
        if (fp.age >= fp.life) {
          this.framePulses.splice(i, 1);
          continue;
        }
        const t = fp.age / fp.life;
        const env = Math.pow(1 - t, 1.6) * Math.min(1, t * 14) * fp.strength;
        const r = 7;
        const w = this.width;
        const h = this.height;
        for (const [lw, alpha] of layers) {
          ctx.globalAlpha = Math.max(0, Math.min(1, env * alpha));
          ctx.strokeStyle = fp.color;
          ctx.lineWidth = lw;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, h - r);
          ctx.quadraticCurveTo(0, h, r, h);
          ctx.lineTo(w - r, h);
          ctx.quadraticCurveTo(w, h, w, h - r);
          ctx.lineTo(w, 0);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 2.0 Geometric Shockwaves (diamond / tall rect / octagon breaking past walls)
    if (this.shockwaves.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        if (sw.delay > 0) {
          sw.delay -= dtMs;
          continue;
        }
        sw.age += dtMs;
        if (sw.age >= sw.life) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        const t = sw.age / sw.life;
        const ease = 1 - Math.pow(1 - t, 3.1);
        const radius = 14 + ease * sw.maxRadius;
        const alpha = (1 - t) * (1 - t * 0.5);

        ctx.save();
        ctx.translate(sw.x, sw.y);
        ctx.rotate(sw.rotation + (sw.shape === 'rect' ? 0 : ease * 0.14));

        ctx.beginPath();
        if (sw.shape === 'rect') {
          const rx = radius * 0.72;
          const ry = radius * 1.15;
          ctx.rect(-rx, -ry, rx * 2, ry * 2);
        } else if (sw.shape === 'octagon') {
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            const px = Math.cos(a) * radius;
            const py = Math.sin(a) * radius;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else {
          ctx.moveTo(0, -radius);
          ctx.lineTo(radius, 0);
          ctx.lineTo(0, radius);
          ctx.lineTo(-radius, 0);
          ctx.closePath();
        }

        ctx.globalAlpha = alpha * (sw.heavy ? 0.3 : 0.2);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(4, (1 - t) * (sw.heavy ? 13 : 8));
        ctx.stroke();

        ctx.globalAlpha = alpha * (sw.heavy ? 0.9 : 0.65);
        ctx.lineWidth = Math.max(1.2, (1 - t) * (sw.heavy ? 4.2 : 2.6));
        ctx.stroke();

        if (sw.heavy && t < 0.72) {
          ctx.globalAlpha = (1 - t / 0.72) * 0.74;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 2.1 S-Spin / Z-Spin: Stepped Zigzag Geometric Lightning Shear piercing past walls
    if (this.zigzags.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.zigzags.length - 1; i >= 0; i--) {
        const z = this.zigzags[i];
        z.age += dtMs;
        if (z.age >= z.life) {
          this.zigzags.splice(i, 1);
          continue;
        }
        const t = z.age / z.life;
        const reach = Math.min(this.width * 0.62 + this.bleedX * 0.45, this.width * (0.4 + Math.min(1, t * 2.2) * 0.55));
        const stepX = this.cellSize * 1.15;
        const stepY = this.cellSize * 0.9 * z.polarity;
        const alpha = Math.pow(1 - t, 1.35);

        ctx.save();
        ctx.translate(z.x, z.y);

        const grad = ctx.createLinearGradient(-reach, 0, reach, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.16, z.color);
        grad.addColorStop(0.84, z.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');

        ctx.beginPath();
        ctx.moveTo(-reach, stepY);
        ctx.lineTo(-stepX, stepY);
        ctx.lineTo(0, -stepY * 0.1);
        ctx.lineTo(stepX, -stepY);
        ctx.lineTo(reach, -stepY);

        ctx.globalAlpha = alpha * 0.34;
        ctx.strokeStyle = grad;
        ctx.lineWidth = (1 - t) * 18 + 3;
        ctx.lineJoin = 'miter';
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.94;
        ctx.lineWidth = (1 - t) * 6.5 + 1.2;
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (1 - t) * 2.2 + 0.5;
        ctx.stroke();

        ctx.translate(0, stepY * 0.55);
        ctx.globalAlpha = alpha * 0.45;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 2.2 J-Spin / L-Spin: 90-Degree Right-Angle Hook Energy Sweep piercing past wall
    if (this.hooks.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.hooks.length - 1; i >= 0; i--) {
        const hk = this.hooks[i];
        hk.age += dtMs;
        if (hk.age >= hk.life) {
          this.hooks.splice(i, 1);
          continue;
        }
        const t = hk.age / hk.life;
        const ease = 1 - Math.pow(1 - Math.min(1, t * 2.1), 2.8);
        const alpha = Math.pow(1 - t, 1.35);
        const vertLen = this.height * 0.34 * ease;
        const horizLen = Math.min(this.width * 0.85, this.width * 0.95 * ease) * hk.dir;

        ctx.save();
        ctx.translate(hk.x, hk.y);

        ctx.beginPath();
        ctx.moveTo(0, -vertLen);
        ctx.lineTo(0, 0);
        ctx.lineTo(horizLen, 0);

        ctx.globalAlpha = alpha * 0.34;
        ctx.strokeStyle = hk.color;
        ctx.lineWidth = (1 - t) * 18 + 3;
        ctx.lineJoin = 'miter';
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.95;
        ctx.lineWidth = (1 - t) * 6.5 + 1.2;
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (1 - t) * 2.1 + 0.5;
        ctx.stroke();

        const tick = 16 + ease * 24;
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = hk.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hk.dir * tick, -tick);
        ctx.lineTo(hk.dir * tick, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 2.3 I-Spin: Hyper-Sharp Full-Span Railgun Pierce Beam cutting past both U-walls
    if (this.railguns.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.railguns.length - 1; i >= 0; i--) {
        const rg = this.railguns[i];
        rg.age += dtMs;
        if (rg.age >= rg.life) {
          this.railguns.splice(i, 1);
          continue;
        }
        const t = rg.age / rg.life;
        const alpha = Math.pow(1 - t, 1.3);
        const beamH = Math.max(2, (1 - t) * 14);
        const leftX = -this.bleedX * 0.82;
        const spanW = this.width + this.bleedX * 1.64;

        const beamGrad = ctx.createLinearGradient(leftX, rg.y, leftX + spanW, rg.y);
        beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
        beamGrad.addColorStop(0.18, rg.color);
        beamGrad.addColorStop(0.82, rg.color);
        beamGrad.addColorStop(1, 'rgba(255,255,255,0)');

        ctx.globalAlpha = alpha * 0.35;
        ctx.fillStyle = beamGrad;
        ctx.fillRect(leftX, rg.y - beamH * 1.4, spanW, beamH * 2.8);

        ctx.globalAlpha = alpha * 0.95;
        ctx.fillRect(leftX, rg.y - beamH * 0.5, spanW, beamH);

        const coreGrad = ctx.createLinearGradient(leftX, rg.y, leftX + spanW, rg.y);
        coreGrad.addColorStop(0, 'rgba(255,255,255,0)');
        coreGrad.addColorStop(0.2, '#ffffff');
        coreGrad.addColorStop(0.8, '#ffffff');
        coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = coreGrad;
        ctx.fillRect(leftX, rg.y - 1.2, spanW, 2.4);

        const spread = 24 + t * 155;
        const rRad = 10 + t * 26;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(1.2, (1 - t) * 3);
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.arc(rg.x - spread, rg.y, rRad, 0, Math.PI * 2);
        ctx.moveTo(rg.x + spread + rRad, rg.y);
        ctx.arc(rg.x + spread, rg.y, rRad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2.4 Starburst / Mini Star Flares radiating past walls
    if (this.starFlares.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.starFlares.length - 1; i >= 0; i--) {
        const sf = this.starFlares[i];
        sf.age += dtMs;
        if (sf.age >= sf.life) {
          this.starFlares.splice(i, 1);
          continue;
        }
        const t = sf.age / sf.life;
        const ease = 1 - Math.pow(1 - t, 2.6);
        const len = sf.maxLen * (0.25 + ease * 0.75);
        const w = Math.max(1.5, (1 - t) * 7.5);
        const alpha = Math.pow(1 - t, 1.35);

        ctx.save();
        ctx.translate(sf.x, sf.y);
        ctx.rotate(t * sf.spinSpeed);

        for (let k = 0; k < sf.spokes; k++) {
          ctx.rotate((Math.PI * 2) / sf.spokes);
          ctx.globalAlpha = alpha * 0.36;
          ctx.fillStyle = sf.color;
          ctx.beginPath();
          ctx.moveTo(0, -w * 1.4);
          ctx.lineTo(len, 0);
          ctx.lineTo(0, w * 1.4);
          ctx.closePath();
          ctx.fill();

          ctx.globalAlpha = alpha * 0.92;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(0, -w * 0.45);
          ctx.lineTo(len * 0.86, 0);
          ctx.lineTo(0, w * 0.45);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 2.5 Outward-fanning luminous needle light ribbons (2D velocity vector aligned)
    if (this.ribbons.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.ribbons.length - 1; i >= 0; i--) {
        const r = this.ribbons[i];
        r.age += dtMs;
        if (r.age >= r.life) {
          this.ribbons.splice(i, 1);
          continue;
        }
        const t = r.age / r.life;
        r.x += r.vx * dtSec;
        r.y += r.vy * dtSec;
        const decay = Math.exp(-3.4 * dtSec);
        r.vx *= decay;
        r.vy *= decay;

        const ef = this.edgeFade(r.x, r.y);
        if (ef <= 0.01) continue;

        const speed = Math.hypot(r.vx, r.vy);
        if (speed < 1) continue;
        const ux = r.vx / speed;
        const uy = r.vy / speed;
        const px = -uy;
        const py = ux;

        const alpha = (1 - t * t) * 0.88 * ef;
        const curLen = r.length * (1 - t * 0.38);
        const halfH = (r.thickness * (1 - t * 0.45)) / 2;
        const headX = r.x;
        const headY = r.y;
        const midX = r.x - ux * (curLen * 0.24);
        const midY = r.y - uy * (curLen * 0.24);
        const tailX = r.x - ux * curLen;
        const tailY = r.y - uy * curLen;

        ctx.globalAlpha = alpha * 0.34;
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.moveTo(headX + ux * 2, headY + uy * 2);
        ctx.lineTo(midX + px * halfH * 2.2, midY + py * halfH * 2.2);
        ctx.lineTo(tailX, tailY);
        ctx.lineTo(midX - px * halfH * 2.2, midY - py * halfH * 2.2);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.fillStyle = r.whiteCore ? '#ffffff' : r.color;
        ctx.beginPath();
        ctx.moveTo(headX, headY);
        ctx.lineTo(midX + px * halfH, midY + py * halfH);
        ctx.lineTo(tailX, tailY);
        ctx.lineTo(midX - px * halfH, midY - py * halfH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2.6 High-Tension Outward-Radiating Kinetic Velocity Spears
    if (this.radialSpears.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.radialSpears.length - 1; i >= 0; i--) {
        const s = this.radialSpears[i];
        s.age += dtMs;
        if (s.age >= s.life) {
          this.radialSpears.splice(i, 1);
          continue;
        }
        const t = s.age / s.life;
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        const decay = Math.exp(-s.drag * dtSec);
        s.vx *= decay;
        s.vy *= decay;

        const ef = this.edgeFade(s.x, s.y);
        if (ef <= 0.01) continue;

        const speed = Math.hypot(s.vx, s.vy);
        if (speed < 2) continue;
        const ux = s.vx / speed;
        const uy = s.vy / speed;
        const px = -uy;
        const py = ux;

        const len = (s.baseLen + speed * s.velStretch) * (1 - t * 0.34);
        const halfW = s.thickness * (1 - t * 0.56) * 0.5;
        const alpha = Math.pow(1 - t, 1.35) * 0.96 * ef;

        const headX = s.x;
        const headY = s.y;
        const midX = s.x - ux * (len * 0.2);
        const midY = s.y - uy * (len * 0.2);
        const tailX = s.x - ux * len;
        const tailY = s.y - uy * len;

        // Pass 1: luminous colored lance aura
        ctx.globalAlpha = alpha * 0.36;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(headX + ux * 2.5, headY + uy * 2.5);
        ctx.lineTo(midX + px * halfW * 2.4, midY + py * halfW * 2.4);
        ctx.lineTo(tailX, tailY);
        ctx.lineTo(midX - px * halfW * 2.4, midY - py * halfW * 2.4);
        ctx.closePath();
        ctx.fill();

        // Pass 2: blazing razor core spear
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.whiteCore ? '#ffffff' : s.color;
        ctx.beginPath();
        ctx.moveTo(headX, headY);
        ctx.lineTo(midX + px * halfW, midY + py * halfW);
        ctx.lineTo(tailX, tailY);
        ctx.lineTo(midX - px * halfW, midY - py * halfW);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2.7 Outward-Shattering Spinning Angular Crystal Shards (zero gravity droop)
    if (this.radialShards.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.radialShards.length - 1; i >= 0; i--) {
        const sh = this.radialShards[i];
        sh.age += dtMs;
        if (sh.age >= sh.life) {
          this.radialShards.splice(i, 1);
          continue;
        }
        const t = sh.age / sh.life;
        sh.x += sh.vx * dtSec;
        sh.y += sh.vy * dtSec;
        const decay = Math.exp(-sh.drag * dtSec);
        sh.vx *= decay;
        sh.vy *= decay;
        sh.angle += sh.vAngle * dtSec;

        const ef = this.edgeFade(sh.x, sh.y);
        if (ef <= 0.01) continue;

        const alpha = Math.pow(1 - t, 1.25) * 0.92 * ef;
        const rx = sh.size * sh.aspect * (1 - t * 0.45);
        const ry = sh.size * (1 - t * 0.45);

        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.angle);

        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(0, ry);
        ctx.lineTo(-rx, 0);
        ctx.lineTo(0, -ry);
        ctx.closePath();

        if (sh.hollow) {
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = sh.color;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          ctx.globalAlpha = alpha * 0.4;
          ctx.fillStyle = sh.color;
          ctx.fill();

          ctx.globalAlpha = alpha * 0.92;
          ctx.fillStyle = sh.color === '#ffffff' ? '#ffffff' : sh.color;
          ctx.beginPath();
          ctx.moveTo(rx * 0.72, 0);
          ctx.lineTo(0, ry * 0.72);
          ctx.lineTo(-rx * 0.72, 0);
          ctx.lineTo(0, -ry * 0.72);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 2.8 Outward-drifting shimmering 4-point star wake glints
    if (this.motes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.motes.length - 1; i >= 0; i--) {
        const m = this.motes[i];
        m.age += dtMs;
        if (m.age >= m.life) {
          this.motes.splice(i, 1);
          continue;
        }
        const t = m.age / m.life;
        m.x += m.vx * dtSec;
        m.y += m.vy * dtSec;
        const decay = Math.exp(-2.8 * dtSec);
        m.vx *= decay;
        m.vy *= decay;

        const ef = this.edgeFade(m.x, m.y);
        if (ef <= 0.01) continue;

        const twinkle = 0.55 + 0.45 * Math.sin(m.age * 0.028 + m.phase);
        const alpha = (1 - t) * twinkle * 0.9 * ef;
        const s = m.size * (1 - t * 0.35);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y - s * 1.45);
        ctx.lineTo(m.x + s * 0.38, m.y - s * 0.38);
        ctx.lineTo(m.x + s * 1.45, m.y);
        ctx.lineTo(m.x + s * 0.38, m.y + s * 0.38);
        ctx.lineTo(m.x, m.y + s * 1.45);
        ctx.lineTo(m.x - s * 0.38, m.y + s * 0.38);
        ctx.lineTo(m.x - s * 1.45, m.y);
        ctx.lineTo(m.x - s * 0.38, m.y - s * 0.38);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2.9 T-Spin Tapered Katana X-Slash + Snapping 4-Corner Tactical Lock-On Reticle
    if (this.slashes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.slashes.length - 1; i >= 0; i--) {
        const r = this.slashes[i];
        r.age += dtMs;
        if (r.age >= r.life) {
          this.slashes.splice(i, 1);
          continue;
        }
        const t = r.age / r.life;
        const ease = 1 - Math.pow(1 - t, 3);
        const half = (r.baseSize * (0.62 + ease * 0.68)) / 2;
        const arm = Math.max(11, half * 0.4);
        const alpha = (1 - t) * 0.96;

        ctx.save();
        ctx.translate(r.x, r.y);

        ctx.beginPath();
        ctx.moveTo(-half, -half + arm);
        ctx.lineTo(-half, -half);
        ctx.lineTo(-half + arm, -half);

        ctx.moveTo(half - arm, -half);
        ctx.lineTo(half, -half);
        ctx.lineTo(half, -half + arm);

        ctx.moveTo(half, half - arm);
        ctx.lineTo(half, half);
        ctx.lineTo(half - arm, half);

        ctx.moveTo(-half + arm, half);
        ctx.lineTo(-half, half);
        ctx.lineTo(-half, half - arm);

        ctx.globalAlpha = alpha * 0.32;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.heavy ? 7 : 5;
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.lineWidth = r.heavy ? 2.4 : 1.8;
        ctx.stroke();

        if (t < 0.78) {
          const st = t / 0.78;
          const slashReach = Math.min(
            this.width * 0.64 + this.bleedX * 0.55,
            this.width * (0.6 + st * 0.38),
          );
          const dx = Math.cos(r.angle) * slashReach;
          const dy = Math.sin(r.angle) * slashReach;
          const auraThick = (1 - st) * (r.heavy ? 12 : 8) + 2;
          const midThick = (1 - st) * (r.heavy ? 4.6 : 3.0) + 0.8;
          const coreThick = (1 - st) * (r.heavy ? 1.8 : 1.2) + 0.35;

          // Primary tapered katana blade slicing clean past both U-walls
          ctx.globalAlpha = (1 - st) * 0.34;
          ctx.fillStyle = r.color;
          drawTaperedBlade(ctx, dx, dy, auraThick);

          ctx.globalAlpha = (1 - st) * 0.94;
          drawTaperedBlade(ctx, dx, dy, midThick);

          ctx.globalAlpha = (1 - st) * 0.92;
          ctx.fillStyle = '#ffffff';
          drawTaperedBlade(ctx, dx * 0.92, dy * 0.92, coreThick);

          if (r.cross) {
            const cdx = dx * 0.84;
            const cdy = -dy * 0.84;
            ctx.globalAlpha = (1 - st) * 0.34;
            ctx.fillStyle = r.color;
            drawTaperedBlade(ctx, cdx, cdy, auraThick * 0.9);

            ctx.globalAlpha = (1 - st) * 0.92;
            drawTaperedBlade(ctx, cdx, cdy, midThick * 0.9);

            ctx.globalAlpha = (1 - st) * 0.9;
            ctx.fillStyle = '#ffffff';
            drawTaperedBlade(ctx, cdx * 0.9, cdy * 0.9, coreThick * 0.9);
          }

          // Tier 4 OVERDRIVE Chromatic Prism Split Blade
          if (r.chromaticSplit) {
            ctx.save();
            ctx.translate(4, -5);
            ctx.globalAlpha = (1 - st) * 0.52;
            ctx.fillStyle = '#fb7185';
            drawTaperedBlade(ctx, dx * 0.96, dy * 0.96, midThick * 0.72);
            ctx.translate(-8, 10);
            ctx.fillStyle = '#fef08a';
            drawTaperedBlade(ctx, dx * 0.96, dy * 0.96, midThick * 0.72);
            ctx.restore();
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }
}
