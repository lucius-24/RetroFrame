/**
 * Nixie Tube Clock (PRD Section 9.4).
 *
 * Warm orange glow, vacuum tube aesthetic.
 */

import { useState, useEffect } from "react";

interface NixieClockProps {
  className?: string;
}

export function NixieClock({ className = "" }: NixieClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const h = String(time.getHours()).padStart(2, "0");
  const m = String(time.getMinutes()).padStart(2, "0");
  const s = String(time.getSeconds()).padStart(2, "0");

  return (
    <div className={`nixie-clock ${className}`}>
      <div className="nixie-digits">
        <NixieDigit value={h[0]} /><NixieDigit value={h[1]} />
        <span className="nixie-colon">:</span>
        <NixieDigit value={m[0]} /><NixieDigit value={m[1]} />
        <span className="nixie-colon">:</span>
        <NixieDigit value={s[0]} /><NixieDigit value={s[1]} />
      </div>
    </div>
  );
}

function NixieDigit({ value }: { value: string }) {
  return (
    <div className="nixie-tube">
      <span className="nixie-glow">{value}</span>
      <span className="nixie-dim">8</span>
    </div>
  );
}
