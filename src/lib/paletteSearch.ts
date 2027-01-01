export interface SearchableCommand {
  id: string;
  label: string;
  subtitle?: string;
  group: string;
  keywords: string;
  priority?: number;
}

/**
 * Scores how well a single query token matches a candidate text.
 * Returns -1 when there is no match; higher scores indicate stronger matches.
 */
export function scoreTokenMatch(token: string, text: string): number {
  if (!token) return 0;
  const hay = text.toLowerCase();
  const needle = token.toLowerCase();

  if (hay === needle) return 120;

  const exactIdx = hay.indexOf(needle);
  if (exactIdx === 0) return 100 - Math.min(20, hay.length - needle.length);
  if (exactIdx > 0) {
    const prev = hay[exactIdx - 1];
    const isWordBoundary = prev === ' ' || prev === '/' || prev === '-' || prev === '·' || prev === '_';
    return (isWordBoundary ? 82 : 66) - Math.min(18, exactIdx);
  }

  // Fuzzy subsequence matching (e.g. "trs" -> "tetris", "kly" -> "kelly")
  // Penalize wide character spreads so compact in-word matches outrank cross-word noise
  let qIdx = 0;
  let score = 0;
  let streak = 0;
  let firstMatchIdx = -1;
  let lastMatchIdx = -1;

  for (let i = 0; i < hay.length && qIdx < needle.length; i++) {
    if (hay[i] === needle[qIdx]) {
      if (firstMatchIdx === -1) firstMatchIdx = i;
      lastMatchIdx = i;
      streak++;
      const prev = i > 0 ? hay[i - 1] : ' ';
      const boundary = i === 0 || prev === ' ' || prev === '/' || prev === '-' || prev === '·' || prev === '_';
      score += 10 + streak * 4 + (boundary ? 6 : 0);
      qIdx++;
    } else {
      streak = 0;
    }
  }

  if (qIdx < needle.length) return -1;

  const spanGap = Math.max(0, lastMatchIdx - firstMatchIdx + 1 - needle.length);
  const startPenalty = Math.min(14, Math.max(0, firstMatchIdx));
  const gapPenalty = Math.min(36, spanGap * 2.5);
  return Math.max(6, Math.min(58, score - startPenalty - gapPenalty));
}

export function filterAndRankCommands<T extends SearchableCommand>(
  commands: readonly T[],
  rawQuery: string,
  defaultLimit = 14,
): T[] {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) {
    return [...commands]
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
      .slice(0, defaultLimit);
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: T; score: number }> = [];

  for (const item of commands) {
    let total = (item.priority ?? 0) * 0.5;
    let matchedAll = true;

    for (const token of tokens) {
      const labelScore = scoreTokenMatch(token, item.label);
      const subScore = item.subtitle ? scoreTokenMatch(token, item.subtitle) : -1;
      const groupScore = scoreTokenMatch(token, item.group);
      const kwScore = scoreTokenMatch(token, item.keywords);

      const best = Math.max(
        labelScore >= 0 ? labelScore * 1.35 : -1,
        subScore >= 0 ? subScore * 1.05 : -1,
        groupScore >= 0 ? groupScore * 0.95 : -1,
        kwScore >= 0 ? kwScore * 0.9 : -1,
      );

      if (best < 0) {
        matchedAll = false;
        break;
      }
      total += best;
    }

    if (matchedAll) {
      scored.push({ item, score: total });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.item);
}
