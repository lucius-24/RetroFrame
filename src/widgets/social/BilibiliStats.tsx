/**
 * B站粉丝统计组件
 * 通过 B站公开 API 获取粉丝数、关注数和投稿数。
 * UID 为 B站用户 UID（纯数字），可在用户空间页 URL 中找到。
 */

import { useCallback, useState, useEffect, useRef } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { useScheduler } from "../../shared/useScheduler";

interface BilibiliStatsProps {
  uid?: string;
  className?: string;
}

interface BilibiliData {
  name: string;
  face: string;
  level: number;
  followers: number;
  following: number;
  archives: number | null;
  uid: string;
}

const UID_KEY = "bilibili_uid";
const UID_CHANGED_EVENT = "bilibili-uid-changed";

function parseSavedUid(saved: string): string {
  if (!saved) return "";
  try {
    const parsed: unknown = JSON.parse(saved);
    return typeof parsed === "string" ? parsed.trim() : "";
  } catch {
    return saved.trim();
  }
}

function formatNumber(n: number): string {
  if (n >= 100_000_000) return (n / 100_000_000).toFixed(1) + "亿";
  if (n >= 10_000) return (n / 10_000).toFixed(1) + "万";
  return String(n);
}

export function BilibiliStats({ uid: propUid = "2", className = "" }: BilibiliStatsProps) {
  const [uid, setUid] = useState(propUid);
  const [data, setData] = useState<BilibiliData | null>(null);
  const [editing, setEditing] = useState(false);
  const [editUid, setEditUid] = useState(uid);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(!isTauri());
  const requestRevision = useRef(0);
  const uidRef = useRef(propUid);

  const applyUid = useCallback((nextUid: string) => {
    const normalized = nextUid.trim();
    if (!normalized) return;
    if (uidRef.current === normalized) {
      setEditUid(normalized);
      return;
    }
    uidRef.current = normalized;
    requestRevision.current += 1;
    setUid(normalized);
    setEditUid(normalized);
  }, []);

  // Load saved uid from settings
  useEffect(() => {
    let disposed = false;
    if (!isTauri()) {
      setSettingsLoaded(true);
      return;
    }
    invoke<string>("get_setting", { key: UID_KEY })
      .catch(() => "")
      .then((saved) => {
        if (disposed) return;
        const savedUid = parseSavedUid(saved);
        if (savedUid) applyUid(savedUid);
        setSettingsLoaded(true);
      });
    return () => {
      disposed = true;
    };
  }, [applyUid]);

  // Keep every mounted preview/scene widget and every Tauri window on the
  // same UID. The DOM event updates this webview immediately; the Tauri event
  // reaches standalone desktop-widget windows.
  useEffect(() => {
    const handleLocalChange = (event: Event) => {
      applyUid((event as CustomEvent<string>).detail);
    };
    window.addEventListener(UID_CHANGED_EVENT, handleLocalChange);

    let disposed = false;
    let unlisten: UnlistenFn | undefined;
    if (isTauri()) {
      listen<string>(UID_CHANGED_EVENT, (event) => applyUid(event.payload))
        .then((cleanup) => {
          if (disposed) cleanup();
          else unlisten = cleanup;
        })
        .catch(() => {});
    }

    return () => {
      disposed = true;
      window.removeEventListener(UID_CHANGED_EVENT, handleLocalChange);
      unlisten?.();
    };
  }, [applyUid]);

  // Fetch data
  const fetchData = useCallback(async () => {
    if (!settingsLoaded) return;
    const revision = ++requestRevision.current;
    setLoading(true);
    setError(null);
    if (!isTauri()) {
      setError("B站数据仅在桌面应用中可用");
      setLoading(false);
      return;
    }
    try {
      const result = await invoke<BilibiliData>("fetch_bilibili_stats", { uid });
      if (revision !== requestRevision.current) return;
      setData(result);
    } catch (e) {
      if (revision !== requestRevision.current) return;
      console.error("Bilibili fetch failed:", e);
      setError(String(e));
    }
    if (revision === requestRevision.current) setLoading(false);
  }, [settingsLoaded, uid]);
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  useScheduler(fetchData, 600000);

  const saveUid = async () => {
    const nextUid = editUid.trim();
    if (!/^\d+$/.test(nextUid)) {
      setError("请输入有效的纯数字 B站 UID");
      return;
    }
    try {
      await invoke("set_setting", { key: UID_KEY, value: JSON.stringify(nextUid) });
      applyUid(nextUid);
      setEditing(false);
      window.dispatchEvent(new CustomEvent<string>(UID_CHANGED_EVENT, { detail: nextUid }));
      if (isTauri()) void emit(UID_CHANGED_EVENT, nextUid).catch(() => {});
    } catch (e) {
      console.error("Save failed:", e);
      setError("UID 保存失败，请稍后重试");
    }
  };

  return (
    <div className={`social-widget bilibili-widget ${className}`}>
      <div className="social-header">
        <div className="social-icon bilibili-icon">📺</div>
        {editing ? (
          <div className="social-edit">
            <input
              className="social-input"
              value={editUid}
              onChange={(e) => setEditUid(e.target.value)}
              placeholder="B站 UID"
            />
            <button className="social-save" onClick={saveUid}>
              ✓
            </button>
          </div>
        ) : (
          <div
            className="social-name widget-card-title"
            onClick={() => {
              setEditing(true);
              setEditUid(uid);
            }}
            title="点击修改UID"
          >
            {data?.name || `UID: ${uid}`}
            {data && data.level > 0 && <span className="social-level">Lv{data.level}</span>}
            <button className="social-edit-btn" aria-label="修改B站 UID">
              ✎
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="social-loading">加载中...</div>
      ) : error ? (
        <div className="social-error">{error}</div>
      ) : data ? (
        <div className="social-stats">
          <div className="social-stat">
            <span className="social-stat-value">{formatNumber(data.followers)}</span>
            <span className="social-stat-label">粉丝</span>
          </div>
          <div className="social-stat">
            <span className="social-stat-value">{formatNumber(data.following)}</span>
            <span className="social-stat-label">关注</span>
          </div>
          <div className="social-stat">
            <span className="social-stat-value">
              {data.archives == null ? "—" : formatNumber(data.archives)}
            </span>
            <span className="social-stat-label">投稿</span>
          </div>
        </div>
      ) : (
        <div className="social-error">无法获取数据</div>
      )}
    </div>
  );
}
