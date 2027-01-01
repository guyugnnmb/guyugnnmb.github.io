import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyToClipboard } from '../lib/clipboard';
import {
  formatChmod,
  getNextCronRuns,
  parseCron,
  parseOctalMode,
  type LinuxPermissions,
  type PermTriplet,
} from './logic/linuxOps';

const CHMOD_PRESETS: Array<{ label: string; octal: string; isDir: boolean; path: string }> = [
  { label: '600 私密密钥', octal: '600', isDir: false, path: '~/.ssh/id_ed25519' },
  { label: '644 常规文件', octal: '644', isDir: false, path: '/etc/nginx/conf.d/site.conf' },
  { label: '755 可执行脚本', octal: '755', isDir: false, path: './deploy.sh' },
  { label: '1777 /tmp 粘滞位', octal: '1777', isDir: true, path: '/tmp' },
  { label: '2775 共享目录 SGID', octal: '2775', isDir: true, path: '/srv/shared' },
  { label: '4755 SUID', octal: '4755', isDir: false, path: '/usr/bin/passwd' },
];

const CRON_PRESETS = [
  { label: '工作日 15:10 收盘', expr: '10 15 * * 1-5' },
  { label: '每 5 分钟巡检', expr: '*/5 * * * *' },
  { label: '每周日 03:00 备份', expr: '0 3 * * 0' },
  { label: '每月 1 号 02:30 归档', expr: '30 2 1 * *' },
  { label: '每天零点 (@daily)', expr: '@daily' },
];

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function formatDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} (${WEEKDAYS[d.getDay()]})`;
}

function formatRelative(target: Date, now: Date): string {
  const diffMin = Math.max(1, Math.round((target.getTime() - now.getTime()) / 60000));
  if (diffMin < 60) return `${diffMin} 分钟后`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) return `${hours} 小时 ${mins} 分后`;
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return `${days} 天 ${remH} 小时后`;
}

export function LinuxOpsLab() {
  const [perms, setPerms] = useState<LinuxPermissions>(() => parseOctalMode('1777', true)!);
  const [octalDraft, setOctalDraft] = useState('1777');
  const [targetPath, setTargetPath] = useState('/tmp');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'ok' | 'fail'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  const [cronExpr, setCronExpr] = useState('10 15 * * 1-5');

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const octalInvalid = octalDraft.trim().length > 0 && parseOctalMode(octalDraft, perms.isDir) === null;

  const chmodOut = useMemo(() => formatChmod(perms, targetPath || 'file'), [perms, targetPath]);
  const cronParsed = useMemo(() => parseCron(cronExpr), [cronExpr]);
  const nowSnapshot = useMemo(() => new Date(), [cronExpr]);
  const nextRuns = useMemo(
    () => (cronParsed.valid ? getNextCronRuns(cronExpr, 5, nowSnapshot) : []),
    [cronExpr, cronParsed.valid, nowSnapshot],
  );

  const updatePerms = (next: LinuxPermissions) => {
    setPerms(next);
    const summary = formatChmod(next, targetPath);
    setOctalDraft(summary.octal4.startsWith('0') ? summary.octal3 : summary.octal4);
  };

  const toggleTriplet = (role: 'owner' | 'group' | 'other', bit: keyof PermTriplet) => {
    updatePerms({
      ...perms,
      [role]: { ...perms[role], [bit]: !perms[role][bit] },
    });
  };

  const applyOctalInput = (val: string) => {
    setOctalDraft(val);
    const parsed = parseOctalMode(val, perms.isDir);
    if (parsed) setPerms(parsed);
  };

  const copyCommand = () => {
    void copyToClipboard(chmodOut.command).then((ok) => {
      setCopyStatus(ok ? 'ok' : 'fail');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 1600);
    });
  };

  const cronParts = cronParsed.valid ? cronParsed.normalized.split(/\s+/) : [];
  const cronFieldLabels = ['分 (0-59)', '时 (0-23)', '日 (1-31)', '月 (1-12)', '周 (0-7)'];

  return (
    <div className="workbench-grid">
      {/* Left: chmod & Special Bits */}
      <section className="surface panel-stack" aria-label="chmod 权限与特殊位速算">
        <div className="section-head section-head-tight">
          <div>
            <h2 className="section-title">chmod 权限与特殊位速算</h2>
            <p className="section-sub">基础 rwx 与 SUID / SGID / 粘滞位 t 双向同步</p>
          </div>
          <span className="tag mono">{chmodOut.lsString}</span>
        </div>

        <div className="filter-bar">
          {CHMOD_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="filter-tab mono"
              onClick={() => {
                const parsed = parseOctalMode(p.octal, p.isDir);
                if (parsed) {
                  setPerms(parsed);
                  setOctalDraft(p.octal);
                  setTargetPath(p.path);
                }
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid-3">
          <label className="field">
            <span className="field-label">八进制权限</span>
            <input
              type="text"
              className="input mono num"
              maxLength={4}
              value={octalDraft}
              onChange={(e) => applyOctalInput(e.target.value)}
            />
            {octalInvalid && (
              <span style={{ fontSize: 11, color: 'var(--status-err)' }}>仅支持 3-4 位八进制数 (0-7)</span>
            )}
          </label>
          <label className="field">
            <span className="field-label">目标路径</span>
            <input
              type="text"
              className="input mono"
              value={targetPath}
              onChange={(e) => setTargetPath(e.target.value)}
            />
          </label>
          <div className="field">
            <span className="field-label">文件类型</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className={`btn${!perms.isDir ? ' btn-primary' : ''}`}
                style={{ padding: '0 8px' }}
                onClick={() => updatePerms({ ...perms, isDir: false })}
              >
                文件 -
              </button>
              <button
                type="button"
                className={`btn${perms.isDir ? ' btn-primary' : ''}`}
                style={{ padding: '0 8px' }}
                onClick={() => updatePerms({ ...perms, isDir: true })}
              >
                目录 d
              </button>
            </div>
          </div>
        </div>

        <div className="perm-grid">
          {(
            [
              { key: 'owner', label: '所有者 (u)' },
              { key: 'group', label: '所属组 (g)' },
              { key: 'other', label: '其他人 (o)' },
            ] as const
          ).map((col) => (
            <div key={col.key} className="perm-col">
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                {col.label}
              </div>
              {(
                [
                  { bit: 'r', name: '读 r (4)' },
                  { bit: 'w', name: '写 w (2)' },
                  { bit: 'x', name: '执行 x (1)' },
                ] as const
              ).map((item) => {
                const active = perms[col.key][item.bit];
                return (
                  <button
                    key={item.bit}
                    type="button"
                    className={`perm-toggle mono${active ? ' active' : ''}`}
                    onClick={() => toggleTriplet(col.key, item.bit)}
                  >
                    <span>{item.name}</span>
                    <span>{active ? 'ON' : 'OFF'}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="perm-grid">
          {(
            [
              { key: 'setuid', label: 'SUID (4 · s)' },
              { key: 'setgid', label: 'SGID (2 · s)' },
              { key: 'sticky', label: 'Sticky (1 · t)' },
            ] as const
          ).map((sp) => (
            <button
              key={sp.key}
              type="button"
              className={`perm-toggle mono${perms[sp.key] ? ' active' : ''}`}
              onClick={() => updatePerms({ ...perms, [sp.key]: !perms[sp.key] })}
            >
              <span>{sp.label}</span>
              <span>{perms[sp.key] ? 'ON' : 'OFF'}</span>
            </button>
          ))}
        </div>

        <div className="cmd-box">
          <span>{chmodOut.command}</span>
          <button type="button" className="btn btn-sm" onClick={copyCommand}>
            {copyStatus === 'ok' ? <Check size={13} strokeWidth={1.5} /> : <Copy size={13} strokeWidth={1.5} />}
            <span>{copyStatus === 'ok' ? '已复制' : copyStatus === 'fail' ? '复制失败' : '复制'}</span>
          </button>
        </div>

        <div className="field-row" style={{ flexWrap: 'wrap', fontSize: 12, color: 'var(--text-muted)' }}>
          <span className="mono">符号写法: chmod {chmodOut.symbolicArgs}</span>
          <span className="mono num">4 位八进制: {chmodOut.octal4}</span>
        </div>

        {chmodOut.notes.length > 0 && (
          <div className="list-stack">
            {chmodOut.notes.map((n) => (
              <div key={n} className="list-row" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {n}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Right: 5-Field Cron Expression Parser */}
      <section className="surface panel-stack" aria-label="Cron 表达式解析与触发时间">
        <div className="section-head section-head-tight">
          <div>
            <h2 className="section-title">Cron 表达式解析与触发推算</h2>
            <p className="section-sub">标准 Linux 5 段语法（分 时 日 月 周），支持步长与宏</p>
          </div>
        </div>

        <div className="filter-bar">
          {CRON_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className={`filter-tab${cronExpr === p.expr ? ' active' : ''}`}
              onClick={() => setCronExpr(p.expr)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="cron-expr-input">
            Cron 表达式
          </label>
          <input
            id="cron-expr-input"
            type="text"
            className="input mono num"
            value={cronExpr}
            onChange={(e) => setCronExpr(e.target.value)}
            placeholder="例如: 10 15 * * 1-5"
          />
        </div>

        {!cronParsed.valid ? (
          <div className="list-row" style={{ color: 'var(--status-err)', fontSize: 13 }}>
            {cronParsed.error}
          </div>
        ) : (
          <>
            <div className="list-row">
              <div className="list-row-meta">语义翻译</div>
              <div className="list-row-title" style={{ color: 'var(--accent)' }}>
                {cronParsed.summary}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: 8,
              }}
            >
              {cronFieldLabels.map((lbl, idx) => (
                <div key={lbl} className="kpi-tile" style={{ padding: '8px 6px', textAlign: 'center' }}>
                  <div className="mono num" style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                    {cronParts[idx]}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{lbl}</div>
                </div>
              ))}
            </div>

            <div>
              <div className="field-label" style={{ marginBottom: 8 }}>
                接下来 5 次触发时间（本地时区）
              </div>
              {nextRuns.length === 0 ? (
                <div className="list-row" style={{ fontSize: 13, color: 'var(--status-warn)' }}>
                  未来 5 年内没有可触发的日期，请检查月与日组合是否有效。
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>触发时间</th>
                        <th>距现在</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nextRuns.map((d, i) => (
                        <tr key={d.getTime()}>
                          <td className="mono num" style={{ color: 'var(--text-muted)' }}>
                            0{i + 1}
                          </td>
                          <td className="mono num" style={{ color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                            {formatDateTime(d)}
                          </td>
                          <td className="num" style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                            {formatRelative(d, nowSnapshot)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
