/**
 * Pomodoro Timer Widget (PRD Section 9.4).
 * Configurable work/break duration, persisted to DB.
 */

import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

interface PomodoroProps {
  workMinutes?: number;
  breakMinutes?: number;
  className?: string;
}

type PomodoroState = "idle" | "working" | "break" | "paused";

const STORAGE_KEY = "pomodoro_config";

export function Pomodoro({
  workMinutes: propWork = 25,
  breakMinutes: propBreak = 5,
  className = "",
}: PomodoroProps) {
  const [workMin, setWorkMin] = useState(propWork);
  const [breakMin, setBreakMin] = useState(propBreak);
  const [state, setState] = useState<PomodoroState>("idle");
  const [secondsLeft, setSecondsLeft] = useState(propWork * 60);
  const [sessions, setSessions] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  // Load config from DB
  useEffect(() => {
    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        try {
          const config = JSON.parse(v || "{}");
          if (config.work) setWorkMin(config.work);
          if (config.break_) setBreakMin(config.break_);
        } catch {}
      })
      .catch(() => {});
  }, []);

  const saveConfig = async (w: number, b: number) => {
    try {
      await invoke("set_setting", {
        key: STORAGE_KEY,
        value: JSON.stringify({ work: w, break_: b }),
      });
    } catch {}
  };

  const totalSeconds = state === "break" ? breakMin * 60 : workMin * 60;
  const progress = 1 - secondsLeft / totalSeconds;

  useEffect(() => {
    if (state === "working" || state === "break") {
      timerRef.current = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            if (state === "working") {
              setSessions((s) => s + 1);
              setState("break");
              return breakMin * 60;
            } else {
              setState("working");
              return workMin * 60;
            }
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [state, workMin, breakMin]);

  const toggle = () => {
    if (state === "idle") {
      setState("working");
      setSecondsLeft(workMin * 60);
    } else if (state === "paused") {
      setState("working");
    } else {
      setState("paused");
    }
  };

  const reset = () => {
    setState("idle");
    setSecondsLeft(workMin * 60);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const isWork = state === "working" || state === "idle";
  const color = isWork ? "var(--neon-red)" : "var(--neon-green)";

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className={`pomodoro-widget ${className}`}>
      <svg viewBox="0 0 120 120" className="pomodoro-ring">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.05)"
          strokeWidth="6"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform="rotate(-90 60 60)"
          style={{
            filter: `drop-shadow(0 0 6px ${color}80)`,
            transition: "stroke-dashoffset 1s linear",
          }}
        />
        <text x="60" y="55" textAnchor="middle" className="pomodoro-time" fill={color}>
          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
        </text>
        <text x="60" y="72" textAnchor="middle" className="pomodoro-state">
          {state === "idle"
            ? "READY"
            : state === "working"
              ? "WORK"
              : state === "break"
                ? "BREAK"
                : "PAUSED"}
        </text>
      </svg>

      <div className="pomodoro-controls">
        <button className="pomodoro-btn" onClick={toggle}>
          {state === "idle" ? "▶" : state === "paused" ? "▶" : "⏸"}
        </button>
        <button className="pomodoro-btn" onClick={reset}>
          ■
        </button>
        <button className="pomodoro-btn" onClick={() => setShowSettings(!showSettings)}>
          ⚙
        </button>
      </div>

      {showSettings && (
        <div className="pomodoro-settings">
          <div className="pomo-setting">
            <label>工作</label>
            <input
              type="number"
              min={1}
              max={120}
              value={workMin}
              onChange={(e) => {
                const v = parseInt(e.target.value) || 25;
                setWorkMin(v);
                if (state === "idle") setSecondsLeft(v * 60);
                saveConfig(v, breakMin);
              }}
            />
            <span>分钟</span>
          </div>
          <div className="pomo-setting">
            <label>休息</label>
            <input
              type="number"
              min={1}
              max={60}
              value={breakMin}
              onChange={(e) => {
                const v = parseInt(e.target.value) || 5;
                setBreakMin(v);
                saveConfig(workMin, v);
              }}
            />
            <span>分钟</span>
          </div>
        </div>
      )}

      <div className="pomodoro-sessions">🍅 {sessions}</div>
    </div>
  );
}
