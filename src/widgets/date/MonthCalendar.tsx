/**
 * MonthCalendar Widget — 月历组件
 * 显示当前月份的日历网格，高亮今天
 */
import { useMemo, useState } from "react";
import { useScheduler } from "../../shared/useScheduler";
import { getCalendarLunarDay, getCalendarLunarHeader } from "./calendarLunar";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function MonthCalendar({ className = "" }: { className?: string }) {
  const [date, setDate] = useState(new Date());

  // 每分钟刷新一次，跨日时高亮今天
  useScheduler(() => setDate(new Date()), 60000);

  const year = date.getFullYear();
  const month = date.getMonth();
  const today = date.getDate();

  // 当月第一天是周几
  const firstDay = new Date(year, month, 1).getDay();
  // 当月天数
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // 农历和节气只会在月份或日期变化时重新计算。
  const cells = useMemo(() => {
    const result: ({ day: number; lunar: ReturnType<typeof getCalendarLunarDay> } | null)[] = [];
    for (let i = 0; i < firstDay; i++) result.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      result.push({ day, lunar: getCalendarLunarDay(year, month + 1, day) });
    }
    while (result.length % 7 !== 0) result.push(null);
    return result;
  }, [daysInMonth, firstDay, month, year]);

  const lunarHeader = useMemo(() => getCalendarLunarHeader(date), [date]);

  return (
    <div className={`month-calendar ${className}`}>
      <div className="mc-header">
        <span className="mc-heading widget-card-title">
          {year}年{month + 1}月
        </span>
        <span className="mc-header-lunar">{lunarHeader}</span>
      </div>
      <div className="mc-grid">
        {WEEKDAYS.map((w) => (
          <div key={w} className="mc-weekday">
            {w}
          </div>
        ))}
        {cells.map((cell, i) => (
          <div
            key={i}
            className={`mc-cell ${cell === null ? "mc-empty" : ""} ${cell?.day === today ? "mc-today" : ""} ${cell ? `mc-${cell.lunar.tone}` : ""}`}
            title={cell?.lunar.title}
          >
            {cell && (
              <>
                <span className="mc-solar-day">{cell.day}</span>
                <span className="mc-lunar-day">{cell.lunar.label}</span>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
