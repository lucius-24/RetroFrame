/**
 * Stopwatch Widget (PRD Section 9.4).
 *
 * Start/stop/reset/lap stopwatch with lap list.
 */

import { useState, useRef, useEffect } from "react";

interface StopwatchProps {
  className?: string;
}

export function Stopwatch({ className = "" }: StopwatchProps) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    if (running) {
      timerRef.current = setInterval(() => {
        setElapsed(Date.now() - startRef.current);
      }, 10);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [running]);

  const formatTime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const cents = Math.floor((ms % 1000) / 10);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cents).padStart(2, "0")}`;
  };

  const toggle = () => {
    if (!running) startRef.current = Date.now() - elapsed;
    setRunning(!running);
  };
  const reset = () => {
    setRunning(false);
    setElapsed(0);
    setLaps([]);
  };
  const lap = () => {
    if (running) setLaps((prev) => [elapsed, ...prev]);
  };

  return (
    <div className={`stopwatch ${className}`}>
      <div className="sw-display">{formatTime(elapsed)}</div>
      <div className="sw-controls">
        <button className="sw-btn" onClick={toggle} aria-label={running ? "暂停" : "开始"}>
          {running ? "⏸" : "▶"}
        </button>
        <button className="sw-btn" onClick={lap} disabled={!running} aria-label="计次">
          ⊕
        </button>
        <button className="sw-btn" onClick={reset} aria-label="重置">
          ■
        </button>
      </div>
      {laps.length > 0 && (
        <div className="sw-laps">
          {laps.map((lapTime, i) => (
            <div key={i} className="sw-lap">
              <span className="sw-lap-num">#{laps.length - i}</span>
              <span className="sw-lap-time">{formatTime(lapTime)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
