/**
 * CRT Clock (PRD Section 9.4).
 *
 * Green phosphor CRT terminal style.
 */

import { useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

interface CrtClockProps {
  className?: string;
}

export function CrtClock({ className = "" }: CrtClockProps) {
  const [time, setTime] = useState(new Date());

  useScheduler(() => setTime(new Date()), 1000);

  const h = String(time.getHours()).padStart(2, "0");
  const m = String(time.getMinutes()).padStart(2, "0");
  const s = String(time.getSeconds()).padStart(2, "0");
  const dateStr = time.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const weekDay = ["日", "一", "二", "三", "四", "五", "六"][time.getDay()];

  return (
    <div className={`crt-clock ${className}`}>
      <div className="crt-time">
        {h}:{m}:{s}
      </div>
      <div className="crt-date">
        {dateStr} 星期{weekDay}
      </div>
      <div className="crt-cursor">_</div>
    </div>
  );
}
