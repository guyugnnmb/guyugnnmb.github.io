import { useMemo, useState } from 'react';
import {
  CPP_TYPES,
  analyzeBitwise,
  estimateArrayMemory,
  evaluateComplexities,
  type CppDataType,
  type Verdict,
} from './logic/oiCalc';

const N_PRESETS = [
  { label: '10^3', val: 1000 },
  { label: '10^4', val: 10000 },
  { label: '10^5', val: 100000 },
  { label: '3×10^6', val: 3000000 },
  { label: '10^8', val: 100000000 },
];

const MEM_PRESETS: Array<{ label: string; d1: number; d2: number; type: CppDataType }> = [
  { label: 'bool vis[1e8] (欧拉筛)', d1: 100000005, d2: 1, type: 'bool' },
  { label: 'll dp[1e7] (完全背包)', d1: 10000010, d2: 1, type: 'long_long' },
  { label: 'll s[1005][1005]', d1: 1005, d2: 1005, type: 'long_long' },
  { label: 'int a[3e6] (单调栈)', d1: 3000005, d2: 1, type: 'int' },
];

const BIT_PRESETS = [
  { label: 'INT_MAX', expr: '(1LL << 31) - 1' },
  { label: '1 << 31 溢出坑', expr: '1 << 31' },
  { label: '0x3f3f3f3f', expr: '0x3f3f3f3f' },
  { label: '1e5 * 1e5', expr: '100000 * 100000' },
  { label: '1e9 + 7', expr: '1000000007' },
  { label: '掩码 0b10110100', expr: '0b10110100' },
];

function verdictMeta(v: Verdict): { text: string; cls: string } {
  if (v === 'safe') return { text: '稳过', cls: 'status-ok' };
  if (v === 'tight') return { text: '卡常', cls: 'status-warn' };
  return { text: 'TLE', cls: 'status-err' };
}

function clampIntInput(raw: string, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export function OiLab() {
  const [nVal, setNVal] = useState(100000);
  const [timeMs, setTimeMs] = useState(1000);
  const [opsPerSec, setOpsPerSec] = useState(1e8);

  const [dim1, setDim1] = useState(100000005);
  const [dim2, setDim2] = useState(1);
  const [cppType, setCppType] = useState<CppDataType>('bool');
  const [memLimitMb, setMemLimitMb] = useState(256);

  const [expr, setExpr] = useState('1 << 31');

  const complexities = useMemo(
    () => evaluateComplexities(nVal, timeMs, opsPerSec),
    [nVal, timeMs, opsPerSec],
  );

  const memEst = useMemo(
    () => estimateArrayMemory(dim1, dim2, cppType, memLimitMb, 8),
    [dim1, dim2, cppType, memLimitMb],
  );

  const bitInfo = useMemo(() => analyzeBitwise(expr), [expr]);

  const toggleBit = (bitIndex: number) => {
    const base = bitInfo.valid ? bitInfo.uint32 : 0n;
    const next = base ^ (1n << BigInt(bitIndex));
    setExpr(next.toString());
  };

  const memBarPct = Math.min(100, Math.round(memEst.limitRatio * 100));
  const memStatusCls =
    memEst.globalVerdict === 'mle'
      ? 'status-err'
      : memEst.localStackVerdict === 'overflow'
        ? 'status-warn'
        : 'status-ok';

  const memFillColor =
    memEst.globalVerdict === 'mle'
      ? 'var(--status-err)'
      : memEst.globalVerdict === 'warn'
        ? 'var(--status-warn)'
        : 'var(--accent)';

  return (
    <div className="page-stack page-stack-compact">
      <div className="workbench-grid">
        {/* Complexity Panel */}
        <section className="surface panel-stack" aria-label="时间复杂度反推">
          <div className="section-head section-head-tight">
            <div>
              <h2 className="section-title">时间复杂度反推</h2>
              <p className="section-sub">输入数据规模 n 与时限，判断可行的算法档位</p>
            </div>
          </div>

          <div className="filter-bar">
            {N_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className={`filter-tab mono num${nVal === p.val ? ' active' : ''}`}
                onClick={() => setNVal(p.val)}
              >
                n = {p.label}
              </button>
            ))}
          </div>

          <div className="grid-3">
            <label className="field">
              <span className="field-label">数据规模 n</span>
              <input
                type="number"
                className="input mono num"
                min={1}
                value={nVal}
                onChange={(e) => setNVal(clampIntInput(e.target.value, 1, 1e12, 1))}
              />
            </label>
            <label className="field">
              <span className="field-label">时限 (ms)</span>
              <input
                type="number"
                className="input mono num"
                min={100}
                step={500}
                value={timeMs}
                onChange={(e) => setTimeMs(clampIntInput(e.target.value, 100, 600000, 1000))}
              />
            </label>
            <label className="field">
              <span className="field-label">评测机算力</span>
              <select
                className="select mono num"
                value={opsPerSec}
                onChange={(e) => setOpsPerSec(Number(e.target.value))}
              >
                <option value={5e7}>5×10^7 /s</option>
                <option value={1e8}>1×10^8 /s (O2)</option>
                <option value={3e8}>3×10^8 /s</option>
              </select>
            </label>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>复杂度</th>
                  <th>估算运算量</th>
                  <th>判定</th>
                  <th>常见算法</th>
                </tr>
              </thead>
              <tbody>
                {complexities.map((c) => {
                  const meta = verdictMeta(c.verdict);
                  return (
                    <tr key={c.id}>
                      <td className="mono" style={{ color: 'var(--text-primary)', fontWeight: 500, whiteSpace: 'nowrap' }}>
                        {c.label}
                      </td>
                      <td className="mono num" style={{ whiteSpace: 'nowrap' }}>
                        {c.opsFormatted}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={`status-pill ${meta.cls}`}>
                          <span className="status-dot" />
                          {meta.text}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.examples}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Array Memory & Stack Panel */}
        <section className="surface panel-stack" aria-label="数组内存与局部栈检查">
          <div className="section-head section-head-tight">
            <div>
              <h2 className="section-title">数组空间与 8MB 局部栈检查</h2>
              <p className="section-sub">核算题目内存上限与 macOS 默认 8MB 线程栈风险</p>
            </div>
          </div>

          <div className="filter-bar">
            {MEM_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="filter-tab mono"
                onClick={() => {
                  setDim1(p.d1);
                  setDim2(p.d2);
                  setCppType(p.type);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">第一维长度 N</span>
              <input
                type="number"
                className="input mono num"
                min={1}
                value={dim1}
                onChange={(e) => setDim1(clampIntInput(e.target.value, 1, 1e9, 1))}
              />
            </label>
            <label className="field">
              <span className="field-label">第二维长度 M（一维填 1）</span>
              <input
                type="number"
                className="input mono num"
                min={1}
                value={dim2}
                onChange={(e) => setDim2(clampIntInput(e.target.value, 1, 1e9, 1))}
              />
            </label>
            <label className="field">
              <span className="field-label">元素类型</span>
              <select
                className="select mono"
                value={cppType}
                onChange={(e) => setCppType(e.target.value as CppDataType)}
              >
                {CPP_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.bytes} B)
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">题目内存限制 (MB)</span>
              <select
                className="select mono num"
                value={memLimitMb}
                onChange={(e) => setMemLimitMb(Number(e.target.value))}
              >
                <option value={64}>64 MB</option>
                <option value={128}>128 MB</option>
                <option value={256}>256 MB</option>
                <option value={512}>512 MB</option>
              </select>
            </label>
          </div>

          <div className="grid-2">
            <div className="kpi-tile">
              <div className="kpi-label">占用空间</div>
              <div className="kpi-value num">
                {memEst.mb >= 1 ? `${memEst.mb.toFixed(2)} MB` : `${memEst.kb.toFixed(1)} KB`}
              </div>
              <div className="kpi-sub mono num">
                {memEst.totalElements.toLocaleString('en-US')} 个元素
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">局部栈 (macOS 8MB)</div>
              <div style={{ marginTop: 4 }}>
                <span className={`status-pill ${memStatusCls}`}>
                  <span className="status-dot" />
                  {memEst.globalVerdict === 'mle'
                    ? '超出题目内存 (MLE)'
                    : memEst.localStackVerdict === 'overflow'
                      ? 'main 内必然爆栈'
                      : memEst.localStackVerdict === 'warn'
                        ? '建议放全局区'
                        : '局部 / 全局均安全'}
                </span>
              </div>
              <div className="kpi-sub num">占总限额 {(memEst.limitRatio * 100).toFixed(1)}%</div>
            </div>
          </div>

          {/* Structured SVG capacity bar with 45-degree hatch remainder */}
          <div>
            <div className="field-row" style={{ marginBottom: 8 }}>
              <span className="field-label">题目内存占比</span>
              <span className="mono num" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {memEst.mb.toFixed(2)} / {memLimitMb} MB
              </span>
            </div>
            <svg
              width="100%"
              height="10"
              viewBox="0 0 400 10"
              preserveAspectRatio="none"
              style={{ display: 'block', borderRadius: 5, overflow: 'hidden' }}
              aria-hidden="true"
            >
              <defs>
                <pattern
                  id="memHatch"
                  width="8"
                  height="8"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line x1="0" y1="0" x2="0" y2="8" stroke="var(--text-muted)" strokeWidth="2" strokeOpacity="0.24" />
                </pattern>
              </defs>
              <rect width="400" height="10" rx="5" fill="var(--bg-canvas)" />
              <rect width="400" height="10" rx="5" fill="url(#memHatch)" />
              <rect width={memBarPct * 4} height="10" rx="5" fill={memFillColor} />
            </svg>
          </div>

          <div className="list-row" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {memEst.advice}
          </div>
        </section>
      </div>

      {/* Bitwise & Integer Overflow Workbench */}
      <section className="surface panel-stack" aria-label="整型溢出与 32 位掩码实验">
        <div className="section-head section-head-tight">
          <div>
            <h2 className="section-title">整型溢出与 32 位掩码实验</h2>
            <p className="section-sub">
              支持十进制、0x 十六进制、0b 二进制与位运算表达式，点击位格可实时翻转
            </p>
          </div>
        </div>

        <div className="filter-bar">
          {BIT_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className={`filter-tab mono${expr === p.expr ? ' active' : ''}`}
              onClick={() => setExpr(p.expr)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="oi-bit-expr">
            表达式（支持 + - * / &lt;&lt; &gt;&gt; &amp; | ^ ~ 与括号）
          </label>
          <input
            id="oi-bit-expr"
            type="text"
            className="input mono num"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="例如: (1LL << 31) - 1 或 100000 * 100000"
          />
          {!bitInfo.valid && (
            <span style={{ fontSize: 12, color: 'var(--status-err)' }}>{bitInfo.error}</span>
          )}
        </div>

        <div className="kpi-grid">
          <div className="kpi-tile">
            <div className="kpi-label">数学精确值 (BigInt)</div>
            <div className="kpi-value num" style={{ fontSize: 15, wordBreak: 'break-all' }}>
              {bitInfo.valid ? bitInfo.exact.toString() : '--'}
            </div>
            <div className="kpi-sub">
              {bitInfo.valid && bitInfo.overflowsInt64
                ? '超过 64 位 long long'
                : bitInfo.valid && bitInfo.overflowsInt32
                  ? '超过 32 位 int，需用 long long'
                  : '处于 int32 安全范围'}
            </div>
          </div>

          <div className="kpi-tile">
            <div className="field-row">
              <span className="kpi-label">int32 截断结果</span>
              {bitInfo.valid && bitInfo.overflowsInt32 && (
                <span className="status-pill status-err" style={{ height: 20, fontSize: 11 }}>
                  溢出
                </span>
              )}
            </div>
            <div className="kpi-value num" style={{ fontSize: 15 }}>
              {bitInfo.valid ? bitInfo.int32Signed.toString() : '--'}
            </div>
            <div className="kpi-sub mono num">
              uint32: {bitInfo.valid ? bitInfo.uint32.toString() : '--'}
            </div>
          </div>

          <div className="kpi-tile">
            <div className="kpi-label">十六进制 / 八进制 (32 位)</div>
            <div className="kpi-value num" style={{ fontSize: 15 }}>
              {bitInfo.hex32}
            </div>
            <div className="kpi-sub mono num">oct: 0{bitInfo.oct32}</div>
          </div>

          <div className="kpi-tile">
            <div className="kpi-label">位特征 (popcount / lowbit)</div>
            <div className="kpi-value num" style={{ fontSize: 15 }}>
              {bitInfo.popcount32} 个 1
            </div>
            <div className="kpi-sub mono num">
              lowbit: {bitInfo.lowbit32.toString()} · MSB:{' '}
              {bitInfo.highestBit32 >= 0 ? bitInfo.highestBit32 : '--'}
            </div>
          </div>
        </div>

        <div className="bit-groups" aria-label="32 位交互掩码格">
          {Array.from({ length: 8 }, (_, groupIdx) => {
            const startOffset = groupIdx * 4;
            return (
              <div key={groupIdx} className="bit-nibble">
                {[0, 1, 2, 3].map((inner) => {
                  const arrPos = startOffset + inner;
                  const bitIndex = 31 - arrPos;
                  const isOn = bitInfo.bits32[arrPos] === 1;
                  return (
                    <button
                      key={bitIndex}
                      type="button"
                      className={`bit-cell${isOn ? ' on' : ''}`}
                      onClick={() => toggleBit(bitIndex)}
                      title={`点击翻转第 ${bitIndex} 位 (2^${bitIndex})`}
                    >
                      <span>{isOn ? 1 : 0}</span>
                      <span className="bit-idx">{bitIndex}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
