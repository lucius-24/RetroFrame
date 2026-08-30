/**
 * Network Speed Widget (PRD Section 9.10 & 9.11).
 * Combined: speed + IP + latency via Rust IPC.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface NetworkSpeedData {
  rx_bytes_per_sec: number;
  tx_bytes_per_sec: number;
  rx_display: string;
  tx_display: string;
  total_rx: number;
  total_tx: number;
}

interface NetworkSpeedProps {
  className?: string;
}

interface LocalNetworkInfo {
  local_ip: string;
}

interface HttpStatusResult {
  response_time_ms: number;
}

export function NetworkSpeed({ className = "" }: NetworkSpeedProps) {
  const [speed, setSpeed] = useState<NetworkSpeedData | null>(null);
  const [localIp, setLocalIp] = useState("获取中...");
  const [publicIp, setPublicIp] = useState("获取中...");
  const [latency, setLatency] = useState("—");

  // Network speed via sysinfo
  // 5s 轮询：网络速率不需要秒级精度，降低 IPC 频率减少 worker 占用（PRD 21.13）
  useEffect(() => {
    invoke<NetworkSpeedData>("get_network_speed").catch(() => {});
    const initTimer = setTimeout(() => {
      invoke<NetworkSpeedData>("get_network_speed")
        .then(setSpeed)
        .catch(() => {});
    }, 1000);
    return () => clearTimeout(initTimer);
  }, []);
  useScheduler(
    () =>
      invoke<NetworkSpeedData>("get_network_speed")
        .then(setSpeed)
        .catch(() => {}),
    5000,
  );

  // Local IP + Public IP
  useEffect(() => {
    invoke<LocalNetworkInfo>("get_local_network_info")
      .then((info) => {
        setLocalIp(info.local_ip || "未知");
      })
      .catch(() => setLocalIp("获取失败"));

    invoke<string>("get_public_ip")
      .then(setPublicIp)
      .catch(() => setPublicIp("获取失败"));
  }, []);

  // Latency
  useScheduler(
    async () => {
      try {
        const result = await invoke<HttpStatusResult>("check_http_status", {
          url: "https://api.github.com",
        });
        setLatency(result.response_time_ms > 0 ? `${result.response_time_ms}ms` : "超时");
      } catch {
        setLatency("超时");
      }
    },
    300000,
    { immediate: true },
  );

  const hasSpeed = speed && (speed.rx_bytes_per_sec > 0 || speed.tx_bytes_per_sec > 0);

  return (
    <div className={`network-speed ${className}`}>
      <div className="net-header">
        <span className="net-icon" style={{ color: "var(--neon-green)" }}>
          🌐
        </span>
        <span className="net-label widget-card-title">网络信息</span>
      </div>
      <div className="net-details">
        {hasSpeed ? (
          <>
            <div className="net-row">
              <span className="net-key">↓ 下载</span>
              <span className="net-value" style={{ color: "var(--neon-green)" }}>
                {speed!.rx_display}
              </span>
            </div>
            <div className="net-row">
              <span className="net-key">↑ 上传</span>
              <span className="net-value" style={{ color: "var(--neon-cyan)" }}>
                {speed!.tx_display}
              </span>
            </div>
          </>
        ) : (
          <div className="net-row">
            <span className="net-key">状态</span>
            <span className="net-value">已连接</span>
          </div>
        )}
        <div className="net-divider" />
        <div className="net-row">
          <span className="net-key">本机 IP</span>
          <span className="net-value net-ip">{localIp}</span>
        </div>
        <div className="net-row">
          <span className="net-key">公网 IP</span>
          <span className="net-value net-ip">{publicIp}</span>
        </div>
        <div className="net-row">
          <span className="net-key">延迟</span>
          <span className="net-value">{latency}</span>
        </div>
      </div>
    </div>
  );
}
