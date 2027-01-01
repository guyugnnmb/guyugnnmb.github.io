import { Cpu, Gamepad2, Palette, Terminal, TrendingUp } from 'lucide-react';
import { LinuxOpsLab } from '../tools/LinuxOpsLab';
import { NordLab } from '../tools/NordLab';
import { OiLab } from '../tools/OiLab';
import { QuantLab } from '../tools/QuantLab';

export type ToolId = 'oi' | 'linux' | 'quant' | 'nord';

interface ToolsPageProps {
  activeTool: ToolId;
  onSelectTool: (id: ToolId) => void;
  onOpenTetris?: () => void;
}

const TOOL_TABS: Array<{ id: ToolId; title: string; sub: string; icon: typeof Cpu }> = [
  { id: 'oi', title: 'OI / C++ 算力台', sub: '复杂度 · 内存 · 位掩码', icon: Cpu },
  { id: 'linux', title: 'Linux 运维速算', sub: 'chmod 权限 · Cron 推算', icon: Terminal },
  { id: 'quant', title: '量化复利沙盒', sub: '期望 · 凯利 · 回撤曲线', icon: TrendingUp },
  { id: 'nord', title: 'Nord 配色实验室', sub: '16 色板 · WCAG 对比度', icon: Palette },
];

export function ToolsPage({ activeTool, onSelectTool, onOpenTetris }: ToolsPageProps) {
  return (
    <div className="page-stack page-stack-compact">
      <div className="section-head section-head-tight">
        <div>
          <h1 className="page-title">辅助工具箱</h1>
          <p className="section-sub">四个本地辅助计算工具，全部在浏览器端即时执行</p>
        </div>

        {onOpenTetris && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenTetris}
            aria-label="打开极简俄罗斯方块"
          >
            <Gamepad2 size={14} strokeWidth={1.5} />
            <span>休息 · 俄罗斯方块</span>
          </button>
        )}
      </div>

      <div className="tool-tabs" role="tablist" aria-label="工具切换">
        {TOOL_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTool === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`tool-tab-btn${isActive ? ' active' : ''}`}
              onClick={() => onSelectTool(tab.id)}
            >
              <Icon size={17} strokeWidth={1.5} style={{ flexShrink: 0 }} />
              <span>
                <span className="tool-tab-title">{tab.title}</span>
                <span className="tool-tab-sub">{tab.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div>
        {activeTool === 'oi' && <OiLab />}
        {activeTool === 'linux' && <LinuxOpsLab />}
        {activeTool === 'quant' && <QuantLab />}
        {activeTool === 'nord' && <NordLab />}
      </div>
    </div>
  );
}
