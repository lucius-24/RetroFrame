import { useState, useEffect } from "react";

interface DigitalClockProps {
  format?: "12h" | "24h";
  showSeconds?: boolean;
  className?: string;
}

export function DigitalClock({
  format = "24h",
  showSeconds = true,
  className = "",
}: DigitalClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hours = time.getHours();
  const displayHours = format === "12h" ? hours % 12 || 12 : hours;
  const minutes = time.getMinutes().toString().padStart(2, "0");
  const seconds = time.getSeconds().toString().padStart(2, "0");
  const period = format === "12h" ? (hours >= 12 ? "PM" : "AM") : "";

  return (
    <div className={`digital-clock ${className}`}>
      <span className="clock-time">
        {displayHours.toString().padStart(2, "0")}
        <span className="clock-separator">:</span>
        {minutes}
        {showSeconds && (
          <>
            <span className="clock-separator">:</span>
            {seconds}
          </>
        )}
      </span>
      {period && <span className="clock-period">{period}</span>}
    </div>
  );
}
