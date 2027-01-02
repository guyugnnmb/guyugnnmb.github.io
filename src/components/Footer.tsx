import { Gamepad2, Search, Wrench } from 'lucide-react';
import { PROFILE } from '../data/profile';
import { computeEasterSummary, useEasterState } from '../easter/easterStore';
import { PantryCat } from './PantryCat';

interface FooterProps {
  petSignal: number;
  onOpenTetris: () => void;
  onOpenPalette: () => void;
  onOpenStats: () => void;
}

export function Footer({ petSignal, onOpenTetris, onOpenPalette, onOpenStats }: FooterProps) {
  const easter = useEasterState();
  const summary = computeEasterSummary(easter);

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-left">
          <span className="mono">{PROFILE.handle}</span>
          <button
            type="button"
            className="footer-action-btn"
            onClick={onOpenPalette}
            aria-label="打开命令面板"
          >
            <Search size={13} strokeWidth={1.5} />
            <span>命令面板</span>
            <span className="kbd">⌘K</span>
          </button>
          <a
            href="#/tools/oi"
            className="footer-action-btn"
            aria-label="打开辅助工具箱"
          >
            <Wrench size={13} strokeWidth={1.5} />
            <span>工具箱</span>
          </a>
          <button
            type="button"
            className="footer-action-btn"
            onClick={onOpenTetris}
            aria-label="打开竞技俄罗斯方块"
          >
            <Gamepad2 size={14} strokeWidth={1.5} />
            <span>俄罗斯方块</span>
            {easter.tetris.highScore > 0 && (
              <span className="mono num" style={{ color: 'var(--accent)' }}>
                {easter.tetris.highScore.toLocaleString('en-US')}
              </span>
            )}
          </button>
        </div>

        <div className="footer-right">
          <button
            type="button"
            className="footer-action-btn mono num"
            onClick={onOpenStats}
            aria-label="查看彩蛋统计"
          >
            彩蛋 {summary.unlockedCount}/{summary.totalCount}
          </button>
          <PantryCat petSignal={petSignal} onOpenStats={onOpenStats} />
        </div>
      </div>
    </footer>
  );
}
