/**
 * Flip Clock Widget (PRD Section 9.4).
 * Split-flap animation with proper sizing.
 */

import { useState, useEffect } from "react";

interface FlipClockProps {
  format?: "24h" | "12h";
  showSeconds?: boolean;
  className?: string;
}

export function FlipClock({ format = "24h", showSeconds = true, className = "" }: FlipClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  let hours = time.getHours();
  if (format === "12h") hours = hours % 12 || 12;

  const digits = {
    h1: Math.floor(hours / 10),
    h2: hours % 10,
    m1: Math.floor(time.getMinutes() / 10),
    m2: time.getMinutes() % 10,
    s1: Math.floor(time.getSeconds() / 10),
    s2: time.getSeconds() % 10,
  };

  return (
    <div className={`flip-clock ${className}`}>
      <FlipUnit value={digits.h1} label="H" />
      <FlipUnit value={digits.h2} label="H" />
      <span className="flip-colon">:</span>
      <FlipUnit value={digits.m1} label="M" />
      <FlipUnit value={digits.m2} label="M" />
      {showSeconds && (
        <>
          <span className="flip-colon">:</span>
          <FlipUnit value={digits.s1} label="S" />
          <FlipUnit value={digits.s2} label="S" />
        </>
      )}
    </div>
  );
}

function FlipUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="flip-unit">
      <div className="flip-card">
        <div className="flip-top">
          <span className="flip-number">{value}</span>
        </div>
        <div className="flip-bottom">
          <span className="flip-number">{value}</span>
        </div>
        <div className="flip-line" />
      </div>
      <span className="flip-label">{label}</span>
    </div>
  );
}
