import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Cat,
  Check,
  Compass,
  Copy,
  Cpu,
  ExternalLink,
  FolderGit2,
  Gamepad2,
  Home,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Search,
  Sun,
  Terminal,
  Timer,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import {
  computeEasterSummary,
  resetAllEasterProgress,
  useEasterState,
} from '../easter/easterStore';
import { describeCatMood } from '../easter/pantryCatLogic';
import { copyToClipboard } from '../lib/clipboard';
import { acquireBodyScrollLock, handleFocusTrapTab, isImeComposing } from '../lib/modalA11y';
import { ALL_NOTES } from '../lib/notes';
import { filterAndRankCommands, type SearchableCommand } from '../lib/paletteSearch';
import type { ThemeDefinition, ThemeId, ThemeMode, ThemePreference } from '../lib/theme';
import { PROFILE } from '../data/profile';
import { PROJECTS } from '../data/projects';

export type PaletteView = 'commands' | 'stats';

interface PaletteAction extends SearchableCommand {
  icon: typeof Home;
  badge?: string;
  swatches?: readonly [string, string, string, string];
  keepOpen?: boolean;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  initialView?: PaletteView;
  theme: ThemeMode;
  themeId: ThemeId;
  activeTheme: ThemeDefinition;
  themePreference: ThemePreference;
  themes: readonly ThemeDefinition[];
  tetrisOpen: boolean;
  onClose: () => void;
  onNavigate: (hash: string, sectionId?: string) => void;
  onToggleTheme: () => void;
  onSetThemePreference: (pref: ThemePreference) => void;
  onToggleTetris: () => void;
  onPetCat: () => void;
  onNotify: (msg: string) => void;
}

export function CommandPalette({
  open,
  initialView = 'commands',
  theme,
  themeId,
  activeTheme,
  themePreference,
  themes,
  tetrisOpen,
  onClose,
  onNavigate,
  onToggleTheme,
  onSetThemePreference,
  onToggleTetris,
  onPetCat,
  onNotify,
}: CommandPaletteProps) {
  const easter = useEasterState();
  const [view, setView] = useState<PaletteView>(initialView);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const skipRestoreFocusRef = useRef(false);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const summary = useMemo(() => computeEasterSummary(easter), [easter]);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    skipRestoreFocusRef.current = false;
    const releaseLock = acquireBodyScrollLock();

    setView(initialView);
    setQuery('');
    setActiveIdx(0);
    setConfirmReset(false);
    requestAnimationFrame(() => {
      if (initialView === 'commands') {
        inputRef.current?.focus();
      } else {
        panelRef.current?.focus();
      }
    });

    const onTabTrap = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        handleFocusTrapTab(panelRef.current, e);
      }
    };
    window.addEventListener('keydown', onTabTrap);

    return () => {
      window.removeEventListener('keydown', onTabTrap);
      releaseLock();
      const prevEl = prevFocusRef.current;
      prevFocusRef.current = null;
      if (!skipRestoreFocusRef.current && prevEl && prevEl.isConnected) {
        requestAnimationFrame(() => prevEl.focus());
      }
    };
  }, [open, initialView]);

  useEffect(() => {
    if (open && view === 'commands') {
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (open && view === 'stats') {
      requestAnimationFrame(() => panelRef.current?.focus());
    }
  }, [open, view]);

  useEffect(() => {
    if (!open || view !== 'stats') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isImeComposing(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Backspace') {
        const target = e.target;
        const isInput =
          target instanceof HTMLElement &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
        if (!isInput) {
          e.preventDefault();
          setView('commands');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, view, onClose]);

  const actions = useMemo<PaletteAction[]>(() => {
    const core: PaletteAction[] = [
      {
        id: 'act-tetris',
        label: tetrisOpen ? '收起极简俄罗斯方块' : '打开极简俄罗斯方块',
        subtitle:
          easter.tetris.highScore > 0
            ? `最高分 ${easter.tetris.highScore.toLocaleString('en-US')} · 累计 ${easter.tetris.gamesPlayed} 局`
            : '7-Bag · SRS 踢墙 · 键盘与触控支持',
        group: '彩蛋',
        keywords: 'tetris game block 方块 俄罗斯 彩蛋 小游戏 play',
        priority: 32,
        badge: tetrisOpen ? '进行中' : undefined,
        icon: Gamepad2,
        run: () => {
          if (!tetrisOpen) skipRestoreFocusRef.current = true;
          onToggleTetris();
        },
      },
      {
        id: 'act-easter-stats',
        label: '查看彩蛋统计',
        subtitle: `已解锁 ${summary.unlockedCount} / ${summary.totalCount} 项 · 方块与黑猫互动汇总`,
        group: '彩蛋',
        keywords: 'easter stats achievement progress cat tetris 彩蛋 统计 成就 进度',
        priority: 30,
        badge: `${summary.unlockedCount}/${summary.totalCount}`,
        keepOpen: true,
        icon: Award,
        run: () => setView('stats'),
      },
      {
        id: 'act-pet-cat',
        label: '轻抚茶水间黑猫',
        subtitle:
          easter.cat.petCount > 0
            ? `已互动 ${easter.cat.petCount} 次 · 栖息在页脚右下角`
            : '跳转到页脚与常驻黑猫打个招呼',
        group: '彩蛋',
        keywords: 'cat black pantry pet 黑猫 茶水间 摸猫 互动',
        priority: 28,
        icon: Cat,
        run: () => onPetCat(),
      },
      {
        id: 'act-theme-toggle',
        label: theme === 'dark' ? '快速深浅切换 · 浅色主题' : '快速深浅切换 · 深色主题',
        subtitle: `当前：${activeTheme.name}（${activeTheme.labelZh}）${themePreference === 'system' ? ' · 跟随系统' : ''}`,
        group: '主题',
        keywords: 'theme dark light switch toggle quick 快速深浅切换 主题 深色 浅色 亮色 切换',
        priority: 27,
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          onToggleTheme();
          onNotify(theme === 'dark' ? '已切换至浅色主题' : '已切换至深色主题');
        },
      },
      {
        id: 'act-theme-system',
        label: '主题跟随系统外观',
        subtitle: '自动同步操作系统深浅色模式',
        group: '主题',
        keywords: 'theme system auto os 主题跟随系统 跟随系统 自动 主题',
        priority: 12,
        badge: themePreference === 'system' ? '当前' : undefined,
        icon: Monitor,
        run: () => {
          onSetThemePreference('system');
          onNotify('主题已设为跟随系统');
        },
      },
      {
        id: 'nav-home',
        label: '主页 · 个人名片与概览',
        group: '页面',
        keywords: 'home index profile 主页 首页 名片',
        priority: 26,
        icon: Home,
        run: () => onNavigate('#/'),
      },
      {
        id: 'nav-tomato',
        label: '番茄钟 · 专注计时 / 统计 / 成就墙',
        group: '页面',
        keywords: 'tomato pomodoro focus timer stats achievement 番茄钟 专注 统计 成就',
        priority: 25,
        icon: Timer,
        run: () => onNavigate('#/tomato'),
      },
      {
        id: 'nav-projects',
        label: '项目 · 仓库与工程实验',
        group: '页面',
        keywords: 'projects repo github bim quant 项目',
        priority: 24,
        icon: FolderGit2,
        run: () => onNavigate('#/projects'),
      },
      {
        id: 'nav-notes',
        label: '笔记 · 技术复盘清单',
        group: '页面',
        keywords: 'notes blog markdown 笔记 文章',
        priority: 23,
        icon: BookOpen,
        run: () => onNavigate('#/notes'),
      },
      {
        id: 'nav-tools',
        label: '工具箱 · 四合一辅助工具',
        group: '页面',
        keywords: 'tools workbench 工具箱 工作台 辅助工具 四合一',
        priority: 17,
        icon: Wrench,
        run: () => onNavigate('#/tools/oi'),
      },
      {
        id: 'sec-now',
        label: '跳转区块：Now · 近期主线',
        group: '区块',
        keywords: 'section now status 近期 动态 主线 区块',
        priority: 16,
        icon: Compass,
        run: () => onNavigate('#/', 'section-now'),
      },
      {
        id: 'sec-uses',
        label: '跳转区块：Uses · 开发环境',
        group: '区块',
        keywords: 'section uses setup macos neovim 装备 工具链 区块',
        priority: 15,
        icon: Compass,
        run: () => onNavigate('#/', 'section-uses'),
      },
      {
        id: 'sec-tools',
        label: '跳转区块：主页工具入口',
        group: '区块',
        keywords: 'section tools launchpad 主页 工具 区块',
        priority: 14,
        icon: Compass,
        run: () => onNavigate('#/', 'section-tools'),
      },
      {
        id: 'tool-oi',
        label: 'OI / C++ 算力与位运算台',
        group: '工具箱',
        keywords: 'oi cpp complexity memory stack bitmask overflow 算法 位运算',
        priority: 21,
        icon: Cpu,
        run: () => onNavigate('#/tools/oi'),
      },
      {
        id: 'tool-linux',
        label: 'Linux 运维速算台（chmod / Cron）',
        group: '工具箱',
        keywords: 'linux chmod sticky cron rwx ops 运维 权限',
        priority: 20,
        icon: Terminal,
        run: () => onNavigate('#/tools/linux'),
      },
      {
        id: 'tool-quant',
        label: '量化复利与回撤沙盒',
        group: '工具箱',
        keywords: 'quant kelly drawdown compounding etf fee 量化 回撤',
        priority: 19,
        icon: TrendingUp,
        run: () => onNavigate('#/tools/quant'),
      },
      {
        id: 'tool-nord',
        label: 'Nord 色板与对比度实验室',
        group: '工具箱',
        keywords: 'nord color palette wcag contrast hex css 配色 对比度',
        priority: 18,
        icon: Palette,
        run: () => onNavigate('#/tools/nord'),
      },
      {
        id: 'act-email',
        label: `复制邮箱 ${PROFILE.email}`,
        group: '快捷操作',
        keywords: 'email copy contact gmail 邮箱 复制 联系',
        priority: 13,
        icon: Copy,
        run: () => {
          void copyToClipboard(PROFILE.email).then((ok) => {
            onNotify(ok ? `已复制 ${PROFILE.email}` : '当前环境不支持自动复制，请手动复制邮箱');
          });
        },
      },
      {
        id: 'act-github',
        label: `打开 GitHub (${PROFILE.githubHandle})`,
        group: '快捷操作',
        keywords: 'github external link repo 源码 主页',
        priority: 11,
        icon: ExternalLink,
        run: () => {
          window.open(PROFILE.githubUrl, '_blank', 'noopener,noreferrer');
        },
      },
    ];

    const themeItems: PaletteAction[] = themes.map((t) => ({
      id: `theme-${t.id}`,
      label: `${t.name} · ${t.labelZh}`,
      subtitle: `${t.mode === 'dark' ? '深色' : '浅色'} · ${t.description}`,
      group: '主题',
      keywords: `${t.id} ${t.name} ${t.labelZh} ${t.keywords} ${t.mode === 'dark' ? 'dark 深色 暗色' : 'light 浅色 亮色'} theme 主题 外观`,
      priority: t.id === themeId ? 9 : 7,
      badge: t.id === themeId ? '当前' : undefined,
      swatches: t.swatches,
      icon: Palette,
      run: () => {
        onSetThemePreference(t.id);
        onNotify(`已切换主题：${t.name}`);
      },
    }));

    const noteItems: PaletteAction[] = ALL_NOTES.map((note) => ({
      id: `note-${note.slug}`,
      label: note.title,
      subtitle: `${note.date} · ${note.tags.join(' / ')}`,
      group: '笔记',
      keywords: `${note.title} ${note.tags.join(' ')} ${note.slug}`,
      priority: 8,
      icon: BookOpen,
      run: () => onNavigate(`#/notes/${note.slug}`),
    }));

    const projectItems: PaletteAction[] = PROJECTS.map((proj) => ({
      id: `proj-${proj.id}`,
      label: proj.name,
      subtitle: proj.subtitle,
      group: '项目',
      keywords: `${proj.name} ${proj.subtitle} ${proj.category} ${proj.stack.join(' ')}`,
      priority: 6,
      icon: FolderGit2,
      run: () => onNavigate('#/projects'),
    }));

    return [...core, ...themeItems, ...noteItems, ...projectItems];
  }, [
    tetrisOpen,
    easter.tetris.highScore,
    easter.tetris.gamesPlayed,
    easter.cat.petCount,
    summary.unlockedCount,
    summary.totalCount,
    theme,
    themeId,
    activeTheme,
    themePreference,
    themes,
    onToggleTetris,
    onPetCat,
    onToggleTheme,
    onSetThemePreference,
    onNavigate,
    onNotify,
  ]);

  const filtered = useMemo(() => filterAndRankCommands(actions, query, 14), [actions, query]);

  useEffect(() => {
    itemRefs.current.length = filtered.length;
    if (filtered.length === 0) {
      if (activeIdx !== 0) setActiveIdx(0);
    } else if (activeIdx >= filtered.length) {
      setActiveIdx(0);
    }
  }, [activeIdx, filtered.length]);

  useEffect(() => {
    if (filtered.length === 0) return;
    const el = itemRefs.current[activeIdx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIdx, filtered.length]);

  if (!open) return null;

  const execute = (item: PaletteAction | undefined) => {
    if (!item) return;
    item.run();
    if (!item.keepOpen) {
      onClose();
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={view === 'stats' ? '彩蛋统计' : '快捷命令面板'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="palette-panel" ref={panelRef} tabIndex={-1}>
        {view === 'commands' ? (
          <>
            <div className="palette-input-row">
              <Search size={16} strokeWidth={1.5} />
              <input
                ref={inputRef}
                className="palette-input"
                placeholder="输入指令、主题、页面、工具或彩蛋名称..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (isImeComposing(e)) return;
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    onClose();
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (filtered.length > 0) {
                      setActiveIdx((i) => (i + 1) % filtered.length);
                    }
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (filtered.length > 0) {
                      setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
                    }
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filtered.length > 0) {
                      execute(filtered[activeIdx]);
                    }
                  }
                }}
              />
              <span className="kbd">ESC</span>
            </div>

            <div className="palette-list" role="listbox" aria-label="匹配指令">
              {filtered.length === 0 ? (
                <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  未找到匹配的指令或页面
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIdx}
                      className={`palette-item${idx === activeIdx ? ' active' : ''}`}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => execute(item)}
                    >
                      <span className="palette-item-left">
                        <Icon size={15} strokeWidth={1.5} style={{ flexShrink: 0 }} />
                        <span className="palette-item-text">
                          <span className="palette-item-label">{item.label}</span>
                          {item.subtitle && (
                            <span className="palette-item-sub num">{item.subtitle}</span>
                          )}
                        </span>
                      </span>
                      <span className="palette-item-right">
                        {item.swatches && (
                          <span className="palette-theme-swatches" aria-hidden="true">
                            <span style={{ backgroundColor: item.swatches[0] }} />
                            <span style={{ backgroundColor: item.swatches[1] }} />
                            <span style={{ backgroundColor: item.swatches[2] }} />
                          </span>
                        )}
                        {item.badge && <span className="tag num">{item.badge}</span>}
                        <span className="palette-item-group">{item.group}</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="palette-foot">
              <div className="palette-hints">
                <span className="palette-hint">
                  <span className="kbd">↑</span>
                  <span className="kbd">↓</span>
                  <span>选择</span>
                </span>
                <span className="palette-hint">
                  <span className="kbd">↵</span>
                  <span>执行</span>
                </span>
              </div>
              <span className="mono num">
                彩蛋 {summary.unlockedCount}/{summary.totalCount}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="palette-input-row" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ paddingLeft: 4 }}
                onClick={() => setView('commands')}
              >
                <ArrowLeft size={14} strokeWidth={1.5} />
                <span>返回命令列表</span>
              </button>
              <span className="mono num" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                解锁进度 {summary.unlockedCount} / {summary.totalCount} ({summary.completionPct}%)
              </span>
            </div>

            <div className="easter-stats-view">
              {/* Progress Bar with 45-degree diagonal hatch remainder */}
              <div>
                <div className="field-row" style={{ marginBottom: 8 }}>
                  <span className="section-title" style={{ fontSize: 15 }}>
                    彩蛋与互动统计
                  </span>
                  <span className="mono num" style={{ fontSize: 12, color: 'var(--accent)' }}>
                    {summary.completionPct}%
                  </span>
                </div>
                <svg className="easter-progress-track" viewBox="0 0 400 8" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <pattern
                      id="easterHatch"
                      width="8"
                      height="8"
                      patternUnits="userSpaceOnUse"
                      patternTransform="rotate(45)"
                    >
                      <line x1="0" y1="0" x2="0" y2="8" stroke="var(--text-muted)" strokeWidth="2" strokeOpacity="0.28" />
                    </pattern>
                  </defs>
                  <rect width="400" height="8" rx="4" fill="var(--bg-elevated)" />
                  <rect width="400" height="8" rx="4" fill="url(#easterHatch)" />
                  <rect
                    width={(summary.completionPct / 100) * 400}
                    height="8"
                    rx="4"
                    fill="var(--accent)"
                  />
                </svg>
              </div>

              {/* 4 KPI Tiles with tabular-nums */}
              <div className="kpi-grid">
                <div className="kpi-tile">
                  <div className="kpi-label">方块最高分</div>
                  <div className="kpi-value num">{easter.tetris.highScore.toLocaleString('en-US')}</div>
                  <div className="kpi-sub num">最高 Lv.{easter.tetris.maxLevel}</div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-label">方块局数</div>
                  <div className="kpi-value num">{easter.tetris.gamesPlayed}</div>
                  <div className="kpi-sub num">累计消 {easter.tetris.totalLines} 行</div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-label">黑猫互动</div>
                  <div className="kpi-value num">{easter.cat.petCount}</div>
                  <div className="kpi-sub">
                    {easter.cat.seenMoods.length > 0
                      ? easter.cat.seenMoods.map(describeCatMood).join(' / ')
                      : `夜间 ${easter.cat.nightVisitCount} 次`}
                  </div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-label">命令面板</div>
                  <div className="kpi-value num">{easter.palette.openCount}</div>
                  <div className="kpi-sub num">夜间巡茶 {easter.cat.nightVisitCount} 次</div>
                </div>
              </div>

              {/* Milestone checklist */}
              <div>
                <div className="micro-heading">已触发与待解锁状态</div>
                <div className="achievement-list">
                  {summary.achievements.map((item) => (
                    <div key={item.id} className={`achievement-row${item.unlocked ? '' : ' locked'}`}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.detail}</div>
                      </div>
                      <span className={`status-pill ${item.unlocked ? 'status-ok' : 'status-accent'}`}>
                        {item.unlocked ? (
                          <>
                            <Check size={12} strokeWidth={1.5} />
                            <span>已解锁</span>
                          </>
                        ) : (
                          <>
                            <span className="status-dot" />
                            <span>未触发</span>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Pinned quick actions footer */}
            <div className="easter-stats-footer">
              <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    if (!tetrisOpen) skipRestoreFocusRef.current = true;
                    onClose();
                    if (!tetrisOpen) onToggleTetris();
                  }}
                >
                  <Gamepad2 size={14} strokeWidth={1.5} />
                  <span>打开俄罗斯方块</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    onClose();
                    onPetCat();
                  }}
                >
                  <Cat size={14} strokeWidth={1.5} />
                  <span>去摸黑猫</span>
                </button>
              </div>

              {!confirmReset ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={13} strokeWidth={1.5} />
                  <span>清空记录</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ color: 'var(--status-err)' }}
                  onClick={() => {
                    resetAllEasterProgress();
                    setConfirmReset(false);
                    onNotify('已清空本地彩蛋记录');
                  }}
                >
                  <span>确认清空</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
