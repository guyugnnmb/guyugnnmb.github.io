import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

export type ThemeId =
  | 'default-dark'
  | 'tokyo-night'
  | 'tokyo-night-storm'
  | 'catppuccin-mocha'
  | 'catppuccin-macchiato'
  | 'nord-dark'
  | 'rose-pine'
  | 'gruvbox-dark'
  | 'default-light'
  | 'catppuccin-latte'
  | 'tokyo-night-day'
  | 'rose-pine-dawn'
  | 'solarized-light'
  | 'everforest-light';

export type ThemePreference = ThemeId | 'system';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  labelZh: string;
  mode: ThemeMode;
  description: string;
  swatches: readonly [string, string, string, string];
  keywords: string;
}

export const DEFAULT_DARK_THEME: ThemeId = 'default-dark';
export const DEFAULT_LIGHT_THEME: ThemeId = 'default-light';

const STORAGE_KEY = 'guyugnnmb-theme';

export const THEMES: readonly ThemeDefinition[] = [
  // Dark themes (8)
  {
    id: 'default-dark',
    name: 'Neutral Charcoal',
    labelZh: '中性炭黑',
    mode: 'dark',
    description: '克制中性炭黑底色与冷霜蓝点缀',
    swatches: ['#0d0d0f', '#151517', '#7eb6c8', '#88b594'],
    keywords: 'default dark neutral charcoal 炭黑 默认 深色 暗色 夜间',
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    labelZh: '东京之夜',
    mode: 'dark',
    description: '东京深夜靛蓝基底与霓虹钴蓝高亮',
    swatches: ['#1a1b26', '#24283b', '#7aa2f7', '#bb9af7'],
    keywords: 'tokyo night indigo neon blue 东京之夜 东京 深色 暗色',
  },
  {
    id: 'tokyo-night-storm',
    name: 'Tokyo Night Storm',
    labelZh: '东京夜风暴',
    mode: 'dark',
    description: '柔和风暴石板蓝与天青霓虹层次',
    swatches: ['#24283b', '#292e42', '#7aa2f7', '#7dcfff'],
    keywords: 'tokyo night storm slate blue 东京夜风暴 风暴 东京 深色 暗色',
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    labelZh: '猫布奇诺摩卡',
    mode: 'dark',
    description: '粉彩深焙摩卡底色与淡紫丁香强调',
    swatches: ['#1e1e2e', '#262637', '#cba6f7', '#a6e3a1'],
    keywords: 'catppuccin mocha mauve pastel purple 猫布奇诺 摩卡 深色 暗色',
  },
  {
    id: 'catppuccin-macchiato',
    name: 'Catppuccin Macchiato',
    labelZh: '猫布奇诺玛奇朵',
    mode: 'dark',
    description: '柔光中深蓝灰基底与清透矢车菊蓝',
    swatches: ['#24273a', '#2d3147', '#8aadf4', '#c6a0f6'],
    keywords: 'catppuccin macchiato blue pastel 猫布奇诺 玛奇朵 深色 暗色',
  },
  {
    id: 'nord-dark',
    name: 'Nord Polar Night',
    labelZh: '北欧极夜',
    mode: 'dark',
    description: '经典北欧极夜蓝灰与霜冻青色体系',
    swatches: ['#2e3440', '#3b4252', '#88c0d0', '#a3be8c'],
    keywords: 'nord polar night arctic frost 北欧 极夜 冰霜 深色 暗色',
  },
  {
    id: 'rose-pine',
    name: 'Rosé Pine',
    labelZh: '玫瑰松',
    mode: 'dark',
    description: '松林暮色深紫基底与淡玫瑰金点缀',
    swatches: ['#191724', '#1f1d2e', '#ebbcba', '#c4a7e7'],
    keywords: 'rose pine rose-pine main dusk 玫瑰松 玫瑰 深色 暗色',
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    labelZh: '复古暖棕',
    mode: 'dark',
    description: '温暖复古终端炭棕与琥珀橙高对比',
    swatches: ['#282828', '#32302f', '#fe8019', '#b8bb26'],
    keywords: 'gruvbox dark retro warm amber orange 复古 暖棕 终端 深色 暗色',
  },

  // Light themes (6)
  {
    id: 'default-light',
    name: 'Neutral Mist',
    labelZh: '中性雾白',
    mode: 'light',
    description: '纯净中性雾白纸面与沉稳海蓝强调',
    swatches: ['#f5f5f7', '#ffffff', '#3c6e8f', '#396b45'],
    keywords: 'default light neutral mist 雾白 默认 浅色 亮色 日间',
  },
  {
    id: 'catppuccin-latte',
    name: 'Catppuccin Latte',
    labelZh: '猫布奇诺拿铁',
    mode: 'light',
    description: '柔白拿铁粉彩纸面与薰衣草紫点缀',
    swatches: ['#eff1f5', '#ffffff', '#8839ef', '#1b5de0'],
    keywords: 'catppuccin latte light mauve pastel 猫布奇诺 拿铁 浅色 亮色',
  },
  {
    id: 'tokyo-night-day',
    name: 'Tokyo Night Day',
    labelZh: '东京白昼',
    mode: 'light',
    description: '清冷白昼石板雾灰与东京钴蓝对比',
    swatches: ['#e1e2e7', '#eef0f6', '#1d5fc4', '#6e3fb3'],
    keywords: 'tokyo night day light cobalt 东京白昼 东京 白昼 浅色 亮色',
  },
  {
    id: 'rose-pine-dawn',
    name: 'Rosé Pine Dawn',
    labelZh: '玫瑰松晨曦',
    mode: 'light',
    description: '温润象牙晨曦纸面与干枯玫瑰红调',
    swatches: ['#faf4ed', '#fffaf3', '#a64d56', '#286983'],
    keywords: 'rose pine dawn rose-pine light cream 玫瑰松 晨曦 玫瑰 浅色 亮色',
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    labelZh: '日光羊皮纸',
    mode: 'light',
    description: '经典日光羊皮纸暖底与科学配色蓝',
    swatches: ['#fdf6e3', '#f5efdc', '#1b6ca8', '#147069'],
    keywords: 'solarized light parchment cream blue 日光 羊皮纸 护眼 浅色 亮色',
  },
  {
    id: 'everforest-light',
    name: 'Everforest Light',
    labelZh: '常青林浅色',
    mode: 'light',
    description: '柔和米黄林间纸感与常青森林绿调',
    swatches: ['#fdf6e3', '#f4f0d9', '#367042', '#24698c'],
    keywords: 'everforest light forest sage green eye-care 常青林 森林 护眼 浅色 亮色',
  },
] as const;

const THEME_BY_ID: ReadonlyMap<ThemeId, ThemeDefinition> = new Map(
  THEMES.map((item) => [item.id, item]),
);

function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_BY_ID.has(value as ThemeId);
}

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function getThemeById(id: ThemeId): ThemeDefinition {
  return THEME_BY_ID.get(id) ?? THEMES[0];
}

export function getInitialThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'system') return 'system';
    if (saved === 'dark') return DEFAULT_DARK_THEME;
    if (saved === 'light') return DEFAULT_LIGHT_THEME;
    if (isThemeId(saved)) return saved;
  } catch {
    // Ignore storage read restrictions (e.g. SecurityError in private mode)
  }
  return 'system';
}

export function resolveThemeId(
  pref: ThemePreference,
  systemMode: ThemeMode = getSystemTheme(),
): ThemeId {
  if (pref === 'system') {
    return systemMode === 'light' ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
  }
  if (isThemeId(pref)) {
    return pref;
  }
  // Defensive runtime migration if untyped callers pass legacy values
  if ((pref as string) === 'dark') return DEFAULT_DARK_THEME;
  if ((pref as string) === 'light') return DEFAULT_LIGHT_THEME;
  return systemMode === 'light' ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
}

export function resolveTheme(
  pref: ThemePreference,
  systemMode: ThemeMode = getSystemTheme(),
): ThemeMode {
  return getThemeById(resolveThemeId(pref, systemMode)).mode;
}

export function computeToggledPreference(
  currentPref: ThemePreference,
  systemMode: ThemeMode,
): ThemeId {
  const resolved = resolveTheme(currentPref, systemMode);
  return resolved === 'dark' ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
}

export function useTheme(): {
  theme: ThemeMode;
  themeId: ThemeId;
  activeTheme: ThemeDefinition;
  preference: ThemePreference;
  themes: readonly ThemeDefinition[];
  setPreference: (pref: ThemePreference) => void;
  setThemeId: (id: ThemeId) => void;
  toggleTheme: () => void;
} {
  const [preference, setPreferenceState] = useState<ThemePreference>(getInitialThemePreference);
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(getSystemTheme);

  const themeId: ThemeId = resolveThemeId(preference, systemTheme);
  const activeTheme: ThemeDefinition = getThemeById(themeId);
  const theme: ThemeMode = activeTheme.mode;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia('(prefers-color-scheme: light)');
    } catch {
      return;
    }
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'light' : 'dark');
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    document.documentElement.setAttribute('data-color-scheme', theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Ignore storage write restrictions
    }
  }, [themeId, theme, preference]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
  }, []);

  const setThemeId = useCallback((id: ThemeId) => {
    setPreferenceState(id);
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferenceState((prev) => computeToggledPreference(prev, getSystemTheme()));
  }, []);

  return {
    theme,
    themeId,
    activeTheme,
    preference,
    themes: THEMES,
    setPreference,
    setThemeId,
    toggleTheme,
  };
}
