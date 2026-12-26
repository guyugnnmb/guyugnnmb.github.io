import { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy } from 'lucide-react';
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

export function NordLab() {
  const [fgHex, setFgHex] = useState('#D8DEE9');
  const [bgHex, setBgHex] = useState('#2E3440');
  const [pickTarget, setPickTarget] = useState<'fg' | 'bg'>('fg');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const wcag = useMemo(() => evaluateWcagContrast(fgHex, bgHex), [fgHex, bgHex]);
  const ranked = useMemo(() => rankNordForegrounds(bgHex), [bgHex]);

  const fgRgb = useMemo(() => hexToRgb(fgHex), [fgHex]);
  const fgHsl = useMemo(() => (fgRgb ? rgbToHsl(fgRgb) : null), [fgRgb]);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const applySwatch = (hex: string) => {
    if (pickTarget === 'fg') setFgHex(hex);
    else setBgHex(hex);
  };

  const safeFg = normalizeHex(fgHex) ?? '#D8DEE9';
  const safeBg = normalizeHex(bgHex) ?? '#2E3440';

  const cssSnippet = `--fg: ${safeFg};\n--bg: ${safeBg};`;

  return (
    <div className="workbench-grid" style={{ alignItems: 'start' }}>
      {/* Left: Full Nord 16 Palette */}
      <section className="surface" aria-label="Nord 16 色板">
        <div className="section-head">
          <div>
            <h2 className="section-title">Nord 16 色板</h2>
            <p className="section-sub">选择下方目标槽位后，点击色块立即套用</p>
          </div>
          <div style={{ display: 'inline-flex', gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm${pickTarget === 'fg' ? ' btn-primary' : ''}`}
              onClick={() => setPickTarget('fg')}
            >
              选前景字色
            </button>
            <button
              type="button"
              className={`btn btn-sm${pickTarget === 'bg' ? ' btn-primary' : ''}`}
              onClick={() => setPickTarget('bg')}
            >
              选背景底色
            </button>
          </div>
        </div>

        <div className="list-stack" style={{ gap: 16 }}>
          {GROUPS.map((group) => {
            const swatches = NORD_PALETTE.filter((s) => s.group === group);
            return (
              <div key={group}>
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 8,
                  }}
                >
                  {group}
                </div>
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
      <section className="surface" aria-label="WCAG 2.1 对比度检验">
        <div className="section-head">
          <div>
            <h2 className="section-title">WCAG 2.1 对比度实验室</h2>
            <p className="section-sub">实时验证前背景可读性，并一键输出可用色值</p>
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

        <div className="grid-2" style={{ marginBottom: 16 }}>
          <label className="field">
            <span className="field-label">前景色 (FG)</span>
            <input
              type="text"
              className="input mono num"
              value={fgHex}
              onChange={(e) => setFgHex(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">背景色 (BG)</span>
            <input
              type="text"
              className="input mono num"
              value={bgHex}
              onChange={(e) => setBgHex(e.target.value)}
            />
          </label>
        </div>

        {/* Live Specimen Card */}
        <div
          style={{
            padding: 20,
            borderRadius: 'var(--radius-md)',
            background: safeBg,
            color: safeFg,
            border: '1px solid var(--border-strong)',
            marginBottom: 16,
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 650, marginBottom: 6 }}>
            Polar Night 与 Frost 排版实测
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.65, opacity: 0.94 }}>
            正文字号 14px 需要达到 WCAG AA（4.5 : 1）以上，长时间看代码和终端日志才不容易眼疲劳。
          </p>
          <div className="mono num" style={{ fontSize: 13 }}>
            const ratio = {wcag.valid ? wcag.ratio.toFixed(2) : '0.00'}; // {safeFg} on {safeBg}
          </div>
        </div>

        {/* WCAG Badges */}
        <div className="kpi-grid" style={{ marginBottom: 16 }}>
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
        <div className="cmd-box" style={{ marginBottom: 16 }}>
          <span className="num" style={{ fontSize: 12.5 }}>
            {fgRgb && fgHsl
              ? `FG ${safeFg} | rgb(${fgRgb.r}, ${fgRgb.g}, ${fgRgb.b}) | hsl(${fgHsl.h}deg ${fgHsl.s}% ${fgHsl.l}%)`
              : '请输入合法 6 位 Hex 色值'}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => copyText('css', cssSnippet)}
          >
            {copiedKey === 'css' ? <Check size={13} strokeWidth={1.5} /> : <Copy size={13} strokeWidth={1.5} />}
            <span>{copiedKey === 'css' ? '已复制 CSS' : '复制 CSS'}</span>
          </button>
        </div>

        {/* Ranked Best Foregrounds on Current Background */}
        <div>
          <div className="field-label" style={{ marginBottom: 8 }}>
            当前底色 ({safeBg}) 下可读性最高的 Nord 前景色（点击套用）
          </div>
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
                        border: '1px solid var(--border-strong)',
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
      </section>
    </div>
  );
}
