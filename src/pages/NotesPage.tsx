import { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Clock } from 'lucide-react';
import { ALL_NOTES, getNoteBySlug } from '../lib/notes';
import { MarkdownView } from '../lib/markdown';

interface NotesPageProps {
  slug?: string;
  onNavigate: (hash: string) => void;
}

export function NotesPage({ slug, onNavigate }: NotesPageProps) {
  const [selectedTag, setSelectedTag] = useState<string>('全部');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const note of ALL_NOTES) {
      for (const t of note.tags) set.add(t);
    }
    return ['全部', ...Array.from(set)];
  }, []);

  const filteredNotes = useMemo(() => {
    if (selectedTag === '全部') return ALL_NOTES;
    return ALL_NOTES.filter((n) => n.tags.includes(selectedTag));
  }, [selectedTag]);

  if (slug) {
    const note = getNoteBySlug(slug);
    if (!note) {
      return (
        <div className="surface">
          <p style={{ margin: '0 0 12px', color: 'var(--text-secondary)' }}>
            未找到对应笔记：<code className="mono">{slug}</code>
          </p>
          <button type="button" className="btn" onClick={() => onNavigate('#/notes')}>
            <ArrowLeft size={15} strokeWidth={1.5} />
            <span>返回笔记列表</span>
          </button>
        </div>
      );
    }

    return (
      <div className="page-stack" style={{ gap: 20 }}>
        <div>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('#/notes')}>
            <ArrowLeft size={14} strokeWidth={1.5} />
            <span>返回笔记列表</span>
          </button>
        </div>

        <article className="surface" style={{ padding: '28px 32px' }}>
          <div style={{ maxWidth: 760, margin: '0 auto' }}>
            <div className="tag-row" style={{ marginBottom: 12 }}>
              {note.tags.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </div>

            <h1 className="hero-name" style={{ fontSize: 24, marginBottom: 10 }}>
              {note.title}
            </h1>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                fontSize: 13,
                color: 'var(--text-muted)',
                paddingBottom: 20,
                marginBottom: 24,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="mono num">
                <Calendar size={14} strokeWidth={1.5} />
                {note.date}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="num">
                <Clock size={14} strokeWidth={1.5} />
                约 {note.readingMinutes} 分钟阅读
              </span>
            </div>

            <MarkdownView content={note.body} />
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <div>
        <h1 className="hero-name" style={{ fontSize: 22, marginBottom: 6 }}>
          技术笔记
        </h1>
        <p className="section-sub">
          往 <code className="mono">src/content/notes/</code> 放入 <code className="mono">.md</code> 文件即可自动收录与高亮渲染。
        </p>
      </div>

      <div className="filter-bar">
        {allTags.map((tag) => (
          <button
            key={tag}
            type="button"
            className={`filter-tab${selectedTag === tag ? ' active' : ''}`}
            onClick={() => setSelectedTag(tag)}
          >
            {tag}
          </button>
        ))}
      </div>

      <div className="list-stack" style={{ gap: 12 }}>
        {filteredNotes.map((note) => (
          <button
            key={note.slug}
            type="button"
            className="card card-interactive"
            onClick={() => onNavigate(`#/notes/${note.slug}`)}
          >
            <div className="field-row" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
              <div className="tag-row">
                {note.tags.map((t) => (
                  <span key={t} className="tag">
                    {t}
                  </span>
                ))}
              </div>
              <span className="list-row-meta num">
                {note.date} · {note.readingMinutes} min
              </span>
            </div>
            <h2 className="card-title" style={{ fontSize: 17 }}>
              {note.title}
            </h2>
            <p className="card-desc">{note.summary}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
