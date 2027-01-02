import type { TetrominoType } from './tetrisEngine';

export const VISUAL_STORAGE_KEY = 'guyugnnmb-tetris-visual-v1';

export type BlockSkinId = 'flat' | 'matte' | 'obsidian' | 'muted' | 'frost' | 'site';
export type FxIntensity = 'off' | 'low' | 'standard' | 'max';
export type GhostStyle = 'tinted' | 'outline' | 'off';

export interface PieceSkinColors {
  base: string;
  edge: string;
  highlight: string;
  glow: string;
}

export interface BlockSkinDefinition {
  id: BlockSkinId;
  name: string;
  tagline: string;
  renderMode: 'flat' | 'matte' | 'obsidian' | 'frost' | 'site';
  radius: number;
  palette: Record<TetrominoType, PieceSkinColors>;
}

export interface TetrisVisualConfig {
  skinId: BlockSkinId;
  fxIntensity: FxIntensity;
  clearParticles: boolean;
  clearSweep: boolean;
  specialFx: boolean;
  boardShake: boolean;
  dropTrail: boolean;
  b2bAura: boolean;
  showGrid: boolean;
  ghostStyle: GhostStyle;
}

export interface FxPreset {
  id: string;
  name: string;
  desc: string;
  config: Omit<TetrisVisualConfig, 'skinId'>;
}

export const BLOCK_SKINS: readonly BlockSkinDefinition[] = [
  {
    id: 'flat',
    name: '纯色极简',
    tagline: '零间隙纯色无缝贴合，职业选手常用高辨识度皮肤',
    renderMode: 'flat',
    radius: 0,
    palette: {
      I: { base: '#38b6d9', edge: '#2a9ab9', highlight: '#7cd5ee', glow: '#38b6d9' },
      O: { base: '#e2b640', edge: '#c69a29', highlight: '#f2d37c', glow: '#e2b640' },
      T: { base: '#9e62d9', edge: '#8146bc', highlight: '#c399ec', glow: '#9e62d9' },
      S: { base: '#4ebd6e', edge: '#399e57', highlight: '#87d99e', glow: '#4ebd6e' },
      Z: { base: '#de525f', edge: '#bf3946', highlight: '#ef8b94', glow: '#de525f' },
      J: { base: '#4b78d6', edge: '#355fb8', highlight: '#87a7e8', glow: '#4b78d6' },
      L: { base: '#e38439', edge: '#c56a22', highlight: '#f1b07b', glow: '#e38439' },
    },
  },
  {
    id: 'matte',
    name: '精工键帽',
    tagline: '零间隙贴合加 1px 极细顶缘高光与暗边，哑光质感',
    renderMode: 'matte',
    radius: 0,
    palette: {
      I: { base: '#36abc9', edge: 'rgba(0,0,0,0.28)', highlight: 'rgba(255,255,255,0.2)', glow: '#38b6d9' },
      O: { base: '#d9ae3f', edge: 'rgba(0,0,0,0.28)', highlight: 'rgba(255,255,255,0.22)', glow: '#e2b640' },
      T: { base: '#965dce', edge: 'rgba(0,0,0,0.28)', highlight: 'rgba(255,255,255,0.2)', glow: '#9e62d9' },
      S: { base: '#4bb268', edge: 'rgba(0,0,0,0.28)', highlight: 'rgba(255,255,255,0.2)', glow: '#4ebd6e' },
      Z: { base: '#d44e5a', edge: 'rgba(0,0,0,0.28)', highlight: 'rgba(255,255,255,0.2)', glow: '#de525f' },
      J: { base: '#4972c9', edge: 'rgba(0,0,0,0.28)', highlight: 'rgba(255,255,255,0.2)', glow: '#4b78d6' },
      L: { base: '#d97d36', edge: 'rgba(0,0,0,0.28)', highlight: 'rgba(255,255,255,0.2)', glow: '#e38439' },
    },
  },
  {
    id: 'obsidian',
    name: '黑曜线条',
    tagline: '零间隙深炭底配纤细彩边与中芯，极低视觉噪点',
    renderMode: 'obsidian',
    radius: 0,
    palette: {
      I: { base: '#151920', edge: '#46c7e8', highlight: '#46c7e8', glow: '#46c7e8' },
      O: { base: '#181715', edge: '#e6bc4e', highlight: '#e6bc4e', glow: '#e6bc4e' },
      T: { base: '#18151f', edge: '#b074eb', highlight: '#b074eb', glow: '#b074eb' },
      S: { base: '#141a16', edge: '#58c978', highlight: '#58c978', glow: '#58c978' },
      Z: { base: '#1c1416', edge: '#e85d6b', highlight: '#e85d6b', glow: '#e85d6b' },
      J: { base: '#141720', edge: '#5a87e6', highlight: '#5a87e6', glow: '#5a87e6' },
      L: { base: '#1c1713', edge: '#eb9046', highlight: '#eb9046', glow: '#eb9046' },
    },
  },
  {
    id: 'muted',
    name: '莫兰迪哑光',
    tagline: '零间隙低饱和灰调纯色，长时间高速对局也不刺眼',
    renderMode: 'flat',
    radius: 0,
    palette: {
      I: { base: '#5f9ea8', edge: '#4d8791', highlight: '#8cc0c8', glow: '#5f9ea8' },
      O: { base: '#c4a862', edge: '#aa8e4a', highlight: '#dcc68e', glow: '#c4a862' },
      T: { base: '#8e73a8', edge: '#755c8f', highlight: '#b49ec9', glow: '#8e73a8' },
      S: { base: '#6b9e7a', edge: '#568564', highlight: '#96c0a2', glow: '#6b9e7a' },
      Z: { base: '#b86870', edge: '#9e525a', highlight: '#d4949a', glow: '#b86870' },
      J: { base: '#627eab', edge: '#4d6791', highlight: '#90a7cc', glow: '#627eab' },
      L: { base: '#bd835b', edge: '#a16b45', highlight: '#d8aa89', glow: '#bd835b' },
    },
  },
  {
    id: 'frost',
    name: '烟熏亚克力',
    tagline: '无缝半透冷灰质感与 1px 细锐内框',
    renderMode: 'frost',
    radius: 0,
    palette: {
      I: { base: '#3cb5d6', edge: 'rgba(255,255,255,0.28)', highlight: '#a9e4f5', glow: '#3cb5d6' },
      O: { base: '#dfb343', edge: 'rgba(255,255,255,0.3)', highlight: '#f5df9c', glow: '#dfb343' },
      T: { base: '#9d66d4', edge: 'rgba(255,255,255,0.28)', highlight: '#d2b4f0', glow: '#9d66d4' },
      S: { base: '#52b870', edge: 'rgba(255,255,255,0.28)', highlight: '#a4e0b5', glow: '#52b870' },
      Z: { base: '#d95764', edge: 'rgba(255,255,255,0.28)', highlight: '#f2a6ae', glow: '#d95764' },
      J: { base: '#507bd4', edge: 'rgba(255,255,255,0.28)', highlight: '#a6bef0', glow: '#507bd4' },
      L: { base: '#de833d', edge: 'rgba(255,255,255,0.28)', highlight: '#f2be94', glow: '#de833d' },
    },
  },
  {
    id: 'site',
    name: '站点同步纯色',
    tagline: '零间隙跟随当前 14 套站点主题的纯色方块',
    renderMode: 'site',
    radius: 0,
    palette: {
      I: { base: 'var(--tetris-i)', edge: 'rgba(0,0,0,0.2)', highlight: 'rgba(255,255,255,0.16)', glow: 'var(--tetris-i)' },
      O: { base: 'var(--tetris-o)', edge: 'rgba(0,0,0,0.2)', highlight: 'rgba(255,255,255,0.16)', glow: 'var(--tetris-o)' },
      T: { base: 'var(--tetris-t)', edge: 'rgba(0,0,0,0.2)', highlight: 'rgba(255,255,255,0.16)', glow: 'var(--tetris-t)' },
      S: { base: 'var(--tetris-s)', edge: 'rgba(0,0,0,0.2)', highlight: 'rgba(255,255,255,0.16)', glow: 'var(--tetris-s)' },
      Z: { base: 'var(--tetris-z)', edge: 'rgba(0,0,0,0.2)', highlight: 'rgba(255,255,255,0.16)', glow: 'var(--tetris-z)' },
      J: { base: 'var(--tetris-j)', edge: 'rgba(0,0,0,0.2)', highlight: 'rgba(255,255,255,0.16)', glow: 'var(--tetris-j)' },
      L: { base: 'var(--tetris-l)', edge: 'rgba(0,0,0,0.2)', highlight: 'rgba(255,255,255,0.16)', glow: 'var(--tetris-l)' },
    },
  },
];

export const FX_PRESETS: readonly FxPreset[] = [
  {
    id: 'minimal',
    name: '极简零干扰',
    desc: '仅留斩击扫光与爆发数',
    config: {
      fxIntensity: 'low',
      clearParticles: false,
      clearSweep: true,
      specialFx: true,
      boardShake: false,
      dropTrail: true,
      b2bAura: true,
      showGrid: true,
      ghostStyle: 'outline',
    },
  },
  {
    id: 'arena',
    name: '竞技标准',
    desc: '干脆利落 · 推荐',
    config: {
      fxIntensity: 'standard',
      clearParticles: true,
      clearSweep: true,
      specialFx: true,
      boardShake: true,
      dropTrail: true,
      b2bAura: true,
      showGrid: true,
      ghostStyle: 'tinted',
    },
  },
  {
    id: 'overdrive',
    name: '强反馈',
    desc: '高对比扫光 · 强冲击',
    config: {
      fxIntensity: 'max',
      clearParticles: true,
      clearSweep: true,
      specialFx: true,
      boardShake: true,
      dropTrail: true,
      b2bAura: true,
      showGrid: true,
      ghostStyle: 'tinted',
    },
  },
];

const VALID_SKIN_IDS = new Set<BlockSkinId>(BLOCK_SKINS.map((s) => s.id));
const VALID_INTENSITIES = new Set<FxIntensity>(['off', 'low', 'standard', 'max']);
const VALID_GHOSTS = new Set<GhostStyle>(['tinted', 'outline', 'off']);

export function getBlockSkin(id: BlockSkinId): BlockSkinDefinition {
  return BLOCK_SKINS.find((s) => s.id === id) ?? BLOCK_SKINS[0];
}

export function createDefaultVisualConfig(): TetrisVisualConfig {
  return {
    skinId: 'flat',
    fxIntensity: 'standard',
    clearParticles: true,
    clearSweep: true,
    specialFx: true,
    boardShake: true,
    dropTrail: true,
    b2bAura: true,
    showGrid: true,
    ghostStyle: 'tinted',
  };
}

export function sanitizeVisualConfig(raw: unknown): TetrisVisualConfig {
  const def = createDefaultVisualConfig();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  return {
    skinId:
      typeof obj.skinId === 'string' && VALID_SKIN_IDS.has(obj.skinId as BlockSkinId)
        ? (obj.skinId as BlockSkinId)
        : def.skinId,
    fxIntensity:
      typeof obj.fxIntensity === 'string' && VALID_INTENSITIES.has(obj.fxIntensity as FxIntensity)
        ? (obj.fxIntensity as FxIntensity)
        : def.fxIntensity,
    clearParticles: typeof obj.clearParticles === 'boolean' ? obj.clearParticles : def.clearParticles,
    clearSweep: typeof obj.clearSweep === 'boolean' ? obj.clearSweep : def.clearSweep,
    specialFx: typeof obj.specialFx === 'boolean' ? obj.specialFx : def.specialFx,
    boardShake: typeof obj.boardShake === 'boolean' ? obj.boardShake : def.boardShake,
    dropTrail: typeof obj.dropTrail === 'boolean' ? obj.dropTrail : def.dropTrail,
    b2bAura: typeof obj.b2bAura === 'boolean' ? obj.b2bAura : def.b2bAura,
    showGrid: typeof obj.showGrid === 'boolean' ? obj.showGrid : def.showGrid,
    ghostStyle:
      typeof obj.ghostStyle === 'string' && VALID_GHOSTS.has(obj.ghostStyle as GhostStyle)
        ? (obj.ghostStyle as GhostStyle)
        : def.ghostStyle,
  };
}

export function loadVisualConfig(storage?: Pick<Storage, 'getItem'>): TetrisVisualConfig {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return createDefaultVisualConfig();
    const raw = store.getItem(VISUAL_STORAGE_KEY);
    if (!raw) return createDefaultVisualConfig();
    return sanitizeVisualConfig(JSON.parse(raw));
  } catch {
    return createDefaultVisualConfig();
  }
}

export function saveVisualConfig(config: TetrisVisualConfig, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(VISUAL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

const FALLBACK_HEX: Record<TetrominoType, string> = {
  I: '#38b6d9',
  O: '#e2b640',
  T: '#9e62d9',
  S: '#4ebd6e',
  Z: '#de525f',
  J: '#4b78d6',
  L: '#e38439',
};

export function resolvePieceCanvasColor(skin: BlockSkinDefinition, type: TetrominoType): string {
  const color = skin.palette[type].glow;
  if (!color.startsWith('var(')) return color;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return FALLBACK_HEX[type];
  }
  const varName = color.slice(4, -1).trim();
  const computed = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return computed || FALLBACK_HEX[type];
}
