import { describe, expect, it } from 'vitest';
import {
  analyzeBitwise,
  estimateArrayMemory,
  evaluateComplexities,
  parseBigIntExpression,
} from './oiCalc';
import { formatChmod, getNextCronRuns, parseCron, parseOctalMode } from './linuxOps';
import { computeRecoveryPct, simulateQuant } from './quantMath';
import { evaluateWcagContrast, hexToRgb, normalizeHex, rankNordForegrounds } from './nordColor';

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

describe('Linux Ops chmod & Cron engine', () => {
  it('renders /tmp 1777 sticky bit accurately', () => {
    const mode = parseOctalMode('1777', true);
    expect(mode).not.toBeNull();
    const out = formatChmod(mode!, '/tmp');
    expect(out.lsString).toBe('drwxrwxrwt');
    expect(out.octal4).toBe('1777');
    expect(out.command).toBe('chmod 1777 /tmp');
  });

  it('renders uppercase T when sticky bit lacks other-execute', () => {
    const mode = parseOctalMode('1776', true)!;
    expect(formatChmod(mode).lsString).toBe('drwxrwxrwT');
  });

  it('renders 0600 private key file permissions', () => {
    const mode = parseOctalMode('600', false)!;
    const out = formatChmod(mode, '~/.ssh/id_ed25519');
    expect(out.lsString).toBe('-rw-------');
    expect(out.command).toBe('chmod 600 ~/.ssh/id_ed25519');
  });

  it('parses A-share weekday 15:10 cron and predicts 5 future weekday runs', () => {
    const parsed = parseCron('10 15 * * 1-5');
    expect(parsed.valid).toBe(true);
    expect(parsed.summary).toContain('15:10');

    // Start Friday 2026-12-25 15:00 local time
    const start = new Date(2026, 11, 25, 15, 0, 0);
    const runs = getNextCronRuns('10 15 * * 1-5', 5, start);
    expect(runs).toHaveLength(5);
    expect(runs[0].getDate()).toBe(25);
    expect(runs[0].getHours()).toBe(15);
    expect(runs[0].getMinutes()).toBe(10);
    // Next run skips Saturday (26) and Sunday (27) -> Monday (28)
    expect(runs[1].getDate()).toBe(28);
    expect(runs[1].getDay()).toBe(1);
  });

  it('supports Sunday as 7, fixes 7-7 range, quotes spaced paths, and rejects overlong cron', () => {
    expect(parseCron('0 9 * * 7').dow.values.has(0)).toBe(true);
    const sunRange = parseCron('0 9 * * 7-7');
    expect(sunRange.valid).toBe(true);
    expect([...sunRange.dow.values]).toEqual([0]);

    expect(parseCron('@daily').normalized).toBe('0 0 * * *');
    expect(parseCron('bad cron').valid).toBe(false);
    expect(parseCron('* '.repeat(120)).valid).toBe(false);

    const mode = parseOctalMode('755', false)!;
    expect(formatChmod(mode, 'my deploy script.sh').command).toBe("chmod 755 'my deploy script.sh'");
    expect(formatChmod(mode, '   ').command).toBe('chmod 755 file');
  });
});

describe('Quant compounding & drawdown engine', () => {
  it('computes exact drawdown recovery percentages', () => {
    expect(computeRecoveryPct(20)).toBeCloseTo(25, 4);
    expect(computeRecoveryPct(50)).toBeCloseTo(100, 4);
    expect(computeRecoveryPct(80)).toBeCloseTo(400, 4);
  });

  it('shows fee drag reducing net equity below gross equity', () => {
    const res = simulateQuant({
      initialCapital: 10000,
      winRatePct: 55,
      avgWinPct: 3.0,
      avgLossPct: 2.0,
      feeRoundTripPct: 0.15,
      positionPct: 50,
      trades: 60,
      seed: 42,
    });
    expect(res.curve).toHaveLength(61);
    expect(res.finalExpectedNet).toBeLessThan(res.finalExpectedGross);
    expect(res.feeDragCapital).toBeGreaterThan(0);
    expect(res.kellyFullPct).toBeGreaterThan(0);
    expect(res.kellyHalfPct).toBeCloseTo(res.kellyFullPct / 2, 4);
  });

  it('guards against NaN/Infinity/zero inputs without RangeError or NaN leakage', () => {
    expect(computeRecoveryPct(Number.NaN)).toBe(0);
    expect(computeRecoveryPct(Number.POSITIVE_INFINITY)).toBe(0);
    expect(computeRecoveryPct(-20)).toBe(0);

    const res = simulateQuant({
      initialCapital: Number.NaN,
      winRatePct: Number.POSITIVE_INFINITY,
      avgWinPct: Number.NaN,
      avgLossPct: -5,
      feeRoundTripPct: Number.NaN,
      positionPct: 0,
      trades: Number.NaN,
      seed: Number.NaN,
    });
    expect(res.curve.length).toBeGreaterThan(5);
    expect(Number.isFinite(res.expectancyNetPct)).toBe(true);
    expect(Number.isFinite(res.finalExpectedNet)).toBe(true);
    expect(Number.isFinite(res.simMaxDrawdownPct)).toBe(true);
  });
});

describe('Nord color & WCAG contrast engine', () => {
  it('normalizes 3-digit and 6-digit hex codes', () => {
    expect(normalizeHex('2e3440')).toBe('#2E3440');
    expect(normalizeHex('#fff')).toBe('#FFFFFF');
    expect(normalizeHex('zzzzzz')).toBeNull();
    expect(hexToRgb('#88C0D0')).toEqual({ r: 136, g: 192, b: 208 });
  });

  it('computes exact WCAG 2.1 contrast ratios', () => {
    const bw = evaluateWcagContrast('#FFFFFF', '#000000');
    expect(bw.ratio).toBeCloseTo(21, 2);
    expect(bw.grade).toBe('AAA');

    // Nord4 (#D8DEE9) on Nord0 (#2E3440) is strongly legible (AAA ~ 9.6)
    const nordText = evaluateWcagContrast('#D8DEE9', '#2E3440');
    expect(nordText.ratio).toBeGreaterThan(9);
    expect(nordText.aaNormal).toBe(true);
    expect(nordText.aaaNormal).toBe(true);

    // Nord8 (#88C0D0) on Nord0 (#2E3440) passes AA (> 6.0)
    const nordAccent = evaluateWcagContrast('#88C0D0', '#2E3440');
    expect(nordAccent.aaNormal).toBe(true);
  });

  it('ranks foregrounds descending by contrast ratio and handles malformed hex safely', () => {
    const ranked = rankNordForegrounds('#2E3440');
    expect(ranked[0].id).toBe('nord6');
    expect(ranked[0].contrast.ratio).toBeGreaterThan(ranked[1].contrast.ratio);

    const invalid = evaluateWcagContrast('', '#12');
    expect(invalid.valid).toBe(false);
    expect(invalid.ratio).toBe(0);
    expect(invalid.grade).toBe('Fail');
  });
});
