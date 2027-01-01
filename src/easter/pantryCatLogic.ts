export type CatMood = 'dozing' | 'alert' | 'purring' | 'stretch' | 'night_owl';

export interface CatPetOutcome {
  mood: CatMood;
  line: string;
  isNight: boolean;
  isMilestone: boolean;
}

export const REGULAR_PANTRY_LINES: readonly string[] = [
  '茶水间的美式凉了，顺手倒了半杯温水。',
  '耳尖动了一下，算作今日代码审阅通过。',
  '它在机箱出风口边晒暖，呼噜声约 26 Hz。',
  '尾巴轻扫桌面，提醒你活动一下手腕。',
  '键盘敲太快了，它决定在空格键旁监督三分钟。',
  '茶水间窗台今天很安静，适合写一段干净逻辑。',
  '它盯了一会儿终端日志，然后重新闭上了眼。',
  '窗台光线正好，它把前爪整齐收进了肚皮底下。',
];

export const NIGHT_PANTRY_LINES: readonly string[] = [
  '过了深夜十一点，茶水间只剩饮水机指示灯亮着。早点收工。',
  '深夜巡逻中。写完当前这一小步就去休息吧。',
  '凌晨的终端最好看，但也最容易写出越界循环。',
  '它坐在暗处眨了眨琥珀色眼睛，提醒你该关机了。',
];

export const MILESTONE_PANTRY_LINES: Record<number, string> = {
  1: '你发现了茶水间的常驻黑猫。',
  5: '它记住了你的脚步声，允许顺毛。',
  10: '已解锁茶水间熟客身份。',
  25: '它决定把茶水间最暖和的窗台分你一半。',
};

export function isNightHour(date: Date = new Date()): boolean {
  const h = date.getHours();
  return h >= 23 || h < 5;
}

export function resolveIdleMood(date: Date = new Date()): CatMood {
  return isNightHour(date) ? 'night_owl' : 'dozing';
}

export function resolveCatPetOutcome(nextPetCount: number, date: Date = new Date()): CatPetOutcome {
  const night = isNightHour(date);
  const milestoneLine = MILESTONE_PANTRY_LINES[nextPetCount];

  if (milestoneLine) {
    return {
      mood: nextPetCount >= 5 ? 'stretch' : 'purring',
      line: milestoneLine,
      isNight: night,
      isMilestone: true,
    };
  }

  if (night) {
    const idx = (nextPetCount - 1) % NIGHT_PANTRY_LINES.length;
    return {
      mood: 'night_owl',
      line: NIGHT_PANTRY_LINES[idx],
      isNight: true,
      isMilestone: false,
    };
  }

  const isStretch = nextPetCount % 4 === 0;
  const idx = (nextPetCount - 1) % REGULAR_PANTRY_LINES.length;
  return {
    mood: isStretch ? 'stretch' : 'purring',
    line: REGULAR_PANTRY_LINES[idx],
    isNight: false,
    isMilestone: false,
  };
}

export function describeCatMood(mood: CatMood): string {
  switch (mood) {
    case 'dozing':
      return '打盹';
    case 'alert':
      return '警觉';
    case 'purring':
      return '呼噜';
    case 'stretch':
      return '伸懒腰';
    case 'night_owl':
      return '夜间值班';
  }
}
