/**
 * Diagnostics Page (PRD Section 17).
 *
 * Shows system info, data source status, recent errors.
 * Diagnostic exports auto-redact sensitive data.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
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
  [key: string]: unknown;
}

export function DiagnosticsPage({ onBack }: DiagnosticsPageProps) {
  const [diag, setDiag] = useState<Diagnostics | null>(null);

  useEffect(() => {
    invoke<Diagnostics>("get_diagnostics").then(setDiag).catch(() => {});
  }, []);

  const sections = diag
    ? [
        { title: "应用", items: [
          { label: "版本", value: diag.app_version },
          { label: "平台", value: diag.platform },
          { label: "架构", value: diag.arch },
        ]},
        { title: "数据库", items: [
          { label: "Schema 版本", value: String(diag.schema_version) },
          { label: "路径", value: diag.db_path },
        ]},
        { title: "系统", items: [
          { label: "平台", value: diag.platform },
          { label: "架构", value: diag.arch },
        ]},
      ]
    : [];

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>← 返回</button>
        <h1>诊断</h1>
        <span />
      </header>
      <main className="app-main">
        {diag ? (
          sections.map((s) => (
            <div key={s.title} className="settings-section">
              <div className="settings-title">{s.title}</div>
              {s.items.map((item) => (
                <div key={item.label} className="settings-row">
                  <span>{item.label}</span>
                  <span className="settings-value">{item.value}</span>
                </div>
              ))}
            </div>
          ))
        ) : (
          <div style={{ padding: 24, color: "var(--text-dim)", textAlign: "center" }}>
            加载中...
          </div>
        )}
      </main>
    </div>
  );
}
