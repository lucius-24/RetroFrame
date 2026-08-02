import { describe, expect, it } from "vitest";
import { getLunarCalendarInfo } from "./LunarCalendar";

describe("lunar calendar widget", () => {
  it("converts the current solar date using the real lunar calendar", () => {
    expect(getLunarCalendarInfo(new Date(2026, 7, 1))).toEqual({
      lunarDate: "六月十九",
      solarTerm: "距立秋 6天",
      ganZhi: "丙午",
      zodiac: "马",
    });
  });

  it("shows the solar term directly on the exact day", () => {
    expect(getLunarCalendarInfo(new Date(2026, 7, 7)).solarTerm).toBe("立秋");
  });

  it("handles lunar new year correctly", () => {
    expect(getLunarCalendarInfo(new Date(2026, 1, 17))).toMatchObject({
      lunarDate: "正月初一",
      ganZhi: "丙午",
      zodiac: "马",
    });
  });
});
