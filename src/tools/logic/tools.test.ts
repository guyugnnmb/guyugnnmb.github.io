import { describe, expect, it } from 'vitest';
import {
  analyzeBitwise,
  estimateArrayMemory,
  evaluateComplexities,
  parseBigIntExpression,
} from './oiCalc';

describe('OI / C++ calculator engine', () => {
  it('flags O(n^2) as TLE and O(n log n) as safe at n=1e5, 1s', () => {
    const evals = evaluateComplexities(100_000, 1000);
    const byId = Object.fromEntries(evals.map((e) => [e.id, e]));
    expect(byId.Onlogn.verdict).toBe('safe');
    expect(byId.On2.verdict).toBe('tle');
  });

  it('catches macOS 8MB local stack overflow for bool vis[1e8]', () => {
    const est = estimateArrayMemory(100_000_000, 1, 'bool', 256, 8);
    expect(est.globalVerdict).toBe('safe');
    expect(est.localStackVerdict).toBe('overflow');
    expect(est.mb).toBeCloseTo(95.37, 1);
  });

  it('detects 1 << 31 signed int32 overflow and computes bit properties', () => {
    const res = analyzeBitwise('1 << 31');
    expect(res.valid).toBe(true);
    expect(res.exact).toBe(2147483648n);
    expect(res.overflowsInt32).toBe(true);
    expect(res.int32Signed).toBe(-2147483648n);
    expect(res.popcount32).toBe(1);
    expect(res.highestBit32).toBe(31);
    expect(res.hex32).toBe('0x80000000');
  });

  it('evaluates (1LL << 31) - 1 and 100000 * 100000 accurately via BigInt', () => {
    const max32 = analyzeBitwise('(1LL << 31) - 1');
    expect(max32.exact).toBe(2147483647n);
    expect(max32.overflowsInt32).toBe(false);
    expect(max32.popcount32).toBe(31);

    const prod = analyzeBitwise('100000 * 100000');
    expect(prod.exact).toBe(10000000000n);
    expect(prod.overflowsInt32).toBe(true);
    expect(prod.overflowsInt64).toBe(false);
  });

  it('rejects division by zero cleanly', () => {
    const r = parseBigIntExpression('10 / 0');
    expect(r.ok).toBe(false);
  });

  it('handles extreme NaN/Infinity/negative inputs without leaking NaN or freezing', () => {
    const evals = evaluateComplexities(Number.NaN, -100, Number.POSITIVE_INFINITY);
    for (const row of evals) {
      expect(row.opsFormatted).not.toContain('NaN');
    }

    const mem = estimateArrayMemory(Number.NaN, Number.POSITIVE_INFINITY, 'long_long', 0, -4);
    expect(Number.isFinite(mem.mb)).toBe(true);
    expect(Number.isFinite(mem.limitRatio)).toBe(true);
    expect(mem.advice).not.toContain('NaN');

    const hugeShift = parseBigIntExpression('1 << 128 << 128 << 128 << 128 << 128');
    expect(hugeShift.ok).toBe(false);
    const overlong = parseBigIntExpression('1+'.repeat(200) + '1');
    expect(overlong.ok).toBe(false);
  });
});
