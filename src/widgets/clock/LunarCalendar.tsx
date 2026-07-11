/**
 * Lunar Calendar Widget (PRD Section 9.4).
 *
 * Shows lunar date, solar terms, zodiac.
 */

import { useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

interface LunarCalendarProps {
  className?: string;
}

// Simplified lunar calendar lookup (2024-2030)
const LUNAR_MONTHS = [
  "正月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "冬月",
  "腊月",
];
const LUNAR_DAYS = [
  "初一",
  "初二",
  "初三",
  "初四",
  "初五",
  "初六",
  "初七",
  "初八",
  "初九",
  "初十",
  "十一",
  "十二",
  "十三",
  "十四",
  "十五",
  "十六",
  "十七",
  "十八",
  "十九",
  "二十",
  "廿一",
  "廿二",
  "廿三",
  "廿四",
  "廿五",
  "廿六",
  "廿七",
  "廿八",
  "廿九",
  "三十",
];
const ZODIAC = ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"];
const SOLAR_TERMS = [
  "小寒",
  "大寒",
  "立春",
  "雨水",
  "惊蛰",
  "春分",
  "清明",
  "谷雨",
  "立夏",
  "小满",
  "芒种",
  "夏至",
  "小暑",
  "大暑",
  "立秋",
  "处暑",
  "白露",
  "秋分",
  "寒露",
  "霜降",
  "立冬",
  "小雪",
  "大雪",
  "冬至",
];

export function LunarCalendar({ className = "" }: LunarCalendarProps) {
  const [now, setNow] = useState(new Date());

  useScheduler(() => setNow(new Date()), 60000);

  // Simplified: use a rough approximation for lunar date
  // In production, use a proper lunar calendar library
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  // Approximate lunar offset (this is simplified)
  const lunarMonth = LUNAR_MONTHS[(month + 11) % 12];
  const lunarDay = LUNAR_DAYS[(day - 1) % 30];
  const zodiac = ZODIAC[(year - 1900) % 12];
  const ganZhi = getGanZhi(year);

  // Current solar term (approximate)
  const solarTermIdx = (month * 2 + (day >= 15 ? 1 : 0)) % 24;
  const solarTerm = SOLAR_TERMS[solarTermIdx];

  return (
    <div className={`lunar-calendar ${className}`}>
      <div className="lunar-main">
        <div className="lunar-date">
          {lunarMonth}
          {lunarDay}
        </div>
        <div className="lunar-term">🌱 {solarTerm}</div>
      </div>
      <div className="lunar-info">
        <span>
          {ganZhi}年 {zodiac}年
        </span>
      </div>
    </div>
  );
}

function getGanZhi(year: number): string {
  const gan = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const zhi = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  return `${gan[(year - 4) % 10]}${zhi[(year - 4) % 12]}`;
}
