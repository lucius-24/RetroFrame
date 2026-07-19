/**
 * Analog Clock Widget (PRD Section 9.4).
 *
 * SVG-based analog clock with hour/minute/second hands.
 */

import { useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

interface AnalogClockProps {
  showSeconds?: boolean;
  className?: string;
}

export function AnalogClock({ showSeconds = true, className = "" }: AnalogClockProps) {
  const [now, setNow] = useState(new Date());

  useScheduler(() => setNow(new Date()), 1000);

  const hours = now.getHours() % 12;
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  const hourAngle = (hours + minutes / 60) * 30;
  const minuteAngle = (minutes + seconds / 60) * 6;
  const secondAngle = seconds * 6;

  const handEnd = (angle: number, length: number) => {
    const rad = ((angle - 90) * Math.PI) / 180;
    return {
      x: 60 + length * Math.cos(rad),
      y: 60 + length * Math.sin(rad),
    };
  };

  const hourEnd = handEnd(hourAngle, 32);
  const minuteEnd = handEnd(minuteAngle, 42);
  const secondEnd = handEnd(secondAngle, 48);

  return (
    <div className={`analog-clock ${className}`}>
      <svg viewBox="0 0 120 120" className="analog-svg">
        {/* Clock face */}
        <circle
          className="analog-bezel"
          cx="60"
          cy="60"
          r="56"
          fill="none"
          stroke="var(--border-bright)"
          strokeWidth="1"
        />
        <circle
          className="analog-face"
          cx="60"
          cy="60"
          r="54"
          fill="none"
          stroke="var(--border)"
          strokeWidth="0.5"
        />

        {/* Hour markers */}
        {Array.from({ length: 12 }).map((_, i) => {
          const angle = i * 30;
          const inner = handEnd(angle, 46);
          const outer = handEnd(angle, 52);
          return (
            <line
              key={i}
              className="analog-marker"
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--text-secondary)"
              strokeWidth={i % 3 === 0 ? 2 : 1}
            />
          );
        })}

        {/* Hour numbers */}
        {[12, 3, 6, 9].map((n) => {
          const angle = n * 30;
          const pos = handEnd(angle, 40);
          return (
            <text key={n} x={pos.x} y={pos.y + 3} textAnchor="middle" className="analog-number">
              {n}
            </text>
          );
        })}

        {/* Hour hand */}
        <line
          className="analog-hour-hand"
          x1="60"
          y1="60"
          x2={hourEnd.x}
          y2={hourEnd.y}
          stroke="var(--text-primary)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Minute hand */}
        <line
          className="analog-minute-hand"
          x1="60"
          y1="60"
          x2={minuteEnd.x}
          y2={minuteEnd.y}
          stroke="var(--text-primary)"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Second hand */}
        {showSeconds && (
          <line
            className="analog-second-hand"
            x1="60"
            y1="60"
            x2={secondEnd.x}
            y2={secondEnd.y}
            stroke="var(--neon-green)"
            strokeWidth="1"
            strokeLinecap="round"
            style={{ filter: "drop-shadow(0 0 3px var(--neon-green))" }}
          />
        )}

        {/* Center dot */}
        <circle className="analog-center" cx="60" cy="60" r="3" fill="var(--neon-green)" />
      </svg>
    </div>
  );
}
