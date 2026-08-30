/**
 * System Monitor Widget (PRD Section 9.10).
 * Professional gauge display with arc, glow, mini chart.
 */

import { useState, useCallback, useRef } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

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
  usage: number;
}

interface SystemMetrics {
  cpu_usage: number;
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
  const loggedFailure = useRef(false);

  // 通过 useScheduler 统一调度：窗口不可见时自动暂停，可见时恢复并立即刷新
  // （PRD 21.13）。5s 间隔：后端已有 2s 缓存，无需高频拉取。
  const fetch = useCallback(async () => {
    if (!isTauri()) return;
    try {
      if (type === "memory") {
        const info = await invoke<MemoryInfo>("get_memory_info");
        setPercent(info.usage);
        setDisplay(`${info.used_display} / ${info.total_display}`);
        setHistory((prev) => [...prev.slice(-29), info.usage]);
      } else {
        const result = await invoke<SystemMetrics>("get_system_metrics");
        const usage = result.cpu_usage || 0;
        setPercent(Math.round(usage * 10) / 10);
        setDisplay(`${(Math.round(usage * 10) / 10).toFixed(1)}%`);
        setHistory((prev) => [...prev.slice(-29), usage]);
      }
      loggedFailure.current = false;
    } catch (e) {
      if (!loggedFailure.current) {
        console.error(`Failed to fetch ${type}:`, e);
        loggedFailure.current = true;
      }
    }
  }, [type]);

  useScheduler(fetch, 5000, { immediate: true });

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
  const chartPoints = history
    .map((v, i) => {
      const x = (i / (history.length - 1)) * chartW;
      const y = chartH - (v / maxVal) * chartH;
      return `${x},${y}`;
    })
    .join(" ");
  const chartArea = `0,${chartH} ${chartPoints} ${chartW},${chartH}`;

  return (
    <div className={`system-monitor ${className}`}>
      <div className="monitor-header">
        <span className="monitor-title widget-card-title" style={{ color: activeColor }}>
          {type === "memory" ? "内存" : "CPU"}
        </span>
        <span className="monitor-value" style={{ color: activeColor }}>
          {type === "memory" ? display : `${percent.toFixed(1)}%`}
        </span>
      </div>

      <div className="monitor-gauge">
        <svg viewBox={`0 0 ${size} ${size}`}>
          {/* Background arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${gaugeLength} ${gapLength}`}
            strokeLinecap="round"
            transform={`rotate(135 ${size / 2} ${size / 2})`}
          />
          {/* Active arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={activeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeLinecap="round"
            transform={`rotate(135 ${size / 2} ${size / 2})`}
            style={{
              filter: `drop-shadow(0 0 6px ${activeColor}80)`,
              transition: "stroke-dasharray 1s ease-out",
            }}
          />
          {/* Center text */}
          <text
            x={size / 2}
            y={size / 2 - 4}
            textAnchor="middle"
            fill={activeColor}
            style={{ fontFamily: "'Orbitron', sans-serif", fontSize: "1.4rem", fontWeight: 700 }}
          >
            {percent.toFixed(1)}
          </text>
          <text
            x={size / 2}
            y={size / 2 + 12}
            textAnchor="middle"
            fill="var(--text-dim)"
            style={{ fontFamily: "'Orbitron', sans-serif", fontSize: "0.5rem" }}
          >
            %
          </text>
        </svg>
      </div>

      {showChart && history.length > 3 && (
        <div className="monitor-chart">
          <svg viewBox={`0 0 ${chartW} ${chartH}`} preserveAspectRatio="none">
            <polygon points={chartArea} fill={`${activeColor}20`} />
            <polyline
              points={chartPoints}
              fill="none"
              stroke={activeColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      <div className="monitor-footer">
        <div className="monitor-bar">
          <div
            className="monitor-bar-fill"
            style={{ width: `${percent}%`, background: activeColor }}
          />
        </div>
        <span className="monitor-label">{type === "memory" ? "内存" : "16 核心"}</span>
      </div>
    </div>
  );
}
