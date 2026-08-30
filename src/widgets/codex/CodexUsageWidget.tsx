import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface CodexRateLimitWindow {
  label: string;
  usedPercent: number;
  windowDurationMins?: number | null;
  resetsAt?: number | null;
}

interface CodexUsageSnapshot {
  available: boolean;
  planType?: string | null;
  windows: CodexRateLimitWindow[];
  resetCards?: number | null;
  updatedAt: string;
}

interface CodexUsageWidgetProps {
  className?: string;
}

const PLAN_NAMES: Record<string, string> = {
  free: "FREE",
  go: "GO",
  plus: "PLUS",
  pro: "PRO",
  prolite: "PRO LITE",
  team: "TEAM",
  business: "BUSINESS",
  enterprise: "ENTERPRISE",
  edu: "EDU",
};

function formatReset(timestamp?: number | null) {
  if (!timestamp) return "重置时间未提供";
  const date = new Date(timestamp * 1000);
  const remaining = date.getTime() - Date.now();
  if (remaining > 0) {
    const totalMinutes = Math.ceil(remaining / 60_000);
    const days = Math.floor(totalMinutes / 1_440);
    const hours = Math.floor((totalMinutes % 1_440) / 60);
    const minutes = totalMinutes % 60;
    if (days > 0) return `${days}天 ${hours}小时后重置`;
    if (hours > 0) return `${hours}小时 ${minutes}分后重置`;
    return `${minutes}分钟后重置`;
  }
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatUpdated(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "刚刚更新";
  return `更新于 ${date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })}`;
}

function formatPercent(value: number) {
  const normalized = Math.max(0, Math.min(100, value));
  return Number.isInteger(normalized) ? String(normalized) : normalized.toFixed(1);
}

export function CodexUsageWidget({ className = "" }: CodexUsageWidgetProps) {
  const [usage, setUsage] = useState<CodexUsageSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    if (!isTauri()) {
      setError("Codex 用量仅在桌面应用中可用");
      return;
    }
    setRefreshing(true);
    try {
      const result = await invoke<CodexUsageSnapshot>("get_codex_usage");
      setUsage(result);
      setError(result.available ? null : "当前账户未返回可展示的额度窗口");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useScheduler(refresh, 60_000);

  if (error) {
    return (
      <div className={`codex-usage codex-usage--state ${className}`}>
        <span className="cu-mark" aria-hidden="true">
          ›_
        </span>
        <strong>CODEX 未连接</strong>
        <span>{error}</span>
        <button type="button" onClick={() => void refresh()}>
          重新检测
        </button>
      </div>
    );
  }

  if (!usage) {
    return (
      <div className={`codex-usage codex-usage--state ${className}`} role="status">
        <span className="cu-mark cu-mark--pulse" aria-hidden="true">
          ›_
        </span>
        <span>正在读取 Codex 用量…</span>
      </div>
    );
  }

  const plan = usage.planType
    ? (PLAN_NAMES[usage.planType.toLowerCase()] ?? usage.planType.toUpperCase())
    : "ACCOUNT";

  return (
    <div className={`codex-usage ${className}`} aria-busy={refreshing}>
      <header className="cu-header">
        <div className="cu-brand">
          <span className="cu-mark" aria-hidden="true">
            <span>&gt;</span>
            <span>_</span>
          </span>
          <span className="cu-title-group">
            <strong className="widget-card-title">Codex</strong>
            <span>额度监控</span>
          </span>
        </div>
        <span className="cu-plan">
          <i aria-hidden="true" />
          {plan}
        </span>
      </header>

      <div className={`cu-windows cu-windows--${Math.min(usage.windows.length, 2)}`}>
        {usage.windows.slice(0, 2).map((window) => {
          const remaining = Math.max(0, 100 - window.usedPercent);
          const style = { "--cu-remaining": `${remaining}%` } as CSSProperties;
          const state = remaining <= 10 ? "critical" : remaining <= 30 ? "warning" : "healthy";
          return (
            <article
              className={`cu-window cu-window--${state}`}
              key={`${window.label}-${window.windowDurationMins}`}
              style={style}
            >
              <div className="cu-window-header">
                <strong>{window.label}额度</strong>
                <span>滚动周期</span>
              </div>

              <div className="cu-metric">
                <div className="cu-available">
                  <strong>{formatPercent(remaining)}</strong>
                  <span>
                    <b>%</b>
                    可用
                  </span>
                </div>
                <div className="cu-used-text">
                  <span>已使用</span>
                  <strong>{formatPercent(window.usedPercent)}%</strong>
                </div>
              </div>

              <div
                className="cu-progress"
                role="progressbar"
                aria-label={`${window.label}额度剩余`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={remaining}
              >
                <span />
              </div>

              <div className="cu-reset-row">
                <span className="cu-reset">
                  <i aria-hidden="true" />
                  {formatReset(window.resetsAt)}
                </span>
                <span className="cu-state-label">
                  {state === "critical"
                    ? "额度紧张"
                    : state === "warning"
                      ? "注意用量"
                      : "状态良好"}
                </span>
              </div>
            </article>
          );
        })}
      </div>

      <footer className="cu-footer">
        <span className="cu-reset-cards">
          <span className="cu-card-icon" aria-hidden="true">
            R
          </span>
          <span>
            重置卡 <strong>{usage.resetCards ?? "—"}</strong>
          </span>
        </span>
        <span className="cu-footer-actions">
          <span className="cu-updated">{formatUpdated(usage.updatedAt)}</span>
          <button
            type="button"
            className="cu-refresh"
            disabled={refreshing}
            onClick={() => void refresh()}
            aria-label="刷新 Codex 用量"
            title="刷新"
          >
            <span aria-hidden="true">↻</span>
          </button>
        </span>
      </footer>
    </div>
  );
}
