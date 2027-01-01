import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Monitor, Search, X } from 'lucide-react';
import { isImeComposing } from '../lib/modalA11y';
import type { ThemeDefinition, ThemeMode, ThemePreference } from '../lib/theme';

export interface ThemePickerProps {
  activeTheme: ThemeDefinition;
  preference: ThemePreference;
  themes: readonly ThemeDefinition[];
  onSelectPreference: (pref: ThemePreference) => void;
  onNotify?: (msg: string) => void;
}

type ModeFilter = 'all' | ThemeMode;

const MODE_OPTIONS: ReadonlyArray<{ id: ModeFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'dark', label: '深色' },
  { id: 'light', label: '浅色' },
];

export function ThemePicker({
  activeTheme,
  preference,
  themes,
  onSelectPreference,
  onNotify,
}: ThemePickerProps) {
  const [open, setOpen] = useState(false);
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [query, setQuery] = useState('');
  const [focusedIdx, setFocusedIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const { darkThemes, lightThemes, visibleThemes } = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const tokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];

    const matched = themes.filter((t) => {
      if (modeFilter !== 'all' && t.mode !== modeFilter) return false;
      if (tokens.length === 0) return true;
      const modeWords = t.mode === 'dark' ? 'dark 深色 暗色' : 'light 浅色 亮色';
      const hay = `${t.id} ${t.name} ${t.labelZh} ${t.description} ${t.keywords} ${modeWords}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });

    const dark = matched.filter((t) => t.mode === 'dark');
    const light = matched.filter((t) => t.mode === 'light');
    return {
      darkThemes: dark,
      lightThemes: light,
      visibleThemes: [...dark, ...light],
    };
  }, [themes, modeFilter, query]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const openMenu = useCallback(() => {
    setModeFilter('all');
    setQuery('');
    const ordered = [
      ...themes.filter((t) => t.mode === 'dark'),
      ...themes.filter((t) => t.mode === 'light'),
    ];
    const activeIndex = ordered.findIndex((t) => t.id === activeTheme.id);
    setFocusedIdx(activeIndex >= 0 ? activeIndex : 0);
    setOpen(true);
  }, [themes, activeTheme.id]);

  const toggleOpen = useCallback(() => {
    if (open) {
      closeMenu(false);
    } else {
      openMenu();
    }
  }, [open, closeMenu, openMenu]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (isImeComposing(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onWindowKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onWindowKeyDown);
    };
  }, [open, closeMenu]);

  useEffect(() => {
    optionRefs.current.length = visibleThemes.length;
    if (visibleThemes.length === 0) {
      if (focusedIdx !== 0) setFocusedIdx(0);
    } else if (focusedIdx >= visibleThemes.length) {
      setFocusedIdx(0);
    }
  }, [focusedIdx, visibleThemes.length]);

  useEffect(() => {
    if (!open || visibleThemes.length === 0) return;
    const el = optionRefs.current[focusedIdx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, focusedIdx, visibleThemes.length]);

  const handleSelectTheme = useCallback(
    (item: ThemeDefinition) => {
      onSelectPreference(item.id);
      onNotify?.(`已切换主题：${item.name}`);
      closeMenu(true);
    },
    [onSelectPreference, onNotify, closeMenu],
  );

  const handleSelectSystem = useCallback(() => {
    onSelectPreference('system');
    onNotify?.('主题已设为跟随系统');
    closeMenu(true);
  }, [onSelectPreference, onNotify, closeMenu]);

  const renderThemeRow = (item: ThemeDefinition, flatIdx: number) => {
    const isSelected = item.id === activeTheme.id;
    const isFocused = flatIdx === focusedIdx;
    return (
      <button
        key={item.id}
        id={`theme-opt-${item.id}`}
        ref={(el) => {
          optionRefs.current[flatIdx] = el;
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        className={`theme-picker-item${isSelected ? ' selected' : ''}${isFocused ? ' focused' : ''}`}
        onMouseEnter={() => setFocusedIdx(flatIdx)}
        onClick={() => handleSelectTheme(item)}
      >
        <span
          className="theme-swatch-card"
          style={{ backgroundColor: item.swatches[0] }}
          aria-hidden="true"
        >
          <span
            className="theme-swatch-inner"
            style={{ backgroundColor: item.swatches[1] }}
          >
            <span
              className="theme-swatch-bar"
              style={{ backgroundColor: item.swatches[2] }}
            />
            <span className="theme-swatch-dots">
              <span
                className="theme-swatch-dot"
                style={{ backgroundColor: item.swatches[2] }}
              />
              <span
                className="theme-swatch-dot"
                style={{ backgroundColor: item.swatches[3] }}
              />
              <span
                className="theme-swatch-subbar"
                style={{ backgroundColor: item.swatches[3] }}
              />
            </span>
          </span>
        </span>

        <span className="theme-picker-item-body">
          <span className="theme-picker-item-title-row">
            <span className="theme-picker-item-name">{item.name}</span>
            <span className="theme-picker-item-zh">{item.labelZh}</span>
          </span>
          <span className="theme-picker-item-desc">{item.description}</span>
        </span>

        <span className="theme-picker-item-check" aria-hidden="true">
          {isSelected && <Check size={15} strokeWidth={1.5} />}
        </span>
      </button>
    );
  };

  return (
    <div className="theme-picker" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`theme-picker-trigger${open ? ' open' : ''}`}
        onClick={toggleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="theme-picker-popover"
        aria-label={`外观主题：${activeTheme.name}`}
        title={`外观主题：${activeTheme.name}${preference === 'system' ? '（跟随系统）' : ''}`}
      >
        <span className="theme-trigger-swatches" aria-hidden="true">
          <span style={{ backgroundColor: activeTheme.swatches[0] }} />
          <span style={{ backgroundColor: activeTheme.swatches[1] }} />
          <span style={{ backgroundColor: activeTheme.swatches[2] }} />
        </span>
        <span className="theme-picker-trigger-name">{activeTheme.name}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.5}
          className={`theme-picker-chevron${open ? ' rotated' : ''}`}
        />
      </button>

      {open && (
        <div
          id="theme-picker-popover"
          className="theme-picker-popover"
          role="dialog"
          aria-label="外观主题选择"
          onKeyDown={(e) => {
            if (isImeComposing(e)) return;
            if (e.key === 'ArrowDown') {
              if (visibleThemes.length === 0) return;
              e.preventDefault();
              setFocusedIdx((prev) => (prev + 1) % visibleThemes.length);
            } else if (e.key === 'ArrowUp') {
              if (visibleThemes.length === 0) return;
              e.preventDefault();
              setFocusedIdx((prev) => (prev - 1 + visibleThemes.length) % visibleThemes.length);
            } else if (e.key === 'Enter') {
              const target = e.target;
              const isSearchOrOption =
                target === searchInputRef.current ||
                (target instanceof HTMLElement && target.getAttribute('role') === 'option');
              if (isSearchOrOption && visibleThemes.length > 0) {
                e.preventDefault();
                const targetTheme = visibleThemes[focusedIdx];
                if (targetTheme) {
                  handleSelectTheme(targetTheme);
                }
              }
            }
          }}
        >
          <div className="theme-picker-header">
            <div className="theme-picker-header-top">
              <div className="theme-picker-title-wrap">
                <span className="theme-picker-title">外观主题</span>
                <span className="theme-picker-count num">{themes.length}</span>
              </div>

              <button
                type="button"
                className={`theme-picker-system-btn${preference === 'system' ? ' active' : ''}`}
                onClick={handleSelectSystem}
                aria-pressed={preference === 'system'}
              >
                <Monitor size={13} strokeWidth={1.5} />
                <span>跟随系统</span>
                {preference === 'system' && <span className="theme-picker-system-dot" aria-hidden="true" />}
              </button>
            </div>

            <div className="theme-picker-segments" role="group" aria-label="按深浅模式筛选主题">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`theme-picker-segment${modeFilter === opt.id ? ' active' : ''}`}
                  aria-pressed={modeFilter === opt.id}
                  onClick={() => {
                    setModeFilter(opt.id);
                    setFocusedIdx(0);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="theme-picker-search">
              <Search size={14} strokeWidth={1.5} className="theme-picker-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                className="theme-picker-search-input"
                placeholder="搜索主题，如 Tokyo / Catppuccin / 亮色..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setFocusedIdx(0);
                }}
                aria-label="搜索主题"
                aria-controls="theme-picker-listbox"
                aria-activedescendant={
                  visibleThemes[focusedIdx] ? `theme-opt-${visibleThemes[focusedIdx].id}` : undefined
                }
              />
              {query && (
                <button
                  type="button"
                  className="theme-picker-search-clear"
                  onClick={() => {
                    setQuery('');
                    setFocusedIdx(0);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="清空主题搜索"
                >
                  <X size={13} strokeWidth={1.5} />
                </button>
              )}
            </div>
          </div>

          <div id="theme-picker-listbox" className="theme-picker-list" role="listbox" aria-label="主题列表">
            {visibleThemes.length === 0 ? (
              <div className="theme-picker-empty">
                <span>未找到匹配的主题</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setQuery('');
                    setModeFilter('all');
                    setFocusedIdx(0);
                    searchInputRef.current?.focus();
                  }}
                >
                  重置筛选
                </button>
              </div>
            ) : (
              <>
                {darkThemes.length > 0 && (
                  <div className="theme-picker-group">
                    <div className="theme-picker-group-label">
                      <span>深色主题</span>
                      <span className="num">{darkThemes.length}</span>
                    </div>
                    {darkThemes.map((item, idx) => renderThemeRow(item, idx))}
                  </div>
                )}

                {lightThemes.length > 0 && (
                  <div className="theme-picker-group">
                    <div className="theme-picker-group-label">
                      <span>浅色主题</span>
                      <span className="num">{lightThemes.length}</span>
                    </div>
                    {lightThemes.map((item, idx) => renderThemeRow(item, darkThemes.length + idx))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="theme-picker-footer">
            <span className="theme-picker-footer-status">
              {preference === 'system'
                ? `跟随系统 · ${activeTheme.mode === 'dark' ? '深色' : '浅色'}`
                : activeTheme.mode === 'dark'
                  ? '深色外观'
                  : '浅色外观'}
            </span>
            <span className="theme-picker-footer-hints">
              <span className="kbd">↑</span>
              <span className="kbd">↓</span>
              <span className="kbd">↵</span>
              <span className="kbd">ESC</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
