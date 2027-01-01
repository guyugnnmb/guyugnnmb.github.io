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
    <div className="page-stack page-stack-compact">
      <div className="section-head section-head-tight">
        <div>
          <h1 className="page-title">项目</h1>
          <p className="section-sub">
            收录 <span className="num">{PROJECTS.length}</span> 个仓库与本地工程实验，按方向筛选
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
          <article key={proj.id} className="card project-card">
            <div className="panel-stack" style={{ gap: 8 }}>
              <div className="field-row">
                <span className="tag">{proj.category}</span>
                <span className={`status-pill ${statusClass(proj.status)}`}>
                  <span className="status-dot" />
                  {proj.status}
                </span>
              </div>

              <div>
                <h2 className="card-title" style={{ fontSize: 16 }}>
                  {proj.name}
                </h2>
                <p className="project-subtitle">{proj.subtitle}</p>
                <p className="card-desc" style={{ color: 'var(--text-secondary)' }}>
                  {proj.summary}
                </p>
              </div>

              <ul className="project-highlights">
                {proj.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>

            <div className="panel-stack" style={{ gap: 8 }}>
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
                  style={{ fontSize: 12 }}
                >
                  <span>{proj.repoUrl.replace('https://', '')}</span>
                  <ExternalLink size={13} strokeWidth={1.5} />
                </a>
              ) : proj.note ? (
                <div className="project-meta-note">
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
