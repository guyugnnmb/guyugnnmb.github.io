import { useMemo, useState } from 'react';
import { ExternalLink, Info } from 'lucide-react';
import { PROJECTS, type ProjectItem } from '../data/projects';

const CATEGORIES: Array<'全部' | ProjectItem['category']> = [
  '全部',
  '数据与系统',
  '量化与算法',
  'AI 与自动化',
  '教学与工具',
];

function statusClass(status: ProjectItem['status']): string {
  if (status === '已成型') return 'status-ok';
  if (status === '持续迭代') return 'status-accent';
  return 'status-warn';
}

export function ProjectsPage() {
  const [activeCat, setActiveCat] = useState<'全部' | ProjectItem['category']>('全部');

  const visible = useMemo(() => {
    if (activeCat === '全部') return PROJECTS;
    return PROJECTS.filter((p) => p.category === activeCat);
  }, [activeCat]);

  return (
    <div className="page-stack">
      <div className="section-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="hero-name" style={{ fontSize: 22, marginBottom: 6 }}>
            折腾项目墙
          </h1>
          <p className="section-sub">
            从本地真实仓库与实验里挑出的 <span className="num">{PROJECTS.length}</span> 个项目，修改{' '}
            <code className="mono">src/data/projects.ts</code> 即可增删。
          </p>
        </div>
      </div>

      <div className="filter-bar" role="tablist" aria-label="按类别筛选项目">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={activeCat === cat}
            className={`filter-tab${activeCat === cat ? ' active' : ''}`}
            onClick={() => setActiveCat(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid-2">
        {visible.map((proj) => (
          <article
            key={proj.id}
            className="card"
            style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}
          >
            <div>
              <div className="field-row" style={{ marginBottom: 8 }}>
                <span className="tag">{proj.category}</span>
                <span className={`status-pill ${statusClass(proj.status)}`}>
                  <span className="status-dot" />
                  {proj.status}
                </span>
              </div>

              <h2 className="card-title" style={{ fontSize: 17 }}>
                {proj.name}
              </h2>
              <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--accent)' }}>
                {proj.subtitle}
              </p>
              <p className="card-desc" style={{ color: 'var(--text-secondary)', marginBottom: 14 }}>
                {proj.summary}
              </p>

              <ul
                style={{
                  margin: '0 0 14px',
                  paddingLeft: 18,
                  color: 'var(--text-muted)',
                  fontSize: 13,
                  lineHeight: 1.65,
                }}
              >
                {proj.highlights.map((h) => (
                  <li key={h} style={{ marginBottom: 4 }}>
                    {h}
                  </li>
                ))}
              </ul>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="tag-row">
                {proj.stack.map((tech) => (
                  <span key={tech} className="tag">
                    {tech}
                  </span>
                ))}
              </div>

              {proj.repoUrl ? (
                <a
                  href={proj.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-link-btn mono"
                  style={{ fontSize: 12.5 }}
                >
                  <span>{proj.repoUrl.replace('https://', '')}</span>
                  <ExternalLink size={13} strokeWidth={1.5} />
                </a>
              ) : proj.note ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    color: 'var(--text-muted)',
                  }}
                >
                  <Info size={13} strokeWidth={1.5} style={{ flexShrink: 0 }} />
                  <span>{proj.note}</span>
                </div>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
