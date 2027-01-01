import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Cpu,
  Github,
  MapPin,
  Palette,
  Terminal,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { AvatarMark } from '../components/AvatarMark';
import { NOW_ITEMS, NOW_META } from '../data/now';
import { PROFILE } from '../data/profile';
import { PROJECTS } from '../data/projects';
import { USES_GROUPS } from '../data/uses';
import { ALL_NOTES } from '../lib/notes';
import { copyToClipboard } from '../lib/clipboard';

interface HomePageProps {
  onNavigate: (hash: string) => void;
}

const SECONDARY_TOOLS = [
  { id: 'oi', title: 'OI / C++ 算力台', sub: 'BigInt · 32-bit', icon: Cpu },
  { id: 'linux', title: 'Linux 运维速算', sub: 'chmod · Cron', icon: Terminal },
  { id: 'quant', title: '量化复利沙盒', sub: 'Kelly · Drawdown', icon: TrendingUp },
  { id: 'nord', title: 'Nord 配色实验室', sub: '16 Colors · WCAG', icon: Palette },
];

function formatBeijingTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toTimeString().slice(0, 8);
  }
}

export function HomePage({ onNavigate }: HomePageProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [clock, setClock] = useState(() => formatBeijingTime(new Date()));
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(formatBeijingTime(new Date())), 1000);
    return () => {
      window.clearInterval(timer);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyEmail = () => {
    void copyToClipboard(PROFILE.email).then((ok) => {
      setCopyStatus(ok ? 'ok' : 'fail');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 1800);
    });
  };

  return (
    <div className="page-stack">
      {/* Hero Profile Surface */}
      <section className="surface hero-surface" aria-label="个人名片">
        <div className="hero-card">
          <div className="hero-identity">
            <div className="avatar-wrap">
              <AvatarMark size={64} />
            </div>
            <div>
              <div className="hero-title-row">
                <h1 className="hero-name mono">{PROFILE.handle}</h1>
                <span className="hero-meta-chip">
                  <MapPin size={12} strokeWidth={1.5} />
                  {PROFILE.tagline}
                </span>
                <span className="hero-meta-chip mono num">
                  <Clock size={12} strokeWidth={1.5} />
                  UTC+8 {clock}
                </span>
              </div>
              <p className="hero-bio">{PROFILE.bio}</p>
            </div>
          </div>

          <div className="hero-actions">
            <a
              className="btn btn-primary"
              href={PROFILE.githubUrl}
              target="_blank"
              rel="noreferrer"
            >
              <Github size={15} strokeWidth={1.5} />
              <span>GitHub</span>
            </a>
            <button type="button" className="btn" onClick={handleCopyEmail}>
              {copyStatus === 'ok' ? <Check size={15} strokeWidth={1.5} /> : <Copy size={15} strokeWidth={1.5} />}
              <span className="mono">
                {copyStatus === 'ok' ? '已复制邮箱' : copyStatus === 'fail' ? '请手动复制' : PROFILE.email}
              </span>
            </button>
          </div>
        </div>

        {/* Technical Stack Strip */}
        <div className="skill-strip" aria-label="常用技术栈">
          {PROFILE.skills.map((group) => (
            <div key={group.group} className="skill-col">
              <div className="micro-heading" style={{ marginBottom: 0 }}>
                {group.group}
              </div>
              <div className="tag-row">
                {group.items.map((skill) => (
                  <span key={skill} className="tag">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Pomodoro Focus Workbench + Compact Legacy Labs */}
      <section id="section-tools" aria-label="专注与工具入口">
        <div className="section-head">
          <div>
            <h2 className="section-title">专注与工具</h2>
            <p className="section-sub">主力日常番茄工作台，附带四个本地辅助计算工具</p>
          </div>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => onNavigate('#/tools/oi')}
          >
            <span>辅助工具箱</span>
            <ArrowRight size={14} strokeWidth={1.5} />
          </button>
        </div>

        <div className="panel-stack" style={{ gap: 12 }}>
          <button
            type="button"
            className="card card-interactive"
            onClick={() => onNavigate('#/tomato')}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flex: '1 1 360px', minWidth: 0 }}>
              <span
                className="tool-icon-badge"
                style={{
                  width: 40,
                  height: 40,
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  flexShrink: 0,
                }}
              >
                <Timer size={18} strokeWidth={1.5} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
                  <h3 className="card-title" style={{ margin: 0, fontSize: 16 }}>
                    番茄专注钟
                  </h3>
                  <span className="status-pill status-accent">
                    <span className="status-dot" />
                    日常主力
                  </span>
                  <span className="tag">Timer · Stats · 20 Badges</span>
                </div>
                <p className="card-desc">
                  番茄倒计时与自由正计时、任务清单、52 周专注热力图、24 小时时段分布及成就墙，本地持久化并随站点主题实时切换。
                </p>
              </div>
            </div>

            <span className="btn btn-primary btn-sm">
              <span>开始专注</span>
              <ArrowRight size={13} strokeWidth={1.5} />
            </span>
          </button>

          <div
            className="filter-bar"
            style={{ gap: 8 }}
            aria-label="辅助计算工具快捷入口"
          >
            <span className="field-label" style={{ marginRight: 4 }}>
              辅助工具
            </span>
            {SECONDARY_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  className="btn btn-sm"
                  style={{
                    background: 'var(--bg-surface)',
                    boxShadow: 'var(--surface-ring)',
                    color: 'var(--text-secondary)',
                  }}
                  onClick={() => onNavigate(`#/tools/${tool.id}`)}
                  title={`${tool.title} (${tool.sub})`}
                >
                  <Icon size={13} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                  <span>{tool.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Now & Uses — Two Symmetrical Equal-Width Columns */}
      <section className="grid-2" aria-label="近期主线与开发环境">
        <div id="section-now" className="surface">
          <div className="section-head">
            <div>
              <h2 className="section-title">Now · 近期主线</h2>
              <p className="section-sub">
                更新于 <span className="mono num">{NOW_META.updatedAt}</span>
              </p>
            </div>
            <span className="status-pill status-accent">
              <span className="status-dot" />
              进行中
            </span>
          </div>

          <div className="list-stack">
            {NOW_ITEMS.map((item) => (
              <div key={item.title} className="list-row">
                <div className="list-row-head">
                  <span className="list-row-title">{item.title}</span>
                  <span className="list-row-meta">{item.category}</span>
                </div>
                <p className="list-row-body">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div id="section-uses" className="surface">
          <div className="section-head">
            <div>
              <h2 className="section-title">Uses · 开发环境</h2>
              <p className="section-sub">主力硬件、平铺窗口与终端工具链</p>
            </div>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => onNavigate('#/notes/macos-tiling-nord-workflow')}
            >
              <span>配置手记</span>
              <ArrowRight size={13} strokeWidth={1.5} />
            </button>
          </div>

          <div className="list-stack list-stack-md">
            {USES_GROUPS.map((group) => (
              <div key={group.title} className="list-stack">
                <div className="micro-heading" style={{ marginBottom: 0 }}>
                  {group.title}
                </div>
                {group.items.map((item) => (
                  <div key={item.name} className="list-row">
                    <div className="list-row-head">
                      <span className="list-row-title">{item.name}</span>
                      {item.tag && <span className="tag">{item.tag}</span>}
                    </div>
                    <p className="list-row-body">{item.detail}</p>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Projects & Latest Notes */}
      <section id="section-featured" className="grid-2" aria-label="精选项目与笔记">
        <div className="surface">
          <div className="section-head">
            <div>
              <h2 className="section-title">精选项目</h2>
              <p className="section-sub">
                收录 <span className="num">{PROJECTS.length}</span> 个真实仓库与实验
              </p>
            </div>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => onNavigate('#/projects')}
            >
              <span>查看全部</span>
              <ArrowRight size={13} strokeWidth={1.5} />
            </button>
          </div>
          <div className="list-stack">
            {PROJECTS.slice(0, 3).map((proj) => (
              <button
                key={proj.id}
                type="button"
                className="list-row card-interactive"
                onClick={() => onNavigate('#/projects')}
              >
                <div className="list-row-head">
                  <span className="list-row-title">{proj.name}</span>
                  <span className="tag">{proj.category}</span>
                </div>
                <p className="list-row-body">{proj.subtitle}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="surface">
          <div className="section-head">
            <div>
              <h2 className="section-title">技术笔记</h2>
              <p className="section-sub">
                共 <span className="num">{ALL_NOTES.length}</span> 篇实操复盘
              </p>
            </div>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => onNavigate('#/notes')}
            >
              <span>全部笔记</span>
              <ArrowRight size={13} strokeWidth={1.5} />
            </button>
          </div>
          <div className="list-stack">
            {ALL_NOTES.map((note) => (
              <button
                key={note.slug}
                type="button"
                className="list-row card-interactive"
                onClick={() => onNavigate(`#/notes/${note.slug}`)}
              >
                <div className="list-row-head">
                  <span className="list-row-title">{note.title}</span>
                  <span className="list-row-meta num">{note.date}</span>
                </div>
                <p className="list-row-body">{note.summary}</p>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
