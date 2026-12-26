import {
  BookOpen,
  FolderGit2,
  Home,
  Moon,
  Search,
  Sun,
  Wrench,
} from 'lucide-react';
import type { RoutePage } from '../App';
import { PROFILE } from '../data/profile';
import type { ThemeMode } from '../lib/theme';
import { AvatarMark } from './AvatarMark';

interface NavbarProps {
  activePage: RoutePage;
  theme: ThemeMode;
  onNavigate: (hash: string) => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
}

const NAV_ITEMS: Array<{ id: RoutePage; label: string; hash: string; icon: typeof Home }> = [
  { id: 'home', label: '主页', hash: '#/', icon: Home },
  { id: 'projects', label: '项目', hash: '#/projects', icon: FolderGit2 },
  { id: 'notes', label: '笔记', hash: '#/notes', icon: BookOpen },
  { id: 'tools', label: '工具箱', hash: '#/tools/oi', icon: Wrench },
];

export function Navbar({
  activePage,
  theme,
  onNavigate,
  onToggleTheme,
  onOpenPalette,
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
            <span className="cmd-trigger-text">速跳</span>
            <span className="kbd">⌘K</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            title={theme === 'dark' ? '切换 Nord 浅色（Snow Storm）' : '切换 Nord 暗色（Polar Night）'}
            aria-label={theme === 'dark' ? '切换浅色主题' : '切换暗色主题'}
          >
            {theme === 'dark' ? (
              <Sun size={16} strokeWidth={1.5} />
            ) : (
              <Moon size={16} strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
