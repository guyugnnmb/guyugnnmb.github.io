/**
 * Theme-synchronized tag palette bound strictly to Person_web global CSS variables.
 * Shifts harmoniously across all 14 light & dark themes with zero hardcoded colors.
 */
export const TAG_TONES = [
  { id: 0, color: 'var(--accent)', label: '主强调' },
  { id: 1, color: 'var(--hl-keyword)', label: '冷蓝' },
  { id: 2, color: 'var(--hl-string)', label: '柔绿' },
  { id: 3, color: 'var(--hl-number)', label: '暖紫' },
  { id: 4, color: 'var(--hl-type)', label: '青灰' },
  { id: 5, color: 'var(--text-muted)', label: '中性灰' },
] as const;

export function getTagColor(tone: number): string {
  const entry = TAG_TONES[Math.abs(tone) % TAG_TONES.length];
  return entry.color;
}
