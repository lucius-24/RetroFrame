/**
 * Flip Clock Widget (PRD Section 9.4).
 *
 * Split-flap display with clip-path for proper digit clipping.
 */

import { useState, useEffect } from "react";

interface FlipClockProps {
  format?: "12h" | "24h";
  showSeconds?: boolean;
  className?: string;
}

function FlipUnit({ value, label }: { value: string; label: string }) {
  const [display, setDisplay] = useState(value);
  const [prev, setPrev] = useState(value);
  const [flipping, setFlipping] = useState(false);

  useEffect(() => {
    if (value !== display) {
      setPrev(display);
      setFlipping(true);
      const timer = setTimeout(() => {
        setDisplay(value);
        setFlipping(false);
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [value]);

  return (
    <div className="flip-unit">
      <div className="flip-card">
        {/* Top half — shows upper portion of digit */}
        <div className="flip-top">
          <span className="flip-digit-text">{display}</span>
        </div>

        {/* Bottom half — shows lower portion of digit */}
        <div className="flip-bottom">
          <span className="flip-digit-text">{flipping ? prev : display}</span>
        </div>

        {/* Animated top flap */}
        {flipping && (
          <div className="flip-top flip-anim-top">
            <span className="flip-digit-text">{prev}</span>
          </div>
        )}

        {/* Animated bottom flap */}
        {flipping && (
          <div className="flip-bottom flip-anim-bottom">
            <span className="flip-digit-text">{display}</span>
          </div>
        )}

        {/* Center line */}
        <div className="flip-line" />
      </div>
      <span className="flip-label">{label}</span>
    </div>
  );
}

export function FlipClock({
  format = "24h",
  showSeconds = true,
  className = "",
}: FlipClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hours24 = time.getHours();
  const hours = format === "12h" ? hours24 % 12 || 12 : hours24;
  const minutes = time.getMinutes();
  const seconds = time.getSeconds();

  const h = String(hours).padStart(2, "0");
  const m = String(minutes).padStart(2, "0");
  const s = String(seconds).padStart(2, "0");

  return (
    <div className={`flip-clock ${className}`}>
      <FlipUnit value={h} label="HRS" />
      <span className="flip-colon">:</span>
      <FlipUnit value={m} label="MIN" />
      {showSeconds && (
        <>
          <span className="flip-colon">:</span>
          <FlipUnit value={s} label="SEC" />
        </>
      )}
    </div>
  );
}
