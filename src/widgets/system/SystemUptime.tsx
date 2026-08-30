/**
 * System Uptime Widget (PRD Section 9.10).
 *
 * Shows system uptime, battery, process count.
 */

import { useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface SystemUptimeProps {
  className?: string;
}

interface SystemMetrics {
  uptime: number;
  cpu_usage: number;
  memory_usage: number;
}

export function SystemUptime({ className = "" }: SystemUptimeProps) {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);

  useScheduler(
    () => {
      if (!isTauri()) return;
      return invoke<SystemMetrics>("get_system_metrics")
        .then(setMetrics)
        .catch(() => {});
    },
    5000,
    { immediate: true },
  );

  if (!isTauri()) {
    return (
      <div className={`system-uptime ${className}`}>
        <div className="su-loading">运行时间仅在桌面应用中可用</div>
      </div>
    );
  }

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);

    if (days > 0) return `${days}天 ${hours}时 ${mins}分`;
    if (hours > 0) return `${hours}时 ${mins}分`;
    return `${mins}分`;
  };

  if (!metrics) {
    return (
      <div className={`system-uptime ${className}`}>
        <div className="su-loading">加载中...</div>
      </div>
    );
  }

  return (
    <div className={`system-uptime ${className}`}>
      <div className="su-header">
        <span className="su-title widget-card-title">⏱ 运行时间</span>
      </div>
      <div className="su-value">{formatUptime(metrics.uptime)}</div>
      <div className="su-details">
        <div className="su-row">
          <span className="su-key">CPU</span>
          <span className="su-val">{metrics.cpu_usage.toFixed(1)}%</span>
        </div>
        <div className="su-row">
          <span className="su-key">内存</span>
          <span className="su-val">{metrics.memory_usage.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}
