/**
 * Diagnostics Page (PRD Section 17).
 *
 * Shows system info, data source status, recent errors.
 * Diagnostic exports auto-redact sensitive data.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { notify } from "../shared/notifications";
import { getErrorMessage } from "../shared/errors";
import "../widgets/widgets.css";
import "../styles/pages.css";

interface DiagnosticsPageProps {
  onBack: () => void;
}

interface Diagnostics {
  app_version: string;
  platform: string;
  arch: string;
  schema_version: number;
  db_path: string;
  log_directory?: string;
  uptime_seconds?: number;
  memory_total_mb?: number;
  memory_used_mb?: number;
  cpu_cores?: number;
  rust_version?: string;
  collected_at?: string;
  webview2_version?: string;
  monitors?: Array<{
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    primary: boolean;
  }>;
  recent_errors?: Array<{ time: string; message: string; source?: string }>;
  plugin_status?: { third_party_enabled: boolean; installed: unknown[]; message?: string };
  data_source_status?: { adapters: Array<{ name: string; status: string }>; message?: string };
  [key: string]: unknown;
}

function formatUptime(seconds: number): string {
  if (!seconds) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}天 ${h}小时`;
  if (h > 0) return `${h}小时 ${m}分钟`;
  return `${m}分钟`;
}

export function DiagnosticsPage({ onBack }: DiagnosticsPageProps) {
  const [diag, setDiag] = useState<Diagnostics | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<string>("");

  useEffect(() => {
    invoke<Diagnostics>("get_diagnostics")
      .then(setDiag)
      .catch((e) => {
        setExportResult(`加载诊断信息失败: ${e}`);
      });
  }, []);

  const handleExport = async () => {
    setExporting(true);
    setExportResult("");
    try {
      const path = await invoke<string>("export_diagnostic_package");
      setExportResult(`已导出到: ${path}`);
      notify("success", "诊断包已导出", path);
    } catch (e: unknown) {
      const msg = getErrorMessage(e);
      setExportResult(`导出失败: ${msg}`);
      if (!msg.includes("取消")) {
        notify("error", "导出失败", msg);
      }
    } finally {
      setExporting(false);
    }
  };

  const copyDiagnostics = async () => {
    if (!diag) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(diag, null, 2));
      notify("success", "已复制", "诊断信息已复制到剪贴板");
    } catch {
      notify("error", "复制失败", "剪贴板不可用");
    }
  };

  const sections = diag
    ? [
        {
          title: "应用",
          items: [
            { label: "版本", value: diag.app_version },
            { label: "平台", value: diag.platform },
            { label: "架构", value: diag.arch },
            { label: "Rust 版本", value: diag.rust_version || "—" },
            { label: "WebView2 版本", value: diag.webview2_version || "—" },
            { label: "运行时长", value: formatUptime(diag.uptime_seconds || 0) },
            {
              label: "采集时间",
              value: diag.collected_at ? new Date(diag.collected_at).toLocaleString("zh-CN") : "—",
            },
          ],
        },
        {
          title: "数据库",
          items: [
            { label: "Schema 版本", value: String(diag.schema_version) },
            { label: "路径", value: diag.db_path },
          ],
        },
        {
          title: "系统资源",
          items: [
            { label: "CPU 核心", value: String(diag.cpu_cores || "—") },
            { label: "内存总量", value: diag.memory_total_mb ? `${diag.memory_total_mb} MB` : "—" },
            { label: "内存使用", value: diag.memory_used_mb ? `${diag.memory_used_mb} MB` : "—" },
          ],
        },
        {
          title: "显示器",
          items: (diag.monitors || []).map((m, i) => ({
            label: m.name || `显示器 ${i + 1}`,
            value: `${m.width}×${m.height} @ (${m.x},${m.y})${m.primary ? " [主]" : ""}`,
          })),
        },
        { title: "日志", items: [{ label: "日志目录", value: diag.log_directory || "—" }] },
      ]
    : [];

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>
          ← 返回
        </button>
        <h1>诊断</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="header-btn" onClick={copyDiagnostics} disabled={!diag}>
            📋 复制
          </button>
          <button className="header-btn" onClick={handleExport} disabled={!diag || exporting}>
            {exporting ? "导出中..." : "📦 导出诊断包"}
          </button>
        </div>
      </header>
      <main className="app-main">
        {exportResult && (
          <div
            className="settings-section"
            style={{
              borderColor: exportResult.includes("失败") ? "var(--neon-pink)" : "var(--neon-green)",
            }}
          >
            <div className="settings-value" style={{ wordBreak: "break-all", fontSize: 13 }}>
              {exportResult}
            </div>
          </div>
        )}
        {diag ? (
          <>
            {sections.map((s) => (
              <div key={s.title} className="settings-section">
                <div className="settings-title">{s.title}</div>
                {s.items.length === 0 ? (
                  <div className="settings-row">
                    <span className="settings-value">无</span>
                  </div>
                ) : (
                  s.items.map((item) => (
                    <div key={item.label} className="settings-row">
                      <span>{item.label}</span>
                      <span
                        className="settings-value"
                        style={{ wordBreak: "break-all", maxWidth: "60%", textAlign: "right" }}
                      >
                        {item.value}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ))}

            {/* 数据源状态 */}
            {diag.data_source_status && (
              <div className="settings-section">
                <div className="settings-title">数据源状态</div>
                {diag.data_source_status.adapters.map((a) => (
                  <div key={a.name} className="settings-row">
                    <span>{a.name}</span>
                    <span
                      className="settings-value"
                      style={{
                        color: a.status === "active" ? "var(--neon-green)" : "var(--neon-pink)",
                      }}
                    >
                      {a.status === "active" ? "● 正常" : "● 异常"}
                    </span>
                  </div>
                ))}
                {diag.data_source_status.message && (
                  <div className="settings-row">
                    <span className="settings-value" style={{ fontSize: 12 }}>
                      {diag.data_source_status.message}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* 插件状态 */}
            {diag.plugin_status && (
              <div className="settings-section">
                <div className="settings-title">插件状态</div>
                <div className="settings-row">
                  <span>第三方插件执行</span>
                  <span className="settings-value">
                    {diag.plugin_status.third_party_enabled ? "已启用" : "未启用"}
                  </span>
                </div>
                {diag.plugin_status.message && (
                  <div className="settings-row">
                    <span className="settings-value" style={{ fontSize: 12 }}>
                      {diag.plugin_status.message}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* 最近错误 */}
            <div className="settings-section">
              <div className="settings-title">最近错误</div>
              {(diag.recent_errors || []).length === 0 ? (
                <div className="settings-row">
                  <span className="settings-value">暂无错误记录</span>
                </div>
              ) : (
                (diag.recent_errors || []).map((err, i) => (
                  <div
                    key={i}
                    className="settings-row"
                    style={{ flexDirection: "column", alignItems: "flex-start" }}
                  >
                    <span
                      className="settings-value"
                      style={{ fontSize: 11, color: "var(--text-dim)" }}
                    >
                      {err.time}
                      {err.source ? ` · ${err.source}` : ""}
                    </span>
                    <span
                      className="settings-value"
                      style={{ color: "var(--neon-pink)", wordBreak: "break-all" }}
                    >
                      {err.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div style={{ padding: 24, color: "var(--text-dim)", textAlign: "center" }}>
            加载中...
          </div>
        )}
      </main>
    </div>
  );
}
