/**
 * Data Source Center (PRD Section 6.4, P1-4).
 *
 * Manage external data sources: list/create/edit/test/delete.
 * Each data source has type, config JSON, refresh interval, and health status.
 */

import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { notify } from "../shared/notifications";
import { getErrorMessage } from "../shared/errors";
import "../widgets/widgets.css";
import "../styles/pages.css";

interface DataSourcePageProps {
  onBack: () => void;
}

interface DataSource {
  id: string;
  type: string;
  name: string;
  config: string;
  credential_ref: string | null;
  refresh_interval: number;
  last_success_at: string | null;
  last_error: string | null;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

type EditorMode = "none" | "create" | "edit";

const DS_TYPES = [
  { value: "http", label: "HTTP 接口" },
  { value: "weather", label: "天气" },
  { value: "rss", label: "RSS 订阅" },
  { value: "github", label: "GitHub" },
  { value: "stock", label: "股票" },
  { value: "crypto", label: "加密货币" },
  { value: "custom", label: "自定义" },
];

const DEFAULT_CONFIG_BY_TYPE: Record<string, string> = {
  http: JSON.stringify({ url: "", method: "GET", headers: {}, timeout_ms: 5000 }, null, 2),
  weather: JSON.stringify({ city: "", units: "metric", timeout_ms: 5000 }, null, 2),
  rss: JSON.stringify({ url: "", timeout_ms: 5000 }, null, 2),
  github: JSON.stringify({ repo: "", timeout_ms: 5000 }, null, 2),
  stock: JSON.stringify({ symbol: "", timeout_ms: 5000 }, null, 2),
  crypto: JSON.stringify({ symbol: "", currency: "usd", timeout_ms: 5000 }, null, 2),
  custom: "{}",
};

function formatTime(s: string | null): string {
  if (!s) return "—";
  try {
    return new Date(s.replace(" ", "T") + "Z").toLocaleString("zh-CN");
  } catch {
    return s;
  }
}

export function DataSourcePage({ onBack }: DataSourcePageProps) {
  const [sources, setSources] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [editorMode, setEditorMode] = useState<EditorMode>("none");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [testingIds, setTestingIds] = useState<Set<string>>(new Set());

  // Form state
  const [fName, setFName] = useState("");
  const [fType, setFType] = useState("http");
  const [fConfig, setFConfig] = useState(DEFAULT_CONFIG_BY_TYPE["http"]);
  const [fRefresh, setFRefresh] = useState(60);
  const [fEnabled, setFEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const list = await invoke<DataSource[]>("list_data_sources");
      setSources(list);
    } catch (e: unknown) {
      notify("error", "加载数据源失败", getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const openCreate = () => {
    setEditorMode("create");
    setEditingId(null);
    setFName("");
    setFType("http");
    setFConfig(DEFAULT_CONFIG_BY_TYPE["http"]);
    setFRefresh(60);
    setFEnabled(true);
  };

  const openEdit = (ds: DataSource) => {
    setEditorMode("edit");
    setEditingId(ds.id);
    setFName(ds.name);
    setFType(ds.type);
    setFConfig(ds.config || DEFAULT_CONFIG_BY_TYPE[ds.type] || "{}");
    setFRefresh(ds.refresh_interval);
    setFEnabled(ds.enabled);
  };

  const closeEditor = () => {
    setEditorMode("none");
    setEditingId(null);
  };

  const onTypeChange = (t: string) => {
    setFType(t);
    // 仅在创建模式或编辑模式下且当前 config 为空/默认时切换默认 config
    setFConfig(DEFAULT_CONFIG_BY_TYPE[t] || "{}");
  };

  const handleSave = async () => {
    if (!fName.trim()) {
      notify("warning", "名称不能为空", "请填写数据源名称");
      return;
    }
    // 校验 config 是否合法 JSON
    try {
      JSON.parse(fConfig);
    } catch {
      notify("error", "配置 JSON 无效", "请检查 config 字段的 JSON 格式");
      return;
    }
    setSaving(true);
    try {
      if (editorMode === "create") {
        await invoke<DataSource>("create_data_source", {
          input: {
            type: fType,
            name: fName.trim(),
            config: fConfig,
            refresh_interval: fRefresh,
            enabled: fEnabled,
          },
        });
        notify("success", "已创建", `数据源 "${fName}" 已创建`);
      } else if (editorMode === "edit" && editingId) {
        await invoke<DataSource>("update_data_source", {
          id: editingId,
          input: {
            name: fName.trim(),
            config: fConfig,
            refresh_interval: fRefresh,
            enabled: fEnabled,
          },
        });
        notify("success", "已保存", `数据源 "${fName}" 已更新`);
      }
      closeEditor();
      await reload();
    } catch (e: unknown) {
      notify("error", "保存失败", getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (ds: DataSource) => {
    setTestingIds((s) => new Set(s).add(ds.id));
    try {
      const result = await invoke<{ success: boolean; message: string; latency_ms?: number }>(
        "test_data_source",
        { id: ds.id },
      );
      if (result.success) {
        notify(
          "success",
          "测试成功",
          `${ds.name}: ${result.message}${result.latency_ms != null ? ` (${result.latency_ms}ms)` : ""}`,
        );
      } else {
        notify("warning", "测试未通过", `${ds.name}: ${result.message}`);
      }
      await reload();
    } catch (e: unknown) {
      notify("error", "测试失败", `${ds.name}: ${getErrorMessage(e)}`);
      await reload();
    } finally {
      setTestingIds((s) => {
        const n = new Set(s);
        n.delete(ds.id);
        return n;
      });
    }
  };

  const handleDelete = async (ds: DataSource) => {
    if (!confirm(`确定要删除数据源 "${ds.name}" 吗？此操作不可撤销。`)) return;
    try {
      await invoke("delete_data_source", { id: ds.id });
      notify("success", "已删除", `数据源 "${ds.name}" 已删除`);
      await reload();
    } catch (e: unknown) {
      notify("error", "删除失败", getErrorMessage(e));
    }
  };

  const handleToggleEnabled = async (ds: DataSource) => {
    try {
      await invoke<DataSource>("update_data_source", {
        id: ds.id,
        input: { enabled: !ds.enabled },
      });
      await reload();
    } catch (e: unknown) {
      notify("error", "切换失败", getErrorMessage(e));
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>
          ← 返回
        </button>
        <h1>数据源中心</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="header-btn" onClick={reload} disabled={loading}>
            {loading ? "刷新中..." : "🔄 刷新"}
          </button>
          <button className="header-btn" onClick={openCreate} disabled={editorMode !== "none"}>
            ➕ 新建
          </button>
        </div>
      </header>
      <main className="app-main">
        {editorMode !== "none" && (
          <div className="settings-section">
            <div className="settings-title">
              {editorMode === "create" ? "新建数据源" : "编辑数据源"}
            </div>
            <div className="settings-row">
              <label htmlFor="data-source-name">名称</label>
              <input
                id="data-source-name"
                className="settings-input"
                style={{ flex: 1, minWidth: 200 }}
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="例如：北京天气"
              />
            </div>
            <div className="settings-row">
              <label htmlFor="data-source-type">类型</label>
              <select
                id="data-source-type"
                className="header-select"
                value={fType}
                onChange={(e) => onTypeChange(e.target.value)}
                disabled={editorMode === "edit"}
                style={{ minWidth: 160 }}
              >
                {DS_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="settings-row">
              <label htmlFor="data-source-refresh">刷新间隔 (秒)</label>
              <input
                id="data-source-refresh"
                className="settings-input"
                type="number"
                min={5}
                style={{ width: 100 }}
                value={fRefresh}
                onChange={(e) => setFRefresh(Math.max(5, Number(e.target.value) || 60))}
              />
            </div>
            <div className="settings-row">
              <label htmlFor="data-source-enabled">启用</label>
              <input
                id="data-source-enabled"
                type="checkbox"
                checked={fEnabled}
                onChange={(e) => setFEnabled(e.target.checked)}
              />
            </div>
            <div
              className="settings-row"
              style={{ flexDirection: "column", alignItems: "stretch" }}
            >
              <label htmlFor="data-source-config" style={{ marginBottom: 6 }}>
                配置 (JSON)
              </label>
              <textarea
                id="data-source-config"
                className="settings-input"
                style={{
                  width: "100%",
                  minHeight: 160,
                  fontFamily: "var(--font-mono, monospace)",
                  fontSize: 12,
                }}
                value={fConfig}
                onChange={(e) => setFConfig(e.target.value)}
                spellCheck={false}
              />
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="header-btn" onClick={handleSave} disabled={saving}>
                {saving ? "保存中..." : "💾 保存"}
              </button>
              <button className="header-btn" onClick={closeEditor} disabled={saving}>
                取消
              </button>
            </div>
          </div>
        )}

        <div className="settings-section">
          <div className="settings-title">已配置数据源 ({sources.length})</div>
          {loading && sources.length === 0 ? (
            <div className="settings-row">
              <span className="settings-value">加载中...</span>
            </div>
          ) : sources.length === 0 ? (
            <div className="settings-row">
              <span className="settings-value">暂无数据源，点击 "新建" 添加</span>
            </div>
          ) : (
            sources.map((ds) => (
              <div
                key={ds.id}
                className="settings-row"
                style={{
                  flexDirection: "column",
                  alignItems: "stretch",
                  gap: 6,
                  padding: "8px 0",
                  borderBottom: "1px solid var(--border-dim, rgba(255,255,255,0.08))",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}
                  >
                    <span
                      style={{
                        display: "inline-block",
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: ds.enabled
                          ? ds.last_error
                            ? "var(--neon-pink)"
                            : ds.last_success_at
                              ? "var(--neon-green)"
                              : "var(--text-dim)"
                          : "var(--text-dim)",
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        fontWeight: 600,
                        flex: 1,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {ds.name}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        color: "var(--text-dim)",
                        background: "rgba(255,255,255,0.06)",
                        padding: "2px 8px",
                        borderRadius: 4,
                      }}
                    >
                      {ds.type}
                    </span>
                    <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
                      {ds.refresh_interval}s
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                    <button
                      className="header-btn"
                      style={{ fontSize: 12, padding: "4px 10px" }}
                      onClick={() => handleTest(ds)}
                      disabled={testingIds.has(ds.id)}
                    >
                      {testingIds.has(ds.id) ? "测试中..." : "🧪 测试"}
                    </button>
                    <button
                      className="header-btn"
                      style={{ fontSize: 12, padding: "4px 10px" }}
                      onClick={() => openEdit(ds)}
                    >
                      ✏ 编辑
                    </button>
                    <button
                      className="header-btn"
                      style={{ fontSize: 12, padding: "4px 10px" }}
                      onClick={() => handleToggleEnabled(ds)}
                    >
                      {ds.enabled ? "⏸ 停用" : "▶ 启用"}
                    </button>
                    <button
                      className="header-btn"
                      style={{ fontSize: 12, padding: "4px 10px", color: "var(--neon-pink)" }}
                      onClick={() => handleDelete(ds)}
                    >
                      🗑 删除
                    </button>
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: 16,
                    fontSize: 11,
                    color: "var(--text-dim)",
                    flexWrap: "wrap",
                  }}
                >
                  <span>最近成功: {formatTime(ds.last_success_at)}</span>
                  <span>创建: {formatTime(ds.created_at)}</span>
                </div>
                {ds.last_error && (
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--neon-pink)",
                      wordBreak: "break-all",
                      background: "rgba(255,0,80,0.06)",
                      padding: "4px 8px",
                      borderRadius: 4,
                    }}
                  >
                    ⚠ {ds.last_error}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="settings-section">
          <div className="settings-title">提示</div>
          <div className="settings-row">
            <span className="settings-value" style={{ fontSize: 12, lineHeight: 1.6 }}>
              • 配置 JSON 不允许保存 API Key、Token、密码等敏感凭据。
              <br />
              • "测试" 会执行一次实际请求并记录成功/失败到数据库，可在诊断页面查看。
              <br />• 刷新间隔最小 5 秒；后台调度器按间隔自动拉取数据并写入缓存。
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
