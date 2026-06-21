/**
 * HTTP Status Monitor Widget (PRD Section 9.11).
 *
 * Customizable endpoint monitoring with CRUD.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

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
          const saved = JSON.parse(v || "[]");
          if (saved.length > 0) {
            setEndpoints(saved.map((e: any) => ({ ...e, status: "checking" as const, statusCode: 0, responseTime: 0 })));
          } else {
            setEndpoints(DEFAULT_ENDPOINTS.map(e => ({ ...e, status: "checking" as const, statusCode: 0, responseTime: 0 })));
          }
        } catch {
          setEndpoints(DEFAULT_ENDPOINTS.map(e => ({ ...e, status: "checking" as const, statusCode: 0, responseTime: 0 })));
        }
      })
      .catch(() => {
        setEndpoints(DEFAULT_ENDPOINTS.map(e => ({ ...e, status: "checking" as const, statusCode: 0, responseTime: 0 })));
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
  useEffect(() => {
    if (endpoints.length === 0) return;

    const checkAll = async () => {
      for (const ep of endpoints) {
        try {
          const result = await invoke<any>("check_http_status", { url: ep.url });
          setEndpoints(prev => prev.map(e =>
            e.id === ep.id
              ? { ...e, status: result.status < 400 ? "up" as const : "down" as const, statusCode: result.status, responseTime: result.response_time_ms }
              : e
          ));
        } catch {
          setEndpoints(prev => prev.map(e =>
            e.id === ep.id ? { ...e, status: "down" as const, statusCode: 0, responseTime: 0 } : e
          ));
        }
      }
    };

    checkAll();
    const timer = setInterval(checkAll, 60000);
    return () => clearInterval(timer);
  }, [endpoints.length]);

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
    const updated = endpoints.filter(e => e.id !== id);
    setEndpoints(updated);
    saveEndpoints(updated);
  };

  const updateEndpoint = (id: string, updates: Partial<HttpEndpoint>) => {
    const updated = endpoints.map(e => e.id === id ? { ...e, ...updates } : e);
    setEndpoints(updated);
    saveEndpoints(updated);
    setEditing(null);
  };

  return (
    <div className={`http-monitor ${className}`}>
      <div className="http-header">
        <span className="http-title">🌐 服务监测</span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="http-count">{endpoints.filter(e => e.status === "up").length}/{endpoints.length} 在线</span>
          <button className="http-add-btn" onClick={() => setShowAdd(!showAdd)}>+</button>
        </div>
      </div>

      {/* Add Form */}
      {showAdd && (
        <div className="http-add-form">
          <input className="http-input" placeholder="名称" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="http-input" placeholder="URL" value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <div className="http-form-actions">
            <button className="http-btn http-btn-add" onClick={addEndpoint}>添加</button>
            <button className="http-btn" onClick={() => setShowAdd(false)}>取消</button>
          </div>
        </div>
      )}

      {/* Endpoint List */}
      <div className="http-list">
        {endpoints.map(ep => {
          if (editing === ep.id) {
            return (
              <div key={ep.id} className="http-item http-editing">
                <input className="http-input" defaultValue={ep.name}
                  onBlur={(e) => updateEndpoint(ep.id, { name: e.target.value })} />
                <input className="http-input" defaultValue={ep.url}
                  onBlur={(e) => updateEndpoint(ep.id, { url: e.target.value })} />
                <button className="http-btn" onClick={() => setEditing(null)}>✓</button>
              </div>
            );
          }

          return (
            <div key={ep.id} className={`http-item http-${ep.status}`}>
              <span className="http-dot" />
              <span className="http-name">{ep.name}</span>
              <span className="http-code">{ep.statusCode || "—"}</span>
              <span className="http-time">{ep.responseTime > 0 ? `${ep.responseTime}ms` : "—"}</span>
              <div className="http-actions">
                <button className="http-action-btn" onClick={() => setEditing(ep.id)}>✎</button>
                <button className="http-action-btn http-action-delete" onClick={() => deleteEndpoint(ep.id)}>✕</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
