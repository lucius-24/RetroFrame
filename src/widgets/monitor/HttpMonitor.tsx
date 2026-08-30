/**
 * HTTP Status Monitor Widget (PRD Section 9.11).
 *
 * Customizable endpoint monitoring with CRUD.
 */

import { useCallback, useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface HttpEndpoint {
  id: string;
  name: string;
  url: string;
  status: "up" | "down" | "checking";
  statusCode: number;
  responseTime: number;
}

interface HttpMonitorProps {
  className?: string;
}

interface SavedHttpEndpoint {
  id: string;
  name: string;
  url: string;
}

interface HttpStatusResult {
  status: number;
  response_time_ms: number;
}

const DEFAULT_ENDPOINTS = [
  { id: "1", name: "GitHub API", url: "https://api.github.com" },
  { id: "2", name: "Open-Meteo", url: "https://api.open-meteo.com/v1/forecast" },
  { id: "3", name: "百度", url: "https://www.baidu.com" },
];

const STORAGE_KEY = "http_endpoints";

export function HttpMonitor({ className = "" }: HttpMonitorProps) {
  const [endpoints, setEndpoints] = useState<HttpEndpoint[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", url: "" });

  // Load from DB
  useEffect(() => {
    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        try {
          const saved = JSON.parse(v || "[]") as SavedHttpEndpoint[];
          if (saved.length > 0) {
            setEndpoints(
              saved.map((e) => ({
                ...e,
                status: "checking" as const,
                statusCode: 0,
                responseTime: 0,
              })),
            );
          } else {
            setEndpoints(
              DEFAULT_ENDPOINTS.map((e) => ({
                ...e,
                status: "checking" as const,
                statusCode: 0,
                responseTime: 0,
              })),
            );
          }
        } catch {
          setEndpoints(
            DEFAULT_ENDPOINTS.map((e) => ({
              ...e,
              status: "checking" as const,
              statusCode: 0,
              responseTime: 0,
            })),
          );
        }
      })
      .catch(() => {
        setEndpoints(
          DEFAULT_ENDPOINTS.map((e) => ({
            ...e,
            status: "checking" as const,
            statusCode: 0,
            responseTime: 0,
          })),
        );
      });
  }, []);

  // Save endpoints to DB
  const saveEndpoints = async (eps: HttpEndpoint[]) => {
    const toSave = eps.map(({ id, name, url }) => ({ id, name, url }));
    try {
      await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(toSave) });
    } catch (e) {
      console.error("Failed to save endpoints:", e);
    }
  };

  // Check all endpoints
  // 用 useRef 持有最新 endpoints，避免依赖数组变化导致 interval 反复重建，
  // 同时确保 checkAll 总是用最新的 URL 列表（修复编辑 endpoint 不生效的 bug）。
  const endpointsRef = useRef(endpoints);
  endpointsRef.current = endpoints;

  const checkAll = useCallback(async () => {
    const current = endpointsRef.current;
    if (current.length === 0) return;
    // Promise.allSettled 并发请求所有 endpoint，避免串行 5s × N 的卡顿。
    const results = await Promise.allSettled(
      current.map((ep) =>
        invoke<HttpStatusResult>("check_http_status", { url: ep.url }).then((r) => ({
          id: ep.id,
          result: r,
        })),
      ),
    );
    // 单次 setEndpoints 减少 re-render 次数（N 次 → 1 次）
    setEndpoints((prev) =>
      prev.map((e) => {
        const r = results.find(
          (res): res is PromiseFulfilledResult<{ id: string; result: HttpStatusResult }> =>
            res.status === "fulfilled" && res.value.id === e.id,
        );
        if (r) {
          const { result } = r.value;
          return {
            ...e,
            status: result.status < 400 ? ("up" as const) : ("down" as const),
            statusCode: result.status,
            responseTime: result.response_time_ms,
          };
        }
        // rejected = 该 endpoint 请求失败，标记为 down
        return { ...e, status: "down" as const, statusCode: 0, responseTime: 0 };
      }),
    );
  }, []);
  useEffect(() => {
    if (endpoints.length === 0) return;
    checkAll();
  }, [checkAll, endpoints.length]);
  useScheduler(checkAll, 60000);

  const addEndpoint = () => {
    if (!form.name || !form.url) return;
    const newEp: HttpEndpoint = {
      id: Date.now().toString(),
      name: form.name,
      url: form.url.startsWith("http") ? form.url : `https://${form.url}`,
      status: "checking",
      statusCode: 0,
      responseTime: 0,
    };
    const updated = [...endpoints, newEp];
    setEndpoints(updated);
    saveEndpoints(updated);
    setForm({ name: "", url: "" });
    setShowAdd(false);
  };

  const deleteEndpoint = (id: string) => {
    const updated = endpoints.filter((e) => e.id !== id);
    setEndpoints(updated);
    saveEndpoints(updated);
  };

  const updateEndpoint = (id: string, updates: Partial<HttpEndpoint>) => {
    const updated = endpoints.map((e) => (e.id === id ? { ...e, ...updates } : e));
    setEndpoints(updated);
    saveEndpoints(updated);
    setEditing(null);
  };

  return (
    <div className={`http-monitor ${className}`}>
      <div className="http-header">
        <span className="http-title widget-card-title">🌐 服务监测</span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="http-count">
            {endpoints.filter((e) => e.status === "up").length}/{endpoints.length} 在线
          </span>
          <button className="http-add-btn" onClick={() => setShowAdd(!showAdd)}>
            +
          </button>
        </div>
      </div>

      {/* Add Form */}
      {showAdd && (
        <div className="http-add-form">
          <input
            className="http-input"
            placeholder="名称"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="http-input"
            placeholder="URL"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
          />
          <div className="http-form-actions">
            <button className="http-btn http-btn-add" onClick={addEndpoint}>
              添加
            </button>
            <button className="http-btn" onClick={() => setShowAdd(false)}>
              取消
            </button>
          </div>
        </div>
      )}

      {/* Endpoint List */}
      <div className="http-list">
        {endpoints.length === 0 && (
          <div
            className="http-empty"
            style={{
              textAlign: "center",
              padding: 16,
              color: "var(--text-dim)",
              fontSize: "0.7rem",
            }}
          >
            暂无监测站点，点击右上角 + 添加
          </div>
        )}
        {endpoints.map((ep) => {
          if (editing === ep.id) {
            return (
              <div key={ep.id} className="http-item http-editing">
                <input
                  className="http-input"
                  defaultValue={ep.name}
                  onBlur={(e) => updateEndpoint(ep.id, { name: e.target.value })}
                />
                <input
                  className="http-input"
                  defaultValue={ep.url}
                  onBlur={(e) => updateEndpoint(ep.id, { url: e.target.value })}
                />
                <button className="http-btn" onClick={() => setEditing(null)}>
                  ✓
                </button>
              </div>
            );
          }

          return (
            <div key={ep.id} className={`http-item http-${ep.status}`}>
              <span className="http-dot" />
              <span className="http-name">{ep.name}</span>
              <span className="http-code">{ep.statusCode || "—"}</span>
              <span className="http-time">
                {ep.responseTime > 0 ? `${ep.responseTime}ms` : "—"}
              </span>
              <div className="http-actions">
                <button className="http-action-btn" onClick={() => setEditing(ep.id)}>
                  ✎
                </button>
                <button
                  className="http-action-btn http-action-delete"
                  onClick={() => deleteEndpoint(ep.id)}
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
