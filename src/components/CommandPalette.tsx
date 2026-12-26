import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Copy,
  Cpu,
  FolderGit2,
  Home,
  Palette,
  Search,
  SunMoon,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import { ALL_NOTES } from '../lib/notes';
import { PROJECTS } from '../data/projects';
import { PROFILE } from '../data/profile';

interface PaletteAction {
  id: string;
  label: string;
  group: string;
  keywords: string;
  icon: typeof Home;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (hash: string) => void;
  onToggleTheme: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      {
        id: 'nav-home',
        label: '主页 · 名片与 Now / Uses',
        group: '页面',
        keywords: 'home index now uses profile',
        icon: Home,
        run: () => onNavigate('#/'),
      },
      {
        id: 'nav-projects',
        label: '项目墙 · 全部折腾清单',
        group: '页面',
        keywords: 'projects repo github bim quant',
        icon: FolderGit2,
        run: () => onNavigate('#/projects'),
      },
      {
        id: 'nav-notes',
        label: '笔记 · Markdown 技术复盘',
        group: '页面',
        keywords: 'notes blog markdown',
        icon: BookOpen,
        run: () => onNavigate('#/notes'),
      },
      {
        id: 'tool-oi',
        label: 'OI / C++ 算力与位运算台',
        group: '工具箱',
        keywords: 'oi cpp complexity memory stack bitmask overflow',
        icon: Cpu,
        run: () => onNavigate('#/tools/oi'),
      },
      {
        id: 'tool-linux',
        label: 'Linux 运维速算台（chmod / Cron）',
        group: '工具箱',
        keywords: 'linux chmod sticky cron rwx ops',
        icon: Terminal,
        run: () => onNavigate('#/tools/linux'),
      },
      {
        id: 'tool-quant',
        label: '量化复利与回撤沙盒',
        group: '工具箱',
        keywords: 'quant kelly drawdown compounding etf fee',
        icon: TrendingUp,
        run: () => onNavigate('#/tools/quant'),
      },
      {
        id: 'tool-nord',
        label: 'Nord 色板与对比度实验室',
        group: '工具箱',
        keywords: 'nord color palette wcag contrast hex css',
        icon: Palette,
        run: () => onNavigate('#/tools/nord'),
      },
      {
        id: 'act-theme',
        label: '切换深色 / 浅色 Nord 主题',
        group: '操作',
        keywords: 'theme dark light polar snow',
        icon: SunMoon,
        run: () => onToggleTheme(),
      },
      {
        id: 'act-email',
        label: `复制邮箱 ${PROFILE.email}`,
        group: '操作',
        keywords: 'email copy contact gmail',
        icon: Copy,
        run: () => {
          void navigator.clipboard?.writeText(PROFILE.email);
        },
      },
    ];

    const noteItems: PaletteAction[] = ALL_NOTES.map((note) => ({
      id: `note-${note.slug}`,
      label: note.title,
      group: '笔记',
      keywords: `${note.title} ${note.tags.join(' ')} ${note.slug}`,
      icon: BookOpen,
      run: () => onNavigate(`#/notes/${note.slug}`),
    }));

    const projectItems: PaletteAction[] = PROJECTS.map((proj) => ({
      id: `proj-${proj.id}`,
      label: `${proj.name} · ${proj.subtitle}`,
      group: '项目',
      keywords: `${proj.name} ${proj.subtitle} ${proj.stack.join(' ')}`,
      icon: FolderGit2,
      run: () => onNavigate('#/projects'),
    }));

    return [...base, ...noteItems, ...projectItems];
  }, [onNavigate, onToggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 12);
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        a.keywords.toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (activeIdx >= filtered.length) {
      setActiveIdx(0);
    }
  }, [activeIdx, filtered.length]);

  if (!open) return null;

  const execute = (item: PaletteAction | undefined) => {
    if (!item) return;
    item.run();
    onClose();
  };

  return (
    <div
      className="palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="快捷命令面板"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="palette-panel">
        <div className="palette-input-row">
          <Search size={16} strokeWidth={1.5} />
          <input
            ref={inputRef}
            className="palette-input"
            placeholder="搜索页面、工具、笔记或项目..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) =>
                  filtered.length ? (i - 1 + filtered.length) % filtered.length : 0,
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(filtered[activeIdx]);
              }
            }}
          />
          <span className="kbd">ESC</span>
        </div>

        <div className="palette-list">
          {filtered.length === 0 ? (
            <div style={{ padding: '20px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              没有匹配的条目
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`palette-item${idx === activeIdx ? ' active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => execute(item)}
                >
                  <span className="palette-item-left">
                    <Icon size={15} strokeWidth={1.5} />
                    <span>{item.label}</span>
                  </span>
                  <span className="palette-item-group">{item.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
