/**
 * Disk Space Widget (PRD Section 9.10).
 *
 * Shows disk usage for all drives with progress bars.
 */

import { useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface DiskInfo {
  drive: string;
  total: number;
  free: number;
  used: number;
  usage_percent: number;
  total_display: string;
  used_display: string;
  free_display: string;
}

interface DiskSpaceProps {
  className?: string;
  compact?: boolean;
}

export function getDiskLayoutClass(diskCount: number) {
  return diskCount >= 3 ? "disk-space--grid" : "";
}

export function DiskSpace({ className = "", compact = false }: DiskSpaceProps) {
  const [disks, setDisks] = useState<DiskInfo[]>([]);

  useScheduler(
    () => {
      if (!isTauri()) return;
      return invoke<DiskInfo[]>("get_disk_space")
        .then(setDisks)
        .catch(() => {});
    },
    30000,
    { immediate: true },
  );

  if (!isTauri()) {
    return (
      <div className={`disk-space ${className}`}>
        <div className="disk-empty">磁盘信息仅在桌面应用中可用</div>
      </div>
    );
  }

  if (disks.length === 0) {
    return (
      <div className={`disk-space ${className}`}>
        <div className="disk-empty">加载中...</div>
      </div>
    );
  }

  if (compact && disks.length > 0) {
    // Compact mode: show only the drive with most usage
    const primary = disks.reduce((a, b) => (a.usage_percent > b.usage_percent ? a : b));
    return (
      <div className={`disk-space disk-compact ${className}`}>
        <div className="disk-header">
          <span className="disk-label widget-card-title">💾 {primary.drive}</span>
          <span className="disk-value">
            {primary.used_display} / {primary.total_display}
          </span>
        </div>
        <div className="disk-bar">
          <div
            className="disk-bar-fill"
            style={{
              width: `${primary.usage_percent}%`,
              backgroundColor:
                primary.usage_percent > 90
                  ? "var(--neon-red)"
                  : primary.usage_percent > 75
                    ? "var(--neon-yellow)"
                    : "var(--neon-cyan)",
            }}
          />
        </div>
      </div>
    );
  }

  const layoutClass = getDiskLayoutClass(disks.length);

  return (
    <div className={`disk-space disk-space--ready ${layoutClass} ${className}`}>
      <div className="disk-title widget-card-title">磁盘空间</div>
      <div className="disk-list">
        {disks.map((disk) => (
          <div key={disk.drive} className="disk-row">
            <div className="disk-row-header">
              <span className="disk-drive">{disk.drive}</span>
              <span className="disk-info">
                {disk.used_display} / {disk.total_display}
              </span>
            </div>
            <div className="disk-bar">
              <div
                className="disk-bar-fill"
                style={{
                  width: `${disk.usage_percent}%`,
                  backgroundColor:
                    disk.usage_percent > 90
                      ? "var(--neon-red)"
                      : disk.usage_percent > 75
                        ? "var(--neon-yellow)"
                        : "var(--neon-cyan)",
                }}
              />
            </div>
            <div className="disk-free">剩余 {disk.free_display}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
