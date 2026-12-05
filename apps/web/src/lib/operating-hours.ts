export interface OperatingHourItem {
  weekday: number;
  opens_at: string | null;
  closes_at: string | null;
  is_closed: boolean;
}

export interface DayScheduleDraft {
  weekday: number;
  is_closed: boolean;
  slots: Array<{ opens_at: string; closes_at: string }>;
}

export interface OperatingHourSummaryGroup {
  label: string;
  value: string;
  isClosed: boolean;
}

export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export function formatTime12h(timeValue: string | null | undefined): string {
  if (!timeValue) return "—";
  const parts = timeValue.slice(0, 5).split(":");
  const hourNum = Number(parts[0]);
  const minuteNum = Number(parts[1]);
  if (Number.isNaN(hourNum) || Number.isNaN(minuteNum)) return timeValue;
  const period = hourNum >= 12 ? "PM" : "AM";
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
  return `${String(hour12).padStart(2, "0")}:${String(minuteNum).padStart(2, "0")} ${period}`;
}

export function buildDayDrafts(hours: OperatingHourItem[]): DayScheduleDraft[] {
  return WEEKDAY_NAMES.map((_, weekday) => {
    const matching = hours.filter((h) => h.weekday === weekday);
    if (matching.length === 0) {
      return {
        weekday,
        is_closed: weekday === 6,
        slots: [{ opens_at: "09:00", closes_at: "18:00" }],
      };
    }
    const openRows = matching.filter((h) => !h.is_closed && h.opens_at && h.closes_at);
    if (openRows.length === 0) {
      return {
        weekday,
        is_closed: true,
        slots: [{ opens_at: "09:00", closes_at: "18:00" }],
      };
    }
    return {
      weekday,
      is_closed: false,
      slots: openRows.map((row) => ({
        opens_at: (row.opens_at ?? "09:00").slice(0, 5),
        closes_at: (row.closes_at ?? "18:00").slice(0, 5),
      })),
    };
  });
}

export function flattenDayDrafts(drafts: DayScheduleDraft[]): OperatingHourItem[] {
  const result: OperatingHourItem[] = [];
  for (const day of drafts) {
    if (day.is_closed) {
      result.push({
        weekday: day.weekday,
        is_closed: true,
        opens_at: null,
        closes_at: null,
      });
    } else {
      for (const slot of day.slots) {
        result.push({
          weekday: day.weekday,
          is_closed: false,
          opens_at: `${slot.opens_at.slice(0, 5)}:00`,
          closes_at: `${slot.closes_at.slice(0, 5)}:00`,
        });
      }
    }
  }
  return result;
}

export function summarizeOperatingHours(hours: OperatingHourItem[]): OperatingHourSummaryGroup[] {
  const drafts = buildDayDrafts(hours);
  const perDay = drafts.map((day) => {
    if (day.is_closed || day.slots.length === 0) {
      return { weekday: day.weekday, value: "Closed", isClosed: true };
    }
    const formatted = day.slots
      .map((s) => `${formatTime12h(s.opens_at)} – ${formatTime12h(s.closes_at)}`)
      .join(", ");
    return { weekday: day.weekday, value: formatted, isClosed: false };
  });

  const groups: Array<{ start: number; end: number; value: string; isClosed: boolean }> = [];
  for (const item of perDay) {
    const prev = groups[groups.length - 1];
    if (prev && prev.value === item.value && prev.end === item.weekday - 1) {
      prev.end = item.weekday;
    } else {
      groups.push({
        start: item.weekday,
        end: item.weekday,
        value: item.value,
        isClosed: item.isClosed,
      });
    }
  }

  return groups.map((g) => ({
    label:
      g.start === g.end
        ? (WEEKDAY_NAMES[g.start] ?? "")
        : `${WEEKDAY_NAMES[g.start]} – ${WEEKDAY_NAMES[g.end]}`,
    value: g.value,
    isClosed: g.isClosed,
  }));
}

export function validateOperatingHourDrafts(
  drafts: DayScheduleDraft[],
): Record<number, string> {
  const errors: Record<number, string> = {};
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;

  for (const day of drafts) {
    if (day.is_closed) continue;
    if (day.slots.length === 0) {
      errors[day.weekday] = "Add opening and closing times or mark this day closed.";
      continue;
    }
    const sorted = [...day.slots].sort((a, b) => a.opens_at.localeCompare(b.opens_at));
    for (let i = 0; i < sorted.length; i++) {
      const slot = sorted[i]!;
      if (!hhmm.test(slot.opens_at) || !hhmm.test(slot.closes_at)) {
        errors[day.weekday] = "Enter valid opening and closing times.";
        break;
      }
      if (slot.opens_at >= slot.closes_at) {
        errors[day.weekday] = "Closing time must be later than opening time.";
        break;
      }
      const prev = i > 0 ? sorted[i - 1] : null;
      if (prev && slot.opens_at < prev.closes_at) {
        errors[day.weekday] = "Sessions on the same day cannot overlap.";
        break;
      }
    }
  }

  return errors;
}
