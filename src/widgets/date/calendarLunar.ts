import { Solar } from "lunar-typescript";

export type CalendarLunarDay = {
  label: string;
  lunarDate: string;
  title: string;
  tone: "normal" | "festival" | "solar-term";
};

export function getCalendarLunarDay(year: number, month: number, day: number): CalendarLunarDay {
  const lunar = Solar.fromYmd(year, month, day).getLunar();
  const solarTerm = lunar.getJieQi();
  const festival = lunar.getFestivals()[0] ?? "";
  const lunarMonth = `${lunar.getMonth() < 0 ? "闰" : ""}${lunar.getMonthInChinese()}月`;
  const lunarDay = lunar.getDayInChinese();
  const lunarDate = `${lunarMonth}${lunarDay}`;

  if (solarTerm) {
    return {
      label: solarTerm,
      lunarDate,
      title: `${year}年${month}月${day}日 · ${lunarDate} · ${solarTerm}`,
      tone: "solar-term",
    };
  }

  if (festival) {
    return {
      label: festival,
      lunarDate,
      title: `${year}年${month}月${day}日 · ${lunarDate} · ${festival}`,
      tone: "festival",
    };
  }

  return {
    label: lunarDay === "初一" ? lunarMonth : lunarDay,
    lunarDate,
    title: `${year}年${month}月${day}日 · ${lunarDate}`,
    tone: "normal",
  };
}

export function getCalendarLunarHeader(date: Date): string {
  const lunar = Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate()).getLunar();
  const month = `${lunar.getMonth() < 0 ? "闰" : ""}${lunar.getMonthInChinese()}月`;
  return `${lunar.getYearInGanZhi()}${lunar.getYearShengXiao()}年 ${month}${lunar.getDayInChinese()}`;
}
