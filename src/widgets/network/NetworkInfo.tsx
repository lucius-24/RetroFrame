/**
 * Network Info Widget (PRD Section 9.11).
 *
 * Shows network information with graceful fallbacks.
 */

import { useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

interface NetworkInfoProps {
  className?: string;
}

export function NetworkInfo({ className = "" }: NetworkInfoProps) {
  const [info, setInfo] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useScheduler(
    async () => {
      const data: Record<string, string> = {};

      // Try to get public IP
      try {
        const resp = await fetch("https://api.ipify.org?format=json", {
          signal: AbortSignal.timeout(5000),
        });
        const json = await resp.json();
        data["公网 IP"] = json.ip || "未知";
      } catch {
        data["公网 IP"] = "获取失败";
      }

      // Try to get latency
      try {
        const start = Date.now();
        await fetch("https://api.github.com", {
          method: "HEAD",
          signal: AbortSignal.timeout(5000),
        });
        data["延迟"] = `${Date.now() - start}ms`;
      } catch {
        data["延迟"] = "超时";
      }

      // Static info
      data["协议"] = "IPv4 / IPv6";
      data["DNS"] = "自动获取";

      setInfo(data);
      setLoading(false);
    },
    300000,
    { immediate: true },
  );

  if (loading) {
    return (
      <div className={`network-info ${className}`}>
        <div className="ni-loading">加载中...</div>
      </div>
    );
  }

  return (
    <div className={`network-info ${className}`}>
      <div className="ni-header">
        <span className="ni-title widget-card-title">🌐 网络信息</span>
      </div>
      <div className="ni-list">
        {Object.entries(info).map(([key, value]) => (
          <div key={key} className="ni-row">
            <span className="ni-key">{key}</span>
            <span className="ni-value">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
