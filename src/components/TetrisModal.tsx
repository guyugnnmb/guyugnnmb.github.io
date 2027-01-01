import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';
import {
  BOARD_COLS,
  BUFFER_ROWS,
  PIECE_SHAPES,
  VISIBLE_ROWS,
  createInitialGame,
  getGhostY,
  getGravityMs,
  getPieceCells,
  hardDrop,
  movePiece,
  rotatePiece,
  softDrop,
  stepGravity,
  togglePause,
  type TetrisState,
  type TetrominoType,
} from '../easter/tetrisEngine';
import { recordTetrisProgress, useEasterState } from '../easter/easterStore';
import { acquireBodyScrollLock, handleFocusTrapTab, isImeComposing } from '../lib/modalA11y';

interface TetrisModalProps {
  open: boolean;
  suspended?: boolean;
  onClose: () => void;
}

const PIECE_COLOR: Record<TetrominoType, string> = {
  I: 'var(--tetris-i)',
  O: 'var(--tetris-o)',
  T: 'var(--tetris-t)',
  S: 'var(--tetris-s)',
  Z: 'var(--tetris-z)',
  J: 'var(--tetris-j)',
  L: 'var(--tetris-l)',
};

const CELL_SIZE = 24;
const BOARD_W = BOARD_COLS * CELL_SIZE;
const BOARD_H = VISIBLE_ROWS * CELL_SIZE;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function TetrisModal({ open, suspended = false, onClose }: TetrisModalProps) {
  const easter = useEasterState();
  const [game, setGame] = useState<TetrisState>(() => createInitialGame(Math.random, 'idle'));
  const prevScoreRef = useRef(0);
  const prevLinesRef = useRef(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  // Sync score, lines, level deltas to persistent localStorage store
  useEffect(() => {
    const linesDelta = Math.max(0, game.lines - prevLinesRef.current);
    const scoreIncreased = game.score > prevScoreRef.current;
    if (scoreIncreased || linesDelta > 0) {
      recordTetrisProgress({
        score: game.score,
        linesDelta,
        level: game.level,
        tetrisClear: game.lastClearCount === 4,
      });
    }
    prevScoreRef.current = game.score;
    prevLinesRef.current = game.lines;
  }, [game.score, game.lines, game.level, game.lastClearCount]);

  // Body scroll lock & focus management while modal is open
  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const releaseLock = acquireBodyScrollLock();
    requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });
    return () => {
      releaseLock();
      const prevEl = prevFocusRef.current;
      prevFocusRef.current = null;
      if (prevEl && prevEl.isConnected) {
        requestAnimationFrame(() => prevEl.focus());
      }
    };
  }, [open]);

  // Auto-pause when modal closes, is suspended by CommandPalette, tab hides, or window blurs
  useEffect(() => {
    if (!open || suspended) {
      setGame((prev) => (prev.status === 'playing' ? { ...prev, status: 'paused' } : prev));
    }
  }, [open, suspended]);

  useEffect(() => {
    if (!open) return;
    const pauseIfPlaying = () => {
      setGame((prev) => (prev.status === 'playing' ? { ...prev, status: 'paused' } : prev));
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
  }, [open]);

  const startFreshRun = useCallback(() => {
    prevScoreRef.current = 0;
    prevLinesRef.current = 0;
    setGame(createInitialGame(Math.random, 'playing'));
    recordTetrisProgress({ score: 0, incrementGame: true });
  }, []);

  const handleTogglePause = useCallback(() => {
    if (game.status === 'idle') {
      startFreshRun();
      return;
    }
    if (game.status === 'gameover') return;
    setGame((prev) => togglePause(prev));
  }, [game.status, startFreshRun]);

  const handleMove = useCallback((dx: number) => {
    setGame((prev) => movePiece(prev, dx, 0).state);
  }, []);

  const handleRotate = useCallback((dir: 1 | -1) => {
    setGame((prev) => rotatePiece(prev, dir).state);
  }, []);

  const handleSoftDrop = useCallback(() => {
    setGame((prev) => softDrop(prev).state);
  }, []);

  const handleHardDrop = useCallback(() => {
    setGame((prev) => hardDrop(prev).state);
  }, []);

  // Gravity loop — active ONLY when modal is open, not suspended, and game is playing
  useEffect(() => {
    if (!open || suspended || game.status !== 'playing') return;
    const intervalMs = getGravityMs(game.level);
    const id = window.setInterval(() => {
      setGame((prev) => stepGravity(prev).state);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [open, suspended, game.status, game.level]);

  // Keyboard listener — strictly scoped to open & non-suspended state, releases on close or editable focus
  useEffect(() => {
    if (!open || suspended) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isImeComposing(e)) return;
      if (e.key === 'Tab') {
        handleFocusTrapTab(dialogRef.current, e);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;

      const key = e.key;
      const lower = key.toLowerCase();
      const isSpace = e.code === 'Space' || key === ' ';

      if (key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (
        key === 'ArrowLeft' ||
        key === 'ArrowRight' ||
        key === 'ArrowDown' ||
        key === 'ArrowUp' ||
        isSpace
      ) {
        e.preventDefault();
      }

      if (lower === 'r') {
        e.preventDefault();
        if (!e.repeat) startFreshRun();
        return;
      }

      if (lower === 'p') {
        e.preventDefault();
        if (!e.repeat) handleTogglePause();
        return;
      }

      if (game.status === 'idle' || game.status === 'gameover') {
        if ((isSpace || key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startFreshRun();
        }
        return;
      }

      if (game.status === 'paused') {
        if ((isSpace || key === 'Enter') && !e.repeat) {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      // Active gameplay controls: allow smooth repeat on movement/soft-drop, block repeat on rotate/hard-drop
      if (key === 'ArrowLeft' || lower === 'a') {
        handleMove(-1);
      } else if (key === 'ArrowRight' || lower === 'd') {
        handleMove(1);
      } else if (key === 'ArrowDown' || lower === 's') {
        handleSoftDrop();
      } else if ((key === 'ArrowUp' || lower === 'w' || lower === 'x') && !e.repeat) {
        handleRotate(1);
      } else if (lower === 'z' && !e.repeat) {
        handleRotate(-1);
      } else if (isSpace && !e.repeat) {
        handleHardDrop();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    suspended,
    game.status,
    onClose,
    startFreshRun,
    handleTogglePause,
    handleMove,
    handleSoftDrop,
    handleRotate,
    handleHardDrop,
  ]);

  const ghostCells = useMemo(() => {
    if (game.status === 'idle' || game.status === 'gameover') return [];
    const ghostY = getGhostY(game.board, game.active);
    if (ghostY === game.active.y) return [];
    return getPieceCells({ ...game.active, y: ghostY }).filter((c) => c.y >= BUFFER_ROWS);
  }, [game.board, game.active, game.status]);

  const activeCells = useMemo(() => {
    if (game.status === 'idle') return [];
    return getPieceCells(game.active).filter((c) => c.y >= BUFFER_ROWS);
  }, [game.active, game.status]);

  const nextPieceType: TetrominoType = game.queue[0] ?? 'I';
  const nextCells = PIECE_SHAPES[nextPieceType][0];

  if (!open) return null;

  const displayBest = Math.max(easter.tetris.highScore, game.score);
  const isPlaying = game.status === 'playing';

  return (
    <div
      className="modal-backdrop modal-backdrop-centered"
      role="dialog"
      aria-modal="true"
      aria-label="极简俄罗斯方块"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tetris-modal" ref={dialogRef} tabIndex={-1}>
        <div className="tetris-header">
          <div>
            <h2 className="section-title">极简俄罗斯方块</h2>
            <p className="section-sub">7-Bag · SRS 踢墙 · 本地记录最高分</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭俄罗斯方块"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="tetris-body">
          {/* Left: 10x20 Architectural Board */}
          <div className="tetris-board-wrap">
            <svg
              className="tetris-svg"
              viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
              role="img"
              aria-label={`当前得分 ${game.score}，已消 ${game.lines} 行`}
            >
              {Array.from({ length: BOARD_COLS - 1 }, (_, i) => (
                <line
                  key={`v-${i}`}
                  x1={(i + 1) * CELL_SIZE}
                  y1={0}
                  x2={(i + 1) * CELL_SIZE}
                  y2={BOARD_H}
                  stroke="var(--tetris-grid-line)"
                  strokeWidth="1"
                />
              ))}
              {Array.from({ length: VISIBLE_ROWS - 1 }, (_, i) => (
                <line
                  key={`h-${i}`}
                  x1={0}
                  y1={(i + 1) * CELL_SIZE}
                  x2={BOARD_W}
                  y2={(i + 1) * CELL_SIZE}
                  stroke="var(--tetris-grid-line)"
                  strokeWidth="1"
                />
              ))}

              {game.board.slice(BUFFER_ROWS).map((row, rIdx) =>
                row.map((cell, cIdx) => {
                  if (!cell) return null;
                  return (
                    <rect
                      key={`b-${rIdx}-${cIdx}`}
                      x={cIdx * CELL_SIZE + 1.5}
                      y={rIdx * CELL_SIZE + 1.5}
                      width={CELL_SIZE - 3}
                      height={CELL_SIZE - 3}
                      rx={3.5}
                      fill={PIECE_COLOR[cell]}
                    />
                  );
                }),
              )}

              {ghostCells.map((c, idx) => (
                <rect
                  key={`g-${idx}`}
                  x={c.x * CELL_SIZE + 2}
                  y={(c.y - BUFFER_ROWS) * CELL_SIZE + 2}
                  width={CELL_SIZE - 4}
                  height={CELL_SIZE - 4}
                  rx={3.5}
                  fill="none"
                  stroke="var(--tetris-ghost)"
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                />
              ))}

              {activeCells.map((c, idx) => (
                <rect
                  key={`a-${idx}`}
                  x={c.x * CELL_SIZE + 1.5}
                  y={(c.y - BUFFER_ROWS) * CELL_SIZE + 1.5}
                  width={CELL_SIZE - 3}
                  height={CELL_SIZE - 3}
                  rx={3.5}
                  fill={PIECE_COLOR[game.active.type]}
                />
              ))}
            </svg>

            {!isPlaying && (
              <div className="tetris-overlay">
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {game.status === 'idle'
                    ? '茶水间片刻'
                    : game.status === 'paused'
                      ? '已暂停'
                      : '本局结束'}
                </div>
                {game.status === 'gameover' && (
                  <div className="mono num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    得分 {game.score.toLocaleString('en-US')} · 消行 {game.lines}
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
                  ) : game.status === 'gameover' ? (
                    <>
                      <RotateCcw size={14} strokeWidth={1.5} />
                      <span>再来一局</span>
                    </>
                  ) : (
                    <>
                      <Play size={14} strokeWidth={1.5} />
                      <span>开始</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Right: Telemetry Rail */}
          <div className="tetris-sidebar">
            <div className="tetris-next-box">
              <div>
                <div className="kpi-label" style={{ marginBottom: 0 }}>
                  下一块
                </div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {nextPieceType}-Piece
                </div>
              </div>
              <svg className="tetris-next-svg" viewBox="0 0 72 44" aria-hidden="true">
                {nextCells.map(([dx, dy], idx) => {
                  const offsetX = nextPieceType === 'I' ? 6 : nextPieceType === 'O' ? 6 : 14;
                  const offsetY = nextPieceType === 'I' ? 2 : 6;
                  return (
                    <rect
                      key={idx}
                      x={offsetX + dx * 15}
                      y={offsetY + dy * 15}
                      width={13}
                      height={13}
                      rx={3}
                      fill={PIECE_COLOR[nextPieceType]}
                    />
                  );
                })}
              </svg>
            </div>

            <div className="tetris-stat-grid">
              <div className="kpi-tile">
                <div className="kpi-label">得分</div>
                <div className="kpi-value num">{game.score.toLocaleString('en-US')}</div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">最高分</div>
                <div className="kpi-value num" style={{ color: 'var(--accent)' }}>
                  {displayBest.toLocaleString('en-US')}
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">消行</div>
                <div className="kpi-value num">{game.lines}</div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">等级</div>
                <div className="kpi-value num">Lv.{game.level}</div>
              </div>
            </div>

            <div className="tetris-controls-row">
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
            </div>

            <div className="tetris-key-list">
              <div className="tetris-key-row">
                <span>左右移动</span>
                <span className="kbd">← →</span>
              </div>
              <div className="tetris-key-row">
                <span>旋转 / 逆旋</span>
                <span className="kbd">↑ / Z</span>
              </div>
              <div className="tetris-key-row">
                <span>软降</span>
                <span className="kbd">↓</span>
              </div>
              <div className="tetris-key-row">
                <span>硬降</span>
                <span className="kbd">Space</span>
              </div>
              <div className="tetris-key-row">
                <span>暂停 / 重开</span>
                <span className="kbd">P / R</span>
              </div>
              <div className="tetris-key-row">
                <span>累计局数</span>
                <span className="mono num">{easter.tetris.gamesPlayed}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Touch & Compact Controls */}
        <div className="tetris-touch-pad" aria-label="触控方向键">
          <button
            type="button"
            className="tetris-touch-btn"
            onClick={() => handleMove(-1)}
            disabled={!isPlaying}
            aria-label="左移"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="tetris-touch-btn"
            onClick={() => handleRotate(1)}
            disabled={!isPlaying}
            aria-label="旋转"
          >
            <RotateCw size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="tetris-touch-btn"
            onClick={handleSoftDrop}
            disabled={!isPlaying}
            aria-label="软降"
          >
            <ArrowDown size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="tetris-touch-btn"
            onClick={handleHardDrop}
            disabled={!isPlaying}
            aria-label="硬降"
          >
            <ArrowDownToLine size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="tetris-touch-btn"
            onClick={() => handleMove(1)}
            disabled={!isPlaying}
            aria-label="右移"
          >
            <ArrowRight size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
