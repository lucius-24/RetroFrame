/**
 * Lunar calendar widget.
 *
 * Uses lunar-typescript for the actual lunisolar conversion and solar terms.
 */

import { Solar } from "lunar-typescript";
import { useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

interface LunarCalendarProps {
  className?: string;
}

export type LunarCalendarInfo = {
  lunarDate: string;
  solarTerm: string;
  ganZhi: string;
  zodiac: string;
};

const DAY_MS = 24 * 60 * 60 * 1_000;

export function getLunarCalendarInfo(date: Date): LunarCalendarInfo {
  const solar = Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const lunar = solar.getLunar();
  const lunarMonth = `${lunar.getMonth() < 0 ? "闰" : ""}${lunar.getMonthInChinese()}月`;
  const currentTerm = lunar.getJieQi();

  let solarTerm = currentTerm;
  if (!solarTerm) {
    const nextTerm = lunar.getNextJieQi(true);
    const nextSolar = nextTerm.getSolar();
    const todayUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const nextUtc = Date.UTC(nextSolar.getYear(), nextSolar.getMonth() - 1, nextSolar.getDay());
    const days = Math.max(0, Math.round((nextUtc - todayUtc) / DAY_MS));
    solarTerm = days === 0 ? nextTerm.getName() : `距${nextTerm.getName()} ${days}天`;
  }

  return {
    lunarDate: `${lunarMonth}${lunar.getDayInChinese()}`,
    solarTerm,
    ganZhi: lunar.getYearInGanZhi(),
    zodiac: lunar.getYearShengXiao(),
  };
}

export function LunarCalendar({ className = "" }: LunarCalendarProps) {
  const [now, setNow] = useState(new Date());

  useScheduler(() => setNow(new Date()), 60_000);

  const info = getLunarCalendarInfo(now);

  return (
    <div className={`lunar-calendar ${className}`}>
      <div className="lunar-main">
        <div className="lunar-date">{info.lunarDate}</div>
        <div className="lunar-term">🌱 {info.solarTerm}</div>
      </div>
      <div className="lunar-info">
        <span>
          {info.ganZhi}年 {info.zodiac}年
        </span>
      </div>
    </div>
  );
}
