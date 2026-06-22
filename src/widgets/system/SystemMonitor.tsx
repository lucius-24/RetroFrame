/**
 * System Monitor Widget (PRD Section 9.10).
 * Professional gauge display with arc, glow, mini chart.
 */

import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

interface SystemMonitorProps {
  type: "cpu" | "memory";
  showChart?: boolean;
  color?: string;
  className?: string;
}

interface MemoryInfo {
  total: number;
  used: number;
  total_display: string;
  used_display: string;
  percent: number;
}

export function SystemMonitor({
  type,
  showChart = true,
  color = "var(--neon-cyan)",
  className = "",
}: SystemMonitorProps) {
  const [percent, setPercent] = useState(0);
  const [display, setDisplay] = useState("0%");
  const [history, setHistory] = useState<number[]>(new Array(30).fill(0));
  const intervalRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    const fetch = async () => {
      try {
        if (type === "memory") {
          const info = await invoke<MemoryInfo>("get_memory_info");
          setPercent(info.percent);
          setDisplay(`${info.used_display} / ${info.total_display}`);
          setHistory(prev => [...prev.slice(-29), info.percent]);
        } else {
          const result = await invoke<any>("get_system_metrics");
          const usage = result.cpu_usage || 0;
          setPercent(Math.round(usage * 10) / 10);
          setDisplay(`${(Math.round(usage * 10) / 10).toFixed(1)}%`);
          setHistory(prev => [...prev.slice(-29), usage]);
        }
      } catch (e) {
        console.error(`Failed to fetch ${type}:`, e);
      }
    };

    fetch();
    intervalRef.current = setInterval(fetch, 2000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [type]);

  const getColor = (p: number) => {
    if (p >= 90) return "var(--neon-red)";
    if (p >= 70) return "var(--neon-yellow)";
    return color;
  };

  const activeColor = getColor(percent);

  // SVG arc - 270 degree gauge
  const size = 100;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const sweepAngle = 270;
  const gaugeLength = (sweepAngle / 360) * circumference;
  const filledLength = (percent / 100) * gaugeLength;
  const gapLength = circumference - gaugeLength;
  const dashArray = `${filledLength} ${gapLength + (gaugeLength - filledLength)}`;

  // Mini chart
  const chartW = 100;
  const chartH = 24;
  const maxVal = Math.max(...history, 1);
  const chartPoints = history.map((v, i) => {
    const x = (i / (history.length - 1)) * chartW;
    const y = chartH - (v / maxVal) * chartH;
    return `${x},${y}`;
  }).join(" ");
  const chartArea = `0,${chartH} ${chartPoints} ${chartW},${chartH}`;

  return (
    <div className={`system-monitor ${className}`}>
      <div className="monitor-header">
        <span className="monitor-title" style={{ color: activeColor }}>
          {type === "memory" ? "内存" : "CPU"}
        </span>
        <span className="monitor-value" style={{ color: activeColor }}>
          {type === "memory" ? display : `${percent.toFixed(1)}%`}
        </span>
      </div>

      <div className="monitor-gauge">
        <svg viewBox={`0 0 ${size} ${size}`}>
          {/* Background arc */}
          <circle cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={strokeWidth}
            strokeDasharray={`${gaugeLength} ${gapLength}`}
            strokeLinecap="round"
            transform={`rotate(135 ${size / 2} ${size / 2})`} />
          {/* Active arc */}
          <circle cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke={activeColor} strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeLinecap="round"
            transform={`rotate(135 ${size / 2} ${size / 2})`}
            style={{ filter: `drop-shadow(0 0 6px ${activeColor}80)`, transition: "stroke-dasharray 1s ease-out" }} />
          {/* Center text */}
          <text x={size / 2} y={size / 2 - 4} textAnchor="middle" fill={activeColor}
            style={{ fontFamily: "'Orbitron', sans-serif", fontSize: "1.4rem", fontWeight: 700 }}>
            {percent.toFixed(1)}
          </text>
          <text x={size / 2} y={size / 2 + 12} textAnchor="middle" fill="var(--text-dim)"
            style={{ fontFamily: "'Orbitron', sans-serif", fontSize: "0.5rem" }}>
            %
          </text>
        </svg>
      </div>

      {showChart && history.length > 3 && (
        <div className="monitor-chart">
          <svg viewBox={`0 0 ${chartW} ${chartH}`} preserveAspectRatio="none">
            <polygon points={chartArea} fill={`${activeColor}20`} />
            <polyline points={chartPoints} fill="none" stroke={activeColor}
              strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <div className="monitor-footer">
        <div className="monitor-bar">
          <div className="monitor-bar-fill" style={{ width: `${percent}%`, background: activeColor }} />
        </div>
        <span className="monitor-label">
          {type === "memory" ? "内存" : "16 核心"}
        </span>
      </div>
    </div>
  );
}
