/**
 * B站粉丝统计组件
 * 通过 B站公开 API 获取粉丝数、关注数和投稿数。
 * UID 为 B站用户 UID（纯数字），可在用户空间页 URL 中找到。
 */

import { useCallback, useState, useEffect } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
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

  // Load saved uid from settings
  useEffect(() => {
    if (!isTauri()) return;
    invoke<string>("get_setting", { key: UID_KEY })
      .catch(() => "")
      .then((saved) => {
        const v = saved ? saved.replace(/"/g, "") : "";
        if (v) {
          setUid(v);
          setEditUid(v);
        }
      });
  }, []);

  // Fetch data
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!isTauri()) {
      setError("B站数据仅在桌面应用中可用");
      setLoading(false);
      return;
    }
    try {
      const result = await invoke<BilibiliData>("fetch_bilibili_stats", { uid });
      setData(result);
    } catch (e) {
      console.error("Bilibili fetch failed:", e);
      setError(String(e));
    }
    setLoading(false);
  }, [uid]);
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  useScheduler(fetchData, 600000);

  const saveUid = async () => {
    setUid(editUid);
    setEditing(false);
    try {
      await invoke("set_setting", { key: UID_KEY, value: JSON.stringify(editUid) });
    } catch (e) {
      console.error("Save failed:", e);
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
            className="social-name"
            onClick={() => {
              setEditing(true);
              setEditUid(uid);
            }}
            title="点击修改UID"
          >
            {data?.name || `UID: ${uid}`}
            {data && data.level > 0 && <span className="social-level">Lv{data.level}</span>}
            <button className="social-edit-btn">✎</button>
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
