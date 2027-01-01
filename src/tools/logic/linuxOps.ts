export interface PermTriplet {
  r: boolean;
  w: boolean;
  x: boolean;
}

export interface LinuxPermissions {
  owner: PermTriplet;
  group: PermTriplet;
  other: PermTriplet;
  setuid: boolean;
  setgid: boolean;
  sticky: boolean;
  isDir: boolean;
}

export interface ChmodSummary {
  octal3: string;
  octal4: string;
  lsString: string;
  symbolicArgs: string;
  command: string;
  notes: string[];
}

function tripletToDigit(t: PermTriplet): number {
  return (t.r ? 4 : 0) + (t.w ? 2 : 0) + (t.x ? 1 : 0);
}

function digitToTriplet(d: number): PermTriplet {
  return {
    r: Boolean(d & 4),
    w: Boolean(d & 2),
    x: Boolean(d & 1),
  };
}

export function formatChmod(perms: LinuxPermissions, targetPath = '/path/to/file'): ChmodSummary {
  const special = (perms.setuid ? 4 : 0) + (perms.setgid ? 2 : 0) + (perms.sticky ? 1 : 0);
  const u = tripletToDigit(perms.owner);
  const g = tripletToDigit(perms.group);
  const o = tripletToDigit(perms.other);

  const octal3 = `${u}${g}${o}`;
  const octal4 = `${special}${u}${g}${o}`;

  const uExec = perms.setuid ? (perms.owner.x ? 's' : 'S') : perms.owner.x ? 'x' : '-';
  const gExec = perms.setgid ? (perms.group.x ? 's' : 'S') : perms.group.x ? 'x' : '-';
  const oExec = perms.sticky ? (perms.other.x ? 't' : 'T') : perms.other.x ? 'x' : '-';

  const prefix = perms.isDir ? 'd' : '-';
  const lsString =
    prefix +
    (perms.owner.r ? 'r' : '-') +
    (perms.owner.w ? 'w' : '-') +
    uExec +
    (perms.group.r ? 'r' : '-') +
    (perms.group.w ? 'w' : '-') +
    gExec +
    (perms.other.r ? 'r' : '-') +
    (perms.other.w ? 'w' : '-') +
    oExec;

  const symPart = (t: PermTriplet) =>
    `${t.r ? 'r' : ''}${t.w ? 'w' : ''}${t.x ? 'x' : ''}`;
  const parts = [`u=${symPart(perms.owner)}`, `g=${symPart(perms.group)}`, `o=${symPart(perms.other)}`];
  if (perms.setuid) parts.push('u+s');
  if (perms.setgid) parts.push('g+s');
  if (perms.sticky) parts.push('+t');
  const symbolicArgs = parts.join(',');

  const octalForCmd = special === 0 ? octal3 : octal4;
  const trimmedPath = targetPath.trim() || 'file';
  const safePath = /\s/.test(trimmedPath)
    ? `'${trimmedPath.replace(/'/g, "'\\''")}'`
    : trimmedPath;
  const command = `chmod ${octalForCmd} ${safePath}`;

  const notes: string[] = [];
  if (perms.sticky) {
    notes.push(
      perms.other.x
        ? '粘滞位 t：公共目录（如 /tmp）下，即便全员可写，也只有文件所有者或 root 能删除/重命名自己的文件。'
        : '大写 T 表示设置了粘滞位但其他人缺少 x 执行权限，通常公共目录需要同时保留 o+x。',
    );
  }
  if (perms.setuid) {
    notes.push(
      perms.owner.x
        ? 'SUID (s)：普通用户运行该可执行文件时，进程有效 UID 临时提升为文件所有者（如 /usr/bin/passwd）。'
        : '大写 S 表示设了 SUID 但所有者没有 x 权限，对可执行文件通常无效。',
    );
  }
  if (perms.setgid) {
    notes.push(
      perms.isDir
        ? '目录 SGID (s)：在该目录下新建的文件会自动继承目录所属组，常用于团队共享目录。'
        : '文件 SGID (s)：运行时进程有效 GID 临时切换为文件所属组。',
    );
  }
  if (perms.other.w && !perms.sticky) {
    notes.push('注意：其他用户 (other) 拥有写权限且未开启粘滞位，生产环境应避免 777 / 666。');
  }
  if (octal4 === '0600') {
    notes.push('私密文件标准权限（如 ~/.ssh/id_ed25519、API 凭据文件），仅所有者可读写。');
  }

  return { octal3, octal4, lsString, symbolicArgs, command, notes };
}

export function parseOctalMode(raw: string, isDir = false): LinuxPermissions | null {
  const cleaned = raw.trim();
  if (!/^[0-7]{3,4}$/.test(cleaned)) return null;
  const padded = cleaned.length === 3 ? `0${cleaned}` : cleaned;
  const s = Number(padded[0]);
  const u = Number(padded[1]);
  const g = Number(padded[2]);
  const o = Number(padded[3]);
  return {
    owner: digitToTriplet(u),
    group: digitToTriplet(g),
    other: digitToTriplet(o),
    setuid: Boolean(s & 4),
    setgid: Boolean(s & 2),
    sticky: Boolean(s & 1),
    isDir,
  };
}

// ---------------- 5-Field Cron Parser & Next Runs ----------------

export interface ParsedCronField {
  values: Set<number>;
  isWildcard: boolean;
}

export interface CronParseResult {
  valid: boolean;
  error?: string;
  normalized: string;
  summary: string;
  minute: ParsedCronField;
  hour: ParsedCronField;
  dom: ParsedCronField;
  month: ParsedCronField;
  dow: ParsedCronField;
}

const MONTH_NAMES: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

const DOW_NAMES: Record<string, number> = {
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const DOW_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function parseCronField(
  raw: string,
  min: number,
  max: number,
  nameMap?: Record<string, number>,
  wrapSevenToZero = false,
): { ok: true; field: ParsedCronField } | { ok: false; error: string } {
  const token = raw.trim().toUpperCase();
  if (!token) return { ok: false, error: '字段不能为空' };

  const values = new Set<number>();
  const isWildcard = token === '*';

  const resolveNum = (part: string): number | null => {
    if (nameMap && part in nameMap) return nameMap[part];
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (wrapSevenToZero && n === 7) return 7;
    if (n < min || n > max) return null;
    return n;
  };

  for (const segment of token.split(',')) {
    const seg = segment.trim();
    if (!seg) return { ok: false, error: `空片段 "${raw}"` };
    const slashParts = seg.split('/');
    if (slashParts.length > 2) return { ok: false, error: `步长语法错误 "${seg}"` };

    const rangeExpr = slashParts[0];
    let step = 1;
    if (slashParts.length === 2) {
      if (!/^\d+$/.test(slashParts[1])) return { ok: false, error: `非法步长 "${slashParts[1]}"` };
      step = Number(slashParts[1]);
      if (step <= 0) return { ok: false, error: '步长必须大于 0' };
    }

    let start = min;
    let end = max;
    if (rangeExpr === '*') {
      start = min;
      end = max;
    } else if (rangeExpr.includes('-')) {
      const bounds = rangeExpr.split('-');
      if (bounds.length !== 2) return { ok: false, error: `非法区间 "${rangeExpr}"` };
      const a = resolveNum(bounds[0]);
      const b = resolveNum(bounds[1]);
      if (a === null || b === null) return { ok: false, error: `数值越界 "${rangeExpr}"` };
      if (wrapSevenToZero && a === 7 && b === 7) {
        start = 0;
        end = 0;
      } else {
        const normA = wrapSevenToZero && a === 7 ? 0 : a;
        const normB = wrapSevenToZero && b === 7 ? 7 : b;
        if (normA > normB) return { ok: false, error: `区间起点大于终点 "${rangeExpr}"` };
        start = normA;
        end = normB;
      }
    } else {
      const single = resolveNum(rangeExpr);
      if (single === null) return { ok: false, error: `非法值 "${rangeExpr}"` };
      start = single;
      end = slashParts.length === 2 ? max : single;
    }

    for (let v = start; v <= end; v += step) {
      values.add(wrapSevenToZero && v === 7 ? 0 : v);
    }
  }

  if (values.size === 0) return { ok: false, error: `字段 "${raw}" 无有效取值` };
  return { ok: true, field: { values, isWildcard } };
}

function describeCron(parts: string[], m: ParsedCronField, h: ParsedCronField, dom: ParsedCronField, mon: ParsedCronField, dow: ParsedCronField): string {
  const segs: string[] = [];

  if (!mon.isWildcard) {
    const ms = [...mon.values].sort((a, b) => a - b);
    segs.push(`${ms.join('、')} 月`);
  }

  if (!dow.isWildcard && !dom.isWildcard) {
    const ds = [...dom.values].sort((a, b) => a - b).join('、');
    const ws = [...dow.values].sort((a, b) => a - b).map((d) => DOW_CN[d]).join('、');
    segs.push(`每月 ${ds} 日或${ws}`);
  } else if (!dow.isWildcard) {
    const ws = [...dow.values].sort((a, b) => a - b);
    if (ws.join(',') === '1,2,3,4,5') segs.push('工作日（周一到周五）');
    else if (ws.join(',') === '0,6') segs.push('周末（周六、周日）');
    else segs.push(`每${ws.map((d) => DOW_CN[d]).join('、')}`);
  } else if (!dom.isWildcard) {
    const ds = [...dom.values].sort((a, b) => a - b);
    segs.push(`每月 ${ds.join('、')} 日`);
  } else if (mon.isWildcard) {
    segs.push('每天');
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  if (parts[0] === '*' && parts[1] === '*') {
    segs.push('每分钟');
  } else if (parts[0].startsWith('*/') && parts[1] === '*') {
    segs.push(`每隔 ${parts[0].slice(2)} 分钟`);
  } else if (h.isWildcard && m.values.size === 1) {
    segs.push(`每小时第 ${pad([...m.values][0])} 分`);
  } else if (h.values.size <= 4 && m.values.size <= 4) {
    const times: string[] = [];
    for (const hh of [...h.values].sort((a, b) => a - b)) {
      for (const mm of [...m.values].sort((a, b) => a - b)) {
        times.push(`${pad(hh)}:${pad(mm)}`);
      }
    }
    segs.push(times.join('、'));
  } else {
    const hDesc = h.isWildcard ? '每小时' : `${[...h.values].sort((a, b) => a - b).join(',')} 点`;
    const mDesc = m.isWildcard ? '每分钟' : `第 ${[...m.values].sort((a, b) => a - b).join(',')} 分`;
    segs.push(`${hDesc} ${mDesc}`);
  }

  return `${segs.join(' ')} 触发`;
}

export function parseCron(expr: string): CronParseResult {
  const empty: ParsedCronField = { values: new Set(), isWildcard: false };
  const trimmed = expr.trim();
  if (!trimmed) {
    return { valid: false, error: '请输入 5 段 Cron 表达式', normalized: '', summary: '', minute: empty, hour: empty, dom: empty, month: empty, dow: empty };
  }
  if (trimmed.length > 200) {
    return { valid: false, error: 'Cron 表达式过长（上限 200 字符）', normalized: '', summary: '', minute: empty, hour: empty, dom: empty, month: empty, dow: empty };
  }

  const expanded = MACROS[trimmed.toLowerCase()] ?? trimmed;
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    return {
      valid: false,
      error: `标准 Unix Cron 需 5 个字段（分 时 日 月 周），当前为 ${parts.length} 个`,
      normalized: expanded,
      summary: '',
      minute: empty, hour: empty, dom: empty, month: empty, dow: empty,
    };
  }

  const fMin = parseCronField(parts[0], 0, 59);
  if (!fMin.ok) return { valid: false, error: `分钟段: ${fMin.error}`, normalized: expanded, summary: '', minute: empty, hour: empty, dom: empty, month: empty, dow: empty };

  const fHour = parseCronField(parts[1], 0, 23);
  if (!fHour.ok) return { valid: false, error: `小时段: ${fHour.error}`, normalized: expanded, summary: '', minute: empty, hour: empty, dom: empty, month: empty, dow: empty };

  const fDom = parseCronField(parts[2], 1, 31);
  if (!fDom.ok) return { valid: false, error: `日期段: ${fDom.error}`, normalized: expanded, summary: '', minute: empty, hour: empty, dom: empty, month: empty, dow: empty };

  const fMon = parseCronField(parts[3], 1, 12, MONTH_NAMES);
  if (!fMon.ok) return { valid: false, error: `月份段: ${fMon.error}`, normalized: expanded, summary: '', minute: empty, hour: empty, dom: empty, month: empty, dow: empty };

  const fDow = parseCronField(parts[4], 0, 6, DOW_NAMES, true);
  if (!fDow.ok) return { valid: false, error: `星期段: ${fDow.error}`, normalized: expanded, summary: '', minute: empty, hour: empty, dom: empty, month: empty, dow: empty };

  const summary = describeCron(parts, fMin.field, fHour.field, fDom.field, fMon.field, fDow.field);

  return {
    valid: true,
    normalized: expanded,
    summary,
    minute: fMin.field,
    hour: fHour.field,
    dom: fDom.field,
    month: fMon.field,
    dow: fDow.field,
  };
}

function dayMatches(parsed: CronParseResult, dom: number, dow: number): boolean {
  const domOk = parsed.dom.values.has(dom);
  const dowOk = parsed.dow.values.has(dow);
  if (!parsed.dom.isWildcard && !parsed.dow.isWildcard) {
    return domOk || dowOk;
  }
  return domOk && dowOk;
}

export function getNextCronRuns(expr: string, count = 5, fromDate = new Date()): Date[] {
  const parsed = parseCron(expr);
  if (!parsed.valid) return [];

  const results: Date[] = [];
  const cursor = new Date(fromDate.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const maxYear = cursor.getFullYear() + 5;
  let guard = 0;

  while (results.length < count && cursor.getFullYear() <= maxYear && guard < 200000) {
    guard++;
    const mon = cursor.getMonth() + 1;
    if (!parsed.month.values.has(mon)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    if (!dayMatches(parsed, cursor.getDate(), cursor.getDay())) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    if (!parsed.hour.values.has(cursor.getHours())) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      continue;
    }

    if (!parsed.minute.values.has(cursor.getMinutes())) {
      cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
      continue;
    }

    results.push(new Date(cursor.getTime()));
    cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
  }

  return results;
}
