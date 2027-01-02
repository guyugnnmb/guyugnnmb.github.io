import {
  applyEventToTechniqueCounts,
  createEmptyTechniqueCounts,
  type TechniqueCounts,
} from './tetrisStats';

export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type RotationState = 0 | 1 | 2 | 3;
export type RotationDirection = 1 | -1 | 2;
export type CellValue = TetrominoType | null;
export type Board = CellValue[][];
export type GameStatus = 'idle' | 'playing' | 'paused' | 'gameover';
export type LastAction = 'none' | 'move' | 'rotate' | 'drop';
export type SpinType = 'none' | 't-spin-mini' | 't-spin' | 'all-spin';

export interface ActivePiece {
  type: TetrominoType;
  rotation: RotationState;
  x: number;
  y: number;
}

export interface ClearedRowSnapshot {
  row: number;
  cells: CellValue[];
}

export interface ClearCallout {
  id: number;
  pieceType: TetrominoType;
  lines: number;
  spin: SpinType;
  label: string;
  subLabel: string;
  b2b: number;
  b2bBonus: number;
  /** Accumulated super-charge released as extra surge attack when B2B snaps */
  chargeBurst?: number;
  combo: number;
  allClear: boolean;
  points: number;
  attack: number;
  clearedRows: ClearedRowSnapshot[];
  lockCenter: { x: number; y: number };
}

export interface AttackBreakdown {
  attack: number;
  baseAttack: number;
  b2bBonus: number;
  allClearBonus: number;
}

export interface TetrisState {
  board: Board;
  active: ActivePiece;
  queue: TetrominoType[];
  hold: TetrominoType | null;
  canHold: boolean;
  score: number;
  lines: number;
  level: number;
  status: GameStatus;
  lastClearCount: number;
  piecesPlaced: number;
  // Competitive mechanics & telemetry
  lastAction: LastAction;
  lastKickIndex: number;
  lastRotateWas180: boolean;
  lockTimerMs: number;
  lockResets: number;
  lowestY: number;
  b2bCount: number;
  maxB2B: number;
  /** B2B charge counter: +1 on every difficult action (Quad / any Spin, even zero-line spin). Resets on B2B break. */
  superCharge: number;
  maxSuperCharge: number;
  combo: number;
  maxCombo: number;
  totalAttack: number;
  maxAttack: number;
  tSpinCount: number;
  allSpinCount: number;
  quadCount: number;
  allClearCount: number;
  techniques: TechniqueCounts;
  calloutSeq: number;
  lastEvent: ClearCallout | null;
}

export const BOARD_COLS = 10;
export const VISIBLE_ROWS = 20;
export const BUFFER_ROWS = 4;
export const TOTAL_ROWS = VISIBLE_ROWS + BUFFER_ROWS;
export const NEXT_PREVIEW_COUNT = 5;
export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;

export const ALL_TETROMINOES: readonly TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

// Guideline SRS rotation states in local [dx, dy] coordinates (+x right, +y down)
export const PIECE_SHAPES: Record<TetrominoType, Record<RotationState, ReadonlyArray<readonly [number, number]>>> = {
  I: {
    0: [[0, 1], [1, 1], [2, 1], [3, 1]],
    1: [[2, 0], [2, 1], [2, 2], [2, 3]],
    2: [[0, 2], [1, 2], [2, 2], [3, 2]],
    3: [[1, 0], [1, 1], [1, 2], [1, 3]],
  },
  O: {
    0: [[1, 0], [2, 0], [1, 1], [2, 1]],
    1: [[1, 0], [2, 0], [1, 1], [2, 1]],
    2: [[1, 0], [2, 0], [1, 1], [2, 1]],
    3: [[1, 0], [2, 0], [1, 1], [2, 1]],
  },
  T: {
    0: [[1, 0], [0, 1], [1, 1], [2, 1]],
    1: [[1, 0], [1, 1], [2, 1], [1, 2]],
    2: [[0, 1], [1, 1], [2, 1], [1, 2]],
    3: [[1, 0], [0, 1], [1, 1], [1, 2]],
  },
  S: {
    0: [[1, 0], [2, 0], [0, 1], [1, 1]],
    1: [[1, 0], [1, 1], [2, 1], [2, 2]],
    2: [[1, 1], [2, 1], [0, 2], [1, 2]],
    3: [[0, 0], [0, 1], [1, 1], [1, 2]],
  },
  Z: {
    0: [[0, 0], [1, 0], [1, 1], [2, 1]],
    1: [[2, 0], [1, 1], [2, 1], [1, 2]],
    2: [[0, 1], [1, 1], [1, 2], [2, 2]],
    3: [[1, 0], [0, 1], [1, 1], [0, 2]],
  },
  J: {
    0: [[0, 0], [0, 1], [1, 1], [2, 1]],
    1: [[1, 0], [2, 0], [1, 1], [1, 2]],
    2: [[0, 1], [1, 1], [2, 1], [2, 2]],
    3: [[1, 0], [1, 1], [0, 2], [1, 2]],
  },
  L: {
    0: [[2, 0], [0, 1], [1, 1], [2, 1]],
    1: [[1, 0], [1, 1], [1, 2], [2, 2]],
    2: [[0, 1], [1, 1], [2, 1], [0, 2]],
    3: [[0, 0], [1, 0], [1, 1], [1, 2]],
  },
};

// SRS+ wall-kick tables in screen coordinates (+x right, +y down)
const JLSTZ_KICKS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  // TETR.IO SRS+ 180-degree kicks
  '0>2': [[0, 0], [0, -1], [1, -1], [-1, -1], [1, 0], [-1, 0]],
  '2>0': [[0, 0], [0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]],
  '1>3': [[0, 0], [1, 0], [1, -2], [1, -1], [0, -2], [0, -1]],
  '3>1': [[0, 0], [-1, 0], [-1, -2], [-1, -1], [0, -2], [0, -1]],
};

// TETR.IO SRS+ symmetric I-piece kick table (+x right, +y down)
const I_KICKS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '0>1': [[0, 0], [1, 0], [-2, 0], [-2, 1], [1, -2]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [2, 1], [-1, -2]],
  '1>0': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '3>2': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  // 180-degree I-piece flips
  '0>2': [[0, 0], [0, -1]],
  '2>0': [[0, 0], [0, 1]],
  '1>3': [[0, 0], [1, 0]],
  '3>1': [[0, 0], [-1, 0]],
};

// Guideline score tables
const LINE_SCORE_TABLE: readonly number[] = [0, 100, 300, 500, 800];
const SPIN_SCORE_TABLE: readonly number[] = [400, 800, 1200, 1600, 2000];
const TSPIN_MINI_SCORE_TABLE: readonly number[] = [100, 200, 400, 400, 400];
const ALL_CLEAR_SCORE_TABLE: readonly number[] = [0, 800, 1200, 1800, 2000];

// TETR.IO base garbage attack tables (All-Spin matches Full T-Spin damage)
const NORMAL_ATTACK_TABLE: readonly number[] = [0, 0, 1, 2, 4];
const SPIN_ATTACK_TABLE: readonly number[] = [0, 2, 4, 6, 8];
const TSPIN_MINI_ATTACK_TABLE: readonly number[] = [0, 0, 1, 2, 2];
const TETRIO_ALL_CLEAR_BONUS = 5;

export function createEmptyBoard(): Board {
  return Array.from({ length: TOTAL_ROWS }, () => Array<CellValue>(BOARD_COLS).fill(null));
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export function generateBag(rng: () => number = Math.random): TetrominoType[] {
  const bag: TetrominoType[] = [...ALL_TETROMINOES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

function ensureQueue(queue: TetrominoType[], rng: () => number): TetrominoType[] {
  let next = [...queue];
  while (next.length < 7) {
    next = [...next, ...generateBag(rng)];
  }
  return next;
}

export function getPieceCells(piece: ActivePiece): Array<{ x: number; y: number }> {
  return PIECE_SHAPES[piece.type][piece.rotation].map(([dx, dy]) => ({
    x: piece.x + dx,
    y: piece.y + dy,
  }));
}

export function canPlacePiece(board: Board, piece: ActivePiece): boolean {
  for (const cell of getPieceCells(piece)) {
    if (cell.x < 0 || cell.x >= BOARD_COLS || cell.y < 0 || cell.y >= TOTAL_ROWS) {
      return false;
    }
    if (board[cell.y][cell.x] !== null) {
      return false;
    }
  }
  return true;
}

export function isPieceGrounded(board: Board, piece: ActivePiece): boolean {
  return !canPlacePiece(board, { ...piece, y: piece.y + 1 });
}

export function spawnPiece(type: TetrominoType, board: Board): { piece: ActivePiece; valid: boolean } {
  const primaryY = BUFFER_ROWS - 1;
  const primary: ActivePiece = { type, rotation: 0, x: 3, y: primaryY };
  if (canPlacePiece(board, primary)) {
    return { piece: primary, valid: true };
  }
  const fallback: ActivePiece = { type, rotation: 0, x: 3, y: Math.max(0, primaryY - 1) };
  if (canPlacePiece(board, fallback)) {
    return { piece: fallback, valid: true };
  }
  return { piece: fallback, valid: false };
}

export function getGravityMs(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  const seconds = Math.pow(0.8 - (lv - 1) * 0.007, lv - 1);
  return Math.max(20, Math.round(seconds * 1000));
}

export function computeLineClearScore(cleared: number, level: number): number {
  const count = Math.max(0, Math.min(4, cleared));
  return LINE_SCORE_TABLE[count] * Math.max(1, level);
}

/**
 * TETR.IO B2B chaining bonus:
 * 0 -> 0 | 1-2 -> +1 | 3-7 -> +2 | 8-23 -> +3 | 24+ -> +4 ...
 */
export function computeTetrioB2BBonus(b2bCount: number): number {
  if (b2bCount < 1) return 0;
  return 1 + Math.floor(Math.log(1 + b2bCount * 0.8));
}

/**
 * TETR.IO garbage attack calculation (All-Spin uses Full T-Spin base attack):
 * - Base: Single 0, Double 1, Triple 2, Quad 4 | Mini 0/1 | T-Spin & All-Spin 2/4/6
 * - B2B Chaining bonus added to difficult clears
 * - Combo multiplier: floor((base + b2b) * (1 + 0.25 * combo))
 * - Single-line combo floor: floor(ln(1 + 1.25 * combo))
 * - Perfect Clear / All Clear: flat +5 stacked on top of clear attack
 */
export function computeTetrioAttack(params: {
  lines: number;
  spin: SpinType;
  b2bCount: number;
  combo: number;
  allClear: boolean;
}): AttackBreakdown {
  const lines = Math.max(0, Math.min(4, params.lines));
  if (lines === 0) {
    return { attack: 0, baseAttack: 0, b2bBonus: 0, allClearBonus: 0 };
  }

  let baseAttack = 0;
  if (params.spin === 't-spin' || params.spin === 'all-spin') {
    baseAttack = SPIN_ATTACK_TABLE[lines];
  } else if (params.spin === 't-spin-mini') {
    baseAttack = TSPIN_MINI_ATTACK_TABLE[lines];
  } else {
    baseAttack = NORMAL_ATTACK_TABLE[lines];
  }

  const isDifficult = lines === 4 || params.spin !== 'none';
  const b2bBonus = isDifficult && params.b2bCount >= 1 ? computeTetrioB2BBonus(params.b2bCount) : 0;
  const raw = baseAttack + b2bBonus;

  let attack = raw;
  if (params.combo >= 1) {
    const multiplied = Math.floor(raw * (1 + 0.25 * params.combo));
    if (lines === 1 && baseAttack === 0) {
      const singleLog = Math.floor(Math.log(1 + 1.25 * params.combo));
      attack = Math.max(multiplied, singleLog);
    } else {
      attack = multiplied;
    }
  }

  const allClearBonus = params.allClear ? TETRIO_ALL_CLEAR_BONUS : 0;
  attack += allClearBonus;

  return { attack, baseAttack, b2bBonus, allClearBonus };
}

export function createInitialGame(
  rng: () => number = Math.random,
  initialStatus: GameStatus = 'playing',
): TetrisState {
  const board = createEmptyBoard();
  const bag1 = generateBag(rng);
  const bag2 = generateBag(rng);
  const firstType = bag1[0];
  const queue = [...bag1.slice(1), ...bag2];
  const { piece } = spawnPiece(firstType, board);

  return {
    board,
    active: piece,
    queue,
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    status: initialStatus,
    lastClearCount: 0,
    piecesPlaced: 0,
    lastAction: 'none',
    lastKickIndex: 0,
    lastRotateWas180: false,
    lockTimerMs: 0,
    lockResets: 0,
    lowestY: piece.y,
    b2bCount: -1,
    maxB2B: 0,
    superCharge: 0,
    maxSuperCharge: 0,
    combo: -1,
    maxCombo: 0,
    totalAttack: 0,
    maxAttack: 0,
    tSpinCount: 0,
    allSpinCount: 0,
    quadCount: 0,
    allClearCount: 0,
    techniques: createEmptyTechniqueCounts(),
    calloutSeq: 0,
    lastEvent: null,
  };
}

export function getGhostY(board: Board, piece: ActivePiece): number {
  let y = piece.y;
  while (canPlacePiece(board, { ...piece, y: y + 1 })) {
    y++;
  }
  return y;
}

function isBoardOccupied(board: Board, x: number, y: number): boolean {
  if (x < 0 || x >= BOARD_COLS || y >= TOTAL_ROWS) return true;
  if (y < 0) return false;
  return board[y][x] !== null;
}

/**
 * Full Spin detection (T-Spin 3-corner + All-Spin Immobility rule):
 * - T-piece: Guideline 3-corner / 2-front-corner / SRS Kick-5 upgrade
 * - I / J / L / S / Z: Immobile in all 4 cardinal directions after rotation -> 'all-spin'
 */
export function detectSpin(
  board: Board,
  piece: ActivePiece,
  lastAction: LastAction,
  lastKickIndex: number,
  lastRotateWas180: boolean,
): SpinType {
  if (lastAction !== 'rotate' || piece.type === 'O') return 'none';

  if (piece.type === 'T') {
    const cx = piece.x + 1;
    const cy = piece.y + 1;

    const tl = isBoardOccupied(board, cx - 1, cy - 1);
    const tr = isBoardOccupied(board, cx + 1, cy - 1);
    const bl = isBoardOccupied(board, cx - 1, cy + 1);
    const br = isBoardOccupied(board, cx + 1, cy + 1);

    const occupiedCount = (tl ? 1 : 0) + (tr ? 1 : 0) + (bl ? 1 : 0) + (br ? 1 : 0);
    if (occupiedCount < 3) return 'none';

    let frontOccupied = 0;
    if (piece.rotation === 0) frontOccupied = (tl ? 1 : 0) + (tr ? 1 : 0);
    else if (piece.rotation === 1) frontOccupied = (tr ? 1 : 0) + (br ? 1 : 0);
    else if (piece.rotation === 2) frontOccupied = (bl ? 1 : 0) + (br ? 1 : 0);
    else frontOccupied = (tl ? 1 : 0) + (bl ? 1 : 0);

    if (frontOccupied === 2) return 't-spin';
    if (!lastRotateWas180 && lastKickIndex === 4) return 't-spin';
    return 't-spin-mini';
  }

  // All-Spin Immobility check for I, J, L, S, Z
  const blockedUp = !canPlacePiece(board, { ...piece, y: piece.y - 1 });
  const blockedDown = !canPlacePiece(board, { ...piece, y: piece.y + 1 });
  const blockedLeft = !canPlacePiece(board, { ...piece, x: piece.x - 1 });
  const blockedRight = !canPlacePiece(board, { ...piece, x: piece.x + 1 });

  return blockedUp && blockedDown && blockedLeft && blockedRight ? 'all-spin' : 'none';
}

// Backward-compatible alias for T-Spin / Spin detection
export const detectTSpin = detectSpin;

function withExtendedLockReset(
  prev: TetrisState,
  nextPiece: ActivePiece,
): Pick<TetrisState, 'lockTimerMs' | 'lockResets' | 'lowestY'> {
  if (nextPiece.y > prev.lowestY) {
    return {
      lockTimerMs: 0,
      lockResets: 0,
      lowestY: nextPiece.y,
    };
  }

  const wasTouched = prev.lockTimerMs > 0 || prev.lockResets > 0 || isPieceGrounded(prev.board, prev.active);
  const isNowGrounded = isPieceGrounded(prev.board, nextPiece);

  if (wasTouched || isNowGrounded) {
    if (prev.lockResets < MAX_LOCK_RESETS) {
      return {
        lockTimerMs: 0,
        lockResets: prev.lockResets + 1,
        lowestY: prev.lowestY,
      };
    }
    return {
      lockTimerMs: prev.lockTimerMs,
      lockResets: prev.lockResets,
      lowestY: prev.lowestY,
    };
  }

  return {
    lockTimerMs: 0,
    lockResets: prev.lockResets,
    lowestY: prev.lowestY,
  };
}

export function movePiece(state: TetrisState, dx: number, dy: number): { state: TetrisState; moved: boolean } {
  if (state.status !== 'playing') return { state, moved: false };
  const candidate: ActivePiece = {
    ...state.active,
    x: state.active.x + dx,
    y: state.active.y + dy,
  };
  if (!canPlacePiece(state.board, candidate)) {
    return { state, moved: false };
  }

  const lockFields =
    dy > 0
      ? candidate.y > state.lowestY
        ? { lockTimerMs: 0, lockResets: 0, lowestY: candidate.y }
        : { lockTimerMs: 0, lockResets: state.lockResets, lowestY: state.lowestY }
      : withExtendedLockReset(state, candidate);

  return {
    state: {
      ...state,
      active: candidate,
      lastAction: dy > 0 && dx === 0 ? 'drop' : 'move',
      lastKickIndex: 0,
      lastRotateWas180: false,
      ...lockFields,
    },
    moved: true,
  };
}

export function rotatePiece(
  state: TetrisState,
  direction: RotationDirection = 1,
): { state: TetrisState; rotated: boolean; kickIndex: number; spinPreview: SpinType } {
  if (state.status !== 'playing') {
    return { state, rotated: false, kickIndex: -1, spinPreview: 'none' };
  }
  const { active } = state;
  if (active.type === 'O') {
    return { state, rotated: true, kickIndex: 0, spinPreview: 'none' };
  }

  const from = active.rotation;
  const to = ((((from + direction) % 4) + 4) % 4) as RotationState;
  const key = `${from}>${to}`;
  const kicks = active.type === 'I' ? I_KICKS[key] : JLSTZ_KICKS[key];
  if (!kicks) {
    return { state, rotated: false, kickIndex: -1, spinPreview: 'none' };
  }

  const is180 = direction === 2;

  for (let i = 0; i < kicks.length; i++) {
    const [kx, ky] = kicks[i];
    const candidate: ActivePiece = {
      ...active,
      rotation: to,
      x: active.x + kx,
      y: active.y + ky,
    };
    if (canPlacePiece(state.board, candidate)) {
      const lockFields = withExtendedLockReset(state, candidate);
      const spinPreview = detectSpin(state.board, candidate, 'rotate', i, is180);
      return {
        state: {
          ...state,
          active: candidate,
          lastAction: 'rotate',
          lastKickIndex: i,
          lastRotateWas180: is180,
          ...lockFields,
        },
        rotated: true,
        kickIndex: i,
        spinPreview,
      };
    }
  }

  return { state, rotated: false, kickIndex: -1, spinPreview: 'none' };
}

export function holdPiece(
  state: TetrisState,
  rng: () => number = Math.random,
): { state: TetrisState; held: boolean } {
  if (state.status !== 'playing' || !state.canHold) {
    return { state, held: false };
  }

  const currentType = state.active.type;
  let nextQueue = ensureQueue(state.queue, rng);
  let incomingType: TetrominoType;

  if (state.hold === null) {
    incomingType = nextQueue[0];
    nextQueue = ensureQueue(nextQueue.slice(1), rng);
  } else {
    incomingType = state.hold;
  }

  const spawned = spawnPiece(incomingType, state.board);

  return {
    held: true,
    state: {
      ...state,
      active: spawned.piece,
      queue: nextQueue,
      hold: currentType,
      canHold: false,
      status: spawned.valid ? state.status : 'gameover',
      lastAction: 'none',
      lastKickIndex: 0,
      lastRotateWas180: false,
      lockTimerMs: 0,
      lockResets: 0,
      lowestY: spawned.piece.y,
    },
  };
}

function formatCalloutLabels(
  pieceType: TetrominoType,
  lines: number,
  spin: SpinType,
): { label: string; subLabel: string } {
  if (spin === 't-spin') {
    if (lines === 0) return { label: 'T-SPIN', subLabel: 'T旋空转' };
    if (lines === 1) return { label: 'T-SPIN SINGLE', subLabel: 'T旋单消' };
    if (lines === 2) return { label: 'T-SPIN DOUBLE', subLabel: 'T旋双消' };
    return { label: 'T-SPIN TRIPLE', subLabel: 'T旋三消' };
  }
  if (spin === 't-spin-mini') {
    if (lines === 0) return { label: 'T-SPIN MINI', subLabel: '迷你T旋' };
    if (lines === 1) return { label: 'T-SPIN MINI SINGLE', subLabel: '迷你T旋单消' };
    return { label: 'T-SPIN MINI DOUBLE', subLabel: '迷你T旋双消' };
  }
  if (spin === 'all-spin') {
    if (lines === 0) return { label: `${pieceType}-SPIN`, subLabel: `${pieceType}旋空转` };
    if (lines === 1) return { label: `${pieceType}-SPIN SINGLE`, subLabel: `${pieceType}旋单消` };
    if (lines === 2) return { label: `${pieceType}-SPIN DOUBLE`, subLabel: `${pieceType}旋双消` };
    if (lines === 3) return { label: `${pieceType}-SPIN TRIPLE`, subLabel: `${pieceType}旋三消` };
    return { label: `${pieceType}-SPIN QUAD`, subLabel: `${pieceType}旋四消` };
  }
  if (lines === 1) return { label: 'SINGLE', subLabel: '单消' };
  if (lines === 2) return { label: 'DOUBLE', subLabel: '双消' };
  if (lines === 3) return { label: 'TRIPLE', subLabel: '三连消' };
  if (lines === 4) return { label: 'QUAD', subLabel: '四连消' };
  return { label: '', subLabel: '' };
}

export function lockPieceAndSpawn(
  state: TetrisState,
  rng: () => number = Math.random,
): { state: TetrisState; clearedLines: number; event: ClearCallout | null } {
  if (state.status !== 'playing') {
    return { state, clearedLines: 0, event: null };
  }

  const lockedType = state.active.type;
  const spin = detectSpin(
    state.board,
    state.active,
    state.lastAction,
    state.lastKickIndex,
    state.lastRotateWas180,
  );

  const nextBoard = cloneBoard(state.board);
  const cells = getPieceCells(state.active);
  let lockedCompletelyAboveVisible = true;
  let sumX = 0;
  let sumY = 0;

  for (const cell of cells) {
    sumX += cell.x;
    sumY += cell.y;
    if (cell.y >= BUFFER_ROWS) lockedCompletelyAboveVisible = false;
    if (cell.y >= 0 && cell.y < TOTAL_ROWS && cell.x >= 0 && cell.x < BOARD_COLS) {
      nextBoard[cell.y][cell.x] = lockedType;
    }
  }

  const lockCenter = {
    x: sumX / Math.max(1, cells.length) + 0.5,
    y: sumY / Math.max(1, cells.length) + 0.5,
  };

  // Capture cleared rows BEFORE collapsing for particle & flash FX
  const survivingRows: Board = [];
  const clearedRows: ClearedRowSnapshot[] = [];
  for (let r = 0; r < TOTAL_ROWS; r++) {
    const isFull = nextBoard[r].every((cell) => cell !== null);
    if (isFull) {
      clearedRows.push({ row: r, cells: [...nextBoard[r]] });
    } else {
      survivingRows.push(nextBoard[r]);
    }
  }
  const clearedLines = clearedRows.length;

  while (survivingRows.length < TOTAL_ROWS) {
    survivingRows.unshift(Array<CellValue>(BOARD_COLS).fill(null));
  }

  const allClear =
    clearedLines > 0 && survivingRows.every((row) => row.every((cell) => cell === null));

  // Difficult action: a Quad OR any Spin — including zero-line spins, which also build B2B & super charge.
  const isDifficultAction = clearedLines === 4 || spin !== 'none';
  const isDifficultClear = clearedLines > 0 && isDifficultAction;

  // Breaking an active B2B charge chain unleashes all accumulated charge stacks as bonus burst attack
  const isChargeBreak =
    !isDifficultAction && clearedLines > 0 && state.b2bCount >= 1 && state.superCharge > 0;
  const chargeBurstAttack = isChargeBreak ? state.superCharge : 0;

  // Charge = difficult actions (Quad / any Spin, incl. zero-line spins) since the last failed clear.
  const nextSuperCharge = isDifficultAction
    ? state.superCharge + 1
    : clearedLines > 0
      ? 0
      : state.superCharge;
  const nextMaxSuperCharge = Math.max(state.maxSuperCharge, nextSuperCharge);

  let nextB2B = state.b2bCount;
  if (isDifficultAction) {
    // Quad or any Spin (zero-line included) increments the B2B counter
    nextB2B = state.b2bCount + 1;
  } else if (clearedLines > 0) {
    nextB2B = -1;
  }
  const nextMaxB2B = Math.max(state.maxB2B, nextB2B > 0 ? nextB2B : 0);

  const nextCombo = clearedLines > 0 ? state.combo + 1 : -1;
  const nextMaxCombo = Math.max(state.maxCombo, nextCombo > 0 ? nextCombo : 0);

  // Guideline score (All-Spin awards Full T-Spin points)
  const lv = Math.max(1, state.level);
  let basePoints = 0;
  if (spin === 't-spin' || spin === 'all-spin') {
    basePoints = SPIN_SCORE_TABLE[Math.min(4, clearedLines)] * lv;
  } else if (spin === 't-spin-mini') {
    basePoints = TSPIN_MINI_SCORE_TABLE[Math.min(4, clearedLines)] * lv;
  } else {
    basePoints = computeLineClearScore(clearedLines, lv);
  }

  const b2bActive = clearedLines > 0 && isDifficultClear && nextB2B >= 1;
  if (b2bActive) {
    basePoints = Math.round(basePoints * 1.5);
  }

  const comboPoints = nextCombo >= 1 ? 50 * nextCombo * lv : 0;
  const allClearPoints = allClear
    ? (b2bActive && clearedLines === 4 ? 3200 : ALL_CLEAR_SCORE_TABLE[Math.min(4, clearedLines)]) * lv
    : 0;
  const totalActionPoints = basePoints + comboPoints + allClearPoints;

  // TETR.IO garbage attack calculation + super-charge burst discharge on B2B break
  const atk = computeTetrioAttack({
    lines: clearedLines,
    spin,
    b2bCount: nextB2B,
    combo: nextCombo,
    allClear,
  });
  const finalAttack = atk.attack + chargeBurstAttack;

  let nextEvent: ClearCallout | null = null;
  let nextSeq = state.calloutSeq;
  if (clearedLines > 0 || spin !== 'none') {
    nextSeq++;
    const { label, subLabel } = formatCalloutLabels(lockedType, clearedLines, spin);
    nextEvent = {
      id: nextSeq,
      pieceType: lockedType,
      lines: clearedLines,
      spin,
      label,
      subLabel,
      b2b: b2bActive ? nextB2B : 0,
      b2bBonus: atk.b2bBonus,
      chargeBurst: chargeBurstAttack > 0 ? chargeBurstAttack : undefined,
      combo: nextCombo >= 1 ? nextCombo : 0,
      allClear,
      points: totalActionPoints,
      attack: finalAttack,
      clearedRows,
      lockCenter,
    };
  }

  const totalLines = state.lines + clearedLines;
  const nextLevel = Math.floor(totalLines / 10) + 1;

  const ensured = ensureQueue(state.queue, rng);
  const [nextType, ...restRaw] = ensured;
  const nextQueue = ensureQueue(restRaw, rng);
  const spawned = spawnPiece(nextType, survivingRows);

  const isGameOver = lockedCompletelyAboveVisible || !spawned.valid;

  return {
    clearedLines,
    event: nextEvent,
    state: {
      ...state,
      board: survivingRows,
      active: spawned.piece,
      queue: nextQueue,
      canHold: true,
      score: state.score + totalActionPoints,
      lines: totalLines,
      level: nextLevel,
      status: isGameOver ? 'gameover' : state.status,
      lastClearCount: clearedLines,
      piecesPlaced: state.piecesPlaced + 1,
      lastAction: 'none',
      lastKickIndex: 0,
      lastRotateWas180: false,
      lockTimerMs: 0,
      lockResets: 0,
      lowestY: spawned.piece.y,
      b2bCount: nextB2B,
      maxB2B: nextMaxB2B,
      superCharge: nextSuperCharge,
      maxSuperCharge: nextMaxSuperCharge,
      combo: nextCombo,
      maxCombo: nextMaxCombo,
      totalAttack: state.totalAttack + finalAttack,
      maxAttack: Math.max(state.maxAttack, finalAttack),
      tSpinCount: state.tSpinCount + (spin === 't-spin' || spin === 't-spin-mini' ? 1 : 0),
      allSpinCount: state.allSpinCount + (spin === 'all-spin' ? 1 : 0),
      quadCount: state.quadCount + (clearedLines === 4 ? 1 : 0),
      allClearCount: state.allClearCount + (allClear ? 1 : 0),
      techniques: nextEvent
        ? applyEventToTechniqueCounts(state.techniques, nextEvent)
        : state.techniques,
      calloutSeq: nextSeq,
      lastEvent: nextEvent ?? state.lastEvent,
    },
  };
}

export function softDrop(
  state: TetrisState,
): { state: TetrisState; moved: boolean; locked: boolean; clearedLines: number } {
  if (state.status !== 'playing') {
    return { state, moved: false, locked: false, clearedLines: 0 };
  }
  const moved = movePiece(state, 0, 1);
  if (moved.moved) {
    return {
      state: {
        ...moved.state,
        score: moved.state.score + 1,
      },
      moved: true,
      locked: false,
      clearedLines: 0,
    };
  }
  return { state, moved: false, locked: false, clearedLines: 0 };
}

export function sonicDrop(state: TetrisState): { state: TetrisState; droppedRows: number } {
  if (state.status !== 'playing') return { state, droppedRows: 0 };
  const ghostY = getGhostY(state.board, state.active);
  const droppedRows = Math.max(0, ghostY - state.active.y);
  if (droppedRows === 0) return { state, droppedRows: 0 };

  const landedPiece: ActivePiece = { ...state.active, y: ghostY };
  const isNewLow = ghostY > state.lowestY;

  return {
    droppedRows,
    state: {
      ...state,
      active: landedPiece,
      score: state.score + droppedRows,
      lastAction: 'drop',
      lastKickIndex: 0,
      lastRotateWas180: false,
      lockTimerMs: isNewLow ? 0 : state.lockTimerMs,
      lockResets: isNewLow ? 0 : state.lockResets,
      lowestY: Math.max(state.lowestY, ghostY),
    },
  };
}

export function stepGravity(
  state: TetrisState,
): { state: TetrisState; moved: boolean; locked: boolean; clearedLines: number } {
  if (state.status !== 'playing') {
    return { state, moved: false, locked: false, clearedLines: 0 };
  }
  const moved = movePiece(state, 0, 1);
  if (moved.moved) {
    return { state: moved.state, moved: true, locked: false, clearedLines: 0 };
  }
  return { state, moved: false, locked: false, clearedLines: 0 };
}

export function tickLockDelay(
  state: TetrisState,
  dtMs: number,
  rng: () => number = Math.random,
): { state: TetrisState; locked: boolean; clearedLines: number; event: ClearCallout | null } {
  if (state.status !== 'playing' || dtMs <= 0) {
    return { state, locked: false, clearedLines: 0, event: null };
  }

  if (!isPieceGrounded(state.board, state.active)) {
    if (state.lockTimerMs === 0) {
      return { state, locked: false, clearedLines: 0, event: null };
    }
    return {
      state: { ...state, lockTimerMs: 0 },
      locked: false,
      clearedLines: 0,
      event: null,
    };
  }

  const nextTimer = state.lockTimerMs + dtMs;
  if (nextTimer >= LOCK_DELAY_MS || state.lockResets >= MAX_LOCK_RESETS) {
    const locked = lockPieceAndSpawn(state, rng);
    return {
      state: locked.state,
      locked: true,
      clearedLines: locked.clearedLines,
      event: locked.event,
    };
  }

  return {
    state: { ...state, lockTimerMs: nextTimer },
    locked: false,
    clearedLines: 0,
    event: null,
  };
}

export function hardDrop(
  state: TetrisState,
  rng: () => number = Math.random,
): { state: TetrisState; droppedRows: number; clearedLines: number; event: ClearCallout | null } {
  if (state.status !== 'playing') {
    return { state, droppedRows: 0, clearedLines: 0, event: null };
  }
  const ghostY = getGhostY(state.board, state.active);
  const droppedRows = Math.max(0, ghostY - state.active.y);
  const landedState: TetrisState = {
    ...state,
    active: { ...state.active, y: ghostY },
    score: state.score + droppedRows * 2,
    lastAction: droppedRows > 0 ? 'drop' : state.lastAction,
  };
  const locked = lockPieceAndSpawn(landedState, rng);
  return {
    state: locked.state,
    droppedRows,
    clearedLines: locked.clearedLines,
    event: locked.event,
  };
}

export function togglePause(state: TetrisState): TetrisState {
  if (state.status === 'playing') return { ...state, status: 'paused' };
  if (state.status === 'paused') return { ...state, status: 'playing' };
  return state;
}
