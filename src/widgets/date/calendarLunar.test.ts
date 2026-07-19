import { describe, expect, it } from "vitest";
import { getCalendarLunarDay, getCalendarLunarHeader } from "./calendarLunar";

describe("month calendar lunar labels", () => {
  it("shows a traditional festival instead of the ordinary lunar day", () => {
    expect(getCalendarLunarDay(2026, 2, 17)).toMatchObject({
      label: "春节",
      lunarDate: "正月初一",
      tone: "festival",
    });
  });

  it("shows the exact solar term on its calendar date", () => {
    expect(getCalendarLunarDay(2026, 4, 5)).toMatchObject({
      label: "清明",
      lunarDate: "二月十八",
      tone: "solar-term",
    });
    expect(getCalendarLunarDay(2026, 9, 23).label).toBe("秋分");
  });

  it("uses the lunar month name on the first day and builds a header", () => {
    expect(getCalendarLunarDay(2026, 3, 19).label).toBe("二月");
    expect(getCalendarLunarHeader(new Date(2026, 1, 17))).toBe("丙午马年 正月初一");
  });
});
