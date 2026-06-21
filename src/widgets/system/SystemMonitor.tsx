/**
 * System Monitor Widget (PRD Section 9.10).
 * Professional gauge display with arc, glow, mini chart.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getMemoryInfo, getCpuCores, type MemoryInfo } from "../../shared/api/tauri";

interface SystemMonitorProps {
  type: "cpu" | "memory";
  showChart?: boolean;
  color?: string;
  className?: string;
}

export function SystemMonitor({
  type,
  color = type === "cpu" ? "var(--neon-green)" : "var(--neon-cyan)",
  className = "",
}: SystemMonitorProps) {
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [cores, setCores] = useState<number>(0);
  const [cpuPercent, setCpuPercent] = useState(0);
  const [history, setHistory] = useState<number[]>([]);

  // Memory polling
  useEffect(() => {
    getMemoryInfo().then(setMemory);
    getCpuCores().then(setCores);
    const timer = setInterval(async () => {
      const mem = await getMemoryInfo();
      setMemory(mem);
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // CPU polling
  useEffect(() => {
    if (type !== "cpu") return;
    const timer = setInterval(async () => {
      try {
        const result = await invoke<any>("get_system_metrics");
        const usage = result.cpu_usage || 0;
        setCpuPercent(Math.round(usage * 10) / 10);
        setHistory(prev => [...prev.slice(-29), usage]);
      } catch {}
    }, 2000);
    return () => clearInterval(timer);
  }, [type]);

  // Memory history
  useEffect(() => {
    if (type !== "memory" || !memory) return;
    const pct = (memory.used / memory.total) * 100;
    setHistory(prev => [...prev.slice(-29), pct]);
  }, [memory, type]);

  const percent = type === "memory"
    ? memory ? Math.round((memory.used / memory.total) * 1000) / 10 : 0
    : Math.round(cpuPercent * 10) / 10;

  const display = type === "memory"
    ? memory ? `${memory.used_display} / ${memory.total_display}` : "—"
    : `${percent.toFixed(1)}%`;

  const sub = type === "memory" ? "内存" : `${cores} 核心`;

  const getColor = (pct: number) => {
    if (pct >= 90) return "var(--neon-red)";
    if (pct >= 70) return "var(--neon-yellow)";
    return color;
  };

  const activeColor = getColor(percent);

  // SVG arc
  const size = 120;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const startAngle = 135;
  const sweepAngle = 270;
  const dashArray = `${(sweepAngle / 360) * circumference} ${circumference}`;
  const dashOffset = circumference * (1 - (percent / 100) * (sweepAngle / 360));

  return (
    <div className={`system-monitor gauge-monitor ${className}`}>
      <div className="gauge-header">
        <span className="gauge-title" style={{ color: activeColor }}>{type === "memory" ? "内存" : "CPU"}</span>
        <span className="gauge-value" style={{ color: activeColor }}>{display}</span>
      </div>

      <div className="gauge-body">
        <svg viewBox={`0 0 ${size} ${size}`} className="gauge-svg">
          <circle cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={strokeWidth}
            strokeDasharray={dashArray} strokeLinecap="round"
            transform={`rotate(${startAngle} ${size / 2} ${size / 2})`} />
          <circle cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke={activeColor} strokeWidth={strokeWidth}
            strokeDasharray={dashArray} strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform={`rotate(${startAngle} ${size / 2} ${size / 2})`}
            style={{ filter: `drop-shadow(0 0 6px ${activeColor}80)`, transition: "stroke-dashoffset 1s ease-out, stroke 0.5s" }} />
          <text x={size / 2} y={size / 2 - 4} textAnchor="middle" className="gauge-percent" fill={activeColor}>
            {percent.toFixed(1)}
          </text>
          <text x={size / 2} y={size / 2 + 14} textAnchor="middle" className="gauge-unit">%</text>
        </svg>
      </div>

      {history.length > 3 && (
        <div className="gauge-chart">
          <svg viewBox={`0 0 ${history.length * 4} 20`} preserveAspectRatio="none">
            <polyline
              points={history.map((v, i) => `${i * 4},${20 - (v / 100) * 20}`).join(" ")}
              fill="none" stroke={activeColor} strokeWidth="1.5" strokeLinejoin="round"
              style={{ filter: `drop-shadow(0 0 3px ${activeColor}60)` }} />
            <polyline
              points={`0,20 ${history.map((v, i) => `${i * 4},${20 - (v / 100) * 20}`).join(" ")} ${(history.length - 1) * 4},20`}
              fill={`${activeColor}15`} stroke="none" />
          </svg>
        </div>
      )}

      <div className="gauge-footer">{sub}</div>
    </div>
  );
}
