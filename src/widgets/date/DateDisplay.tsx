import { useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

interface DateDisplayProps {
  dateFormat?: string;
  showWeekday?: boolean;
  className?: string;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function DateDisplay({
  dateFormat = "YYYY-MM-DD",
  showWeekday = true,
  className = "",
}: DateDisplayProps) {
  const [date, setDate] = useState(new Date());

  useScheduler(() => setDate(new Date()), 60000);

  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  const weekday = WEEKDAYS[date.getDay()];

  const formatted = dateFormat
    .replace("YYYY", String(year))
    .replace("MM", month)
    .replace("DD", day);

  return (
    <div className={`date-display ${className}`}>
      <span className="date-value">{formatted}</span>
      {showWeekday && <span className="date-weekday">星期{weekday}</span>}
    </div>
  );
}
