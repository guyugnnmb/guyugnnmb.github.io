import { describe, expect, it } from 'vitest';
import {
  ALL_TETROMINOES,
  BOARD_COLS,
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
  NEXT_PREVIEW_COUNT,
  TOTAL_ROWS,
  canPlacePiece,
  computeLineClearScore,
  computeTetrioAttack,
  computeTetrioB2BBonus,
  createEmptyBoard,
  createInitialGame,
  detectSpin,
  detectTSpin,
  generateBag,
  getGhostY,
  getGravityMs,
  getPieceCells,
  hardDrop,
  holdPiece,
  lockPieceAndSpawn,
  movePiece,
  rotatePiece,
  softDrop,
  sonicDrop,
  stepGravity,
  tickLockDelay,
  togglePause,
  type TetrisState,
} from './tetrisEngine';
import {
  HANDLING_STORAGE_KEY,
  SDF_INFINITY,
  SOUND_PACKS,
  createDefaultHandling,
  loadHandlingConfig,
  sanitizeHandlingConfig,
  saveHandlingConfig,
} from './tetrisHandling';
import {
  BLOCK_SKINS,
  VISUAL_STORAGE_KEY,
  createDefaultVisualConfig,
  getBlockSkin,
  loadVisualConfig,
  sanitizeVisualConfig,
  saveVisualConfig,
} from './tetrisSkins';
import {
  FLOW_TIERS,
  computeFlowTierProgress,
  computeMomentumClearScore,
  computeRollingPace,
  evaluateFlowTier,
  getFlowPassiveScoreRate,
} from './tetrisFlow';
import {
  TECH_STATS_STORAGE_KEY,
  applyEventToTechniqueCounts,
  createEmptyTechniqueCounts,
  getEventTechniqueKeys,
  loadLifetimeTechniqueCounts,
  resetLifetimeTechniqueCounts,
  sanitizeTechniqueCounts,
  saveLifetimeTechniqueCounts,
  sumAllSpinCounts,
  sumTSpinCounts,
  sumTechniqueCounts,
} from './tetrisStats';
import {
  EASTER_STORAGE_KEY,
  computeEasterSummary,
  createDefaultEasterState,
  loadEasterState,
  reduceRecordCatPet,
  reduceRecordPaletteOpen,
  reduceRecordTetrisScore,
  sanitizeEasterState,
  saveEasterState,
} from './easterStore';
import {
  MILESTONE_PANTRY_LINES,
  NIGHT_PANTRY_LINES,
  REGULAR_PANTRY_LINES,
  isNightHour,
  resolveCatPetOutcome,
  resolveIdleMood,
} from './pantryCatLogic';
import { filterAndRankCommands, scoreTokenMatch, type SearchableCommand } from '../lib/paletteSearch';
import { isImeComposing } from '../lib/modalA11y';
import { computeToggledPreference, resolveTheme } from '../lib/theme';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Minimalist Tetris engine', () => {
  it('generates a complete 7-bag containing all 7 unique tetrominoes', () => {
    const bag = generateBag(seededRng(42));
    expect(bag).toHaveLength(7);
    expect(new Set(bag).size).toBe(7);
    for (const t of ALL_TETROMINOES) {
      expect(bag).toContain(t);
    }
  });

  it('prevents moving outside left/right boundaries and computes ghost landing row', () => {
    const board = createEmptyBoard();
    // Place an obstacle at row 18, col 4
    board[18][4] = 'J';

    const state: TetrisState = {
      ...createInitialGame(seededRng(7), 'playing'),
      board,
      active: { type: 'O', rotation: 0, x: 3, y: 2 },
    };

    // O occupies x+1..x+2 (cols 4..5) and y..y+1; obstacle at row 18 col 4 stops bottom at row 17 -> y = 16
    expect(getGhostY(state.board, state.active)).toBe(16);

    // Move left until hitting x = -1 (since O's leftmost local dx is 1, min x is -1)
    let cur = state;
    for (let i = 0; i < 10; i++) {
      cur = movePiece(cur, -1, 0).state;
    }
    const minCol = Math.min(...getPieceCells(cur.active).map((c) => c.x));
    expect(minCol).toBe(0);
    expect(movePiece(cur, -1, 0).moved).toBe(false);
  });

  it('executes SRS wall-kick for T and I pieces against walls', () => {
    const board = createEmptyBoard();

    // T piece in rotation 1 occupies local x=1..2; place at x=-1 so it is flush with left wall (cols 0..1)
    // Rotating 1->2 wants local x=0..2 -> x=-1 would go out-of-bounds, so SRS kicks (+1, 0) to x=0
    const tState: TetrisState = {
      ...createInitialGame(seededRng(11), 'playing'),
      board,
      active: { type: 'T', rotation: 1, x: -1, y: 10 },
    };
    expect(canPlacePiece(board, tState.active)).toBe(true);
    const tRot = rotatePiece(tState, 1);
    expect(tRot.rotated).toBe(true);
    expect(tRot.kickIndex).toBeGreaterThan(0);
    expect(tRot.state.active.rotation).toBe(2);
    expect(tRot.state.active.x).toBe(0);

    // I piece vertical (rotation 1) at col 9 -> x = 7 (local dx=2 -> col 9)
    // Rotating 1->2 horizontally requires kicking left so all 4 cells stay within 0..9
    const iState: TetrisState = {
      ...createInitialGame(seededRng(13), 'playing'),
      board,
      active: { type: 'I', rotation: 1, x: 7, y: 10 },
    };
    const iRot = rotatePiece(iState, 1);
    expect(iRot.rotated).toBe(true);
    expect(iRot.kickIndex).toBeGreaterThan(0);
    const iCols = getPieceCells(iRot.state.active).map((c) => c.x);
    expect(Math.min(...iCols)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...iCols)).toBeLessThan(BOARD_COLS);

    // CCW rotation round-trip back to original rotation
    const ccw = rotatePiece(tRot.state, -1);
    expect(ccw.rotated).toBe(true);
    expect(ccw.state.active.rotation).toBe(1);
  });

  it('awards soft-drop, hard-drop, Quad and All Clear points with level progression', () => {
    const board = createEmptyBoard();
    // Fill bottom 4 rows leaving only column 0 empty
    for (let r = TOTAL_ROWS - 4; r < TOTAL_ROWS; r++) {
      for (let c = 1; c < BOARD_COLS; c++) {
        board[r][c] = 'L';
      }
    }

    // Place vertical I piece (rotation 3 has local dx=1, dy=0..3) at x=-1 so col=0, y=5
    const startState: TetrisState = {
      ...createInitialGame(seededRng(99), 'playing'),
      board,
      active: { type: 'I', rotation: 3, x: -1, y: 5 },
      lines: 7,
      level: 1,
      score: 0,
    };

    // Soft drop 1 row -> +1 score
    const soft = softDrop(startState);
    expect(soft.locked).toBe(false);
    expect(soft.state.score).toBe(1);
    expect(soft.state.active.y).toBe(6);

    // Hard drop down to bottom (ghostY = TOTAL_ROWS - 4) + 4-line Quad + All Clear (+2000)
    const expectedDropped = TOTAL_ROWS - 4 - 6;
    const hard = hardDrop(soft.state, seededRng(101));
    expect(hard.droppedRows).toBe(expectedDropped);
    expect(hard.clearedLines).toBe(4);
    expect(hard.event?.label).toBe('QUAD');
    expect(hard.event?.allClear).toBe(true);
    expect(hard.state.allClearCount).toBe(1);
    expect(hard.state.quadCount).toBe(1);
    expect(hard.state.score).toBe(1 + expectedDropped * 2 + computeLineClearScore(4, 1) + 2000);
    expect(hard.state.lines).toBe(11);
    expect(hard.state.level).toBe(2);
    // Bottom 4 rows should now be completely empty
    expect(hard.state.board[TOTAL_ROWS - 1].every((c) => c === null)).toBe(true);
  });

  it('freezes controls while paused and detects game over on blocked spawn', () => {
    const state = createInitialGame(seededRng(5), 'playing');
    const paused = togglePause(state);
    expect(paused.status).toBe('paused');
    expect(movePiece(paused, 1, 0).moved).toBe(false);
    expect(rotatePiece(paused, 1).rotated).toBe(false);
    expect(hardDrop(paused).droppedRows).toBe(0);
    expect(togglePause(paused).status).toBe('playing');

    // Fill top rows to trigger game over on next lock
    const crowded = createEmptyBoard();
    for (let r = 1; r <= 4; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        crowded[r][c] = 'Z';
      }
    }
    const doomed: TetrisState = {
      ...state,
      board: crowded,
      active: { type: 'O', rotation: 0, x: 3, y: 0 },
    };
    const after = hardDrop(doomed, seededRng(6));
    expect(after.state.status).toBe('gameover');
    expect(getGravityMs(1)).toBeGreaterThan(getGravityMs(8));
    expect(getGravityMs(30)).toBeGreaterThanOrEqual(20);

    // Every action is strictly a no-op once status === 'gameover'
    expect(movePiece(after.state, -1, 0).moved).toBe(false);
    expect(rotatePiece(after.state, 1).rotated).toBe(false);
    expect(softDrop(after.state).locked).toBe(false);
    expect(hardDrop(after.state).droppedRows).toBe(0);
    expect(stepGravity(after.state).locked).toBe(false);
    expect(lockPieceAndSpawn(after.state).clearedLines).toBe(0);
    expect(togglePause(after.state).status).toBe('gameover');
  });

  it('executes SRS+ wall-kicks cleanly against right wall, bottom floor, and 180-degree flips', () => {
    const board = createEmptyBoard();

    // T piece rotation 3 flush against right wall (cols 8..9 -> x=8): rotating 3->0 kicks left (-1, 0)
    const tRight: TetrisState = {
      ...createInitialGame(seededRng(21), 'playing'),
      board,
      active: { type: 'T', rotation: 3, x: 8, y: 10 },
    };
    expect(canPlacePiece(board, tRight.active)).toBe(true);
    const tRightRot = rotatePiece(tRight, 1);
    expect(tRightRot.rotated).toBe(true);
    expect(Math.max(...getPieceCells(tRightRot.state.active).map((c) => c.x))).toBeLessThan(BOARD_COLS);

    // Horizontal I piece on bottom row (y=TOTAL_ROWS-2): rotating 0->1 kicks upward into bounds
    const iFloor: TetrisState = {
      ...createInitialGame(seededRng(22), 'playing'),
      board,
      active: { type: 'I', rotation: 0, x: 3, y: TOTAL_ROWS - 2 },
    };
    expect(canPlacePiece(board, iFloor.active)).toBe(true);
    const iFloorRot = rotatePiece(iFloor, 1);
    expect(iFloorRot.rotated).toBe(true);
    const iRows = getPieceCells(iFloorRot.state.active).map((c) => c.y);
    expect(Math.max(...iRows)).toBeLessThan(TOTAL_ROWS);
    expect(Math.min(...iRows)).toBeGreaterThanOrEqual(0);

    // 180-degree SRS+ kick: T in state 0 resting on bottom row kicks [0, -1] cleanly into state 2
    const tFloor: TetrisState = {
      ...createInitialGame(seededRng(23), 'playing'),
      board,
      active: { type: 'T', rotation: 0, x: 4, y: TOTAL_ROWS - 2 },
    };
    const t180 = rotatePiece(tFloor, 2);
    expect(t180.rotated).toBe(true);
    expect(t180.state.active.rotation).toBe(2);
    expect(t180.state.active.y).toBe(TOTAL_ROWS - 3);
    expect(t180.state.lastRotateWas180).toBe(true);
  });

  it('strictly obeys 7-bag distribution over 70 spawns and always keeps >= 5 next previews', () => {
    const rng = seededRng(2027);
    let cur = createInitialGame(rng, 'playing');
    const seen: string[] = [];

    for (let i = 0; i < 70; i++) {
      expect(cur.queue.length).toBeGreaterThanOrEqual(NEXT_PREVIEW_COUNT);
      seen.push(cur.active.type);
      // Clear board periodically so we never top out while verifying 10 full bags
      cur = { ...cur, board: createEmptyBoard() };
      cur = hardDrop(cur, rng).state;
    }

    for (let bagIdx = 0; bagIdx < 10; bagIdx++) {
      const slice = seen.slice(bagIdx * 7, bagIdx * 7 + 7);
      expect(new Set(slice).size).toBe(7);
      for (const t of ALL_TETROMINOES) {
        expect(slice).toContain(t);
      }
    }
  });

  it('supports Hold once per lock and resets availability after locking', () => {
    const rng = seededRng(31);
    const start = createInitialGame(rng, 'playing');
    const firstActive = start.active.type;
    const firstNext = start.queue[0];

    const held1 = holdPiece(start, rng);
    expect(held1.held).toBe(true);
    expect(held1.state.hold).toBe(firstActive);
    expect(held1.state.active.type).toBe(firstNext);
    expect(held1.state.canHold).toBe(false);

    // Second hold before locking is blocked and never drops/locks the active piece
    const heldAgain = holdPiece(held1.state, rng);
    expect(heldAgain.held).toBe(false);
    expect(heldAgain.state.piecesPlaced).toBe(0);

    // Holding while grounded near lock-delay expiration swaps cleanly without committing current piece to board
    const groundedState = tickLockDelay(sonicDrop(start).state, LOCK_DELAY_MS - 10, rng).state;
    const heldFromFloor = holdPiece(groundedState, rng);
    expect(heldFromFloor.held).toBe(true);
    expect(heldFromFloor.state.piecesPlaced).toBe(0);
    expect(heldFromFloor.state.lockTimerMs).toBe(0);
    expect(heldFromFloor.state.board.every((row) => row.every((c) => c === null))).toBe(true);

    // Locking re-enables hold and swaps back cleanly
    const afterLock = hardDrop(held1.state, rng).state;
    expect(afterLock.canHold).toBe(true);
    const activeBeforeSwap = afterLock.active.type;
    const swapped = holdPiece(afterLock, rng);
    expect(swapped.held).toBe(true);
    expect(swapped.state.active.type).toBe(firstActive);
    expect(swapped.state.hold).toBe(activeBeforeSwap);
  });

  it('implements Sonic Drop without locking, 500ms lock delay, and 15 move-reset cap', () => {
    const rng = seededRng(45);
    const start = createInitialGame(rng, 'playing');

    const dropped = sonicDrop(start);
    expect(dropped.droppedRows).toBeGreaterThan(10);
    expect(dropped.state.piecesPlaced).toBe(0);
    expect(dropped.state.score).toBe(dropped.droppedRows);

    // Soft drop on floor must not force-lock immediately
    const softAtFloor = softDrop(dropped.state);
    expect(softAtFloor.moved).toBe(false);
    expect(softAtFloor.locked).toBe(false);

    // Ticking 300ms does not lock yet; moving resets lockTimerMs and increments lockResets
    const tick1 = tickLockDelay(dropped.state, 300, rng);
    expect(tick1.locked).toBe(false);
    expect(tick1.state.lockTimerMs).toBe(300);

    const nudged = movePiece(tick1.state, 1, 0);
    expect(nudged.moved).toBe(true);
    expect(nudged.state.lockTimerMs).toBe(0);
    expect(nudged.state.lockResets).toBe(1);

    // Ticking full LOCK_DELAY_MS locks the piece
    const locked = tickLockDelay(nudged.state, LOCK_DELAY_MS, rng);
    expect(locked.locked).toBe(true);
    expect(locked.state.piecesPlaced).toBe(1);

    // Exhausting MAX_LOCK_RESETS forces lock on next grounded tick
    let cur = sonicDrop(createInitialGame(rng, 'playing')).state;
    for (let i = 0; i < MAX_LOCK_RESETS; i++) {
      cur = movePiece(cur, i % 2 === 0 ? 1 : -1, 0).state;
    }
    expect(cur.lockResets).toBe(MAX_LOCK_RESETS);
    const forced = tickLockDelay(cur, 16, rng);
    expect(forced.locked).toBe(true);
  });

  it('detects T-Spin Double, Back-to-Back Quad, Combo chain, and T-Spin Mini accurately', () => {
    const rng = seededRng(77);
    const board = createEmptyBoard();
    const rBot = TOTAL_ROWS - 1;
    const rMid = TOTAL_ROWS - 2;
    const rTop = TOTAL_ROWS - 3;

    // Build a classic T-Spin Double pocket at cols 3..5:
    // Row rBot: filled except col 4
    // Row rMid: filled except cols 3,4,5
    // Row rTop: overhang at col 3 (top-left corner) and filled cols 0..2, 6..9 -> corners (3,rTop),(5,rBot),(3,rBot) = 3 corners,
    // and with T pointing DOWN (rotation 2 at x=3, y=rTop): front corners are (3,rBot) and (5,rBot) -> BOTH filled -> Full T-Spin Double!
    for (let c = 0; c < BOARD_COLS; c++) {
      if (c !== 4) board[rBot][c] = 'J';
      if (c < 3 || c > 5) board[rMid][c] = 'J';
    }
    board[rTop][3] = 'L'; // overhang on top-left corner of 3x3 box

    // Start T in rotation 3 at x=3, y=rTop (cells: (4,rTop), (3,rMid), (4,rMid), (4,rBot))
    // Rotate CCW (-1) from 3 -> 2: cells become (3,rMid), (4,rMid), (5,rMid), (4,rBot) — fits cleanly!
    const tSetup: TetrisState = {
      ...createInitialGame(rng, 'playing'),
      board,
      active: { type: 'T', rotation: 3, x: 3, y: rTop },
      score: 0,
      level: 1,
    };
    expect(canPlacePiece(board, tSetup.active)).toBe(true);
    const spun = rotatePiece(tSetup, -1);
    expect(spun.rotated).toBe(true);
    expect(spun.spinPreview).toBe('t-spin');

    // Hard dropping with 0 rows preserves T-Spin Double!
    const tsd = hardDrop(spun.state, rng);
    expect(tsd.droppedRows).toBe(0);
    expect(tsd.clearedLines).toBe(2);
    expect(tsd.event?.spin).toBe('t-spin');
    expect(tsd.event?.label).toBe('T-SPIN DOUBLE');
    expect(tsd.event?.b2b).toBe(0);
    expect(tsd.state.b2bCount).toBe(0);
    expect(tsd.state.combo).toBe(0);
    expect(tsd.state.tSpinCount).toBe(1);
    expect(tsd.state.score).toBe(1200);

    // Chain a Quad on next piece -> triggers B2B x1 (1.5x) + COMBO x1 (+50)
    const quadBoard = createEmptyBoard();
    for (let r = TOTAL_ROWS - 4; r < TOTAL_ROWS; r++) {
      for (let c = 1; c < BOARD_COLS; c++) quadBoard[r][c] = 'S';
    }
    quadBoard[TOTAL_ROWS - 5][5] = 'O'; // prevent All Clear so score is pure B2B Quad + Combo
    const quadState: TetrisState = {
      ...tsd.state,
      board: quadBoard,
      active: { type: 'I', rotation: 3, x: -1, y: TOTAL_ROWS - 4 },
    };
    const b2bQuad = hardDrop(quadState, rng);
    expect(b2bQuad.clearedLines).toBe(4);
    expect(b2bQuad.event?.label).toBe('QUAD');
    expect(b2bQuad.event?.b2b).toBe(1);
    expect(b2bQuad.event?.combo).toBe(1);
    expect(b2bQuad.state.b2bCount).toBe(1);
    expect(b2bQuad.state.combo).toBe(1);
    expect(b2bQuad.state.maxCombo).toBe(1);
    expect(b2bQuad.state.techniques.tSpinDouble).toBe(1);
    expect(b2bQuad.state.techniques.quad).toBe(1);
    expect(sumTSpinCounts(b2bQuad.state.techniques)).toBe(1);
    expect(sumTechniqueCounts(b2bQuad.state.techniques)).toBe(2);

    // T-Spin Mini detection: 3 corners occupied, only 1 front corner occupied, kickIndex 0
    const miniBoard = createEmptyBoard();
    miniBoard[rTop][3] = 'L'; // front-left of rotation 0
    miniBoard[rBot][3] = 'L'; // back-left
    miniBoard[rBot][5] = 'L'; // back-right
    const miniRes = detectTSpin(miniBoard, { type: 'T', rotation: 0, x: 3, y: rTop }, 'rotate', 0, false);
    expect(miniRes).toBe('t-spin-mini');
    // Same geometry with SRS 5th kick (kickIndex=4) upgrades to Full T-Spin
    const upgraded = detectTSpin(miniBoard, { type: 'T', rotation: 0, x: 3, y: rTop }, 'rotate', 4, false);
    expect(upgraded).toBe('t-spin');
  });

  it('sanitizes and persists TETR.IO handling settings safely', () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    const custom = {
      dasMs: 110,
      arrMs: 0,
      sdf: SDF_INFINITY,
      dcdMs: 5,
      sfxEnabled: false,
      soundPack: 'marimba' as const,
      sfxVolume: 60,
    };
    saveHandlingConfig(custom, store);
    expect(loadHandlingConfig(store)).toEqual(custom);
    expect(SOUND_PACKS.length).toBeGreaterThanOrEqual(5);

    map.set(HANDLING_STORAGE_KEY, '{broken');
    expect(loadHandlingConfig(store)).toEqual(createDefaultHandling());

    const clamped = sanitizeHandlingConfig({
      dasMs: 999,
      arrMs: -10,
      sdf: 500,
      dcdMs: Number.NaN,
      sfxEnabled: 'yes',
      soundPack: 'invalid-pack',
      sfxVolume: 180,
    });
    expect(clamped.dasMs).toBe(250);
    expect(clamped.arrMs).toBe(0);
    expect(clamped.sdf).toBe(SDF_INFINITY);
    expect(clamped.dcdMs).toBe(0);
    expect(clamped.sfxEnabled).toBe(true);
    expect(clamped.soundPack).toBe('tetrio');
    expect(clamped.sfxVolume).toBe(100);
  });

  it('evaluates 10-stage Flow/Apex DRIVE tiers with demanding ceiling, hysteresis, and 3s tier drop protection', () => {
    expect(FLOW_TIERS).toHaveLength(10);

    // Warmup guard: fewer than 6 pieces never triggers elevated tiers
    const warmup = evaluateFlowTier({
      piecesPlaced: 4,
      overallApm: 220,
      overallPps: 3.8,
      burstApm: 220,
      burstPps: 3.8,
      b2bCount: 0,
      combo: 0,
    });
    expect(warmup.tier).toBe(0);

    // Rolling 12s window detects mid-game burst accurately
    const burstSamples = Array.from({ length: 10 }, (_, i) => ({
      atMs: 50_000 + i * 500, // 10 pieces in 4.5s -> ~2.22 PPS
      attack: i % 3 === 0 ? 4 : 0, // 16 attack in 4.5s -> ~213 APM
    }));
    const pace = computeRollingPace(burstSamples, 54_500);
    expect(pace.count).toBe(10);
    expect(pace.burstPps).toBeGreaterThan(2.0);
    expect(pace.burstApm).toBeGreaterThan(180);

    // Tier progression across the 10 stages (0 BASE .. 9 APEX), cruising at 7-8 with strict 9
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 14, overallPps: 0.6, burstApm: 0, burstPps: 0, b2bCount: 0, combo: 0 }).tier,
    ).toBe(1); // SPARK
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 24, overallPps: 0.85, burstApm: 0, burstPps: 0, b2bCount: 0, combo: 0 }).tier,
    ).toBe(2); // FLOW
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 38, overallPps: 1.0, burstApm: 0, burstPps: 0, b2bCount: 0, combo: 0 }).tier,
    ).toBe(3); // PULSE
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 54, overallPps: 1.2, burstApm: 0, burstPps: 0, b2bCount: 1, combo: 0 }).tier,
    ).toBe(4); // SURGE
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 68, overallPps: 1.4, burstApm: 0, burstPps: 0, b2bCount: 1, combo: 0 }).tier,
    ).toBe(5); // HEAT
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 82, overallPps: 1.6, burstApm: 0, burstPps: 0, b2bCount: 2, combo: 0 }).tier,
    ).toBe(6); // BLAZE
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 100, overallPps: 1.8, burstApm: 0, burstPps: 0, b2bCount: 2, combo: 0 }).tier,
    ).toBe(7); // OVERDRIVE
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 120, overallPps: 2.0, burstApm: 0, burstPps: 0, b2bCount: 3, combo: 0 }).tier,
    ).toBe(8); // NOVA
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 140, overallPps: 2.3, burstApm: 0, burstPps: 0, b2bCount: 4, combo: 2 }).tier,
    ).toBe(9); // APEX

    // Typical active play (~100-120 APM) cruises in Tiers 7-8 without locking permanently in APEX
    expect(
      evaluateFlowTier({ piecesPlaced: 20, overallApm: 112, overallPps: 1.9, burstApm: 0, burstPps: 0, b2bCount: 2, combo: 0 }).tier,
    ).toBe(7);

    // DRIVE is continuous and clamped to 0..100
    const maxed = evaluateFlowTier({
      piecesPlaced: 20,
      overallApm: 300,
      overallPps: 5,
      burstApm: 0,
      burstPps: 0,
      b2bCount: 20,
      combo: 30,
    });
    expect(maxed.drive).toBe(100);
    expect(maxed.tier).toBe(9);
    expect(maxed.progress).toBe(1);

    // Down-tier hysteresis: a small dip below minDrive (within 4 pts) holds the current tier
    const rawLow = evaluateFlowTier({
      piecesPlaced: 20,
      overallApm: 62,
      overallPps: 1.3,
      burstApm: 0,
      burstPps: 0,
      b2bCount: 0,
      combo: 0,
    });
    expect(rawLow.drive).toBeCloseTo(45.01, 1);
    expect(rawLow.tier).toBe(4);
    const heldTier5 = evaluateFlowTier({
      piecesPlaced: 20,
      overallApm: 62,
      overallPps: 1.3,
      burstApm: 0,
      burstPps: 0,
      b2bCount: 0,
      combo: 0,
      prevTier: 5,
    });
    expect(heldTier5.tier).toBe(5);
    expect(heldTier5.progress).toBeGreaterThan(0);

    // 3s tier drop protection holds prevTier even if DRIVE plummets far below the hysteresis floor
    const protectedTier = evaluateFlowTier({
      piecesPlaced: 20,
      overallApm: 10,
      overallPps: 0.4,
      burstApm: 0,
      burstPps: 0,
      b2bCount: 0,
      combo: 0,
      prevTier: 7,
      tierLocked: true,
    });
    expect(protectedTier.tier).toBe(7);

    // Tier-local progress: 0 at floor, 1 at next-tier threshold (or 100 at APEX)
    expect(computeFlowTierProgress(0, 0)).toBe(0);
    expect(computeFlowTierProgress(0, 5)).toBeCloseTo(0.5, 4);
    expect(computeFlowTierProgress(0, 10)).toBe(1);
    expect(computeFlowTierProgress(5, 43)).toBe(0);
    expect(computeFlowTierProgress(5, 47)).toBeCloseTo(4 / 14, 4);
    expect(computeFlowTierProgress(5, 57)).toBe(1);
    expect(computeFlowTierProgress(9, 89)).toBe(0);
    expect(computeFlowTierProgress(9, 93)).toBeCloseTo(4 / 11, 4);
    expect(computeFlowTierProgress(9, 100)).toBe(1);

    // Sudden massive SuperCharge burst spikes short-window burst APM across multiple tiers
    const steadySamples = Array.from({ length: 10 }, (_, i) => ({
      atMs: 20_000 + i * 1_100, // ~0.91 PPS steady
      attack: i % 5 === 0 ? 1 : 0,
    }));
    const beforeBurstPace = computeRollingPace(steadySamples, 31_000);
    const beforeBurst = evaluateFlowTier({
      piecesPlaced: 20,
      overallApm: 12,
      overallPps: 0.9,
      burstApm: beforeBurstPace.burstApm,
      burstPps: beforeBurstPace.burstPps,
      b2bCount: 0,
      combo: 0,
    });
    const afterBurstSamples = [...steadySamples, { atMs: 31_200, attack: 12 }];
    const afterBurstPace = computeRollingPace(afterBurstSamples, 31_200);
    const afterBurst = evaluateFlowTier({
      piecesPlaced: 21,
      overallApm: 40,
      overallPps: 1.0,
      burstApm: afterBurstPace.burstApm,
      burstPps: afterBurstPace.burstPps,
      b2bCount: -1,
      combo: 0,
    });
    expect(afterBurstPace.burstApm).toBeGreaterThan(150);
    expect(afterBurst.tier - beforeBurst.tier).toBeGreaterThanOrEqual(4);
  });

  it('releases accumulated superCharge as bonus surge attack when B2B chain snaps', () => {
    const board = createEmptyBoard();
    // Fill bottom row except col 0 so a horizontal I-piece or J/O can clear 1 normal line
    for (let x = 1; x < BOARD_COLS; x++) {
      board[TOTAL_ROWS - 1][x] = 'J';
    }
    const base = createInitialGame(() => 0.4, 'playing');
    const chargedState = {
      ...base,
      board,
      b2bCount: 4,
      superCharge: 5,
      totalAttack: 12,
      maxAttack: 4,
      active: {
        type: 'I' as const,
        rotation: 1 as const, // vertical I-piece at col 0 clears 1 line without spin
        x: -1,
        y: TOTAL_ROWS - 4,
      },
      lastAction: 'drop' as const,
    };
    // Verify vertical I occupies x=0 (for standard I rotation=1, x+2 = 0 -> x=-2)
    const verticalI = { ...chargedState, active: { ...chargedState.active, x: -2 } };
    const res = hardDrop(verticalI);
    expect(res.clearedLines).toBe(1);
    expect(res.event?.chargeBurst).toBe(5);
    expect(res.event?.attack).toBe(5); // Single base 0 + 5 charge surge
    expect(res.state.superCharge).toBe(0);
    expect(res.state.b2bCount).toBe(-1);
    expect(res.state.totalAttack).toBe(17);
    expect(res.state.maxAttack).toBe(5);
  });

  it('computes scaled thruster momentum clear scores and monotonic passive score rates across 10 tiers', () => {
    // Passive growth strictly increases across tiers 0..9
    for (let t = 0; t < FLOW_TIERS.length - 1; t++) {
      expect(getFlowPassiveScoreRate((t + 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9)).toBeGreaterThan(
        getFlowPassiveScoreRate(t as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9),
      );
    }
    // Clear action = damage * 4 * tier multiplier
    expect(computeMomentumClearScore({ attack: 4, lines: 4, spin: false, tier: 0 })).toBe(16);
    expect(computeMomentumClearScore({ attack: 4, lines: 4, spin: false, tier: 5 })).toBe(35);
    expect(computeMomentumClearScore({ attack: 4, lines: 4, spin: false, tier: 9 })).toBe(64);
    // Single (0 ATK) still yields compact floor score so every clear pops +x
    expect(computeMomentumClearScore({ attack: 0, lines: 1, spin: false, tier: 0 })).toBe(2);
    expect(computeMomentumClearScore({ attack: 0, lines: 1, spin: false, tier: 2 })).toBe(3);
    // Non-clear, non-spin lock yields 0
    expect(computeMomentumClearScore({ attack: 0, lines: 0, spin: false, tier: 4 })).toBe(0);
  });

  it('tracks, aggregates, sanitizes, and persists per-run and lifetime technique stats safely', () => {
    let counts = createEmptyTechniqueCounts();
    expect(sumTechniqueCounts(counts)).toBe(0);

    // Normal single/double/triple does not increment technique counters
    expect(
      getEventTechniqueKeys({ pieceType: 'J', lines: 2, spin: 'none', allClear: false }),
    ).toEqual([]);

    // T-Spin Double + All Clear increments both keys
    counts = applyEventToTechniqueCounts(counts, {
      pieceType: 'T',
      lines: 2,
      spin: 't-spin',
      allClear: true,
    });
    // S-Spin Single increments sSpin
    counts = applyEventToTechniqueCounts(counts, {
      pieceType: 'S',
      lines: 1,
      spin: 'all-spin',
      allClear: false,
    });
    // I-Spin Quad increments both iSpin and quad
    counts = applyEventToTechniqueCounts(counts, {
      pieceType: 'I',
      lines: 4,
      spin: 'all-spin',
      allClear: false,
    });

    expect(counts.tSpinDouble).toBe(1);
    expect(counts.allClear).toBe(1);
    expect(counts.sSpin).toBe(1);
    expect(counts.iSpin).toBe(1);
    expect(counts.quad).toBe(1);
    expect(sumTSpinCounts(counts)).toBe(1);
    expect(sumAllSpinCounts(counts)).toBe(2);
    expect(sumTechniqueCounts(counts)).toBe(5);

    // Persistence & sanitization
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    saveLifetimeTechniqueCounts(counts, store);
    expect(loadLifetimeTechniqueCounts(store)).toEqual(counts);

    map.set(TECH_STATS_STORAGE_KEY, '{corrupt');
    expect(loadLifetimeTechniqueCounts(store)).toEqual(createEmptyTechniqueCounts());

    const sanitized = sanitizeTechniqueCounts({
      tSpinDouble: 3.8,
      quad: -5,
      sSpin: Number.NaN,
      allClear: '4',
    });
    expect(sanitized.tSpinDouble).toBe(3);
    expect(sanitized.quad).toBe(0);
    expect(sanitized.sSpin).toBe(0);
    expect(sanitized.allClear).toBe(0);

    const reset = resetLifetimeTechniqueCounts(store);
    expect(sumTechniqueCounts(reset)).toBe(0);
    expect(loadLifetimeTechniqueCounts(store)).toEqual(createEmptyTechniqueCounts());
  });

  it('detects All-Spin via 4-way immobility and awards Full T-Spin damage per TETR.IO table', () => {
    const rng = seededRng(88);
    const rBot = TOTAL_ROWS - 1;
    const rMid = TOTAL_ROWS - 2;
    const rTop = TOTAL_ROWS - 3;

    // Build an immobile S-Spin Double pocket in cols 4..6 (S rotation 1 occupies (5,rTop),(5,rMid),(6,rMid),(6,rBot)? Wait: S rot 1 is [[1,0],[1,1],[2,1],[2,2]])
    // Place S in rotation 1 at x=4, y=rTop -> cells (5,rTop), (5,rMid), (6,rMid), (6,rBot).
    // Fill rBot except col 6, fill rMid except cols 5 & 6, put overhang at (5,rTop-1) and (6,rTop) and wall at (4,rTop), (4,rMid), (7,rMid), (7,rBot) so S is 100% immobile in all 4 directions!
    const board = createEmptyBoard();
    for (let c = 0; c < BOARD_COLS; c++) {
      if (c !== 6) board[rBot][c] = 'J';
      if (c !== 5 && c !== 6) board[rMid][c] = 'J';
    }
    board[rTop][4] = 'L';
    board[rTop][6] = 'L';
    board[rTop - 1][5] = 'L'; // ceiling blocking upward move

    const sPiece = { type: 'S' as const, rotation: 1 as const, x: 4, y: rTop };
    expect(canPlacePiece(board, sPiece)).toBe(true);
    expect(detectSpin(board, sPiece, 'rotate', 1, false)).toBe('all-spin');
    // Moving horizontally instead of rotating does not trigger All-Spin
    expect(detectSpin(board, sPiece, 'move', 0, false)).toBe('none');
    // Removing upward blockers breaks immobility -> no All-Spin
    const openBoard = board.map((r) => [...r]);
    openBoard[rTop - 1][5] = null;
    openBoard[rTop][6] = null;
    expect(detectSpin(openBoard, sPiece, 'rotate', 1, false)).toBe('none');

    // Locking the immobile S-Spin Double clears 2 rows and deals 4 ATK (identical to T-Spin Double)
    const state: TetrisState = {
      ...createInitialGame(rng, 'playing'),
      board,
      active: sPiece,
      lastAction: 'rotate',
      lastKickIndex: 1,
      score: 0,
      level: 1,
    };
    const res = hardDrop(state, rng);
    expect(res.clearedLines).toBe(2);
    expect(res.event?.spin).toBe('all-spin');
    expect(res.event?.label).toBe('S-SPIN DOUBLE');
    expect(res.event?.attack).toBe(4);
    expect(res.event?.clearedRows).toHaveLength(2);
    expect(res.state.allSpinCount).toBe(1);
    expect(res.state.totalAttack).toBe(4);
    expect(res.state.maxAttack).toBe(4);
    expect(res.state.b2bCount).toBe(0);
    expect(res.state.score).toBe(1200);
  });

  it('matches TETR.IO base attack, B2B chaining, combo scaling, and +5 All Clear bonus', () => {
    // Base non-B2B, non-combo attacks
    expect(computeTetrioAttack({ lines: 1, spin: 'none', b2bCount: -1, combo: 0, allClear: false }).attack).toBe(0);
    expect(computeTetrioAttack({ lines: 2, spin: 'none', b2bCount: -1, combo: 0, allClear: false }).attack).toBe(1);
    expect(computeTetrioAttack({ lines: 3, spin: 'none', b2bCount: -1, combo: 0, allClear: false }).attack).toBe(2);
    expect(computeTetrioAttack({ lines: 4, spin: 'none', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(4);
    expect(computeTetrioAttack({ lines: 1, spin: 't-spin-mini', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(0);
    expect(computeTetrioAttack({ lines: 2, spin: 't-spin-mini', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(1);
    expect(computeTetrioAttack({ lines: 1, spin: 't-spin', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(2);
    expect(computeTetrioAttack({ lines: 2, spin: 't-spin', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(4);
    expect(computeTetrioAttack({ lines: 3, spin: 't-spin', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(6);

    // All-Spin equals Full T-Spin
    expect(computeTetrioAttack({ lines: 1, spin: 'all-spin', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(2);
    expect(computeTetrioAttack({ lines: 2, spin: 'all-spin', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(4);
    expect(computeTetrioAttack({ lines: 3, spin: 'all-spin', b2bCount: 0, combo: 0, allClear: false }).attack).toBe(6);

    // B2B chaining bonus thresholds
    expect(computeTetrioB2BBonus(0)).toBe(0);
    expect(computeTetrioB2BBonus(1)).toBe(1);
    expect(computeTetrioB2BBonus(2)).toBe(1);
    expect(computeTetrioB2BBonus(3)).toBe(2);
    expect(computeTetrioB2BBonus(8)).toBe(3);
    expect(computeTetrioB2BBonus(24)).toBe(4);

    // B2B + Combo multiplier: TSD (4) + B2B 1 (+1) = 5 -> 2 Combo (*1.5) = 7
    expect(computeTetrioAttack({ lines: 2, spin: 't-spin', b2bCount: 1, combo: 2, allClear: false }).attack).toBe(7);

    // Single combo logarithmic scaling
    expect(computeTetrioAttack({ lines: 1, spin: 'none', b2bCount: -1, combo: 1, allClear: false }).attack).toBe(0);
    expect(computeTetrioAttack({ lines: 1, spin: 'none', b2bCount: -1, combo: 2, allClear: false }).attack).toBe(1);
    expect(computeTetrioAttack({ lines: 1, spin: 'none', b2bCount: -1, combo: 6, allClear: false }).attack).toBe(2);

    // Quad + All Clear = 4 + 5 = 9
    expect(computeTetrioAttack({ lines: 4, spin: 'none', b2bCount: 0, combo: 0, allClear: true }).attack).toBe(9);
  });

  it('persists and sanitizes block skin and visual FX settings safely', () => {
    expect(BLOCK_SKINS.length).toBeGreaterThanOrEqual(6);
    expect(createDefaultVisualConfig().skinId).toBe('flat');
    expect(getBlockSkin('obsidian').id).toBe('obsidian');

    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    const custom = {
      ...createDefaultVisualConfig(),
      skinId: 'matte' as const,
      fxIntensity: 'max' as const,
      boardShake: false,
      ghostStyle: 'outline' as const,
    };
    saveVisualConfig(custom, store);
    expect(loadVisualConfig(store)).toEqual(custom);

    map.set(VISUAL_STORAGE_KEY, '{bad');
    expect(loadVisualConfig(store)).toEqual(createDefaultVisualConfig());

    const sanitized = sanitizeVisualConfig({
      skinId: 'unknown',
      fxIntensity: 'ultra',
      clearParticles: 123,
      ghostStyle: 'weird',
    });
    expect(sanitized).toEqual(createDefaultVisualConfig());
  });
});

describe('Easter persistence store & achievement progression', () => {
  it('persists and sanitizes localStorage state safely', () => {
    const map = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    let s = createDefaultEasterState();
    s = reduceRecordPaletteOpen(s);
    s = reduceRecordTetrisScore(s, { score: 1250, linesDelta: 12, level: 2, tetrisClear: true, incrementGame: true });
    s = reduceRecordCatPet(s, { mood: 'purring', isNight: false, timestamp: '2026-12-26T10:00:00Z' });
    for (let i = 0; i < 4; i++) {
      s = reduceRecordCatPet(s, { mood: 'night_owl', isNight: true, timestamp: '2026-12-26T23:30:00Z' });
    }

    saveEasterState(s, mockStorage);
    const loaded = loadEasterState(mockStorage);
    expect(loaded.tetris.highScore).toBe(1250);
    expect(loaded.tetris.gamesPlayed).toBe(1);
    expect(loaded.tetris.totalLines).toBe(12);
    expect(loaded.cat.petCount).toBe(5);
    expect(loaded.cat.nightVisitCount).toBe(4);
    expect(loaded.cat.seenMoods).toEqual(['purring', 'night_owl']);

    const summary = computeEasterSummary(loaded);
    expect(summary.unlockedCount).toBe(7);
    expect(summary.totalCount).toBe(7);
    expect(summary.completionPct).toBe(100);

    // Corrupt JSON resilience
    map.set(EASTER_STORAGE_KEY, '{broken json');
    expect(loadEasterState(mockStorage)).toEqual(createDefaultEasterState());

    // Negative / NaN / Infinity / invalid fields sanitization
    const sanitized = sanitizeEasterState({
      tetris: { highScore: Number.NaN, gamesPlayed: Number.POSITIVE_INFINITY, totalLines: -5, maxLevel: 0 },
      cat: { petCount: 3.9, nightVisitCount: -1, lastPetAt: 12345, seenMoods: ['invalid', 'purring', 'purring'] },
      palette: { openCount: Number.NaN },
    });
    expect(sanitized.tetris.highScore).toBe(0);
    expect(sanitized.tetris.gamesPlayed).toBe(0);
    expect(sanitized.tetris.totalLines).toBe(0);
    expect(sanitized.tetris.maxLevel).toBe(1);
    expect(sanitized.cat.petCount).toBe(3);
    expect(sanitized.cat.nightVisitCount).toBe(0);
    expect(sanitized.cat.lastPetAt).toBeNull();
    expect(sanitized.cat.seenMoods).toEqual(['purring']);
    expect(sanitized.palette.openCount).toBe(0);

    // Private-browsing SecurityError / QuotaExceededError safety
    const throwingStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(() => loadEasterState(throwingStorage)).not.toThrow();
    expect(loadEasterState(throwingStorage)).toEqual(createDefaultEasterState());
    expect(() => saveEasterState(s, throwingStorage)).not.toThrow();
  });
});

describe('Pantry Black Cat interaction logic & copy hygiene', () => {
  it('detects late-night pantry hours accurately (23:00-04:59)', () => {
    expect(isNightHour(new Date(2026, 11, 26, 22, 59))).toBe(false);
    expect(isNightHour(new Date(2026, 11, 26, 23, 0))).toBe(true);
    expect(isNightHour(new Date(2026, 11, 27, 1, 30))).toBe(true);
    expect(isNightHour(new Date(2026, 11, 27, 4, 59))).toBe(true);
    expect(isNightHour(new Date(2026, 11, 27, 5, 0))).toBe(false);

    expect(resolveIdleMood(new Date(2026, 11, 27, 2, 0))).toBe('night_owl');
    expect(resolveIdleMood(new Date(2026, 11, 27, 14, 0))).toBe('dozing');
  });

  it('triggers milestone, night, and regular cat moods properly', () => {
    const day = new Date(2026, 11, 26, 15, 0);
    const night = new Date(2026, 11, 26, 23, 45);

    const first = resolveCatPetOutcome(1, day);
    expect(first.isMilestone).toBe(true);
    expect(first.line).toBe(MILESTONE_PANTRY_LINES[1]);

    const secondNight = resolveCatPetOutcome(2, night);
    expect(secondNight.isNight).toBe(true);
    expect(secondNight.mood).toBe('night_owl');
    expect(NIGHT_PANTRY_LINES).toContain(secondNight.line);

    const fourthDay = resolveCatPetOutcome(4, day);
    expect(fourthDay.mood).toBe('stretch');
  });

  it('contains zero decorative emojis or exclamation marks in all pantry dialogue lines', () => {
    const allLines = [
      ...REGULAR_PANTRY_LINES,
      ...NIGHT_PANTRY_LINES,
      ...Object.values(MILESTONE_PANTRY_LINES),
    ];
    const emojiPattern = /\p{Extended_Pictographic}/u;
    for (const line of allLines) {
      expect(line).not.toMatch(/[!！]/);
      expect(emojiPattern.test(line)).toBe(false);
    }
  });
});

describe('Command Palette fuzzy search engine', () => {
  const sampleCommands: SearchableCommand[] = [
    { id: 'tetris', label: '打开极简俄罗斯方块', group: '彩蛋', keywords: 'tetris game block', priority: 30 },
    { id: 'stats', label: '查看彩蛋统计', group: '彩蛋', keywords: 'easter stats progress', priority: 28 },
    { id: 'theme', label: '切换浅色主题', group: '主题', keywords: 'theme light dark switch', priority: 25 },
    { id: 'now', label: '跳转区块：Now · 近期主线', group: '区块', keywords: 'section now status', priority: 16 },
    { id: 'oi', label: 'OI / C++ 算力与位运算台', group: '工具箱', keywords: 'oi cpp bitmask complexity', priority: 20 },
  ];

  it('ranks exact/prefix matches above subsequence matches', () => {
    expect(scoreTokenMatch('tetris', 'tetris game')).toBeGreaterThan(scoreTokenMatch('trs', 'tetris game'));
    const fuzzy = filterAndRankCommands(sampleCommands, 'trs');
    expect(fuzzy[0]?.id).toBe('tetris');
  });

  it('supports Chinese queries and multi-token filtering', () => {
    const statsRes = filterAndRankCommands(sampleCommands, '彩蛋 统计');
    expect(statsRes).toHaveLength(1);
    expect(statsRes[0].id).toBe('stats');

    const themeRes = filterAndRankCommands(sampleCommands, '浅色');
    expect(themeRes[0]?.id).toBe('theme');
  });

  it('respects priority sorting and limit when query is empty', () => {
    const top2 = filterAndRankCommands(sampleCommands, '', 2);
    expect(top2.map((c) => c.id)).toEqual(['tetris', 'stats']);
  });

  it('handles special regex chars, whitespace-only queries, empty matches, IME detection, and rapid theme toggling', () => {
    expect(filterAndRankCommands(sampleCommands, '   ', 3)).toHaveLength(3);
    expect(filterAndRankCommands(sampleCommands, 'C++')).toHaveLength(1);
    expect(filterAndRankCommands(sampleCommands, '[(no-match-$$$)]')).toEqual([]);

    expect(isImeComposing({ isComposing: true, keyCode: 13 })).toBe(true);
    expect(isImeComposing({ isComposing: false, keyCode: 229 })).toBe(true);
    expect(isImeComposing({ isComposing: false, keyCode: 13 })).toBe(false);

    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(computeToggledPreference('system', 'dark')).toBe('default-light');
    expect(computeToggledPreference('system', 'light')).toBe('default-dark');
    expect(computeToggledPreference('default-dark', 'light')).toBe('default-light');
    expect(computeToggledPreference('default-light', 'dark')).toBe('default-dark');
  });
});
