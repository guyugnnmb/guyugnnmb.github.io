import {
  BookOpen,
  FolderGit2,
  Gamepad2,
  Home,
  Search,
  Timer,
  Wrench,
} from 'lucide-react';
import type { RoutePage } from '../App';
import { PROFILE } from '../data/profile';
import type { ThemeDefinition, ThemePreference } from '../lib/theme';
import { AvatarMark } from './AvatarMark';
import { ThemePicker } from './ThemePicker';

interface NavbarProps {
  activePage: RoutePage;
  activeTheme: ThemeDefinition;
  preference: ThemePreference;
  themes: readonly ThemeDefinition[];
  onNavigate: (hash: string) => void;
  onSelectPreference: (pref: ThemePreference) => void;
  onOpenPalette: () => void;
  onNotify: (msg: string) => void;
}

const NAV_ITEMS: Array<{ id: RoutePage; label: string; hash: string; icon: typeof Home }> = [
  { id: 'home', label: '主页', hash: '#/', icon: Home },
  { id: 'tomato', label: '番茄钟', hash: '#/tomato', icon: Timer },
  { id: 'projects', label: '项目', hash: '#/projects', icon: FolderGit2 },
  { id: 'notes', label: '笔记', hash: '#/notes', icon: BookOpen },
];

export function Navbar({
  activePage,
  activeTheme,
  preference,
  themes,
  onNavigate,
  onSelectPreference,
  onOpenPalette,
  onNotify,
}: NavbarProps) {
  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <button
          type="button"
          className="brand-btn"
          onClick={() => onNavigate('#/')}
          aria-label="返回主页"
        >
          <span style={{ width: 28, height: 28, display: 'inline-flex' }}>
            <AvatarMark size={28} />
          </span>
          <span className="mono">{PROFILE.handle}</span>
        </button>

        <nav className="nav-links" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-link${isActive ? ' active' : ''}`}
                onClick={() => onNavigate(item.hash)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={15} strokeWidth={1.5} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            className="cmd-trigger"
            onClick={onOpenPalette}
            aria-label="打开快捷命令面板"
          >
            <Search size={14} strokeWidth={1.5} />
            <span className="cmd-trigger-text">命令面板</span>
            <span className="kbd">⌘K</span>
          </button>

          <button
            type="button"
            className={`icon-btn${activePage === 'tools' ? ' active' : ''}`}
            onClick={() => onNavigate('#/tools/oi')}
            title="工具箱"
            aria-label="打开工具箱"
            aria-current={activePage === 'tools' ? 'page' : undefined}
          >
            <Wrench size={15} strokeWidth={1.5} />
          </button>

          <button
            type="button"
            className={`icon-btn${activePage === 'tetris' ? ' active' : ''}`}
            onClick={() => onNavigate('#/tetris')}
            title="竞技俄罗斯方块"
            aria-label="打开竞技俄罗斯方块"
            aria-current={activePage === 'tetris' ? 'page' : undefined}
          >
            <Gamepad2 size={15} strokeWidth={1.5} />
          </button>

          <ThemePicker
            activeTheme={activeTheme}
            preference={preference}
            themes={themes}
            onSelectPreference={onSelectPreference}
            onNotify={onNotify}
          />
        </div>
      </div>
    </header>
  );
}
