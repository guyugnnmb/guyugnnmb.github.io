export type NordGroup = 'Polar Night' | 'Snow Storm' | 'Frost' | 'Aurora';

export interface NordSwatch {
  id: string;
  name: string;
  hex: string;
  group: NordGroup;
  role: string;
}

export const NORD_PALETTE: NordSwatch[] = [
  { id: 'nord0', name: 'nord0', hex: '#2E3440', group: 'Polar Night', role: '主背景 / 编辑器画布' },
  { id: 'nord1', name: 'nord1', hex: '#3B4252', group: 'Polar Night', role: '卡片表面 / 状态栏' },
  { id: 'nord2', name: 'nord2', hex: '#434C5E', group: 'Polar Night', role: '选中高亮 / 悬浮层' },
  { id: 'nord3', name: 'nord3', hex: '#4C566A', group: 'Polar Night', role: '注释 / 弱边框 / 行号' },

  { id: 'nord4', name: 'nord4', hex: '#D8DEE9', group: 'Snow Storm', role: '暗色正文主字色' },
  { id: 'nord5', name: 'nord5', hex: '#E5E9F0', group: 'Snow Storm', role: '浅色次级表面 / 强调文本' },
  { id: 'nord6', name: 'nord6', hex: '#ECEFF4', group: 'Snow Storm', role: '浅色画布 / 纯雪高亮' },

  { id: 'nord7', name: 'nord7', hex: '#8FBCBB', group: 'Frost', role: '类 / 类型 / 青霜强调' },
  { id: 'nord8', name: 'nord8', hex: '#88C0D0', group: 'Frost', role: '核心主强调 / 聚焦边框' },
  { id: 'nord9', name: 'nord9', hex: '#81A1C1', group: 'Frost', role: '关键字 / 运算符' },
  { id: 'nord10', name: 'nord10', hex: '#5E81AC', group: 'Frost', role: '浅色主题主强调 / 链接' },

  { id: 'nord11', name: 'nord11', hex: '#BF616A', group: 'Aurora', role: '错误 / 删除 / 回撤告警' },
  { id: 'nord12', name: 'nord12', hex: '#D08770', group: 'Aurora', role: '注解 / 特殊提示' },
  { id: 'nord13', name: 'nord13', hex: '#EBCB8B', group: 'Aurora', role: '警告 / 临界态' },
  { id: 'nord14', name: 'nord14', hex: '#A3BE8C', group: 'Aurora', role: '通过 / 字符串 / 收益' },
  { id: 'nord15', name: 'nord15', hex: '#B48EAD', group: 'Aurora', role: '数值常量 / 特殊标记' },
];

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface WcagResult {
  valid: boolean;
  ratio: number;
  aaNormal: boolean;   // >= 4.5
  aaLarge: boolean;    // >= 3.0
  aaaNormal: boolean;  // >= 7.0
  grade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const exp = cleaned.split('').map((c) => c + c).join('');
    return `#${exp.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor | null {
  const norm = normalizeHex(hex);
  if (!norm) return null;
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

export function rgbToHsl({ r, g, b }: RgbColor): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  if (d !== 0) {
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / d + 2) * 60;
        break;
      default:
        h = ((rn - gn) / d + 4) * 60;
        break;
    }
  }
  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function linearizeChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(rgb: RgbColor): number {
  return (
    0.2126 * linearizeChannel(rgb.r) +
    0.7152 * linearizeChannel(rgb.g) +
    0.0722 * linearizeChannel(rgb.b)
  );
}

export function evaluateWcagContrast(fgHex: string, bgHex: string): WcagResult {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  if (!fg || !bg) {
    return { valid: false, ratio: 0, aaNormal: false, aaLarge: false, aaaNormal: false, grade: 'Fail' };
  }
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = (lighter + 0.05) / (darker + 0.05);

  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3.0;
  const aaaNormal = ratio >= 7.0;
  const grade: WcagResult['grade'] = aaaNormal ? 'AAA' : aaNormal ? 'AA' : aaLarge ? 'AA Large' : 'Fail';

  return { valid: true, ratio, aaNormal, aaLarge, aaaNormal, grade };
}

export function rankNordForegrounds(bgHex: string): Array<NordSwatch & { contrast: WcagResult }> {
  return NORD_PALETTE.map((swatch) => ({
    ...swatch,
    contrast: evaluateWcagContrast(swatch.hex, bgHex),
  })).sort((a, b) => b.contrast.ratio - a.contrast.ratio);
}
