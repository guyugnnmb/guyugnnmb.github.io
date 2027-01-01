export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type RotationState = 0 | 1 | 2 | 3;
export type CellValue = TetrominoType | null;
export type Board = CellValue[][];
export type GameStatus = 'idle' | 'playing' | 'paused' | 'gameover';

export interface ActivePiece {
  type: TetrominoType;
  rotation: RotationState;
  x: number;
  y: number;
}

export interface TetrisState {
  board: Board;
  active: ActivePiece;
  queue: TetrominoType[];
  score: number;
  lines: number;
  level: number;
  status: GameStatus;
  lastClearCount: number;
  piecesPlaced: number;
}

export const BOARD_COLS = 10;
export const VISIBLE_ROWS = 20;
export const BUFFER_ROWS = 2;
export const TOTAL_ROWS = VISIBLE_ROWS + BUFFER_ROWS;

export const ALL_TETROMINOES: readonly TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

// SRS Guideline rotation states in local [dx, dy] coordinates (x right, y down)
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

// Official SRS wall-kick offset tables converted to screen coordinates (+y downward)
const JLSTZ_KICKS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

const I_KICKS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

const LINE_SCORE_TABLE: readonly number[] = [0, 100, 300, 500, 800];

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

export function spawnPiece(type: TetrominoType, board: Board): { piece: ActivePiece; valid: boolean } {
  // Spawn at top visible edge; fallback 1 row higher in buffer if crowded
  const primaryY = type === 'I' ? 1 : 2;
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
  return Math.max(90, Math.round(780 * Math.pow(0.84, lv - 1)));
}

export function computeLineClearScore(cleared: number, level: number): number {
  const count = Math.max(0, Math.min(4, cleared));
  return LINE_SCORE_TABLE[count] * Math.max(1, level);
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
    score: 0,
    lines: 0,
    level: 1,
    status: initialStatus,
    lastClearCount: 0,
    piecesPlaced: 0,
  };
}

export function getGhostY(board: Board, piece: ActivePiece): number {
  let y = piece.y;
  while (canPlacePiece(board, { ...piece, y: y + 1 })) {
    y++;
  }
  return y;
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
  return {
    state: {
      ...state,
      active: candidate,
    },
    moved: true,
  };
}

export function rotatePiece(
  state: TetrisState,
  direction: 1 | -1 = 1,
): { state: TetrisState; rotated: boolean; kickIndex: number } {
  if (state.status !== 'playing') {
    return { state, rotated: false, kickIndex: -1 };
  }
  const { active } = state;
  if (active.type === 'O') {
    return { state, rotated: true, kickIndex: 0 };
  }

  const from = active.rotation;
  const to = (((from + direction) % 4) + 4) % 4 as RotationState;
  const key = `${from}>${to}`;
  const kicks = active.type === 'I' ? I_KICKS[key] : JLSTZ_KICKS[key];

  for (let i = 0; i < kicks.length; i++) {
    const [kx, ky] = kicks[i];
    const candidate: ActivePiece = {
      ...active,
      rotation: to,
      x: active.x + kx,
      y: active.y + ky,
    };
    if (canPlacePiece(state.board, candidate)) {
      return {
        state: {
          ...state,
          active: candidate,
        },
        rotated: true,
        kickIndex: i,
      };
    }
  }

  return { state, rotated: false, kickIndex: -1 };
}

export function lockPieceAndSpawn(
  state: TetrisState,
  rng: () => number = Math.random,
): { state: TetrisState; clearedLines: number } {
  if (state.status !== 'playing') {
    return { state, clearedLines: 0 };
  }
  const nextBoard = cloneBoard(state.board);
  const cells = getPieceCells(state.active);
  let lockedCompletelyAboveVisible = true;

  for (const cell of cells) {
    if (cell.y >= BUFFER_ROWS) lockedCompletelyAboveVisible = false;
    if (cell.y >= 0 && cell.y < TOTAL_ROWS && cell.x >= 0 && cell.x < BOARD_COLS) {
      nextBoard[cell.y][cell.x] = state.active.type;
    }
  }

  // Clear filled rows
  const survivingRows: Board = [];
  let clearedLines = 0;
  for (let r = 0; r < TOTAL_ROWS; r++) {
    const isFull = nextBoard[r].every((cell) => cell !== null);
    if (isFull) {
      clearedLines++;
    } else {
      survivingRows.push(nextBoard[r]);
    }
  }

  while (survivingRows.length < TOTAL_ROWS) {
    survivingRows.unshift(Array<CellValue>(BOARD_COLS).fill(null));
  }

  const totalLines = state.lines + clearedLines;
  const nextLevel = Math.floor(totalLines / 10) + 1;
  const lineScore = computeLineClearScore(clearedLines, state.level);

  let nextQueue = [...state.queue];
  if (nextQueue.length < 7) {
    nextQueue = [...nextQueue, ...generateBag(rng)];
  }
  const [nextType, ...restQueue] = nextQueue;
  const spawned = spawnPiece(nextType, survivingRows);

  const isGameOver = lockedCompletelyAboveVisible || !spawned.valid;

  return {
    clearedLines,
    state: {
      ...state,
      board: survivingRows,
      active: spawned.piece,
      queue: restQueue,
      score: state.score + lineScore,
      lines: totalLines,
      level: nextLevel,
      status: isGameOver ? 'gameover' : state.status,
      lastClearCount: clearedLines,
      piecesPlaced: state.piecesPlaced + 1,
    },
  };
}

export function softDrop(
  state: TetrisState,
  rng: () => number = Math.random,
): { state: TetrisState; locked: boolean; clearedLines: number } {
  if (state.status !== 'playing') return { state, locked: false, clearedLines: 0 };
  const moved = movePiece(state, 0, 1);
  if (moved.moved) {
    return {
      state: {
        ...moved.state,
        score: moved.state.score + 1,
      },
      locked: false,
      clearedLines: 0,
    };
  }
  const locked = lockPieceAndSpawn(state, rng);
  return { state: locked.state, locked: true, clearedLines: locked.clearedLines };
}

export function stepGravity(
  state: TetrisState,
  rng: () => number = Math.random,
): { state: TetrisState; locked: boolean; clearedLines: number } {
  if (state.status !== 'playing') return { state, locked: false, clearedLines: 0 };
  const moved = movePiece(state, 0, 1);
  if (moved.moved) {
    return { state: moved.state, locked: false, clearedLines: 0 };
  }
  const locked = lockPieceAndSpawn(state, rng);
  return { state: locked.state, locked: true, clearedLines: locked.clearedLines };
}

export function hardDrop(
  state: TetrisState,
  rng: () => number = Math.random,
): { state: TetrisState; droppedRows: number; clearedLines: number } {
  if (state.status !== 'playing') {
    return { state, droppedRows: 0, clearedLines: 0 };
  }
  const ghostY = getGhostY(state.board, state.active);
  const droppedRows = Math.max(0, ghostY - state.active.y);
  const landedState: TetrisState = {
    ...state,
    active: { ...state.active, y: ghostY },
    score: state.score + droppedRows * 2,
  };
  const locked = lockPieceAndSpawn(landedState, rng);
  return {
    state: locked.state,
    droppedRows,
    clearedLines: locked.clearedLines,
  };
}

export function togglePause(state: TetrisState): TetrisState {
  if (state.status === 'playing') return { ...state, status: 'paused' };
  if (state.status === 'paused') return { ...state, status: 'playing' };
  return state;
}
