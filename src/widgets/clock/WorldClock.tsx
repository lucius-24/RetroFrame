/**
 * World Clock Widget (PRD Section 9.4).
 *
 * Shows time in multiple time zones.
 */

import { useState, useEffect } from "react";

interface WorldClockProps {
  zones?: string[];
  className?: string;
}

const DEFAULT_ZONES = [
  { id: "Asia/Shanghai", label: "北京", flag: "🇨🇳" },
  { id: "America/New_York", label: "纽约", flag: "🇺🇸" },
  { id: "Europe/London", label: "伦敦", flag: "🇬🇧" },
  { id: "Asia/Tokyo", label: "东京", flag: "🇯🇵" },
];

export function WorldClock({ zones, className = "" }: WorldClockProps) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const displayZones = zones
    ? DEFAULT_ZONES.filter((z) => zones.includes(z.id))
    : DEFAULT_ZONES;

  return (
    <div className={`world-clock ${className}`}>
      {displayZones.map((zone) => {
        const time = now.toLocaleTimeString("zh-CN", {
          timeZone: zone.id,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        });
        const date = now.toLocaleDateString("zh-CN", {
          timeZone: zone.id,
          month: "2-digit",
          day: "2-digit",
        });
        return (
          <div key={zone.id} className="world-clock-row">
            <span className="wc-flag">{zone.flag}</span>
            <span className="wc-label">{zone.label}</span>
            <span className="wc-time">{time}</span>
            <span className="wc-date">{date}</span>
          </div>
        );
      })}
    </div>
  );
}
