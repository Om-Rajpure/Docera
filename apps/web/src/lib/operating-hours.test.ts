import { describe, expect, it } from "vitest";
import {
  buildDayDrafts,
  flattenDayDrafts,
  formatTime12h,
  summarizeOperatingHours,
  validateOperatingHourDrafts,
  type OperatingHourItem,
} from "./operating-hours";

describe("operating-hours helpers", () => {
  it("formats 24h strings into 12h AM/PM display", () => {
    expect(formatTime12h("09:00:00")).toBe("09:00 AM");
    expect(formatTime12h("14:30")).toBe("02:30 PM");
    expect(formatTime12h("18:00")).toBe("06:00 PM");
    expect(formatTime12h("00:00")).toBe("12:00 AM");
  });

  it("groups consecutive days with identical hours", () => {
    const sample: OperatingHourItem[] = [
      ...[0, 1, 2, 3, 4].map((weekday) => ({
        weekday,
        opens_at: "09:00:00",
        closes_at: "18:00:00",
        is_closed: false,
      })),
      { weekday: 5, opens_at: "09:00:00", closes_at: "14:00:00", is_closed: false },
      { weekday: 6, opens_at: null, closes_at: null, is_closed: true },
    ];
    expect(summarizeOperatingHours(sample)).toEqual([
      { label: "Monday – Friday", value: "09:00 AM – 06:00 PM", isClosed: false },
      { label: "Saturday", value: "09:00 AM – 02:00 PM", isClosed: false },
      { label: "Sunday", value: "Closed", isClosed: true },
    ]);
  });

  it("preserves multiple sessions per day in summary and roundtrip", () => {
    const multi: OperatingHourItem[] = [
      { weekday: 0, opens_at: "09:00:00", closes_at: "13:00:00", is_closed: false },
      { weekday: 0, opens_at: "16:00:00", closes_at: "20:00:00", is_closed: false },
      { weekday: 6, opens_at: null, closes_at: null, is_closed: true },
    ];
    const drafts = buildDayDrafts(multi);
    expect(drafts[0]?.slots).toHaveLength(2);
    const flattened = flattenDayDrafts(drafts);
    expect(flattened.filter((x) => x.weekday === 0)).toHaveLength(2);
    expect(summarizeOperatingHours(multi)[0]).toEqual({
      label: "Monday",
      value: "09:00 AM – 01:00 PM, 04:00 PM – 08:00 PM",
      isClosed: false,
    });
  });

  it("rejects inverted, incomplete, or overlapping open hours while ignoring closed days", () => {
    const drafts = buildDayDrafts([
      { weekday: 0, opens_at: "18:00", closes_at: "09:00", is_closed: false },
      { weekday: 1, opens_at: "09:00", closes_at: "13:00", is_closed: false },
      { weekday: 1, opens_at: "12:30", closes_at: "17:00", is_closed: false },
      { weekday: 6, opens_at: null, closes_at: null, is_closed: true },
    ]);
    const errors = validateOperatingHourDrafts(drafts);
    expect(errors[0]).toMatch(/later than opening time/i);
    expect(errors[1]).toMatch(/overlap/i);
    expect(errors[6]).toBeUndefined();
  });
});
