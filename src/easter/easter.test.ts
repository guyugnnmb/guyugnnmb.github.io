import { describe, expect, it } from 'vitest';
import {
  ALL_TETROMINOES,
  BOARD_COLS,
  TOTAL_ROWS,
  canPlacePiece,
  computeLineClearScore,
  createEmptyBoard,
  createInitialGame,
  generateBag,
  getGhostY,
  getGravityMs,
  getPieceCells,
  hardDrop,
  lockPieceAndSpawn,
  movePiece,
  rotatePiece,
  softDrop,
  stepGravity,
  togglePause,
  type TetrisState,
} from './tetrisEngine';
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

  it('awards soft-drop and hard-drop points and clears 4-line Tetris with level progression', () => {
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
    const soft = softDrop(startState, seededRng(100));
    expect(soft.locked).toBe(false);
    expect(soft.state.score).toBe(1);
    expect(soft.state.active.y).toBe(6);

    // Hard drop from y=6 down to y=18 (droppedRows = 12 -> +24 pts) + 4-line clear (+800 pts)
    const hard = hardDrop(soft.state, seededRng(101));
    expect(hard.droppedRows).toBe(12);
    expect(hard.clearedLines).toBe(4);
    expect(hard.state.score).toBe(1 + 24 + computeLineClearScore(4, 1));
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
    expect(getGravityMs(30)).toBeGreaterThanOrEqual(90);

    // Every action is strictly a no-op once status === 'gameover'
    expect(movePiece(after.state, -1, 0).moved).toBe(false);
    expect(rotatePiece(after.state, 1).rotated).toBe(false);
    expect(softDrop(after.state).locked).toBe(false);
    expect(hardDrop(after.state).droppedRows).toBe(0);
    expect(stepGravity(after.state).locked).toBe(false);
    expect(lockPieceAndSpawn(after.state).clearedLines).toBe(0);
    expect(togglePause(after.state).status).toBe('gameover');
  });

  it('executes SRS wall-kicks cleanly against right wall and bottom floor', () => {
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

    // Horizontal I piece on bottom row (y=20, cells at row 21): rotating 0->1 kicks upward into bounds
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
