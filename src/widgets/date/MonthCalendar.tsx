/**
 * MonthCalendar Widget — 月历组件
 * 显示当前月份的日历网格，高亮今天
 */
import { useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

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

  // 构建日历单元格（前置空格 + 日期 + 后置空格）
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className={`month-calendar ${className}`}>
      <div className="mc-header">
        {year}年{month + 1}月
      </div>
      <div className="mc-grid">
        {WEEKDAYS.map((w) => (
          <div key={w} className="mc-weekday">
            {w}
          </div>
        ))}
        {cells.map((d, i) => (
          <div
            key={i}
            className={`mc-cell ${d === null ? "mc-empty" : ""} ${d === today ? "mc-today" : ""}`}
          >
            {d ?? ""}
          </div>
        ))}
      </div>
    </div>
  );
}
