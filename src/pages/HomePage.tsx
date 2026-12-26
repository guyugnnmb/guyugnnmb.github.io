import { useEffect, useState } from 'react';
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
  TrendingUp,
} from 'lucide-react';
import { AvatarMark } from '../components/AvatarMark';
import { NOW_ITEMS, NOW_META } from '../data/now';
import { PROFILE } from '../data/profile';
import { PROJECTS } from '../data/projects';
import { USES_GROUPS } from '../data/uses';
import { ALL_NOTES } from '../lib/notes';

interface HomePageProps {
  onNavigate: (hash: string) => void;
}

const TOOL_CARDS = [
  {
    id: 'oi',
    title: 'OI / C++ 算力台',
    desc: '按 n 与时限反推复杂度，估算全局/8MB 栈内存，交互式 32 位掩码与溢出检查。',
    meta: 'BigInt · 32-bit',
    icon: Cpu,
  },
  {
    id: 'linux',
    title: 'Linux 运维速算',
    desc: 'rwx 与粘滞位 t 可视化生成 chmod 命令，解析 5 段 Cron 表达式并推算未来触发时间。',
    meta: 'chmod · Cron',
    icon: Terminal,
  },
  {
    id: 'quant',
    title: '量化复利沙盒',
    desc: '模拟胜率、盈亏比、手续费拖累与凯利仓位，直观查看深回撤对应的回本涨幅。',
    meta: 'Kelly · Drawdown',
    icon: TrendingUp,
  },
  {
    id: 'nord',
    title: 'Nord 配色实验室',
    desc: 'Nord 16 色实时前背景配对、WCAG 2.1 AA/AAA 对比度校验与一键复制色值。',
    meta: '16 Colors · WCAG',
    icon: Palette,
  },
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
  const [copied, setCopied] = useState(false);
  const [clock, setClock] = useState(() => formatBeijingTime(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => setClock(formatBeijingTime(new Date())), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCopyEmail = () => {
    void navigator.clipboard?.writeText(PROFILE.email);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="page-stack">
      {/* Hero Profile Surface */}
      <section className="surface hero-card" aria-label="个人名片">
        <div className="hero-identity">
          <div className="avatar-wrap">
            <AvatarMark size={64} />
          </div>
          <div>
            <div className="hero-title-row">
              <h1 className="hero-name mono">{PROFILE.handle}</h1>
              <span className="hero-meta-chip">
                <MapPin size={13} strokeWidth={1.5} />
                {PROFILE.tagline}
              </span>
              <span className="hero-meta-chip mono num">
                <Clock size={13} strokeWidth={1.5} />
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
            {copied ? <Check size={15} strokeWidth={1.5} /> : <Copy size={15} strokeWidth={1.5} />}
            <span className="mono">{copied ? '已复制邮箱' : PROFILE.email}</span>
          </button>
        </div>
      </section>

      {/* 4 Interactive Workbench Tools */}
      <section aria-label="在线工具箱入口">
        <div className="section-head">
          <div>
            <h2 className="section-title">在线工具箱</h2>
            <p className="section-sub">纯浏览器端运行，零后端依赖，打开即算</p>
          </div>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => onNavigate('#/tools/oi')}
          >
            <span>进入工作台</span>
            <ArrowRight size={14} strokeWidth={1.5} />
          </button>
        </div>

        <div className="grid-4">
          {TOOL_CARDS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                className="card card-interactive tool-launch-card"
                onClick={() => onNavigate(`#/tools/${tool.id}`)}
              >
                <div>
                  <div className="tool-launch-top" style={{ marginBottom: 12 }}>
                    <span className="tool-icon-badge">
                      <Icon size={17} strokeWidth={1.5} />
                    </span>
                    <span className="tag">{tool.meta}</span>
                  </div>
                  <h3 className="card-title">{tool.title}</h3>
                  <p className="card-desc">{tool.desc}</p>
                </div>
                <span className="text-link-btn" style={{ marginTop: 4 }}>
                  <span>打开</span>
                  <ArrowRight size={13} strokeWidth={1.5} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Now & Uses — Two Symmetrical Equal-Width Columns */}
      <section className="grid-2" aria-label="当前动态与装备清单">
        <div className="surface">
          <div className="section-head">
            <div>
              <h2 className="section-title">Now · 最近在折腾</h2>
              <p className="section-sub">更新于 <span className="mono num">{NOW_META.updatedAt}</span></p>
            </div>
            <span className="status-pill status-accent">
              <span className="status-dot" />
              活跃中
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

        <div className="surface">
          <div className="section-head">
            <div>
              <h2 className="section-title">Uses · 桌面与工具链</h2>
              <p className="section-sub">日常主力开发环境与 Nord 配色收口</p>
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

          <div className="list-stack">
            {USES_GROUPS.map((group) => (
              <div key={group.title} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                >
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
      <section className="grid-2" aria-label="项目与笔记精选">
        <div className="surface">
          <div className="section-head">
            <div>
              <h2 className="section-title">折腾项目</h2>
              <p className="section-sub">共收录 <span className="num">{PROJECTS.length}</span> 个真实仓库与实验</p>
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
                style={{ border: '1px solid transparent' }}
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
              <h2 className="section-title">近期笔记</h2>
              <p className="section-sub">Markdown 直接驱动，脱敏整理的实操复盘</p>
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
                style={{ border: '1px solid transparent' }}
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
