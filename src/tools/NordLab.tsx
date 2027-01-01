import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Pipette } from 'lucide-react';
import { copyToClipboard } from '../lib/clipboard';
import { THEMES, type ThemeDefinition } from '../lib/theme';
import {
  NORD_PALETTE,
  evaluateWcagContrast,
  hexToRgb,
  normalizeHex,
  rankNordForegrounds,
  rgbToHsl,
  type NordGroup,
} from './logic/nordColor';

const GROUPS: NordGroup[] = ['Polar Night', 'Snow Storm', 'Frost', 'Aurora'];

interface LiveThemeSnapshot {
  theme: ThemeDefinition;
  canvas: string;
  surface: string;
  accent: string;
  text: string;
}

function cssColorToHex(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const direct = normalizeHex(trimmed);
  if (direct) return direct;
  const match = trimmed.match(/^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)/i);
  if (!match) return null;
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(Number(match[1]))}${toHex(Number(match[2]))}${toHex(Number(match[3]))}`.toUpperCase();
}

function readLiveSiteTheme(): LiveThemeSnapshot {
  const root = typeof document !== 'undefined' ? document.documentElement : null;
  const attrId = root?.getAttribute('data-theme');
  const matched = THEMES.find((t) => t.id === attrId) ?? THEMES[0];

  if (!root || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return {
      theme: matched,
      canvas: normalizeHex(matched.swatches[0]) ?? '#0D0D0F',
      surface: normalizeHex(matched.swatches[1]) ?? '#151517',
      accent: normalizeHex(matched.swatches[2]) ?? '#7EB6C8',
      text: matched.mode === 'light' ? '#121316' : '#F4F4F5',
    };
  }

  const cs = window.getComputedStyle(root);
  const canvas = cssColorToHex(cs.getPropertyValue('--bg-canvas')) ?? normalizeHex(matched.swatches[0]) ?? '#0D0D0F';
  const surface = cssColorToHex(cs.getPropertyValue('--bg-surface')) ?? normalizeHex(matched.swatches[1]) ?? '#151517';
  const accent = cssColorToHex(cs.getPropertyValue('--accent')) ?? normalizeHex(matched.swatches[2]) ?? '#7EB6C8';
  const text =
    cssColorToHex(cs.getPropertyValue('--text-primary')) ??
    (matched.mode === 'light' ? '#121316' : '#F4F4F5');

  return { theme: matched, canvas, surface, accent, text };
}

export function NordLab() {
  const [fgHex, setFgHex] = useState('#D8DEE9');
  const [bgHex, setBgHex] = useState('#2E3440');
  const [pickTarget, setPickTarget] = useState<'fg' | 'bg'>('fg');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [liveTheme, setLiveTheme] = useState<LiveThemeSnapshot>(() => readLiveSiteTheme());
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = () => setLiveTheme(readLiveSiteTheme());
    sync();
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return undefined;
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-color-scheme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const normFg = normalizeHex(fgHex);
  const normBg = normalizeHex(bgHex);
  const safeFg = normFg ?? '#D8DEE9';
  const safeBg = normBg ?? '#2E3440';

  const wcag = useMemo(() => evaluateWcagContrast(fgHex, bgHex), [fgHex, bgHex]);
  const ranked = useMemo(() => rankNordForegrounds(safeBg), [safeBg]);

  const fgRgb = useMemo(() => hexToRgb(fgHex), [fgHex]);
  const fgHsl = useMemo(() => (fgRgb ? rgbToHsl(fgRgb) : null), [fgRgb]);

  const liveTextContrast = useMemo(
    () => evaluateWcagContrast(liveTheme.text, liveTheme.surface),
    [liveTheme.text, liveTheme.surface],
  );
  const liveAccentContrast = useMemo(
    () => evaluateWcagContrast(liveTheme.accent, liveTheme.surface),
    [liveTheme.accent, liveTheme.surface],
  );

  const copyText = (text: string) => {
    void copyToClipboard(text).then((ok) => {
      setCopyStatus(ok ? 'ok' : 'fail');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 1500);
    });
  };

  const applySwatch = (hex: string) => {
    if (pickTarget === 'fg') setFgHex(hex);
    else setBgHex(hex);
  };

  const cssSnippet = `--fg: ${safeFg};\n--bg: ${safeBg};`;

  const liveTokens = [
    { key: 'Canvas', token: '--bg-canvas', hex: liveTheme.canvas },
    { key: 'Surface', token: '--bg-surface', hex: liveTheme.surface },
    { key: 'Accent', token: '--accent', hex: liveTheme.accent },
    { key: 'Text', token: '--text-primary', hex: liveTheme.text },
  ];

  return (
    <div className="page-stack page-stack-compact">
      {/* Live Active Site Theme Strip */}
      <section className="surface panel-stack" aria-label="当前站点主题实时色板">
        <div className="section-head section-head-tight" style={{ flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h2 className="section-title">当前站点主题令牌</h2>
              <span className="tag mono">
                {liveTheme.theme.name} · {liveTheme.theme.labelZh}
              </span>
              <span className="status-pill status-accent">
                {liveTheme.theme.mode === 'dark' ? '深色' : '浅色'}
              </span>
            </div>
            <p className="section-sub">
              随顶部主题切换器实时同步，点击色块可按当前槽位（{pickTarget === 'fg' ? '前景' : '背景'}）导入对比实验室
            </p>
          </div>
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setFgHex(liveTheme.text);
                setBgHex(liveTheme.surface);
              }}
            >
              <Pipette size={13} strokeWidth={1.5} />
              <span>测正文 / 表面</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setFgHex(liveTheme.accent);
                setBgHex(liveTheme.surface);
              }}
            >
              <Pipette size={13} strokeWidth={1.5} />
              <span>测主色 / 表面</span>
            </button>
          </div>
        </div>

        <div className="grid-4">
          {liveTokens.map((item) => {
            const isSelected =
              (pickTarget === 'fg' && safeFg === item.hex) ||
              (pickTarget === 'bg' && safeBg === item.hex);
            return (
              <button
                key={item.key}
                type="button"
                className={`swatch-tile${isSelected ? ' selected' : ''}`}
                onClick={() => applySwatch(item.hex)}
                title={`${item.key} (${item.token}) ${item.hex}`}
              >
                <span className="swatch-chip" style={{ background: item.hex }} />
                <div className="field-row">
                  <span className="mono" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                    {item.key}
                  </span>
                  <span className="mono num" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {item.hex}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="field-row" style={{ flexWrap: 'wrap', fontSize: 12, color: 'var(--text-secondary)' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>Text / Surface</span>
            <span className="mono num" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
              {liveTextContrast.valid ? `${liveTextContrast.ratio.toFixed(2)} : 1` : '--'}
            </span>
            <span
              className={`status-pill ${
                liveTextContrast.aaNormal ? 'status-ok' : liveTextContrast.aaLarge ? 'status-warn' : 'status-err'
              }`}
            >
              <span className="status-dot" />
              {liveTextContrast.grade}
            </span>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>Accent / Surface</span>
            <span className="mono num" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
              {liveAccentContrast.valid ? `${liveAccentContrast.ratio.toFixed(2)} : 1` : '--'}
            </span>
            <span
              className={`status-pill ${
                liveAccentContrast.aaNormal ? 'status-ok' : liveAccentContrast.aaLarge ? 'status-warn' : 'status-err'
              }`}
            >
              <span className="status-dot" />
              {liveAccentContrast.grade}
            </span>
          </div>
        </div>
      </section>

      <div className="workbench-grid">
        {/* Left: Full Nord 16 Palette */}
        <section className="surface panel-stack" aria-label="Nord 16 色板">
          <div className="section-head section-head-tight">
            <div>
              <h2 className="section-title">Nord 16 色板</h2>
              <p className="section-sub">选定前景或背景槽位后，点击色块套用</p>
            </div>
            <div style={{ display: 'inline-flex', gap: 8 }}>
              <button
                type="button"
                className={`btn btn-sm${pickTarget === 'fg' ? ' btn-primary' : ''}`}
                onClick={() => setPickTarget('fg')}
              >
                前景字色
              </button>
              <button
                type="button"
                className={`btn btn-sm${pickTarget === 'bg' ? ' btn-primary' : ''}`}
                onClick={() => setPickTarget('bg')}
              >
                背景底色
              </button>
            </div>
          </div>

          <div className="list-stack list-stack-md">
            {GROUPS.map((group) => {
              const swatches = NORD_PALETTE.filter((s) => s.group === group);
              return (
                <div key={group}>
                  <div className="micro-heading">{group}</div>
                  <div className="swatch-grid">
                    {swatches.map((s) => {
                      const isSelected =
                        (pickTarget === 'fg' && safeFg === s.hex) ||
                        (pickTarget === 'bg' && safeBg === s.hex);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className={`swatch-tile${isSelected ? ' selected' : ''}`}
                          onClick={() => applySwatch(s.hex)}
                          title={`${s.name} ${s.hex} — ${s.role}`}
                        >
                          <span className="swatch-chip" style={{ background: s.hex }} />
                          <span
                            className="mono"
                            style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}
                          >
                            {s.name}
                          </span>
                          <span className="mono num" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {s.hex}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: WCAG Contrast Lab & Ranked Pass Matrix */}
        <section className="surface panel-stack" aria-label="WCAG 2.1 对比度检验">
          <div className="section-head section-head-tight">
            <div>
              <h2 className="section-title">WCAG 2.1 对比度实验室</h2>
              <p className="section-sub">实时检验前背景可读性并复制 CSS 变量</p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setFgHex(safeBg);
                setBgHex(safeFg);
              }}
            >
              <ArrowLeftRight size={13} strokeWidth={1.5} />
              <span>互换前后景</span>
            </button>
          </div>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">前景色 (FG)</span>
              <input
                type="text"
                className="input mono num"
                value={fgHex}
                onChange={(e) => setFgHex(e.target.value)}
              />
              {!normFg && (
                <span style={{ fontSize: 11, color: 'var(--status-err)' }}>请输入 3 位或 6 位 Hex 色值</span>
              )}
            </label>
            <label className="field">
              <span className="field-label">背景色 (BG)</span>
              <input
                type="text"
                className="input mono num"
                value={bgHex}
                onChange={(e) => setBgHex(e.target.value)}
              />
              {!normBg && (
                <span style={{ fontSize: 11, color: 'var(--status-err)' }}>请输入 3 位或 6 位 Hex 色值</span>
              )}
            </label>
          </div>

          {/* Live Specimen Card */}
          <div
            style={{
              padding: 24,
              borderRadius: 'var(--radius-md)',
              background: safeBg,
              color: safeFg,
              boxShadow: 'inset 0 0 0 1px var(--border-subtle)',
            }}
          >
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
              Polar Night 与 Frost 排版实测
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.65, opacity: 0.94 }}>
              正文字号 14px 需要达到 WCAG AA（4.5 : 1）以上，长时间阅读代码和终端日志更不易眼疲劳。
            </p>
            <div className="mono num" style={{ fontSize: 13 }}>
              const ratio = {wcag.valid ? wcag.ratio.toFixed(2) : '0.00'}; // {safeFg} on {safeBg}
            </div>
          </div>

          {/* WCAG Badges */}
          <div className="kpi-grid">
            <div className="kpi-tile">
              <div className="kpi-label">对比度</div>
              <div className="kpi-value num">{wcag.valid ? `${wcag.ratio.toFixed(2)}:1` : '--'}</div>
              <div className="kpi-sub">等级 {wcag.grade}</div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-label">AA 正文</div>
              <div style={{ marginTop: 4 }}>
                <span className={`status-pill ${wcag.aaNormal ? 'status-ok' : 'status-err'}`}>
                  <span className="status-dot" />
                  {wcag.aaNormal ? '通过' : '不达标'}
                </span>
              </div>
              <div className="kpi-sub num">&gt;= 4.5 : 1</div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-label">AA 大字 / UI</div>
              <div style={{ marginTop: 4 }}>
                <span className={`status-pill ${wcag.aaLarge ? 'status-ok' : 'status-err'}`}>
                  <span className="status-dot" />
                  {wcag.aaLarge ? '通过' : '不达标'}
                </span>
              </div>
              <div className="kpi-sub num">&gt;= 3.0 : 1</div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-label">AAA 正文</div>
              <div style={{ marginTop: 4 }}>
                <span className={`status-pill ${wcag.aaaNormal ? 'status-ok' : 'status-warn'}`}>
                  <span className="status-dot" />
                  {wcag.aaaNormal ? '通过' : '未达 AAA'}
                </span>
              </div>
              <div className="kpi-sub num">&gt;= 7.0 : 1</div>
            </div>
          </div>

          {/* Copyable Token Box */}
          <div className="cmd-box">
            <span className="num" style={{ fontSize: 12 }}>
              {fgRgb && fgHsl
                ? `FG ${safeFg} | rgb(${fgRgb.r}, ${fgRgb.g}, ${fgRgb.b}) | hsl(${fgHsl.h}deg ${fgHsl.s}% ${fgHsl.l}%)`
                : '请输入合法 6 位 Hex 色值'}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => copyText(cssSnippet)}>
              {copyStatus === 'ok' ? <Check size={13} strokeWidth={1.5} /> : <Copy size={13} strokeWidth={1.5} />}
              <span>{copyStatus === 'ok' ? '已复制 CSS' : copyStatus === 'fail' ? '复制失败' : '复制 CSS'}</span>
            </button>
          </div>

          {/* Ranked Best Foregrounds on Current Background */}
          <div>
            <div className="field-label" style={{ marginBottom: 8 }}>
              当前底色 ({safeBg}) 下可读性最高的 Nord 前景色（点击套用）
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>色名</th>
                    <th>Hex</th>
                    <th>对比度</th>
                    <th>等级</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.slice(0, 6).map((item) => (
                    <tr
                      key={item.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setFgHex(item.hex)}
                    >
                      <td className="mono" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: 4,
                            background: item.hex,
                            boxShadow: 'inset 0 0 0 1px var(--border-strong)',
                            display: 'inline-block',
                          }}
                        />
                        <span style={{ color: 'var(--text-primary)' }}>{item.name}</span>
                      </td>
                      <td className="mono num">{item.hex}</td>
                      <td className="mono num">{item.contrast.ratio.toFixed(2)} : 1</td>
                      <td>
                        <span
                          className={`status-pill ${
                            item.contrast.aaNormal
                              ? 'status-ok'
                              : item.contrast.aaLarge
                                ? 'status-warn'
                                : 'status-err'
                          }`}
                        >
                          {item.contrast.grade}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
