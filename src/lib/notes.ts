export interface NoteMeta {
  slug: string;
  title: string;
  date: string;
  tags: string[];
  summary: string;
  readingMinutes: number;
  body: string;
}

const rawModules = import.meta.glob('../content/notes/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw.trim() };

  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key) meta[key] = val;
  }
  return { meta, body: match[2].trim() };
}

function estimateMinutes(markdown: string): number {
  const plain = markdown.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_`[\]()-]/g, '');
  const cjk = (plain.match(/[\u4e00-\u9fa5]/g) || []).length;
  const words = (plain.match(/[a-zA-Z0-9]+/g) || []).length;
  const mins = Math.ceil((cjk / 380) + (words / 220));
  return Math.max(1, mins);
}

export const ALL_NOTES: NoteMeta[] = Object.entries(rawModules)
  .map(([path, raw]) => {
    const file = path.split('/').pop() ?? 'note.md';
    const slug = file.replace(/\.md$/, '').replace(/^\d+-/, '');
    const { meta, body } = parseFrontmatter(raw);
    const tags = (meta.tags ?? '')
      .replace(/^\[|\]$/g, '')
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);

    return {
      slug,
      title: meta.title || slug,
      date: meta.date || '2026-12-01',
      tags,
      summary: meta.summary || body.slice(0, 110).replace(/\s+/g, ' '),
      readingMinutes: estimateMinutes(body),
      body,
    };
  })
  .sort((a, b) => b.date.localeCompare(a.date));

export function getNoteBySlug(slug: string): NoteMeta | undefined {
  return ALL_NOTES.find((n) => n.slug === slug);
}
