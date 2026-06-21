export type DayToken = "一" | "二" | "三" | "四" | "五" | "六" | "日";

export type TimeSlot = {
  day: DayToken;
  period: string;
};

export type CourseLike = {
  timeroom?: unknown;
};

export type SimSchedule = {
  courses?: Record<string, CourseLike>;
};

const DAY_ALIASES = new Map<string, DayToken>([
  ["一", "一"],
  ["1", "一"],
  ["星期一", "一"],
  ["週一", "一"],
  ["周一", "一"],
  ["二", "二"],
  ["2", "二"],
  ["星期二", "二"],
  ["週二", "二"],
  ["周二", "二"],
  ["三", "三"],
  ["3", "三"],
  ["星期三", "三"],
  ["週三", "三"],
  ["周三", "三"],
  ["四", "四"],
  ["4", "四"],
  ["星期四", "四"],
  ["週四", "四"],
  ["周四", "四"],
  ["五", "五"],
  ["5", "五"],
  ["星期五", "五"],
  ["週五", "五"],
  ["周五", "五"],
  ["六", "六"],
  ["6", "六"],
  ["星期六", "六"],
  ["週六", "六"],
  ["周六", "六"],
  ["日", "日"],
  ["天", "日"],
  ["7", "日"],
  ["星期日", "日"],
  ["星期天", "日"],
  ["週日", "日"],
  ["週天", "日"],
  ["周日", "日"],
  ["周天", "日"]
]);

export function parseSimSchedule(rawValue: string | null): TimeSlot[] {
  if (!rawValue) {
    return [];
  }

  const parsed = JSON.parse(rawValue) as SimSchedule;
  if (!parsed || typeof parsed !== "object" || !parsed.courses) {
    return [];
  }

  return Object.values(parsed.courses).flatMap((course) => {
    if (!course || typeof course.timeroom !== "string") {
      return [];
    }

    return parseTimeroom(course.timeroom);
  });
}

export function parseTimeroom(value: string): TimeSlot[] {
  const normalized = value
    .replace(/\[[^\]]*]/g, "")
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "");

  if (!normalized) {
    return [];
  }

  const slots: TimeSlot[] = [];
  const dayPattern =
    /(星期[一二三四五六日天]|週[一二三四五六日天]|周[一二三四五六日天]|[一二三四五六日天1234567])\s*[/:：]\s*/g;
  const dayMatches = Array.from(normalized.matchAll(dayPattern));

  for (let index = 0; index < dayMatches.length; index += 1) {
    const match = dayMatches[index];
    const day = normalizeDay(match[1]);
    if (!day) {
      continue;
    }

    const contentStart = (match.index ?? 0) + match[0].length;
    const contentEnd =
      index + 1 < dayMatches.length ? dayMatches[index + 1].index ?? normalized.length : normalized.length;
    const periods = normalized
      .slice(contentStart, contentEnd)
      .split(/[,.，、\s;；]+/)
      .map((period) => period.trim())
      .filter(Boolean);

    for (const period of periods) {
      slots.push({ day, period });
    }
  }

  return slots;
}

export function hasTimeConflict(candidate: TimeSlot[], occupied: TimeSlot[]): boolean {
  const occupiedKeys = new Set(occupied.map(slotKey));
  return candidate.some((slot) => occupiedKeys.has(slotKey(slot)));
}

export function slotKey(slot: TimeSlot): string {
  return `${slot.day}-${slot.period}`;
}

function normalizeDay(value: string): DayToken | undefined {
  return DAY_ALIASES.get(value);
}
