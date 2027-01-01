import { afterEach, describe, expect, it, vi } from 'vitest';
import indexHtml from '../../index.html?raw';
import {
  DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME,
  THEMES,
  computeToggledPreference,
  getInitialThemePreference,
  getThemeById,
  resolveTheme,
  resolveThemeId,
  type ThemeId,
} from './theme';

const EXPECTED_DARK_IDS: readonly ThemeId[] = [
  'default-dark',
  'tokyo-night',
  'tokyo-night-storm',
  'catppuccin-mocha',
  'catppuccin-macchiato',
  'nord-dark',
  'rose-pine',
  'gruvbox-dark',
];

const EXPECTED_LIGHT_IDS: readonly ThemeId[] = [
  'default-light',
  'catppuccin-latte',
  'tokyo-night-day',
  'rose-pine-dawn',
  'solarized-light',
  'everforest-light',
];

const REQUIRED_CSS_PROPERTIES = [
  'color-scheme',
  '--bg-canvas',
  '--bg-surface',
  '--bg-elevated',
  '--bg-hover',
  '--border-subtle',
  '--border-strong',
  '--surface-ring',
  '--modal-shadow',
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--accent',
  '--accent-hover',
  '--accent-soft',
  '--accent-soft-strong',
  '--accent-contrast',
  '--status-ok',
  '--status-ok-bg',
  '--status-warn',
  '--status-warn-bg',
  '--status-err',
  '--status-err-bg',
  '--hl-keyword',
  '--hl-string',
  '--hl-number',
  '--hl-func',
  '--hl-comment',
  '--hl-type',
  '--tetris-board-bg',
  '--tetris-grid-line',
  '--tetris-ghost',
  '--tetris-i',
  '--tetris-o',
  '--tetris-t',
  '--tetris-s',
  '--tetris-z',
  '--tetris-j',
  '--tetris-l',
  '--cat-body',
  '--cat-contour',
  '--cat-ear-inner',
  '--cat-eye',
  '--cat-eye-night',
  '--cat-purr',
] as const;

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseThemeBlocks(css: string): Map<string, Map<string, string>> {
  const blocks = new Map<string, Map<string, string>>();
  const blockRegex = /([^{}]+)\{([^{}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(css)) !== null) {
    const selectorText = match[1];
    const bodyText = match[2];
    const themeMatches = [...selectorText.matchAll(/\[data-theme='([^']+)'\]/g)];
    if (themeMatches.length === 0) continue;

    const props = new Map<string, string>();
    for (const rawLine of bodyText.split(';')) {
      const cleaned = rawLine.replace(/\/\*[\s\S]*?\*\//g, '').trim();
      if (!cleaned) continue;
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx === -1) continue;
      const key = cleaned.slice(0, colonIdx).trim();
      const val = cleaned.slice(colonIdx + 1).trim();
      props.set(key, val);
    }

    for (const tm of themeMatches) {
      blocks.set(tm[1], props);
    }
  }
  return blocks;
}

function stubWindowStorage(storedValue: string | null, shouldThrow = false): void {
  vi.stubGlobal('window', {
    localStorage: {
      getItem: () => {
        if (shouldThrow) throw new Error('SecurityError');
        return storedValue;
      },
      setItem: () => {},
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Multi-theme catalog and contract', () => {
  it('registers all 14 themes with 8 dark themes first followed by 6 light themes', () => {
    expect(THEMES).toHaveLength(14);
    expect(DEFAULT_DARK_THEME).toBe('default-dark');
    expect(DEFAULT_LIGHT_THEME).toBe('default-light');

    const darkSlice = THEMES.slice(0, 8);
    const lightSlice = THEMES.slice(8);

    expect(darkSlice.map((t) => t.id)).toEqual(EXPECTED_DARK_IDS);
    expect(darkSlice.every((t) => t.mode === 'dark')).toBe(true);

    expect(lightSlice.map((t) => t.id)).toEqual(EXPECTED_LIGHT_IDS);
    expect(lightSlice.every((t) => t.mode === 'light')).toBe(true);
  });

  it('has unique IDs, names, Chinese labels, valid 4-hex swatches, and clean copy', () => {
    const ids = new Set(THEMES.map((t) => t.id));
    const names = new Set(THEMES.map((t) => t.name));
    const zhLabels = new Set(THEMES.map((t) => t.labelZh));

    expect(ids.size).toBe(14);
    expect(names.size).toBe(14);
    expect(zhLabels.size).toBe(14);

    const hexRegex = /^#[0-9a-f]{6}$/i;
    const emojiPattern = /\p{Extended_Pictographic}/u;

    for (const theme of THEMES) {
      expect(getThemeById(theme.id)).toBe(theme);
      expect(theme.swatches).toHaveLength(4);
      for (const hex of theme.swatches) {
        expect(hex).toMatch(hexRegex);
      }
      for (const copy of [theme.name, theme.labelZh, theme.description, theme.keywords]) {
        expect(copy.trim().length).toBeGreaterThan(0);
        expect(copy).not.toMatch(/[!！]/);
        expect(emojiPattern.test(copy)).toBe(false);
      }
    }
  });
});

describe('Theme preference loading, legacy migration, and resolution', () => {
  it('defaults to system when SSR or localStorage is empty, invalid, or restricted', () => {
    expect(getInitialThemePreference()).toBe('system');

    stubWindowStorage(null);
    expect(getInitialThemePreference()).toBe('system');

    stubWindowStorage('unknown-theme');
    expect(getInitialThemePreference()).toBe('system');

    stubWindowStorage('constructor');
    expect(getInitialThemePreference()).toBe('system');

    stubWindowStorage(null, true);
    expect(getInitialThemePreference()).toBe('system');
  });

  it('migrates legacy dark and light values cleanly and preserves system and all 14 theme IDs', () => {
    stubWindowStorage('dark');
    expect(getInitialThemePreference()).toBe('default-dark');

    stubWindowStorage('light');
    expect(getInitialThemePreference()).toBe('default-light');

    stubWindowStorage('system');
    expect(getInitialThemePreference()).toBe('system');

    for (const theme of THEMES) {
      stubWindowStorage(theme.id);
      expect(getInitialThemePreference()).toBe(theme.id);
    }
  });

  it('resolves system preferences and explicit theme IDs consistently', () => {
    expect(resolveThemeId('system', 'dark')).toBe('default-dark');
    expect(resolveThemeId('system', 'light')).toBe('default-light');
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');

    for (const theme of THEMES) {
      expect(resolveThemeId(theme.id, 'dark')).toBe(theme.id);
      expect(resolveThemeId(theme.id, 'light')).toBe(theme.id);
      expect(resolveTheme(theme.id, 'dark')).toBe(theme.mode);
      expect(resolveTheme(theme.id, 'light')).toBe(theme.mode);
    }
  });

  it('toggles between dark and light default themes', () => {
    expect(computeToggledPreference('system', 'dark')).toBe('default-light');
    expect(computeToggledPreference('system', 'light')).toBe('default-dark');

    for (const theme of THEMES) {
      const expected: ThemeId = theme.mode === 'dark' ? 'default-light' : 'default-dark';
      expect(computeToggledPreference(theme.id, 'dark')).toBe(expected);
      expect(computeToggledPreference(theme.id, 'light')).toBe(expected);
    }
  });
});

async function readWorkspaceFile(relativePath: string): Promise<string> {
  const fsSpecifier = ['node', 'fs'].join(':');
  const fsMod = (await import(/* @vite-ignore */ fsSpecifier)) as {
    readFileSync: (path: URL, encoding: 'utf8') => string;
  };
  return fsMod.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

describe('CSS tokens and index.html anti-FOUC boot parity', () => {
  it('defines all 45 required CSS properties and WCAG AA contrast across all 14 themes', async () => {
    const tokensCss = await readWorkspaceFile('../styles/tokens.css');
    const blocks = parseThemeBlocks(tokensCss);

    for (const theme of THEMES) {
      const props = blocks.get(theme.id);
      expect(props, `Missing CSS block for ${theme.id}`).toBeDefined();
      if (!props) continue;

      for (const prop of REQUIRED_CSS_PROPERTIES) {
        expect(props.get(prop), `Missing ${prop} in ${theme.id}`).toBeTruthy();
      }

      expect(props.get('color-scheme')).toBe(theme.mode);

      const canvas = props.get('--bg-canvas')!;
      const surface = props.get('--bg-surface')!;
      const elevated = props.get('--bg-elevated')!;
      const hover = props.get('--bg-hover')!;
      const textPrimary = props.get('--text-primary')!;
      const textSecondary = props.get('--text-secondary')!;
      const textMuted = props.get('--text-muted')!;
      const accent = props.get('--accent')!;
      const accentContrast = props.get('--accent-contrast')!;

      // Distinct L0 / L1 / L2 / Hover surface hierarchy
      expect(new Set([canvas, surface, elevated, hover]).size).toBe(4);

      // Swatch preview accuracy against live tokens
      expect(theme.swatches[0].toLowerCase()).toBe(canvas.toLowerCase());
      expect(theme.swatches[1].toLowerCase()).toBe(surface.toLowerCase());
      expect(theme.swatches[2].toLowerCase()).toBe(accent.toLowerCase());

      // WCAG AA legibility checks
      expect(contrastRatio(textPrimary, canvas)).toBeGreaterThanOrEqual(7.0);
      expect(contrastRatio(textPrimary, surface)).toBeGreaterThanOrEqual(7.0);
      expect(contrastRatio(textPrimary, elevated)).toBeGreaterThanOrEqual(6.0);
      expect(contrastRatio(textSecondary, canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textSecondary, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textSecondary, elevated)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textMuted, canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textMuted, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accentContrast, accent)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('executes index.html anti-FOUC boot script cleanly for all 14 themes, legacy values, and system fallback', () => {
    for (const theme of THEMES) {
      expect(indexHtml).toContain(`'${theme.id}': '${theme.mode}'`);
    }

    const scriptMatch = indexHtml.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
    expect(scriptMatch).not.toBeNull();
    const bootScript = scriptMatch![1];

    const runBoot = (saved: string | null, sysLight: boolean) => {
      const attrs = new Map<string, string>();
      const mockStorage = { getItem: () => saved };
      const mockWindow = {
        matchMedia: () => ({ matches: sysLight }),
      };
      const mockDocument = {
        documentElement: {
          setAttribute: (k: string, v: string) => attrs.set(k, v),
        },
      };
      const fn = new Function('localStorage', 'window', 'document', bootScript);
      fn(mockStorage, mockWindow, mockDocument);
      return {
        dataTheme: attrs.get('data-theme'),
        dataColorScheme: attrs.get('data-color-scheme'),
      };
    };

    expect(runBoot(null, false)).toEqual({ dataTheme: 'default-dark', dataColorScheme: 'dark' });
    expect(runBoot(null, true)).toEqual({ dataTheme: 'default-light', dataColorScheme: 'light' });
    expect(runBoot('system', false)).toEqual({ dataTheme: 'default-dark', dataColorScheme: 'dark' });
    expect(runBoot('system', true)).toEqual({ dataTheme: 'default-light', dataColorScheme: 'light' });
    expect(runBoot('dark', true)).toEqual({ dataTheme: 'default-dark', dataColorScheme: 'dark' });
    expect(runBoot('light', false)).toEqual({ dataTheme: 'default-light', dataColorScheme: 'light' });
    expect(runBoot('constructor', false)).toEqual({ dataTheme: 'default-dark', dataColorScheme: 'dark' });
    expect(runBoot('invalid-id', true)).toEqual({ dataTheme: 'default-light', dataColorScheme: 'light' });

    for (const theme of THEMES) {
      expect(runBoot(theme.id, false)).toEqual({
        dataTheme: theme.id,
        dataColorScheme: theme.mode,
      });
    }
  });
});
