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
        <div className="surface panel-stack">
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            未找到对应笔记：<code className="mono">{slug}</code>
          </p>
          <div>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('#/notes')}>
              <ArrowLeft size={14} strokeWidth={1.5} />
              <span>返回笔记列表</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="page-stack page-stack-compact">
        <div>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('#/notes')}>
            <ArrowLeft size={14} strokeWidth={1.5} />
            <span>返回笔记列表</span>
          </button>
        </div>

        <article className="surface note-article">
          <div className="note-article-inner">
            <div className="tag-row" style={{ marginBottom: 16 }}>
              {note.tags.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </div>

            <h1 className="hero-name" style={{ marginBottom: 16 }}>
              {note.title}
            </h1>

            <div className="note-meta-bar">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} className="mono num">
                <Calendar size={14} strokeWidth={1.5} />
                {note.date}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} className="num">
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
    <div className="page-stack page-stack-compact">
      <div>
        <h1 className="page-title">技术笔记</h1>
        <p className="section-sub">算法边界、系统运维与量化实验的实操复盘</p>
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

      <div className="list-stack list-stack-md">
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
            <h2 className="card-title" style={{ fontSize: 16 }}>
              {note.title}
            </h2>
            <p className="card-desc">{note.summary}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
