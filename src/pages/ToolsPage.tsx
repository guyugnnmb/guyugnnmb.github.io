import { Gamepad2 } from 'lucide-react';
import { OiLab } from '../tools/OiLab';

interface ToolsPageProps {
  onOpenTetris?: () => void;
}

export function ToolsPage({ onOpenTetris }: ToolsPageProps) {
  return (
    <div className="page-stack page-stack-compact">
      <div className="section-head section-head-tight">
        <div>
          <h1 className="page-title">辅助工具箱</h1>
          <p className="section-sub">OI / C++ 算力与位运算台 — 复杂度反推、内存与栈检查、整型溢出与 32 位掩码</p>
        </div>

        {onOpenTetris && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenTetris}
            aria-label="打开竞技俄罗斯方块"
          >
            <Gamepad2 size={14} strokeWidth={1.5} />
            <span>休息 · 俄罗斯方块</span>
          </button>
        )}
      </div>

      <OiLab />
    </div>
  );
}
