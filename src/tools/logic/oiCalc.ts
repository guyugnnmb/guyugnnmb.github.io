export type Verdict = 'safe' | 'tight' | 'tle';

export interface ComplexityEval {
  id: string;
  label: string;
  ops: number;
  opsFormatted: string;
  ratio: number;
  verdict: Verdict;
  examples: string;
}

export type CppDataType =
  | 'bool'
  | 'int'
  | 'long_long'
  | 'double'
  | 'pair_int'
  | 'pair_ll';

export interface CppTypeSpec {
  id: CppDataType;
  label: string;
  bytes: number;
}

export const CPP_TYPES: CppTypeSpec[] = [
  { id: 'bool', label: 'bool / char', bytes: 1 },
  { id: 'int', label: 'int / float', bytes: 4 },
  { id: 'long_long', label: 'long long', bytes: 8 },
  { id: 'double', label: 'double', bytes: 8 },
  { id: 'pair_int', label: 'pair<int, int>', bytes: 8 },
  { id: 'pair_ll', label: 'pair<ll, ll>', bytes: 16 },
];

export interface MemoryEstimate {
  totalElements: number;
  bytes: number;
  kb: number;
  mb: number;
  limitRatio: number;
  globalVerdict: 'safe' | 'warn' | 'mle';
  localStackVerdict: 'safe' | 'warn' | 'overflow';
  advice: string;
}

export interface BitwiseAnalysis {
  valid: boolean;
  error?: string;
  rawInput: string;
  exact: bigint;
  int32Signed: bigint;
  uint32: bigint;
  int64Signed: bigint;
  overflowsInt32: boolean;
  overflowsInt64: boolean;
  bits32: number[]; // MSB (bit 31) -> LSB (bit 0)
  popcount32: number;
  lowbit32: bigint;
  highestBit32: number;
  hex32: string;
  bin32: string;
  oct32: string;
}

export const INT32_MAX = 2147483647n;
export const INT32_MIN = -2147483648n;
export const INT64_MAX = 9223372036854775807n;
export const INT64_MIN = -9223372036854775808n;

export function formatOps(ops: number): string {
  if (Number.isNaN(ops) || ops < 0) return '0';
  if (!Number.isFinite(ops) || ops > 1e18) return '> 10^18';
  if (ops < 1000) return String(Math.round(ops));
  if (ops < 1e6) return `${(ops / 1e3).toFixed(ops < 1e4 ? 2 : 1)} × 10^3`;
  const exp = Math.floor(Math.log10(ops));
  const mantissa = ops / 10 ** exp;
  return `${mantissa.toFixed(2)} × 10^${exp}`;
}

function safePositiveNum(value: number, fallback: number, max: number): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(max, value);
}

function factorialApprox(n: number): number {
  if (n <= 1) return 1;
  if (n > 20) return Number.POSITIVE_INFINITY;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export function evaluateComplexities(
  n: number,
  timeLimitMs = 1000,
  opsPerSec = 1e8,
): ComplexityEval[] {
  const safeN = Math.max(1, Math.floor(safePositiveNum(n, 1, 1e12)));
  const safeTimeMs = safePositiveNum(timeLimitMs, 1000, 1e7);
  const safeOpsPerSec = safePositiveNum(opsPerSec, 1e8, 1e12);
  const budget = Math.max(1, (safeTimeMs / 1000) * safeOpsPerSec);
  const log2n = Math.max(1, Math.log2(safeN));

  const defs: Array<{ id: string; label: string; calc: () => number; examples: string }> = [
    { id: 'O1', label: 'O(1)', calc: () => 1, examples: '公式推算 / 哈希查询 / 差分单点改' },
    { id: 'Ologn', label: 'O(log n)', calc: () => log2n, examples: '二分 / 快速幂 / GCD / 倍增' },
    { id: 'Osqrt', label: 'O(sqrt(n))', calc: () => Math.sqrt(safeN), examples: '试除质因数 / 数论分块' },
    { id: 'On', label: 'O(n)', calc: () => safeN, examples: '双指针 / 单调栈 / 单调队列 / 线性筛' },
    { id: 'Onlogn', label: 'O(n log n)', calc: () => safeN * log2n, examples: '排序 / 二分答案 / Dijkstra / 线段树' },
    { id: 'Onsqrt', label: 'O(n sqrt(n))', calc: () => safeN * Math.sqrt(safeN), examples: '分块 / 莫队' },
    { id: 'On2', label: 'O(n^2)', calc: () => safeN * safeN, examples: '二维前缀和 / 区间 DP / 朴素背包' },
    { id: 'On3', label: 'O(n^3)', calc: () => safeN * safeN * safeN, examples: 'Floyd / 矩阵乘法 / 三重 DP' },
    { id: 'O2n', label: 'O(2^n)', calc: () => (safeN > 60 ? Infinity : 2 ** safeN), examples: '状压 DP / 子集枚举 / 折半搜索' },
    { id: 'Onfact', label: 'O(n!)', calc: () => factorialApprox(safeN), examples: '全排列暴力 / 小图 DFS 回溯' },
  ];

  return defs.map((d) => {
    const ops = d.calc();
    const ratio = Number.isFinite(ops) ? ops / budget : Number.POSITIVE_INFINITY;
    let verdict: Verdict = 'tle';
    if (ratio <= 0.45) verdict = 'safe';
    else if (ratio <= 1.35) verdict = 'tight';
    return {
      id: d.id,
      label: d.label,
      ops,
      opsFormatted: formatOps(ops),
      ratio,
      verdict,
      examples: d.examples,
    };
  });
}

export function estimateArrayMemory(
  dim1: number,
  dim2: number,
  typeId: CppDataType,
  memoryLimitMb = 256,
  stackLimitMb = 8,
): MemoryEstimate {
  const spec = CPP_TYPES.find((t) => t.id === typeId) ?? CPP_TYPES[1];
  const d1 = Math.max(1, Math.floor(safePositiveNum(dim1, 1, 1e9)));
  const d2 = Math.max(1, Math.floor(safePositiveNum(dim2, 1, 1e9)));
  const safeMemLimit = safePositiveNum(memoryLimitMb, 256, 1e6);
  const safeStackLimit = safePositiveNum(stackLimitMb, 8, 1e5);

  const rawElements = d1 * d2;
  const totalElements = Number.isFinite(rawElements) ? Math.min(rawElements, 1e15) : 1e15;
  const bytes = totalElements * spec.bytes;
  const kb = bytes / 1024;
  const mb = bytes / (1024 * 1024);
  const limitRatio = mb / safeMemLimit;

  let globalVerdict: MemoryEstimate['globalVerdict'] = 'safe';
  if (mb > safeMemLimit * 0.92) globalVerdict = 'mle';
  else if (mb > safeMemLimit * 0.65) globalVerdict = 'warn';

  let localStackVerdict: MemoryEstimate['localStackVerdict'] = 'safe';
  if (mb >= safeStackLimit * 0.85) localStackVerdict = 'overflow';
  else if (mb >= safeStackLimit * 0.4) localStackVerdict = 'warn';

  let advice = '全局区与函数局部区均可安全分配。';
  if (globalVerdict === 'mle') {
    advice = `超过 ${safeMemLimit} MB 题目上限，需滚动数组降维、改用 int/bool 或压缩状态。`;
  } else if (localStackVerdict === 'overflow') {
    advice = `约 ${mb.toFixed(2)} MB，超过 macOS 默认 ${safeStackLimit} MB 栈上限——必须声明为全局变量或改用 vector，放 main 里会直接段错误。`;
  } else if (localStackVerdict === 'warn') {
    advice = '体积接近局部栈警戒线，建议放到全局区或使用 std::vector。';
  }

  return {
    totalElements,
    bytes,
    kb,
    mb,
    limitRatio,
    globalVerdict,
    localStackVerdict,
    advice,
  };
}

function parseSingleAtom(raw: string): bigint | null {
  const cleaned = raw.trim().replace(/_/g, '').replace(/(ull|llu|ll|ul|lu|u|l)$/i, '');
  if (!cleaned) return null;
  if (/^[+-]?0x[0-9a-f]+$/i.test(cleaned)) {
    const neg = cleaned.startsWith('-');
    const body = cleaned.replace(/^[+-]/, '');
    return neg ? -BigInt(body) : BigInt(body);
  }
  if (/^[+-]?0b[01]+$/i.test(cleaned)) {
    const neg = cleaned.startsWith('-');
    const body = cleaned.replace(/^[+-]/, '');
    return neg ? -BigInt(body) : BigInt(body);
  }
  if (/^[+-]?\d+$/.test(cleaned)) {
    return BigInt(cleaned);
  }
  return null;
}

/**
 * Safely evaluates simple integer expressions commonly tested in OI:
 * decimals, hex (0x...), binary (0b...), shifts (1 << 31),
 * arithmetic (+, -, *, /), parentheses, and bitwise (&, |, ^).
 */
const MAX_BIGINT_ABS = 1n << 512n;

function assertSafeMagnitude(v: bigint): bigint {
  if (v > MAX_BIGINT_ABS || v < -MAX_BIGINT_ABS) {
    throw new Error('中间结果超出 512 位安全范围');
  }
  return v;
}

export function parseBigIntExpression(input: string): { ok: true; value: bigint } | { ok: false; error: string } {
  const src = input.trim();
  if (!src) return { ok: false, error: '请输入整数或表达式' };
  if (src.length > 256) return { ok: false, error: '表达式过长（上限 256 字符）' };

  const tokens: string[] = [];
  const regex = /\s*(<<|>>|[()+\-*/&|^~]|0x[0-9a-fA-F_]+[uUlL]*|0b[01_]+[uUlL]*|\d[\d_]*[uUlL]*)\s*/y;
  let pos = 0;
  while (pos < src.length) {
    regex.lastIndex = pos;
    const match = regex.exec(src);
    if (!match) {
      return { ok: false, error: `无法识别位置 ${pos + 1} 附近的字符` };
    }
    tokens.push(match[1]);
    pos = regex.lastIndex;
  }

  let idx = 0;
  const peek = () => tokens[idx];
  const consume = () => tokens[idx++];

  function parseBitOr(): bigint {
    let left = parseBitXor();
    while (peek() === '|') {
      consume();
      left = left | parseBitXor();
    }
    return left;
  }

  function parseBitXor(): bigint {
    let left = parseBitAnd();
    while (peek() === '^') {
      consume();
      left = left ^ parseBitAnd();
    }
    return left;
  }

  function parseBitAnd(): bigint {
    let left = parseShift();
    while (peek() === '&') {
      consume();
      left = left & parseShift();
    }
    return left;
  }

  function parseShift(): bigint {
    let left = parseAddSub();
    while (peek() === '<<' || peek() === '>>') {
      const op = consume();
      const right = parseAddSub();
      if (right < 0n || right > 128n) {
        throw new Error('位移位数请控制在 0 到 128 之间');
      }
      left = assertSafeMagnitude(op === '<<' ? left << right : left >> right);
    }
    return left;
  }

  function parseAddSub(): bigint {
    let left = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): bigint {
    let left = parseUnary();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseUnary();
      if (op === '/') {
        if (right === 0n) throw new Error('除数不能为 0');
        left = left / right;
      } else {
        left = assertSafeMagnitude(left * right);
      }
    }
    return left;
  }

  function parseUnary(): bigint {
    const t = peek();
    if (t === '+') {
      consume();
      return parseUnary();
    }
    if (t === '-') {
      consume();
      return -parseUnary();
    }
    if (t === '~') {
      consume();
      return ~parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): bigint {
    const t = peek();
    if (t === '(') {
      consume();
      const val = parseBitOr();
      if (consume() !== ')') throw new Error('括号未闭合');
      return val;
    }
    if (!t) throw new Error('表达式不完整');
    consume();
    const atom = parseSingleAtom(t);
    if (atom === null) throw new Error(`无效数值: ${t}`);
    return atom;
  }

  try {
    const value = parseBitOr();
    if (idx < tokens.length) {
      return { ok: false, error: `多余的符号: ${tokens[idx]}` };
    }
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '表达式解析失败' };
  }
}

export function analyzeBitwise(input: string): BitwiseAnalysis {
  const parsed = parseBigIntExpression(input);
  if (!parsed.ok) {
    return {
      valid: false,
      error: parsed.error,
      rawInput: input,
      exact: 0n,
      int32Signed: 0n,
      uint32: 0n,
      int64Signed: 0n,
      overflowsInt32: false,
      overflowsInt64: false,
      bits32: Array(32).fill(0),
      popcount32: 0,
      lowbit32: 0n,
      highestBit32: -1,
      hex32: '0x00000000',
      bin32: '0'.repeat(32),
      oct32: '0',
    };
  }

  const exact = parsed.value;
  const uint32 = BigInt.asUintN(32, exact);
  const int32Signed = BigInt.asIntN(32, exact);
  const int64Signed = BigInt.asIntN(64, exact);
  const overflowsInt32 = exact > INT32_MAX || exact < INT32_MIN;
  const overflowsInt64 = exact > INT64_MAX || exact < INT64_MIN;

  const bits32: number[] = [];
  let popcount32 = 0;
  let highestBit32 = -1;
  for (let bit = 31; bit >= 0; bit--) {
    const v = Number((uint32 >> BigInt(bit)) & 1n);
    bits32.push(v);
    if (v === 1) {
      popcount32++;
      if (highestBit32 === -1) highestBit32 = bit;
    }
  }

  const lowbit32 = uint32 === 0n ? 0n : uint32 & (~uint32 + 1n);
  const hex32 = '0x' + uint32.toString(16).toUpperCase().padStart(8, '0');
  const bin32 = uint32.toString(2).padStart(32, '0');
  const oct32 = uint32.toString(8);

  return {
    valid: true,
    rawInput: input,
    exact,
    int32Signed,
    uint32,
    int64Signed,
    overflowsInt32,
    overflowsInt64,
    bits32,
    popcount32,
    lowbit32,
    highestBit32,
    hex32,
    bin32,
    oct32,
  };
}
